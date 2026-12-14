import {
  computeKoachMatchTelemetry,
  type MatchReportResult,
} from "@/lib/ackee/analyzer";
import {
  attachKoachMovePreviews,
  isKoachEligibleGame,
  KOACH_ANALYSIS_VERSION,
  type KoachAnalysis,
  type PersonalLeak,
  type SeatTelemetry,
} from "@/lib/koach";
import { getAckeeEvaluator, getKwgLexicon } from "@/server/ackeePool";
import { getUserPersonalLeaks, mergeUserPersonalLeaks } from "@/server/authStore";
import { saveGameKoachReport, type StoredGameRecord } from "@/server/gameStore";
import { generateKoachNarrative } from "./llm";

const KOACH_UNAVAILABLE_MESSAGE =
  "Koach isn't available right now. Try again in a moment.";

/** Older reports may hold a deterministic fallback; those are not served. */
function isLegacyFallbackReport(
  analysis: Pick<KoachAnalysis, "provider" | "model">,
): boolean {
  return analysis.provider === "fallback" || analysis.model.includes(":fallback");
}

export function extractPersonalLeaksFromTelemetry(params: {
  game: Pick<StoredGameRecord, "id" | "dictionary">;
  telemetry: SeatTelemetry;
  now?: number;
}): PersonalLeak[] {
  const { game, telemetry } = params;
  const now = params.now ?? Date.now();
  const out: PersonalLeak[] = [];

  for (const t of telemetry.leakCandidates) {
    if (!t.boardTilesBefore || t.bestTilesPlaced.length === 0) continue;
    const rack = t.rackStr
      .split("")
      .filter((ch) => ch === "?" || (ch >= "A" && ch <= "Z"));
    if (rack.length === 0) continue;

    out.push({
      id: `${game.id}::${telemetry.seat}::${t.ply}`,
      gameId: game.id,
      ply: t.ply,
      turnNumber: t.turnNumber,
      dictionary: game.dictionary,
      rack,
      boardTiles: t.boardTilesBefore,
      playerScoreBefore: t.playerScoreBefore,
      opponentScoreBefore: t.opponentScoreBefore,
      playedWord: t.playedWord,
      playedCoord: t.playedCoord,
      playedScore: t.playedScore,
      bestWord: t.bestWord,
      bestCoord: t.bestCoord,
      bestScore: t.bestScore,
      bestTilesPlaced: t.bestTilesPlaced,
      equityLoss: t.equityLoss,
      isMissedBingo: t.bestIsBingo && !t.playedIsBingo,
      isEndgame: t.bagCountBefore <= 9,
      createdAt: now,
      masteredCount: 0,
    });
  }
  return out;
}

export function resolveTargetKoachSeat(
  game: Pick<StoredGameRecord, "playerOne" | "playerTwo">,
  requestedSeat?: 0 | 1 | null,
  currentUserId?: string | null,
): 0 | 1 {
  const p1Bot = Boolean(game.playerOne.botId);
  const p2Bot = Boolean(game.playerTwo.botId);

  if (requestedSeat === 0 && !p1Bot) return 0;
  if (requestedSeat === 1 && !p2Bot) return 1;

  if (currentUserId) {
    if (game.playerOne.userId === currentUserId && !p1Bot) return 0;
    if (game.playerTwo.userId === currentUserId && !p2Bot) return 1;
  }

  if (!p1Bot) return 0;
  if (!p2Bot) return 1;
  return 0;
}

function outcomeForSeat(
  game: Pick<StoredGameRecord, "winnerIndex" | "playerOne" | "playerTwo">,
  seat: 0 | 1,
): "won" | "lost" | "draw" {
  if (game.winnerIndex === "draw") return "draw";
  if (game.winnerIndex === seat) return "won";
  if (game.winnerIndex === (seat === 0 ? 1 : 0)) return "lost";
  const myScore = seat === 0 ? game.playerOne.score : game.playerTwo.score;
  const oppScore = seat === 0 ? game.playerTwo.score : game.playerOne.score;
  if (myScore > oppScore) return "won";
  if (myScore < oppScore) return "lost";
  return "draw";
}

export type KoachServiceResult =
  | { eligible: false; reason: string }
  | {
      eligible: true;
      cached: boolean;
      seatIndex: 0 | 1;
      analysis: KoachAnalysis | null;
      message?: string;
      report?: MatchReportResult;
      savedLeaksCount: number;
    };

