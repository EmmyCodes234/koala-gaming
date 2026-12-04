import { NextRequest, NextResponse } from "next/server";
import { analyzePosition } from "@/lib/ackee/analyzer";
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

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to analyze." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`analyze::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many analyses. Slow down." }, { status: 429 });
  }

  const game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  const done = game.status === "done";
  const isExhibition = game.mode === "arena";

  // Prevent live engine assistance during human or bot games; unlock once finished (or on bot-vs-bot arena exhibitions).
  if (!done && !isExhibition) {
    return NextResponse.json(
      { error: "Position analysis unlocks once the game finishes." },
      { status: 403 },
    );
  }

  let body: { ply?: number | null } = {};
  try {
    body = (await readJsonBody<{ ply?: number | null }>(req, 1_024)) ?? {};
  } catch {
    body = {};
  }

  const totalMoves = game.moves.length;
  const targetPly =
    typeof body.ply === "number" && Number.isFinite(body.ply) && body.ply >= 0 && body.ply <= totalMoves
      ? Math.floor(body.ply)
      : totalMoves;

  const board = new Board();
  for (let i = 0; i < targetPly; i++) {
    const mv = game.moves[i];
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

  const result = analyzePosition({ board, kwg, evaluator, rack: rackChars });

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
