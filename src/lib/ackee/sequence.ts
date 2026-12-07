import { Board } from "./board";
import {
  LETTER_SCORES,
  TILE_BAG_DISTRIBUTION,
  type AckeeCandidateMove,
  type TilePlacement,
} from "./constants";
import type { Evaluator } from "./eval";
import type { KwgLexicon } from "./kwg";
import { KwgMoveGenerator } from "./movegen";
import { solveEndgameWithPv } from "./search";
import type { PersonalLeak } from "@/lib/koach";

/* ------------------------------------------------------------------ */
/* Public types (safe for type-only client imports)                    */
/* ------------------------------------------------------------------ */

export type ForgeSide = "you" | "them";
export type ForgeStatus = "playing" | "won" | "lost" | "drawn";

export interface ForgeBoardCell {
  letter: string;
  points: number;
  isBlank?: boolean;
  locked: boolean;
}

export type ForgeBoardMap = Record<string, ForgeBoardCell>;

export interface ForgeRackTile {
  id: string;
  letter: string;
  points: number;
}

export interface ForgeDifficulty {
  stars: number;
  label: string;
  swing: number;
}

export interface ForgeMoveLogEntry {
  n: number;
  side: ForgeSide;
  kind: "play" | "pass";
  coord: string;
  word: string;
  score: number;
  tilesPlaced: TilePlacement[];
  rackBefore: string;
  rackAfter: string;
  youScore: number;
  themScore: number;
}

export interface ForgeSnapshot {
  board: Board;
  youRack: string[];
  themRack: string[];
  youScore: number;
  themScore: number;
  turn: ForgeSide;
  status: ForgeStatus;
  passes: number;
  moveLog: ForgeMoveLogEntry[];
}

export interface ForgeStep {
  side: ForgeSide;
  kind: "play" | "pass";
  coord: string;
  word: string;
  score: number;
  tilesPlaced: TilePlacement[];
  youScore: number;
  themScore: number;
  youRack: string[];
  themRack: string[];
}

export interface ForgeSolution {
  initialBoard: ForgeBoardMap;
  initialYouScore: number;
  initialThemScore: number;
  initialYouRack: string[];
  initialThemRack: string[];
  steps: ForgeStep[];
  result: ForgeStatus;
  finalYou: number;
  finalThem: number;
  margin: number;
}

export interface PersonalLeakMeta {
  leakId: string;
  gameId: string;
  dictionary: string;
  turnNumber: number;
  playedWord: string;
  playedCoord: string;
  playedScore: number;
  bestWord: string;
  bestCoord: string;
  bestScore: number;
  isMissedBingo: boolean;
  totalPending: number;
}

export interface ForgePuzzle {
  seed: number;
  initial: ForgeSnapshot;
  solution: ForgeSolution;
  difficulty: ForgeDifficulty;
  brief: string;
  leak?: PersonalLeak;
}

export interface ForgeGamePayload {
  gameId: string;
  puzzleNumber: number;
  dateKey?: string;
  isDaily: boolean;
  board: ForgeBoardMap;
  youRack: ForgeRackTile[];
  themRack: string[];
  youScore: number;
  themScore: number;
  turn: ForgeSide;
  status: ForgeStatus;
  moveLog: ForgeMoveLogEntry[];
  target: "win";
  difficulty: ForgeDifficulty;
  brief: string;
  lastWordKeys: string[];
  hasMoves: boolean;
  leakMeta?: PersonalLeakMeta;
}

export interface ForgeEvents {
  player?: ForgeMoveLogEntry;
  ackee?: ForgeMoveLogEntry;
  status: ForgeStatus;
}

export type ForgeMoveResult =
  | { kind: "illegal"; error: string }
  | { kind: "ok"; snapshot: ForgeSnapshot; events: ForgeEvents };

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const SOLVE_DEADLINE_MS = 280;
const SOLVE_DEPTH = 14;
const MAX_POSITION_ATTEMPTS = 18;
const MAX_LINE_STEPS = 24;

/* ------------------------------------------------------------------ */
/* Board / rack helpers                                                */
/* ------------------------------------------------------------------ */

export function rackValue(rack: string[]): number {
  let sum = 0;
  for (const ch of rack) {
    const upper = ch.toUpperCase();
    sum += upper === "?" ? 0 : (LETTER_SCORES[upper] ?? 0);
  }
  return sum;
}

