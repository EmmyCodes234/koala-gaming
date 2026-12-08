import { NextRequest, NextResponse } from "next/server";
import { isChallengeRule } from "@/lib/gameFormat";
import { DictionaryName } from "@/server/ackeePool";
import {
  createGameRecord,
  createOrJoinRematch,
  listLobbyGamesSummary,
  pickRating,
} from "@/server/gameStore";
import { leaveCanopyQueue } from "@/server/canopyStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { acceptOpenSeek, listActiveSeeks } from "@/server/seekStore";
import { readJsonBody, safeInteger } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET() {
  const user = await getCurrentUser();
  const summary = await listLobbyGamesSummary(user?.id);
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in or create an account to play." },
      { status: 401 },
    );
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`newgame::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many new games. Slow down." }, { status: 429 });
  }

  let body: {
    mode?: unknown;
    botId?: unknown;
    dictionary?: unknown;
    minutesPerSide?: unknown;
    incrementSec?: unknown;
    maxOvertimeMin?: unknown;
    overtimeMinutes?: unknown;
    challengeRule?: unknown;
    rated?: unknown;
    rematchFromGameId?: unknown;
  };
  try {
    body = (await readJsonBody(req, 4_096)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Starting any non-Canopy board leaves the Canopy queue, so a player cannot
  // be paired into two games at once.
  await leaveCanopyQueue(user.id).catch(() => null);

  if (typeof body.rematchFromGameId === "string" && body.rematchFromGameId.trim()) {
    const rematch = await createOrJoinRematch(body.rematchFromGameId.trim(), user);
    if (!rematch.ok) {
      return NextResponse.json({ error: rematch.error }, { status: rematch.status });
    }
    return NextResponse.json({ gameId: rematch.gameId, inviteToken: rematch.inviteToken });
  }

  const dict: DictionaryName = body.dictionary === "NWL23" ? "NWL23" : "CSW24";
  const mins = safeInteger(body.minutesPerSide, 1, 180, 10);
  const incrementSec = safeInteger(body.incrementSec, 0, 60, 0);
  const overtimeMinutes = safeInteger(
    body.maxOvertimeMin ?? body.overtimeMinutes,
    1,
    30,
    5,
  );
  const rule = isChallengeRule(body.challengeRule) ? body.challengeRule : "void";
  const mode = body.mode === "friend" ? "friend" : body.mode === "quick" ? "quick" : "bot";
  const botId = typeof body.botId === "string" ? body.botId : "bramble";
  const wantRated = user.isGuest ? false : body.rated !== false;

  if (user.isGuest && body.rated === true && mode !== "bot") {
    return NextResponse.json(
      { error: "Create a free account to play rated matches." },
      { status: 401 },
    );
  }

  // Quick Start: registered users match open human seeks first; guests pair with a calibrated Koala bot.
  if (mode === "quick") {
    const openMatch = !user.isGuest
      ? (await listActiveSeeks(user.id)).find(
          (s) =>
            s.creatorUserId !== user.id &&
            !s.targetUserId &&
            s.dictionary === dict &&
            s.minutesPerSide === mins &&
            (s.incrementSec ?? 0) === incrementSec &&
            (s.overtimeMinutes ?? 5) === overtimeMinutes &&
            s.challengeRule === rule &&
            s.rated === wantRated,
        )
      : undefined;
    if (openMatch) {
      const claimed = await acceptOpenSeek(openMatch.id, user);
      if (claimed.ok) {
        return NextResponse.json({ gameId: claimed.gameId });
      }
    }
    const rating = pickRating(user, dict, mins);
    const autoBot =
      rating >= 2000 ? "dropbear" : rating >= 1700 ? "gumleaf" : rating >= 1300 ? "bramble" : "dozey";
    const game = await createGameRecord({
      mode: "bot",
      creator: user,
      botId: autoBot,
      dictionary: dict,
      minutesPerSide: mins,
      incrementSec,
      overtimeMaxSec: overtimeMinutes * 60,
      challengeRule: rule,
      // Bot games are rated for registered players (guests stay unrated).
    });
    return NextResponse.json({ gameId: game.id });
  }

  const game = await createGameRecord({
    mode: mode === "friend" ? "friend" : "bot",
    creator: user,
    botId,
    dictionary: dict,
    minutesPerSide: mins,
    incrementSec,
    overtimeMaxSec: overtimeMinutes * 60,
    challengeRule: rule,
    rated: user.isGuest ? false : body.rated === true,
  });
  return NextResponse.json({
    gameId: game.id,
    inviteToken: game.mode === "friend" ? game.inviteToken : undefined,
  });
}
