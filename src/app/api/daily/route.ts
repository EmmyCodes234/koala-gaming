import { NextRequest, NextResponse } from "next/server";
import type { TilePlacement } from "@/lib/ackee/constants";
import { getUtcDateKey } from "@/lib/dailyUtils";
import { recordUserDailySolve } from "@/server/authStore";
import { evaluateDailyGuess, getDailyPuzzle } from "@/server/dailyPuzzle";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET() {
  const user = await getCurrentUser();
  const dateKey = getUtcDateKey();
  const puzzle = getDailyPuzzle(dateKey);
  const top = puzzle.topCandidates[0];

  return NextResponse.json(
    {
      dateKey,
      puzzleNumber: puzzle.puzzleNumber,
      dictionary: puzzle.dictionary,
      board: puzzle.boardMap,
      rack: puzzle.rackTiles,
      bagCount: puzzle.bagCount,
      totalLegalCount: puzzle.allLegalMovesCount,
      targetScore: top?.score ?? 0,
      targetEquity: top?.totalEquity ?? 0,
      targetHasBingo: Boolean(top?.isBingo),
      userStreak: user?.dailyStreak ?? 0,
      userBestStreak: user?.dailyBestStreak ?? 0,
      solvedToday: user?.dailyLastSolvedDate === dateKey,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `daily::${user.id}::${ip}` : `daily::guest::${ip}`,
    30,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many attempts. Slow down." }, { status: 429 });
  }

  let body: {
    dateKey?: string;
    attemptNumber?: number;
    giveUp?: boolean;
    tilesPlaced?: TilePlacement[];
  } = {};
  try {
    body = (await readJsonBody(req, 12_000)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const todayKey = getUtcDateKey();
  const dateKey =
    typeof body.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
      ? body.dateKey
      : todayKey;

  if (body.giveUp) {
    const puzzle = getDailyPuzzle(dateKey);
    return NextResponse.json({
      dateKey,
      completed: true,
      solved: false,
      solutions: puzzle.topCandidates.slice(0, 5),
      userStreak: user?.dailyStreak ?? 0,
      userBestStreak: user?.dailyBestStreak ?? 0,
    });
  }

  const attemptNum =
    typeof body.attemptNumber === "number" && Number.isFinite(body.attemptNumber)
      ? Math.max(1, Math.min(5, Math.floor(body.attemptNumber)))
      : 1;
  const rawPlaced = Array.isArray(body.tilesPlaced) ? body.tilesPlaced.slice(0, 7) : [];
  const tilesPlaced: TilePlacement[] = rawPlaced
    .filter(
      (t) =>
        t &&
        typeof t.r === "number" &&
        typeof t.c === "number" &&
        t.r >= 0 &&
        t.r < 15 &&
        t.c >= 0 &&
        t.c < 15 &&
        typeof t.letter === "string",
    )
    .map((t) => ({
      r: Math.floor(t.r),
      c: Math.floor(t.c),
      letter: t.letter.trim().toUpperCase().slice(0, 1),
      isBlank: Boolean(t.isBlank),
    }));

  const isFinalAttempt = attemptNum >= 5;
  const evalRes = evaluateDailyGuess({
    dateKey,
    tilesPlaced,
    revealSolutions: isFinalAttempt,
  });

  // Record daily streak if optimal OR player finishes a legal solve within attempts
  let streakUpdate: {
    dailyStreak: number;
    dailyBestStreak: number;
    alreadySolvedToday: boolean;
  } | null = null;
  if (user && (evalRes.isOptimal || (evalRes.legal && evalRes.pctOfBest >= 90))) {
    streakUpdate = await recordUserDailySolve(user.id, dateKey);
  }

  return NextResponse.json(
    {
      dateKey,
      attemptNumber: attemptNum,
      completed: evalRes.isOptimal || isFinalAttempt,
      solved: evalRes.isOptimal || (evalRes.legal && evalRes.pctOfBest >= 90),
      evaluation: evalRes,
      userStreak: streakUpdate?.dailyStreak ?? user?.dailyStreak ?? 0,
      userBestStreak: streakUpdate?.dailyBestStreak ?? user?.dailyBestStreak ?? 0,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