export function boardToMap(board: Board): ForgeBoardMap {
  const map: ForgeBoardMap = {};
  for (let i = 0; i < 225; i++) {
    const cell = board.grid[i];
    if (!cell) continue;
    const r = Math.floor(i / 15);
    const c = i % 15;
    map[`${r},${c}`] = {
      letter: cell.letter,
      points: cell.isBlank ? 0 : (LETTER_SCORES[cell.letter.toUpperCase()] ?? 0),
      isBlank: cell.isBlank,
      locked: true,
    };
  }
  return map;
}

export function snapshotToPayload(
  snapshot: ForgeSnapshot,
  meta: {
    gameId: string;
    puzzleNumber: number;
    dateKey?: string;
    isDaily: boolean;
    difficulty: ForgeDifficulty;
    brief: string;
    hasMoves: boolean;
    leakMeta?: PersonalLeakMeta;
  },
): ForgeGamePayload {
  const lastPlay = [...snapshot.moveLog]
    .reverse()
    .find((entry) => entry.kind === "play" && entry.tilesPlaced.length > 0);
  return {
    gameId: meta.gameId,
    puzzleNumber: meta.puzzleNumber,
    ...(meta.dateKey ? { dateKey: meta.dateKey } : {}),
    isDaily: meta.isDaily,
    board: boardToMap(snapshot.board),
    youRack: snapshot.youRack.map((letter, index) => ({
      id: `${meta.gameId}-${snapshot.moveLog.length}-${index}`,
      letter,
      points: LETTER_SCORES[letter.toUpperCase()] ?? 0,
    })),
    themRack: [...snapshot.themRack],
    youScore: snapshot.youScore,
    themScore: snapshot.themScore,
    turn: snapshot.turn,
    status: snapshot.status,
    moveLog: snapshot.moveLog,
    target: "win",
    difficulty: meta.difficulty,
    brief: meta.brief,
    lastWordKeys: lastPlay
      ? lastPlay.tilesPlaced.map((tile) => `${tile.r},${tile.c}`)
      : [],
    hasMoves: meta.hasMoves,
    ...(meta.leakMeta ? { leakMeta: meta.leakMeta } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Deterministic randomness + position builder                         */
/* ------------------------------------------------------------------ */

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledBag(rng: () => number): string[] {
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

interface BuiltPosition {
  board: Board;
  rackA: string[];
  rackB: string[];
}

function buildEndgamePosition(
  rng: () => number,
  kwg: KwgLexicon,
  evaluator: Evaluator,
): BuiltPosition | null {
  const bag = shuffledBag(rng);
  const board = new Board();
  let active = bag.splice(0, 7);
  let waiting = bag.splice(0, 7);
  let plies = 0;

  while (bag.length > 0 && plies < 34) {
    const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(active);
    if (moves.length === 0) return null;
    moves.sort((a, b) => b.score - a.score);
    const pick = moves[Math.floor(rng() * Math.min(moves.length, 8))];
    if (pick.tilesPlaced.length === 0) return null;
    for (const tp of pick.tilesPlaced) {
      board.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
    }
    const remaining = evaluator.getRemainingLeave(active, pick.tilesPlaced);
    const draw = Math.min(bag.length, 7 - remaining.length);
    const next = [...remaining, ...bag.splice(0, draw)];
    active = waiting;
    waiting = next;
    plies++;
  }

  if (bag.length > 0) return null;

  // Shrink into a small endgame. Keep at least two tiles in each rack so the
  // puzzle is a sequence, not a single forced out-play.
  while ((active.length > 5 || waiting.length > 5) && plies < 60) {
    const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(active);
    if (moves.length === 0) return null;
    moves.sort((a, b) => b.score - a.score);

    let pick: AckeeCandidateMove | undefined;
    for (const candidate of moves) {
      const remaining = evaluator.getRemainingLeave(active, candidate.tilesPlaced);
      if (remaining.length < 2) continue;
      pick = candidate;
      break;
    }
    if (!pick) return null;

    for (const tp of pick.tilesPlaced) {
      board.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
    }
    const remaining = evaluator.getRemainingLeave(active, pick.tilesPlaced);
    active = waiting;
    waiting = remaining;
    plies++;
  }

  if (active.length < 2 || active.length > 5) return null;
  if (waiting.length < 2 || waiting.length > 5) return null;
  if (active.length + waiting.length < 5) return null;
  if (board.totalTilesPlaced < 70) return null;

  return { board, rackA: active, rackB: waiting };
}

/* ------------------------------------------------------------------ */
/* Snapshot mechanics                                                  */
/* ------------------------------------------------------------------ */

function cloneSnapshot(snapshot: ForgeSnapshot): ForgeSnapshot {
  return {
    board: snapshot.board.clone(),
    youRack: [...snapshot.youRack],
    themRack: [...snapshot.themRack],
    youScore: snapshot.youScore,
    themScore: snapshot.themScore,
    turn: snapshot.turn,
    status: snapshot.status,
    passes: snapshot.passes,
    moveLog: snapshot.moveLog.map((entry) => ({
      ...entry,
      tilesPlaced: entry.tilesPlaced.map((tile) => ({ ...tile })),
    })),
  };
}

function removeTiles(rack: string[], tiles: TilePlacement[]): string[] {
  const next = [...rack];
  for (const tile of tiles) {
    const target = tile.isBlank ? "?" : tile.letter.toUpperCase();
    const index = next.indexOf(target);
    if (index >= 0) next.splice(index, 1);
  }
  return next;
}

function statusFromScores(youScore: number, themScore: number): ForgeStatus {
  if (youScore > themScore) return "won";
  if (youScore < themScore) return "lost";
  return "drawn";
}

function logEntry(
  snapshot: ForgeSnapshot,
  side: ForgeSide,
  kind: "play" | "pass",
  move: AckeeCandidateMove | null,
  rackBefore: string[],
  rackAfter: string[],
): ForgeMoveLogEntry {
  return {
    n: snapshot.moveLog.length + 1,
    side,
    kind,
    coord: move?.coord ?? "-",
    word: move ? move.hookedWord : "PASS",
    score: move?.score ?? 0,
    tilesPlaced: move ? move.tilesPlaced.map((tile) => ({ ...tile })) : [],
    rackBefore: rackBefore.join(""),
    rackAfter: rackAfter.join(""),
    youScore: snapshot.youScore,
    themScore: snapshot.themScore,
  };
}

function applyPlay(
  snapshot: ForgeSnapshot,
  side: ForgeSide,
  move: AckeeCandidateMove,
): ForgeMoveLogEntry {
  const rackBefore = side === "you" ? snapshot.youRack : snapshot.themRack;
  for (const tile of move.tilesPlaced) {
    snapshot.board.placeTile(tile.r, tile.c, tile.letter, tile.isBlank);
  }
  const rackAfter = removeTiles(rackBefore, move.tilesPlaced);

  if (side === "you") {
    snapshot.youRack = rackAfter;
    snapshot.youScore += move.score;
  } else {
    snapshot.themRack = rackAfter;
    snapshot.themScore += move.score;
  }
  snapshot.passes = 0;

  const entry = logEntry(snapshot, side, "play", move, rackBefore, rackAfter);
  snapshot.moveLog.push(entry);

  if (rackAfter.length === 0) {
    // Going out scores the opponent's remaining tiles.
    const bonus = rackValue(side === "you" ? snapshot.themRack : snapshot.youRack);
    if (side === "you") snapshot.youScore += bonus;
    else snapshot.themScore += bonus;
    snapshot.status = statusFromScores(snapshot.youScore, snapshot.themScore);
    entry.youScore = snapshot.youScore;
    entry.themScore = snapshot.themScore;
  } else {
    snapshot.turn = side === "you" ? "them" : "you";
  }

  return entry;
}

function applyPass(snapshot: ForgeSnapshot, side: ForgeSide): ForgeMoveLogEntry {
  snapshot.passes += 1;
  const entry = logEntry(snapshot, side, "pass", null, [], []);
  snapshot.moveLog.push(entry);

  if (snapshot.passes >= 2) {
    snapshot.youScore -= rackValue(snapshot.youRack);
    snapshot.themScore -= rackValue(snapshot.themRack);
    snapshot.status = statusFromScores(snapshot.youScore, snapshot.themScore);
    entry.youScore = snapshot.youScore;
    entry.themScore = snapshot.themScore;
  } else {
    snapshot.turn = side === "you" ? "them" : "you";
  }

  return entry;
}

function samePlacementSet(a: TilePlacement[], b: TilePlacement[]): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const setA = new Set(
    a.map((tile) => `${tile.r},${tile.c},${tile.letter.toUpperCase()},${tile.isBlank ? 1 : 0}`),
  );
  return b.every((tile) =>
    setA.has(`${tile.r},${tile.c},${tile.letter.toUpperCase()},${tile.isBlank ? 1 : 0}`),
  );
}

function normalizePlacements(raw: unknown): TilePlacement[] {
  if (!Array.isArray(raw)) return [];
  const out: TilePlacement[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 7)) {
    if (!item || typeof item !== "object") continue;
    const tile = item as Record<string, unknown>;
    const r = Number(tile.r);
    const c = Number(tile.c);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r > 14 || c < 0 || c > 14) {
      continue;
    }
    if (typeof tile.letter !== "string") continue;
    const letter = tile.letter.trim().toUpperCase().slice(0, 1);
    if (letter < "A" || letter > "Z") continue;
    const key = `${r},${c}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ r, c, letter, isBlank: Boolean(tile.isBlank) });
  }
  return out;
}

export function legalMovesFor(
  board: Board,
  rack: string[],
  kwg: KwgLexicon,
): AckeeCandidateMove[] {
  const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(rack);
  moves.sort((a, b) => b.score - a.score);
  return moves;
}

/* ------------------------------------------------------------------ */
/* Ackee's replies                                                     */
/* ------------------------------------------------------------------ */

function pickAckeeMove(
  snapshot: ForgeSnapshot,
  kwg: KwgLexicon,
): AckeeCandidateMove | null {
  const solved = solveEndgameWithPv(
    kwg,
    snapshot.board,
    snapshot.themRack,
    snapshot.youRack,
    SOLVE_DEPTH,
    SOLVE_DEADLINE_MS,
  );
  return solved?.bestMove ?? null;
}

function applyAckeeReply(
  snapshot: ForgeSnapshot,
  kwg: KwgLexicon,
): ForgeMoveLogEntry | undefined {
  if (snapshot.status !== "playing" || snapshot.turn !== "them") return undefined;
  const move = pickAckeeMove(snapshot, kwg);
  if (move) return applyPlay(snapshot, "them", move);
  return applyPass(snapshot, "them");
}

/* ------------------------------------------------------------------ */
/* Playing a player's move                                             */
/* ------------------------------------------------------------------ */

export type ForgePreview =
  | {
      ok: true;
      word: string;
      coord: string;
      score: number;
      isBingo: boolean;
    }
  | { ok: false; error: string };

export function previewForgePlacement(params: {
  snapshot: ForgeSnapshot;
  kwg: KwgLexicon;
  tilesPlaced: unknown;
}): ForgePreview {
  const { snapshot, kwg, tilesPlaced } = params;
  if (snapshot.status !== "playing") {
    return { ok: false, error: "This game is already over." };
  }
  if (snapshot.turn !== "you") {
    return { ok: false, error: "It is Ackee's turn." };
  }
  const placements = normalizePlacements(tilesPlaced);
  if (placements.length === 0) {
    return { ok: false, error: "Place a tile on the board." };
  }
  const moves = legalMovesFor(snapshot.board, snapshot.youRack, kwg);
  const matched = moves.find((move) => samePlacementSet(move.tilesPlaced, placements));
  if (!matched) {
    return { ok: false, error: "That is not a legal play yet. Check the board and your tiles." };
  }
  return {
    ok: true,
    word: matched.hookedWord.replace(/[()]/g, ""),
    coord: matched.coord,
    score: matched.score,
    isBingo: matched.tilesPlaced.length === 7,
  };
}

export function playPlayerMove(params: {
  snapshot: ForgeSnapshot;
  kwg: KwgLexicon;
  tilesPlaced?: unknown;
  pass?: boolean;
}): ForgeMoveResult {
  const { snapshot, kwg, tilesPlaced, pass } = params;
  if (snapshot.status !== "playing") {
    return { kind: "illegal", error: "This game is already over." };
  }
  if (snapshot.turn !== "you") {
    return { kind: "illegal", error: "It is Ackee's turn." };
  }

  const next = cloneSnapshot(snapshot);

  if (pass) {
    const player = applyPass(next, "you");
    const ackee = next.status === "playing" ? applyAckeeReply(next, kwg) : undefined;
    return {
      kind: "ok",
      snapshot: next,
      events: { player, ackee, status: next.status },
    };
  }

  const placements = normalizePlacements(tilesPlaced);
  if (placements.length === 0) {
    return { kind: "illegal", error: "Place at least one tile, or pass." };
  }

  const moves = legalMovesFor(next.board, next.youRack, kwg);
  const matched = moves.find((move) => samePlacementSet(move.tilesPlaced, placements));
  if (!matched) {
    return {
      kind: "illegal",
      error: "That is not a legal play with these tiles. Check the board and try again.",
    };
  }

  const player = applyPlay(next, "you", matched);
  const ackee = next.status === "playing" ? applyAckeeReply(next, kwg) : undefined;

  return {
    kind: "ok",
    snapshot: next,
    events: { player, ackee, status: next.status },
  };
}

/* ------------------------------------------------------------------ */
/* Solution line                                                       */
/* ------------------------------------------------------------------ */

function stepFromEntry(
  entry: ForgeMoveLogEntry,
  snapshot: ForgeSnapshot,
): ForgeStep {
  return {
    side: entry.side,
    kind: entry.kind,
    coord: entry.coord,
    word: entry.word,
    score: entry.score,
    tilesPlaced: entry.tilesPlaced,
    youScore: entry.youScore,
    themScore: entry.themScore,
    youRack: [...snapshot.youRack],
    themRack: [...snapshot.themRack],
  };
}

export function solveForgeLine(
  initial: ForgeSnapshot,
  kwg: KwgLexicon,
): ForgeSolution {
  const snapshot = cloneSnapshot(initial);
  const steps: ForgeStep[] = [];

  for (let i = 0; i < MAX_LINE_STEPS && snapshot.status === "playing"; i++) {
    const activeRack = snapshot.turn === "you" ? snapshot.youRack : snapshot.themRack;
    const waitingRack = snapshot.turn === "you" ? snapshot.themRack : snapshot.youRack;
    const solved = solveEndgameWithPv(
      kwg,
      snapshot.board,
      activeRack,
      waitingRack,
      SOLVE_DEPTH,
      SOLVE_DEADLINE_MS,
    );

    const entry = solved?.bestMove
      ? applyPlay(snapshot, snapshot.turn, solved.bestMove)
      : applyPass(snapshot, snapshot.turn);
    steps.push(stepFromEntry(entry, snapshot));
  }

  return {
    initialBoard: boardToMap(initial.board),
    initialYouScore: initial.youScore,
    initialThemScore: initial.themScore,
    initialYouRack: [...initial.youRack],
    initialThemRack: [...initial.themRack],
    steps,
    result: snapshot.status,
    finalYou: snapshot.youScore,
    finalThem: snapshot.themScore,
    margin: snapshot.youScore - snapshot.themScore,
  };
}

/* ------------------------------------------------------------------ */
/* Puzzle generation                                                   */
/* ------------------------------------------------------------------ */

function difficultyFor(params: {
  margin: number;
  stepCount: number;
  totalTiles: number;
}): ForgeDifficulty {
  const { margin, stepCount, totalTiles } = params;
  let stars = 1 + Math.floor(Math.max(0, margin) / 18);
  if (stepCount >= 4) stars += 1;
  if (totalTiles >= 9) stars += 1;
  stars = Math.max(1, Math.min(5, stars));
  const labels = ["Warm-up", "Sharp", "Hard", "Brutal", "Nightmare"];
  return { stars, label: labels[stars - 1], swing: margin };
}

function briefFor(spread: number, stars: number): string {
  const level = stars >= 4 ? "This is a deep one." : stars === 3 ? "The reply matters." : "";
  if (spread < 0) {
    return `You trail by ${Math.abs(spread)}. The bag is empty and their rack is open. Play the winning sequence — Ackee answers every move. ${level}`.trim();
  }
  if (spread > 0) {
    return `You lead by ${spread}. The bag is empty and their rack is open. Keep the win — Ackee answers every move. ${level}`.trim();
  }
  return `The game is level. The bag is empty and their rack is open. Play the winning sequence — Ackee answers every move. ${level}`.trim();
}

export function generateForgePuzzle(params: {
  kwg: KwgLexicon;
  evaluator: Evaluator;
  seed: number;
  minStars?: number;
  deadlineMs?: number;
}): ForgePuzzle | null {
  const { kwg, evaluator, seed, minStars, deadlineMs } = params;
  const startedAt = performance.now();

  for (let attempt = 0; attempt < MAX_POSITION_ATTEMPTS; attempt++) {
    if (deadlineMs && performance.now() - startedAt > deadlineMs) break;
    const attemptSeed = (seed + attempt * 1000003) >>> 0;
    const rng = createRng(attemptSeed);
    const position = buildEndgamePosition(rng, kwg, evaluator);
    if (!position) continue;

    // Either side can be "you" in a synthetic endgame. Pick the side that can
    // actually force a win, then verify the whole line under real scoring.
    const a = solveEndgameWithPv(
      kwg,
      position.board,
      position.rackA,
      position.rackB,
      SOLVE_DEPTH,
      SOLVE_DEADLINE_MS,
    );
    const b = solveEndgameWithPv(
      kwg,
      position.board,
      position.rackB,
      position.rackA,
      SOLVE_DEPTH,
      SOLVE_DEADLINE_MS,
    );
    const aMargin = a?.evalSpread ?? -Infinity;
    const bMargin = b?.evalSpread ?? -Infinity;
    const useA = aMargin >= bMargin;
    const activeRack = useA ? position.rackA : position.rackB;
    const waitingRack = useA ? position.rackB : position.rackA;

    const base: ForgeSnapshot = {
      board: position.board.clone(),
      youRack: [...activeRack],
      themRack: [...waitingRack],
      youScore: 0,
      themScore: 0,
      turn: "you",
      status: "playing",
      passes: 0,
      moveLog: [],
    };

    const baseSolution = solveForgeLine(base, kwg);
    if (baseSolution.result !== "won" || baseSolution.margin <= 0) continue;
    // A real sequence needs at least one Ackee reply and one follow-up.
    if (baseSolution.steps.length < 3) continue;

    const margin = baseSolution.margin;
    const winBy = 2 + Math.floor(rng() * 8);
    const currentSpread = winBy - margin;
    let yourScore = 300 + Math.floor(rng() * 100);
    let theirScore = yourScore - currentSpread;
    if (theirScore < 0) {
      yourScore += -theirScore + 20;
      theirScore = 0;
    }

    // Shift the proven line onto the displayed starting scores.
    const steps = baseSolution.steps.map((step) => ({
      ...step,
      youScore: step.youScore + yourScore,
      themScore: step.themScore + theirScore,
    }));
    const solution: ForgeSolution = {
      ...baseSolution,
      initialYouScore: yourScore,
      initialThemScore: theirScore,
      steps,
      result: "won",
      finalYou: baseSolution.finalYou + yourScore,
      finalThem: baseSolution.finalThem + theirScore,
      margin: winBy,
    };

    const initial: ForgeSnapshot = {
      ...base,
      youScore: yourScore,
      themScore: theirScore,
    };

    const totalTiles = initial.youRack.length + initial.themRack.length;
    const difficulty = difficultyFor({
      margin: baseSolution.margin,
      stepCount: solution.steps.length,
      totalTiles,
    });
    if (minStars && difficulty.stars < minStars) continue;

    return {
      seed,
      initial,
      solution,
      difficulty,
      brief: briefFor(currentSpread, difficulty.stars),
    };
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Serialization helpers for the client                                */
/* ------------------------------------------------------------------ */

export function forgePayloadFromSnapshot(
  snapshot: ForgeSnapshot,
  meta: {
    gameId: string;
    puzzleNumber: number;
    dateKey?: string;
    isDaily: boolean;
    difficulty: ForgeDifficulty;
    brief: string;
    kwg: KwgLexicon;
    leakMeta?: PersonalLeakMeta;
  },
): ForgeGamePayload {
  const hasMoves = legalMovesFor(snapshot.board, snapshot.youRack, meta.kwg).length > 0;
  return snapshotToPayload(snapshot, {
    gameId: meta.gameId,
    puzzleNumber: meta.puzzleNumber,
    dateKey: meta.dateKey,
    isDaily: meta.isDaily,
    difficulty: meta.difficulty,
    brief: meta.brief,
    hasMoves,
    leakMeta: meta.leakMeta,
  });
}

export function createPersonalLeakPuzzle(leak: PersonalLeak): ForgePuzzle {
  const board = new Board();
  for (const t of leak.boardTiles) {
    board.placeTile(t.r, t.c, t.letter, Boolean(t.isBlank));
  }

  const initial: ForgeSnapshot = {
    board,
    youRack: [...leak.rack],
    themRack: [],
    youScore: leak.playerScoreBefore,
    themScore: leak.opponentScoreBefore,
    turn: "you",
    status: "playing",
    passes: 0,
    moveLog: [],
  };

  const finalYou = leak.playerScoreBefore + leak.bestScore;
  const finalThem = leak.opponentScoreBefore;
  const solution: ForgeSolution = {
    initialBoard: boardToMap(board),
    initialYouScore: leak.playerScoreBefore,
    initialThemScore: leak.opponentScoreBefore,
    initialYouRack: [...leak.rack],
    initialThemRack: [],
    steps: [
      {
        side: "you",
        kind: "play",
        coord: leak.bestCoord,
        word: leak.bestWord,
        score: leak.bestScore,
        tilesPlaced: leak.bestTilesPlaced.map((t) => ({ ...t })),
        youScore: finalYou,
        themScore: finalThem,
        youRack: removeTiles(leak.rack, leak.bestTilesPlaced),
        themRack: [],
      },
    ],
    result: "won",
    finalYou,
    finalThem,
    margin: leak.bestScore - leak.playedScore,
  };

  const stars = leak.isMissedBingo
    ? 4
    : Math.max(1, Math.min(5, 1 + Math.floor(leak.equityLoss / 12)));
  const labels = ["Warm-up", "Sharp", "Hard", "Brutal", "Nightmare"];

  return {
    seed: leak.turnNumber,
    initial,
    solution,
    difficulty: {
      stars,
      label: labels[stars - 1] ?? "Sharp",
      swing: Math.round(leak.equityLoss),
    },
    brief: leak.isMissedBingo
      ? `From your match (Turn ${leak.turnNumber}, ${leak.dictionary}): you played ${leak.playedWord} (${leak.playedScore} pts), missing a 7-tile bonus! Find the bingo on this exact board.`
      : `From your match (Turn ${leak.turnNumber}, ${leak.dictionary}): you played ${leak.playedWord} (${leak.playedScore} pts). Spot the ${leak.bestScore}-pt play (or within 3 pts of it).`,
    leak,
  };
}

export function playPersonalLeakMove(params: {
  snapshot: ForgeSnapshot;
  kwg: KwgLexicon;
  leak: PersonalLeak;
  tilesPlaced?: unknown;
  pass?: boolean;
}): ForgeMoveResult {
  const { snapshot, kwg, leak, tilesPlaced, pass } = params;
  if (snapshot.status !== "playing") {
    return { kind: "illegal", error: "This drill is already finished." };
  }

  const next = cloneSnapshot(snapshot);
  if (pass) {
    const player = applyPass(next, "you");
    next.status = "lost";
    return {
      kind: "ok",
      snapshot: next,
      events: { player, status: next.status },
    };
  }

  const placements = normalizePlacements(tilesPlaced);
  if (placements.length === 0) {
    return { kind: "illegal", error: "Place at least one tile on the board." };
  }

  const moves = legalMovesFor(next.board, next.youRack, kwg);
  const matched = moves.find((move) => samePlacementSet(move.tilesPlaced, placements));
  if (!matched) {
    return {
      kind: "illegal",
      error: "That is not a legal play with these tiles. Check the board and try again.",
    };
  }

  const player = applyPlay(next, "you", matched);
  const exactBest = samePlacementSet(matched.tilesPlaced, leak.bestTilesPlaced);
  const hitBingo = leak.isMissedBingo
    ? matched.tilesPlaced.length === 7 && matched.score >= leak.bestScore - 8
    : matched.score >= leak.bestScore - 3;
  next.status = exactBest || hitBingo ? "won" : "lost";

  return {
    kind: "ok",
    snapshot: next,
    events: { player, status: next.status },
  };
}
