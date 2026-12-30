import { NextRequest, NextResponse } from "next/server";
import { isChallengeRule } from "@/lib/gameFormat";
import { DictionaryName } from "@/server/ackeePool";
import {
  createGameRecord,
  createOrJoinRematch,
  findLiveGameForUser,
  LiveGameExistsError,
  listLobbyGamesSummary,
  pickRating,
  type StoredGameRecord,
} from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { acceptOpenSeek, listActiveSeeks } from "@/server/seekStore";
import { readJsonBody, safeInteger } from "@/server/httpBody";
import { parseVegasTerms } from "@/lib/vegasScorecard";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  const summary = await listLobbyGamesSummary(user?.id);
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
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
    vegasScoring?: unknown;
    vegasTerms?: unknown;
    rematchFromGameId?: unknown;
  };
  try {
    body = (await readJsonBody(req, 4_096)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof body.rematchFromGameId === "string" && body.rematchFromGameId.trim()) {
    try {
      const rematch = await createOrJoinRematch(body.rematchFromGameId.trim(), user);
      if (!rematch.ok) {
        return NextResponse.json({ error: rematch.error }, { status: rematch.status });
      }
      return NextResponse.json({ gameId: rematch.gameId, inviteToken: rematch.inviteToken });
    } catch (e) {
      if (e instanceof LiveGameExistsError) {
        return NextResponse.json(
          { error: "Finish your current game first.", gameId: e.gameId },
          { status: 409 },
        );
      }
      throw e;
    }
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

  // Baloney only ever plays under 5-point challenge — his whole character
  // is bluffing, and the mode is what makes the bluffing (and challenging
  // it) real. Enforced server-side so API clients can't sneak him into
  // other rules.
  if (botId === "baloney" && mode === "bot" && rule !== "five") {
    return NextResponse.json(
      { error: "Baloney only plays under 5-point challenge." },
      { status: 400 },
    );
  }
  const wantRated = user.isGuest ? false : body.rated !== false;

  if (user.isGuest && body.rated === true && mode !== "bot") {
    return NextResponse.json(
      { error: "Create a free account to play rated matches." },
      { status: 401 },
    );
  }

  const wantVegas = mode === "friend" && body.vegasScoring === true;
  if (wantVegas && user.isGuest) {
    return NextResponse.json(
      { error: "Create a free account to play Vegas scoring games." },
      { status: 400 },
    );
  }
  const parsedVegasTerms = wantVegas ? parseVegasTerms(body.vegasTerms) : null;
  if (parsedVegasTerms === "invalid") {
    return NextResponse.json(
      { error: "Vegas terms need a best-of (odd, 1–15) with stake and Biggie amounts of ₦0 or more." },
      { status: 400 },
    );
  }
  const vegasTerms = parsedVegasTerms ?? undefined;

  // One live match per player: bot/quick starts resume the live game instead
  // of spawning a duplicate; friend tables are refused outright.
  const liveGame = await findLiveGameForUser(user.id).catch(() => null);
  if (liveGame) {
    if (mode === "friend") {
      return NextResponse.json(
        { error: "Finish your current game first.", gameId: liveGame.id },
        { status: 409 },
      );
    }
    return NextResponse.json({ gameId: liveGame.id, resumed: true });
  }
  const liveBlockResponse = (gameId: string) =>
    mode === "friend"
      ? NextResponse.json({ error: "Finish your current game first.", gameId }, { status: 409 })
      : NextResponse.json({ gameId, resumed: true });

  // Quick Start: registered users match open human seeks first; guests pair with a calibrated Koala bot.
  if (mode === "quick") {
    const openMatch = !user.isGuest
      ? (await listActiveSeeks(user.id)).filter((s) => !s.vegasScoring).find(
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
      rating >= 2000
        ? "dropbear"
        : rating >= 1700
          ? "gumleaf"
          : rating >= 1300
            ? "bramble"
            : rating >= 1000
              ? "dozey"
              : "pebble";
    let game: StoredGameRecord;
    try {
      game = await createGameRecord({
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
    } catch (e) {
      if (e instanceof LiveGameExistsError) return liveBlockResponse(e.gameId);
      throw e;
    }
    return NextResponse.json({ gameId: game.id });
  }

  let game: StoredGameRecord;
  try {
    game = await createGameRecord({
      mode: mode === "friend" ? "friend" : "bot",
      creator: user,
      botId,
      dictionary: dict,
      minutesPerSide: mins,
      incrementSec,
      overtimeMaxSec: overtimeMinutes * 60,
      challengeRule: rule,
      rated: user.isGuest ? false : body.rated === true,
      ...(wantVegas ? { vegasScoring: true } : {}),
      ...(vegasTerms ? { vegasTerms } : {}),
    });
  } catch (e) {
    if (e instanceof LiveGameExistsError) return liveBlockResponse(e.gameId);
    throw e;
  }
  return NextResponse.json({
    gameId: game.id,
    inviteToken: game.mode === "friend" ? game.inviteToken : undefined,
  });
}
