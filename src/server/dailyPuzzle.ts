import { analyzePosition, type AnalysisCandidate } from "@/lib/ackee/analyzer";
import { Board } from "@/lib/ackee/board";
import {
  LETTER_SCORES,
  TILE_BAG_DISTRIBUTION,
  type TilePlacement,
} from "@/lib/ackee/constants";
import { KwgMoveGenerator } from "@/lib/ackee/movegen";
import { getUtcDateKey } from "@/lib/dailyUtils";
import { getAckeeEvaluator, getKwgLexicon } from "@/server/ackeePool";
import type { BoardMap, RackTile } from "@/server/gameStore";

export interface DailyPuzzleInternal {
  dateKey: string;
  puzzleNumber: number;
  dictionary: "CSW24";
  board: Board;
  boardMap: BoardMap;
  rack: string[];
  rackTiles: RackTile[];
  bagCount: number;
  topCandidates: AnalysisCandidate[];
  allLegalMovesCount: number;
}

const DAILY_EPOCH_MS = Date.UTC(2026, 0, 1);
const DAILY_CACHE = new Map<string, DailyPuzzleInternal>();

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildFullBag(rng: () => number): string[] {
  const bag: string[] = [];
  for (const [ch, count] of Object.entries(TILE_BAG_DISTRIBUTION)) {
    for (let i = 0; i < count; i++) bag.push(ch);
  }
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

function boardToMap(b: Board): BoardMap {
  const map: BoardMap = {};
  for (let i = 0; i < 225; i++) {
    const cell = b.grid[i];
    if (!cell) continue;
    const r = Math.floor(i / 15);
    const c = i % 15;
    map[`${r},${c}`] = {
      letter: cell.letter,
      points: cell.isBlank ? 0 : (LETTER_SCORES[cell.letter.toUpperCase()] ?? 1),
      isBlank: cell.isBlank,
      locked: true,
    };
  }
  return map;
}

export function getDailyPuzzleNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  return Math.max(1, Math.floor((utc - DAILY_EPOCH_MS) / 86_400_000) + 1);
}

/**
 * Deterministically constructs and caches a mid-game CSW24 Scrabble puzzle for a UTC date key,
 * picking a 7-tile rack with an exciting #1 Ackee equity/bingo play.
 */
export function getDailyPuzzle(dateKey: string = getUtcDateKey()): DailyPuzzleInternal {
  const cached = DAILY_CACHE.get(dateKey);
  if (cached) return cached;

  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);
  const baseSeed = hashDateKey(`koala-daily:${dateKey}`);

  let chosen: DailyPuzzleInternal | null = null;

  for (let attempt = 0; attempt < 8; attempt++) {
    const rng = createRng(baseSeed + attempt * 9973);
    const bag = buildFullBag(rng);
    const board = new Board();

    // Play 6..9 alternating turns onto the board to build a natural midgame structure.
    const turns = 6 + (attempt % 3);
    for (let t = 0; t < turns && bag.length >= 14; t++) {
      const rack = bag.splice(0, 7);
      const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(rack);
      if (moves.length === 0) break;

      // Pick a solid top-15 play (preserving variety rather than ultra-cramped overlaps)
      moves.sort((a, b) => b.score - a.score);
      const band = Math.min(moves.length, 10);
      const pick = moves[Math.min(band - 1, Math.floor(rng() * band))];
      for (const tp of pick.tilesPlaced) {
        board.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
      }
      const rem = evaluator.getRemainingLeave(rack, pick.tilesPlaced);
      // Put remaining rack back in bag end to sample fresh puzzle racks cleanly
      bag.push(...rem);
    }

    // Try up to 10 racks from remaining bag to find an exciting #1 standout puzzle play
    for (let rTry = 0; rTry < 10 && bag.length >= 7; rTry++) {
      const candidateRack = bag.slice(rTry * 2, rTry * 2 + 7);
      if (candidateRack.length < 7) break;

      const analysis = analyzePosition({ board, kwg, evaluator, rack: candidateRack });
      const top1 = analysis.candidates[0];
      const top2 = analysis.candidates[1];
      if (!top1 || analysis.totalLegalMoves < 10) continue;

      const lead = top2 ? top1.totalEquity - top2.totalEquity : top1.totalEquity;
      if (top1.isBingo || (top1.score >= 44 && lead >= 3.5)) {
        chosen = {
          dateKey,
          puzzleNumber: getDailyPuzzleNumber(dateKey),
          dictionary: "CSW24",
          board,
          boardMap: boardToMap(board),
          rack: candidateRack,
          rackTiles: candidateRack.map((letter, idx) => ({
            id: `daily-${dateKey}-${idx}`,
            letter,
            points: LETTER_SCORES[letter.toUpperCase()] ?? 0,
          })),
          bagCount: Math.max(0, bag.length - 7),
          topCandidates: analysis.candidates,
          allLegalMovesCount: analysis.totalLegalMoves,
        };
        break;
      }
    }

    if (chosen) break;
  }

  // Deterministic safe fallback using turn-1 rack on empty/seeded board
  if (!chosen) {
    const rng = createRng(baseSeed + 42);
    const bag = buildFullBag(rng);
    const board = new Board();
    const firstMoves = new KwgMoveGenerator(board, kwg).generateAllMoves(["E", "A", "R", "S", "T", "N", "O"]);
    if (firstMoves[0]) {
      for (const tp of firstMoves[0].tilesPlaced) {
        board.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
      }
    }
    const rack = ["A", "E", "I", "N", "R", "S", "T"];
    const analysis = analyzePosition({ board, kwg, evaluator, rack });
    chosen = {
      dateKey,
      puzzleNumber: getDailyPuzzleNumber(dateKey),
      dictionary: "CSW24",
      board,
      boardMap: boardToMap(board),
      rack,
      rackTiles: rack.map((letter, idx) => ({
        id: `daily-${dateKey}-${idx}`,
        letter,
        points: LETTER_SCORES[letter.toUpperCase()] ?? 0,
      })),
      bagCount: Math.max(0, bag.length - 14),
      topCandidates: analysis.candidates,
      allLegalMovesCount: analysis.totalLegalMoves,
    };
  }

  DAILY_CACHE.set(dateKey, chosen);
  if (DAILY_CACHE.size > 14) {
    const oldest = DAILY_CACHE.keys().next().value;
    if (oldest) DAILY_CACHE.delete(oldest);
  }
  return chosen;
}

