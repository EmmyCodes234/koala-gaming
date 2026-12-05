import { NextRequest, NextResponse } from "next/server";
import { computeWholeGameReport, type MatchReportResult } from "@/lib/ackee/analyzer";
import { getAckeeEvaluator, getKwgLexicon } from "@/server/ackeePool";
import { getStoredGameById } from "@/server/gameStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

const REPORT_CACHE_MAX = 120;
const reportCache = new Map<string, MatchReportResult>();

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ip = getClientIp(req);
  const limited = rateLimit(`report::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many report requests." }, { status: 429 });
  }

  const game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (game.status !== "done" && game.mode !== "arena") {
    return NextResponse.json(
      { error: "Match report unlocks after the game finishes." },
      { status: 403 },
    );
  }

  const cacheKey = `${game.id}::${game.moves.length}`;
  const cached = reportCache.get(cacheKey);
  if (cached) {
    return NextResponse.json({ report: cached }, { headers: { "Cache-Control": "no-store" } });
  }

  const kwg = getKwgLexicon(game.dictionary);
  const evaluator = getAckeeEvaluator(game.dictionary, true);
  const report = computeWholeGameReport({
    gameMoves: game.moves,
    playerOneName: game.playerOne.name,
    playerTwoName: game.playerTwo.name,
    kwg,
    evaluator,
  });

  if (game.status === "done") {
    if (reportCache.size >= REPORT_CACHE_MAX) {
      const oldest = reportCache.keys().next().value;
      if (oldest) reportCache.delete(oldest);
    }
    reportCache.set(cacheKey, report);
  }

  return NextResponse.json({ report }, { headers: { "Cache-Control": "no-store" } });
}
