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
export const KOACH_ANALYSIS_VERSION = 3;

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
  playedTilesPlacedCount: number;
  bestTilesPlacedCount: number;
  playedLeave: string;
  equityLoss: number;
  scoreDelta: number;
  leaveDelta: number;
  /** Compact list of tiles on board right before this turn (only stored when needed). */
  boardTilesBefore?: Array<{ r: number; c: number; letter: string; isBlank?: boolean }>;
}

/**
 * Deterministic moment tag from telemetry facts. The LLM never decides
 * whether a turn was a missed bingo — the engine does.
 */
export function koachMomentTag(
  turn: Pick<
    TurnTelemetry,
    "bestIsBingo" | "playedIsBingo" | "equityLoss" | "playedScore" | "bagCountBefore"
  >,
): KoachMomentTag {
  if (turn.bestIsBingo && !turn.playedIsBingo) return "missed_bingo";
  if (turn.playedIsBingo) return "brilliant";
  if (turn.bagCountBefore <= 9 && turn.equityLoss >= 6) return "endgame";
  if (turn.playedScore >= 50 && turn.equityLoss <= 1) return "brilliant";
  if (turn.equityLoss >= 10) return "turning_point";
  return "better_line";
}

/** A bingo claim is only valid when the played or best move placed all 7 tiles. */
export function koachBingoClaimValid(
  text: string,
  turn: Pick<TurnTelemetry, "bestIsBingo" | "playedIsBingo">,
): boolean {
  if (!/\bbingo/i.test(text)) return true;
  return turn.bestIsBingo || turn.playedIsBingo;
}

/**
 * True when text asserts a bingo about a word whose play did NOT place all
 * 7 tiles (adjacent "...WORD bingo..." or "bingo ...WORD..." within 40 chars).
 */
export function hasFalseBingoWordClaim(
  text: string,
  turn: Pick<TurnTelemetry, "playedWord" | "bestWord" | "playedTilesPlacedCount" | "bestTilesPlacedCount">,
): boolean {
  const candidates: Array<{ word: string; tiles: number }> = [];
  if (turn.bestWord) candidates.push({ word: turn.bestWord, tiles: turn.bestTilesPlacedCount });
  if (turn.playedWord) candidates.push({ word: turn.playedWord, tiles: turn.playedTilesPlacedCount });
  for (const { word, tiles } of candidates) {
    if (tiles >= 7) continue;
    const wordFirst = new RegExp(`\\b${word}\\b[^\\n]{0,40}\\bbingo\\b`, "i");
    const bingoFirst = new RegExp(`\\bbingo\\b[^\\n]{0,40}\\b${word}\\b`, "i");
    if (wordFirst.test(text) || bingoFirst.test(text)) return true;
  }
  return false;
}

/**
 * Rephrase adjacent "WORD bingo" claims: a short word formed by a 7-tile
 * play becomes "bingo play WORD"; a word whose play placed fewer than 7
 * tiles becomes "WORD big play". Applies across all supplied turns.
 */
export function fixBingoWordClaims(
  text: string,
  turns: readonly TurnTelemetry[],
): string {
  let out = text;
  for (const turn of turns) {
    const pairs: Array<{ word: string; tiles: number }> = [];
    if (turn.bestWord) pairs.push({ word: turn.bestWord, tiles: turn.bestTilesPlacedCount });
    if (turn.playedWord) pairs.push({ word: turn.playedWord, tiles: turn.playedTilesPlacedCount });
    for (const { word, tiles } of pairs) {
      const re = new RegExp(`\\b(${word})\\s+bingo\\b`, "gi");
      out = out.replace(re, tiles >= 7 ? "bingo play $1" : "$1 big play");
    }
  }
  return out;
}

/** Replace bingo wording when no bingo fact exists anywhere in the game. */
export function scrubBingoClaims(text: string, allowed: boolean): string {
  return allowed ? text : text.replace(/\bbingos?\b/gi, "big play");
}

/**
 * Templated moment explanation built purely from telemetry — the floor when
 * the model's prose fails validation. A bingo is always described as a
 * 7-tile *play*, never as the word itself.
 */
export function koachMomentFallbackText(turn: TurnTelemetry): string {
  const playedLeave = turn.playedLeave || "nothing";
  const bestLeave = turn.bestLeave || "nothing";
  const bingoBit =
    turn.bestIsBingo && !turn.playedIsBingo
      ? ", a 7-tile bingo play"
      : turn.playedIsBingo
        ? ", a 7-tile bingo play"
        : "";
  return `Turn ${turn.turnNumber}: you played ${turn.playedWord} at ${turn.playedCoord} (${turn.playedScore} pts), leaving ${playedLeave}. The board offered ${turn.bestWord} at ${turn.bestCoord} (${turn.bestScore} pts)${bingoBit}, leaving ${bestLeave} — about ${Math.round(turn.equityLoss)} points of value on the table.`;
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