function samePlacementSet(
  a: { r: number; c: number; letter: string; isBlank?: boolean }[],
  b: { r: number; c: number; letter: string; isBlank?: boolean }[],
): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const setA = new Set(
    a.map((t) => `${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`),
  );
  return b.every((t) =>
    setA.has(`${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`),
  );
}

export interface DailyGuessEvaluation {
  legal: boolean;
  error?: string;
  word?: string;
  hookedWord?: string;
  coord?: string;
  score?: number;
  leave?: string;
  totalEquity?: number;
  topEquity: number;
  topScore: number;
  pctOfBest: number;
  isOptimal: boolean;
  isBingo?: boolean;
  solutions?: AnalysisCandidate[];
}

export function evaluateDailyGuess(params: {
  dateKey: string;
  tilesPlaced: TilePlacement[];
  revealSolutions?: boolean;
}): DailyGuessEvaluation {
  const puzzle = getDailyPuzzle(params.dateKey);
  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);
  const top = puzzle.topCandidates[0];
  const topEquity = top?.totalEquity ?? 0;
  const topScore = top?.score ?? 0;

  if (!params.tilesPlaced || params.tilesPlaced.length === 0) {
    return {
      legal: false,
      error: "Place at least one tile on the board.",
      topEquity,
      topScore,
      pctOfBest: 0,
      isOptimal: false,
      ...(params.revealSolutions ? { solutions: puzzle.topCandidates.slice(0, 5) } : {}),
    };
  }

  const allMoves = new KwgMoveGenerator(puzzle.board, kwg).generateAllMoves(puzzle.rack);
  const matched = allMoves.find((m) => samePlacementSet(m.tilesPlaced, params.tilesPlaced));

  if (!matched) {
    return {
      legal: false,
      error: "Not a legal CSW24 play on those squares.",
      topEquity,
      topScore,
      pctOfBest: 0,
      isOptimal: false,
      ...(params.revealSolutions ? { solutions: puzzle.topCandidates.slice(0, 5) } : {}),
    };
  }

  const leaveArr = evaluator.getRemainingLeave(puzzle.rack, matched.tilesPlaced);
  const leaveEq = evaluator.calculateLeaveEquity(leaveArr);
  const totalEquity = Number((matched.score + leaveEq).toFixed(2));
  const pctOfBest =
    topEquity > 0 ? Math.max(0, Math.min(100, Math.round((totalEquity / topEquity) * 100))) : 100;
  const isOptimal =
    samePlacementSet(top?.tilesPlaced ?? [], matched.tilesPlaced) ||
    Math.abs(topEquity - totalEquity) <= 0.15;

  return {
    legal: true,
    word: matched.word,
    hookedWord: matched.hookedWord,
    coord: matched.coord,
    score: matched.score,
    leave: leaveArr.join(""),
    totalEquity,
    topEquity,
    topScore,
    pctOfBest,
    isOptimal,
    isBingo: matched.tilesPlaced.length === 7,
    ...(isOptimal || params.revealSolutions
      ? { solutions: puzzle.topCandidates.slice(0, 5) }
      : {}),
  };
}
