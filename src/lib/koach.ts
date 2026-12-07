import type { TilePlacement } from "@/lib/ackee/constants";
import type { DictionaryName } from "@/lib/gameFormat";

export type KoachMomentTag =
  | "turning_point"
  | "missed_bingo"
  | "brilliant"
  | "better_line"
  | "endgame";

export interface KoachSkillMetric {
  key: "bingoVision" | "rackDiscipline" | "boardCraft" | "endgamePrecision";
  label: string;
  score: number;
  note: string;
}

export interface KoachMovePreview {
  coord: string;
  word: string;
  score: number;
  tilesPlaced: TilePlacement[];
}

export interface KoachKeyMoment {
  ply: number;
  turnNumber: number;
  tag: KoachMomentTag;
  title: string;
  explanation: string;
  playedSummary: string;
  bestSummary: string;
  playedMove?: KoachMovePreview;
  bestMove?: KoachMovePreview | null;
}

/** Bump when the persisted report shape gains required preview data. */
export const KOACH_ANALYSIS_VERSION = 2;

export interface KoachAnalysis {
  seatIndex: 0 | 1;
  playerName: string;
  opponentName: string;
  outcome: "won" | "lost" | "draw";
  provider: "groq" | "deepseek" | "fallback";
  model: string;
  headline: string;
  verdict: string;
  howToWinNext: string[];
  skills: KoachSkillMetric[];
  keyMoments: KoachKeyMoment[];
  nextPracticeFocus: string;
  generatedAt: number;
  analysisVersion?: number;
}

export interface PersonalLeak {
  id: string;
  gameId: string;
  ply: number;
  turnNumber: number;
  dictionary: DictionaryName;
  rack: string[];
  /** Non-empty cells on the 15x15 board immediately before this turn. */
  boardTiles: Array<{ r: number; c: number; letter: string; isBlank?: boolean }>;
  playerScoreBefore: number;
  opponentScoreBefore: number;
  playedWord: string;
  playedCoord: string;
  playedScore: number;
  bestWord: string;
  bestCoord: string;
  bestScore: number;
  bestTilesPlaced: TilePlacement[];
  equityLoss: number;
  isMissedBingo: boolean;
  isEndgame: boolean;
  createdAt: number;
  masteredCount: number;
  lastPracticedAt?: number;
}

export interface TurnTelemetry {
  ply: number;
  turnNumber: number;
  seat: 0 | 1;
  kind: "play" | "swap" | "pass";
  rackStr: string;
  bagCountBefore: number;
  playerScoreBefore: number;
  opponentScoreBefore: number;
  playedWord: string;
  playedCoord: string;
  playedScore: number;
  playedIsBingo: boolean;
  bestWord: string;
  bestCoord: string;
  bestScore: number;
  bestIsBingo: boolean;
  bestLeave: string;
  bestTilesPlaced: TilePlacement[];
  playedTilesPlaced?: TilePlacement[];
  equityLoss: number;
  scoreDelta: number;
  /** Compact list of tiles on board right before this turn (only stored when needed). */
  boardTilesBefore?: Array<{ r: number; c: number; letter: string; isBlank?: boolean }>;
}

export interface SeatTelemetry {
  seat: 0 | 1;
  name: string;
  finalScore: number;
  opponentFinalScore: number;
  turnsAnalyzed: number;
  accuracyPct: number;
  avgEquityLoss: number;
  estimatedElo: number;
  bingosPlayed: number;
  bingosMissed: number;
  endgameLoss: number;
  totalLoss: number;
  /** Computed 0-100 scores derived directly from Ackee turn math. */
  skills: {
    bingoVision: number;
    rackDiscipline: number;
    boardCraft: number;
    endgamePrecision: number;
  };
  keyTurns: TurnTelemetry[];
  leakCandidates: TurnTelemetry[];
}

export function isKoachEligibleGame(game: {
  status?: string;
  playerOne?: { botId?: string };
  playerTwo?: { botId?: string };
}): boolean {
  if (game.status !== "done") return false;
  const p1Bot = Boolean(game.playerOne?.botId);
  const p2Bot = Boolean(game.playerTwo?.botId);
  // Coach every completed Koala match except bot-vs-bot exhibitions.
  return !(p1Bot && p2Bot);
}

export function clampScore100(n: number): number {
  if (!Number.isFinite(n)) return 65;
  return Math.max(25, Math.min(99, Math.round(n)));
}

/**
 * Attach the concrete played/best tile placements to each narrative moment so
 * the board can compare the two moves without re-running analysis.
 */
export function attachKoachMovePreviews(
  analysis: KoachAnalysis,
  telemetry: SeatTelemetry,
): KoachAnalysis {
  const turnsByPly = new Map(telemetry.keyTurns.map((t) => [t.ply, t]));
  const keyMoments = analysis.keyMoments.map((moment) => {
    const turn = turnsByPly.get(moment.ply);
    if (!turn) return moment;

    const playedMove: KoachMovePreview = {
      coord: turn.playedCoord,
      word: turn.playedWord,
      score: turn.playedScore,
      tilesPlaced: turn.playedTilesPlaced ?? [],
    };
    const bestMove: KoachMovePreview | null =
      turn.bestTilesPlaced.length > 0
        ? {
            coord: turn.bestCoord,
            word: turn.bestWord,
            score: turn.bestScore,
            tilesPlaced: turn.bestTilesPlaced,
          }
        : null;

    return { ...moment, playedMove, bestMove };
  });

  return {
    ...analysis,
    keyMoments,
    analysisVersion: KOACH_ANALYSIS_VERSION,
  };
}
