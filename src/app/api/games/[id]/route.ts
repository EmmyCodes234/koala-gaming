import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  advanceDueBotTurn,
  commitPlayerAction,
  getStoredGameById,
  joinWaitingGame,
  postGameChat,
  recordGameViewer,
  sanitizeGameForViewer,
} from "@/server/gameStore";
import { getCurrentUser, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { consumeMatchedSeek } from "@/server/seekStore";

const VIEWER_COOKIE_NAME = "koala_vid";
const KNOWN_ACTIONS = new Set([
  "join",
  "ready",
  "abort",
  "gift_time",
  "check_timeout",
  "play",
  "pass",
  "swap",
  "challenge",
  "resign",
  "player_chat",
  "crowd_chat",
  "bot_tick",
]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const viewMode = req.nextUrl.searchParams.get("view") === "watch" ? "watch" : "play";
  const user = await getCurrentUser(req);

  let game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (viewMode === "play") {
    if (!user) {
      return NextResponse.json(
        { error: "Sign in or create an account to play." },
        { status: 401 },
      );
    }

    if (game.mode === "arena") {
      return NextResponse.json(
        { error: "Exhibition matches are watch-only." },
        { status: 403 },
      );
    }

    const isSeatedPlayer =
      game.playerOne.userId === user.id || game.playerTwo.userId === user.id;
    if (!isSeatedPlayer) {
      const canInviteJoin =
        game.mode === "friend" &&
        game.status === "waiting" &&
        game.playerOne.userId !== user.id;
      return NextResponse.json(
        {
          error: canInviteJoin
            ? "Join this friend board to play."
            : "You are not a player in this match. Watch it live instead.",
          canJoin: canInviteJoin,
        },
        { status: 403 },
      );
    }

    if (game.mode === "seek" && game.playerOne.userId === user.id) {
      await consumeMatchedSeek(user.id, game.id).catch(() => null);
    }

    return NextResponse.json(
      { game: await sanitizeGameForViewer(game, user.id, "play") },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // ---- Watch mode (spectators see both racks; nothing that can mutate state) ----
  const ip = getClientIp(req);
  const watchLimit = rateLimit(`watch::${user?.id ?? ip}`, 300, 60_000);
  if (!watchLimit.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const existingVid = req.cookies.get(VIEWER_COOKIE_NAME)?.value;
  const safeVid = existingVid && /^[a-f0-9]{24}$/.test(existingVid) ? existingVid : null;
  const newVid = !user && !safeVid ? crypto.randomBytes(12).toString("hex") : null;
  const viewerKey = user ? `u:${user.id}` : `v:${safeVid ?? newVid ?? "anon"}`;
  const seatedViewer =
    Boolean(user) &&
    (game.playerOne.userId === user?.id || game.playerTwo.userId === user?.id);
  if (game.status !== "done" && !seatedViewer) {
    game = (await recordGameViewer(game.id, viewerKey)) ?? game;
  }

  const response = NextResponse.json(
    { game: await sanitizeGameForViewer(game, user?.id ?? null, "watch") },
    { headers: { "Cache-Control": "no-store" } },
  );

  if (newVid) {
    response.cookies.set(VIEWER_COOKIE_NAME, newVid, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req) || process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return response;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const user = await getCurrentUser(req);

  let body: Record<string, unknown>;
  try {
    body = ((await readJsonBody<Record<string, unknown>>(req, 8_192)) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  if (!KNOWN_ACTIONS.has(action)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const cronSecret = process.env.BOT_TICK_SECRET;
  const incomingCronSecret = req.headers.get("x-cron-secret") ?? "";
  const hasCron =
    action === "bot_tick" &&
    !!cronSecret &&
    incomingCronSecret.length === cronSecret.length &&
    crypto.timingSafeEqual(Buffer.from(incomingCronSecret), Buffer.from(cronSecret));
  if (!hasCron && !isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  if (action === "bot_tick") {
    const ip = getClientIp(req);
    const limited = rateLimit(`bottick::${id}::${ip}`, 30, 60_000);
    if (!limited.allowed) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }
    if (!user && !hasCron) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const updated = await advanceDueBotTurn(id);
    if (!updated) {
      return NextResponse.json({ error: "Game not found." }, { status: 404 });
    }
    const mode = updated.mode === "arena" ? "watch" : "play";
    return NextResponse.json({
      game: await sanitizeGameForViewer(updated, user?.id ?? null, mode),
    });
  }

  if (action === "join") {
    if (!user) {
      return NextResponse.json({ error: "Sign in or create an account to join." }, { status: 401 });
    }
    const ip = getClientIp(req);
    const limited = rateLimit(`join::${user.id}::${ip}`, 20, 60_000);
    if (!limited.allowed) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }
    const inviteToken = typeof body.inviteToken === "string" ? body.inviteToken : null;
    const joined = await joinWaitingGame(id, user, inviteToken);
    if (!joined.ok) {
      return NextResponse.json({ error: joined.error }, { status: joined.status });
    }
    return NextResponse.json({
      game: await sanitizeGameForViewer(joined.game, user.id, "play"),
    });
  }

  if (action === "player_chat" || action === "crowd_chat") {
    if (!user || (action === "crowd_chat" && user.isGuest)) {
      return NextResponse.json(
        {
          error:
            user?.isGuest
              ? "Create a free Koala account to chat in public rooms."
              : "Sign in or create an account to chat.",
        },
        { status: 401 },
      );
    }

    const ip = getClientIp(req);
    const limited = rateLimit(`chat::${user.id}::${ip}`, 30, 60_000);
    if (!limited.allowed) {
      return NextResponse.json({ error: "Slow down." }, { status: 429 });
    }

    const existing = await getStoredGameById(id);
    if (!existing) {
      return NextResponse.json({ error: "Game not found." }, { status: 404 });
    }

    const channel = action === "player_chat" ? "player" : "crowd";
    const seated =
      existing.playerOne.userId === user.id || existing.playerTwo.userId === user.id;
    if (channel === "player" && !seated) {
      return NextResponse.json(
        { error: "Only seated players can use private table chat." },
        { status: 403 },
      );
    }

    const text = typeof body.text === "string" ? body.text : "";
    const badge = typeof body.badge === "string" ? body.badge.slice(0, 32) : undefined;
    const updated = await postGameChat(
      id,
      channel,
      {
        name: user.fullName,
        handle: user.handle,
        avatarUrl: user.avatarUrl,
        countryCode: user.countryCode,
        highestBadgeId: user.highestBadgeId ?? undefined,
        isFoundingPlayer: user.isFoundingPlayer ?? undefined,
      },
      text,
      badge,
    );
    if (!updated) {
      return NextResponse.json({ error: "Game not found." }, { status: 404 });
    }
    const sanitizeMode = channel === "crowd" ? "watch" : "play";
    return NextResponse.json({
      game: await sanitizeGameForViewer(updated, user.id, sanitizeMode),
    });
  }

  if (!user) {
    return NextResponse.json(
      { error: "Sign in or create an account to play." },
      { status: 401 },
    );
  }

  const actionBody: Record<string, unknown> = { ...body, action };

  let res;
  try {
    res = await commitPlayerAction(
      id,
      user,
      actionBody as Parameters<typeof commitPlayerAction>[2],
    );
  } catch {
    return NextResponse.json({ error: "Invalid move." }, { status: 400 });
  }
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json({
    notice: res.notice,
    game: await sanitizeGameForViewer(res.game, user.id, "play"),
  });
}