export async function runKoachForGame(params: {
  game: StoredGameRecord;
  requestedSeat?: 0 | 1 | null;
  currentUserId?: string | null;
}): Promise<KoachServiceResult> {
  const { game, requestedSeat, currentUserId } = params;

  if (game.status !== "done") {
    return { eligible: false, reason: "Koach unlocks once the game finishes." };
  }
  if (!isKoachEligibleGame(game)) {
    return {
      eligible: false,
      reason: "Koach coaches human players, not bot-vs-bot matches.",
    };
  }

  const seat = resolveTargetKoachSeat(game, requestedSeat, currentUserId);
  const seatKey: "0" | "1" = seat === 0 ? "0" : "1";
  const cachedReport = game.koachReports?.[seatKey];
  if (
    cachedReport &&
    !isLegacyFallbackReport(cachedReport) &&
    cachedReport.analysisVersion === KOACH_ANALYSIS_VERSION
  ) {
    // Keep the "Drill N leaks" link accurate on repeat views.
    const cachedSeatObj = seat === 0 ? game.playerOne : game.playerTwo;
    let cachedLeakCount = 0;
    if (
      cachedSeatObj.userId &&
      !cachedSeatObj.botId &&
      !cachedSeatObj.handle.toLowerCase().startsWith("guest_")
    ) {
      const leaks = await getUserPersonalLeaks(cachedSeatObj.userId).catch(() => []);
      cachedLeakCount = leaks.filter((leak) => leak.gameId === game.id).length;
    }

    // Older cached reports predate board move previews. Rebuild the turn
    // telemetry once (no LLM call) and persist the enriched report.
    const needsPreviewUpgrade =
      cachedReport.analysisVersion !== KOACH_ANALYSIS_VERSION;

    let analysis = cachedReport;
    if (needsPreviewUpgrade) {
      try {
        const kwg = getKwgLexicon(game.dictionary);
        const evaluator = getAckeeEvaluator(game.dictionary, true);
        const { seats } = computeKoachMatchTelemetry({
          gameMoves: game.moves,
          playerOneName: game.playerOne.name,
          playerTwoName: game.playerTwo.name,
          kwg,
          evaluator,
        });
        analysis = attachKoachMovePreviews(cachedReport, seats[seat]);
        await saveGameKoachReport(game.id, seatKey, analysis).catch(() => {
          // Non-fatal: the response still carries the previews.
        });
      } catch {
        analysis = cachedReport;
      }
    }

    return {
      eligible: true,
      cached: true,
      seatIndex: seat,
      analysis,
      savedLeaksCount: cachedLeakCount,
    };
  }

  const kwg = getKwgLexicon(game.dictionary);
  const evaluator = getAckeeEvaluator(game.dictionary, true);
  const { report, seats } = computeKoachMatchTelemetry({
    gameMoves: game.moves,
    playerOneName: game.playerOne.name,
    playerTwoName: game.playerTwo.name,
    kwg,
    evaluator,
  });

  const seatTelemetry = seats[seat];
  const oppSeatObj = seat === 0 ? game.playerTwo : game.playerOne;
  const targetSeatObj = seat === 0 ? game.playerOne : game.playerTwo;
  const outcome = outcomeForSeat(game, seat);

  const analysis = await generateKoachNarrative({
    telemetry: seatTelemetry,
    opponentName: oppSeatObj.name,
    outcome,
    dictionary: game.dictionary,
  });

  // Save top Personal Leaks into the seated registered human user's Forge deck,
  // even when the narrative is unavailable: the board positions are engine
  // facts and still useful to practise.
  let savedLeaksCount = 0;
  const targetUserId = targetSeatObj.userId;
  if (
    targetUserId &&
    !targetSeatObj.botId &&
    !targetSeatObj.handle.toLowerCase().startsWith("guest_")
  ) {
    const leaks = extractPersonalLeaksFromTelemetry({
      game,
      telemetry: seatTelemetry,
    });
    if (leaks.length > 0) {
      savedLeaksCount = leaks.length;
      await mergeUserPersonalLeaks(targetUserId, leaks).catch(() => {
        // Non-fatal
      });
    }
  }

  if (!analysis) {
    return {
      eligible: true,
      cached: false,
      seatIndex: seat,
      analysis: null,
      message: KOACH_UNAVAILABLE_MESSAGE,
      savedLeaksCount,
    };
  }

  await saveGameKoachReport(game.id, seatKey, analysis).catch(() => {
    // Non-fatal if persistence races; response still succeeds.
  });

  return {
    eligible: true,
    cached: false,
    seatIndex: seat,
    analysis,
    report,
    savedLeaksCount,
  };
}
