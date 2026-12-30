import { NextRequest, NextResponse } from "next/server";
import { analyzePosition, analyzePositionDeep } from "@/lib/ackee/analyzer";
import { Board } from "@/lib/ackee/board";
import { getAckeeEvaluator, getKwgLexicon } from "@/server/ackeePool";
import { getStoredGameById } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const { id } = await context.params;

  const user = await getCurrentUser(req);
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `analyze::${user.id}::${ip}` : `analyze::guest::${ip}`,
    user ? 25 : 12,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many analyses. Slow down." }, { status: 429 });
  }

  const game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  // Vegas bouts/tournaments: racks are private, and the analyzer is
  // rack-derived — it must never run for these games, for anyone.
  if (game.boutMeta || game.vegasScoring) {
    return NextResponse.json(
      { error: "Analyzer is disabled for Vegas games — racks stay private." },
      { status: 403 },
    );
  }

  let body: { ply?: number | null; view?: unknown; deep?: unknown } = {};
  try {
    body = (await readJsonBody<{ ply?: number | null; view?: unknown; deep?: unknown }>(req, 1_024)) ?? {};
  } catch {
    body = {};
  }

  const done = game.status === "done";
  const isExhibition = game.mode === "arena";
  const isSeatedPlayer =
    !!user && (game.playerOne.userId === user.id || game.playerTwo.userId === user.id);
  const isSpectatorWatch = body.view === "watch" && !isSeatedPlayer;

  // Spectators can analyze live positions in any watched game (bot, arena, or
  // human vs human). Seated players only unlock analysis once finished
  // (anti-cheat), including if they pass view:"watch" from the play room.
  if (!done && !isExhibition && !isSpectatorWatch) {
    return NextResponse.json(
      { error: "Position analysis unlocks once the game finishes." },
      { status: 403 },
    );
  }

  const totalMoves = game.moves.length;
  const targetPly =
    typeof body.ply === "number" && Number.isFinite(body.ply) && body.ply >= 0 && body.ply <= totalMoves
      ? Math.floor(body.ply)
      : totalMoves;

  const board = new Board();
  let p1Score = 0;
  let p2Score = 0;
  for (let i = 0; i < targetPly; i++) {
    const mv = game.moves[i];
    if (mv.playerIndex === 0) p1Score = mv.totalScore;
    else p2Score = mv.totalScore;
    if (mv.kind === "play" && !(mv.challenged && mv.challengeResult === "upheld")) {
      for (const tp of mv.tilesPlaced ?? []) {
        board.placeTile(tp.r, tp.c, tp.letter, !!tp.isBlank);
      }
    }
  }

  const mvAtPly = targetPly < totalMoves ? game.moves[targetPly] : null;
  const activeSeatIdx: 0 | 1 = mvAtPly ? mvAtPly.playerIndex : game.turnIndex;

  let rackChars: string[] = [];
  if (mvAtPly && mvAtPly.rackStr) {
    rackChars = mvAtPly.rackStr.split("");
  } else {
    const seat = activeSeatIdx === 0 ? game.playerOne : game.playerTwo;
    rackChars = seat.rack.map((t) => t.letter);
  }

  const kwg = getKwgLexicon(game.dictionary);
  const evaluator = getAckeeEvaluator(game.dictionary, true);
  const scoreSpread = activeSeatIdx === 0 ? p1Score - p2Score : p2Score - p1Score;

  const result = body.deep
    ? analyzePositionDeep({ board, kwg, evaluator, rack: rackChars, scoreSpread })
    : analyzePosition({ board, kwg, evaluator, rack: rackChars });

  return NextResponse.json(
    {
      ply: targetPly,
      playerIndex: activeSeatIdx,
      playerName: activeSeatIdx === 0 ? game.playerOne.name : game.playerTwo.name,
      analysis: result,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
