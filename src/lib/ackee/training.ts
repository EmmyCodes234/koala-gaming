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
import { solveEndgameWithPv, type EndgameSolution } from "./search";

/* ------------------------------------------------------------------ */
/* Public types shared with the client (type-only imports are erased)  */
/* ------------------------------------------------------------------ */

export type TrainingMode = "read";

export interface TrainingBoardCell {
  letter: string;
  points: number;
  isBlank?: boolean;
  locked: boolean;
}

export type TrainingBoardMap = Record<string, TrainingBoardCell>;

export interface TrainingRackTile {
  id: string;
  letter: string;
  points: number;
}

export interface TrainingOptionPayload {
  key: string;
  coord: string;
  word: string;
  score: number;
  isBingo: boolean;
  tilesPlaced: TilePlacement[];
}

export interface TrainingLineStep {
  side: "you" | "them";
  coord: string;
  word: string;
  score: number;
}

export interface TrainingRackRead {
  guess: string[];
  correct: number;
  total: number;
  exact: boolean;
  missing: string[];
  extra: string[];
}

export interface TrainingDifficulty {
  stars: number;
  label: string;
  swing: number;
}

export interface TrainingPuzzlePayload {
  id: string;
  puzzleNumber: number;
  dateKey?: string;
  mode: TrainingMode;
  dictionary: "CSW24";
  board: TrainingBoardMap;
  rack: TrainingRackTile[];
  opponentTileCount: number;
  yourScore: number;
  theirScore: number;
  bagCount: number;
  brief: string;
  options: TrainingOptionPayload[];
  difficulty: TrainingDifficulty;
  isDaily: boolean;
  isTrap: boolean;
}

export interface TrainingOptionResult extends TrainingOptionPayload {
  finalSpread: number;
  outcome: "win" | "draw" | "loss";
  line: TrainingLineStep[];
  leave: string;
}

export interface TrainingResultPayload {
  id: string;
  correct: boolean;
  chosenKey: string;
  chosen: TrainingOptionResult;
  answer: TrainingOptionResult;
  options: TrainingOptionResult[];
  opponentRack: string[];
  perfectLine: TrainingLineStep[];
  currentSpread: number;
  finalSpread: number;
  explanation: string[];
  difficulty: TrainingDifficulty;
  rackRead?: TrainingRackRead;
}

/* ------------------------------------------------------------------ */
/* Internal model                                                      */
/* ------------------------------------------------------------------ */

export interface ForgedTrainingOption {
  key: string;
  move: AckeeCandidateMove;
  margin: number;
  finalSpread: number;
  outcome: "win" | "draw" | "loss";
  line: TrainingLineStep[];
  leave: string;
}

export interface ForgedTrainingPuzzle {
  seed: number;
  puzzleNumber: number;
  mode: TrainingMode;
  board: Board;
  rack: string[];
  opponentRack: string[];
  yourScore: number;
  theirScore: number;
  currentSpread: number;
  options: ForgedTrainingOption[];
  answerKey: string;
  greedyKey: string;
  difficulty: TrainingDifficulty;
  brief: string;
  isTrap: boolean;
}

const SOLVE_DEADLINE_MS = 100;
const SOLVE_DEPTH = 10;
const MIN_OPTIONS = 4;
const MAX_OPTIONS_TO_EVALUATE = 4;
const MAX_ATTEMPTS = 10;

const FORGE_DEBUG = process.env.KOALA_FORGE_DEBUG === "1";
function dbg(...args: unknown[]): void {
  if (FORGE_DEBUG) console.log("[forge]", ...args);
}

/* ------------------------------------------------------------------ */
/* Deterministic randomness                                            */
/* ------------------------------------------------------------------ */

export function hashTrainingSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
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

/* ------------------------------------------------------------------ */
/* Position builder                                                    */
/* ------------------------------------------------------------------ */

interface BuiltPosition {
  board: Board;
  rack: string[];
  opponentRack: string[];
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

  // Play a natural game until the bag is empty and both players have a rack.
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

  // Move forward into the endgame until both racks are small enough for an
  // exact read, but never let a player go out before the puzzle starts.
  // Keeping at least two tiles in each rack is what makes the position a real
  // decision instead of a forced out-play.
  while ((active.length > 5 || waiting.length > 5) && plies < 58) {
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
  if (active.length + waiting.length < 6) return null;
  if (board.totalTilesPlaced < 70) return null;

  dbg(
    `built tiles=${board.totalTilesPlaced} racks=${active.join("")}/${waiting.join("")}`,
  );
  return { board, rack: active, opponentRack: waiting };
}

interface ForgePerspective {
  rack: string[];
  opponentRack: string[];
  solved: EndgameSolution;
}

/**
 * A synthetic position has no real turn history, so either player can be the
 * one to move. Return both usable perspectives, best first. The forge tries
 * them in order because the shallow root search is only an estimate.
 */
function choosePerspectives(
  kwg: KwgLexicon,
  board: Board,
  rackA: string[],
  rackB: string[],
): ForgePerspective[] {
  const a = solveEndgameWithPv(kwg, board, rackA, rackB, SOLVE_DEPTH, SOLVE_DEADLINE_MS);
  const b = solveEndgameWithPv(kwg, board, rackB, rackA, SOLVE_DEPTH, SOLVE_DEADLINE_MS);
  const out: ForgePerspective[] = [];
  if (a) out.push({ rack: rackA, opponentRack: rackB, solved: a });
  if (b) out.push({ rack: rackB, opponentRack: rackA, solved: b });
  out.sort((x, y) => y.solved.evalSpread - x.solved.evalSpread);
  return out;
}

/* ------------------------------------------------------------------ */
/* Endgame evaluation                                                  */
/* ------------------------------------------------------------------ */

function parsePvLine(line: string[]): TrainingLineStep[] {
  const steps: TrainingLineStep[] = [];
  for (const entry of line) {
    const parts = entry.trim().split(/\s+/);
    if (parts.length < 3) continue;
    const coord = parts[0];
    const scorePart = parts[parts.length - 1];
    if (!scorePart.startsWith("+")) continue;
    const score = Number(scorePart.slice(1));
    if (!Number.isFinite(score)) continue;
    const word = parts.slice(1, -1).join(" ");
    steps.push({ side: "them", coord, word, score });
  }
  return steps;
}

function evaluateOption(params: {
  kwg: KwgLexicon;
  evaluator: Evaluator;
  board: Board;
  rack: string[];
  opponentRack: string[];
  move: AckeeCandidateMove;
}): Omit<ForgedTrainingOption, "finalSpread" | "outcome"> | null {
  const { kwg, evaluator, board, rack, opponentRack, move } = params;
  const next = board.clone();
  for (const tp of move.tilesPlaced) {
    next.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
  }
  const leave = evaluator.getRemainingLeave(rack, move.tilesPlaced);
  const opponent = solveEndgameWithPv(
    kwg,
    next,
    opponentRack,
    leave,
    SOLVE_DEPTH,
    SOLVE_DEADLINE_MS,
  );
  if (!opponent) return null;

  const opponentSteps = parsePvLine(opponent.pvLine);
  const line: TrainingLineStep[] = [
    {
      side: "you",
      coord: move.coord,
      word: move.word,
      score: move.score,
    },
    ...opponentSteps.map((step, index) => ({
      ...step,
      side: (index % 2 === 0 ? "them" : "you") as "them" | "you",
    })),
  ];

  return {
    key: move.key,
    move,
    // Our move scores immediately, then the opponent's best line is subtracted.
    margin: move.score - opponent.evalSpread,
    line,
    leave: leave.join(""),
  };
}

interface CandidateSet {
  options: ForgedTrainingOption[];
  answerKey: string;
  greedyKey: string;
  bestMargin: number;
  currentSpread: number;
}

function shortlistMoves(
  board: Board,
  kwg: KwgLexicon,
  rack: string[],
  bestMove: AckeeCandidateMove,
): { moves: AckeeCandidateMove[]; greedyKey: string } {
  const all = new KwgMoveGenerator(board, kwg).generateAllMoves(rack);
  all.sort((a, b) => b.score - a.score);
  const out: AckeeCandidateMove[] = [];
  const seen = new Set<string>();
  const push = (move: AckeeCandidateMove) => {
    if (seen.has(move.key)) return;
    seen.add(move.key);
    out.push(move);
  };
  push(bestMove);
  for (const move of all.slice(0, MAX_OPTIONS_TO_EVALUATE)) push(move);
  return { moves: out, greedyKey: all[0]?.key ?? "" };
}

function buildCandidateSet(params: {
  kwg: KwgLexicon;
  evaluator: Evaluator;
  board: Board;
  rack: string[];
  opponentRack: string[];
  rng: () => number;
  strict: boolean;
  solved?: EndgameSolution | null;
}): CandidateSet | null {
  const { kwg, evaluator, board, rack, opponentRack, rng, strict } = params;
  const solved =
    params.solved ??
    solveEndgameWithPv(
      kwg,
      board,
      rack,
      opponentRack,
      SOLVE_DEPTH,
      SOLVE_DEADLINE_MS,
    );
  if (!solved) {
    dbg(`no solve (rack ${rack.join("")} vs ${opponentRack.join("")})`);
    return null;
  }

  const { moves, greedyKey } = shortlistMoves(board, kwg, rack, solved.bestMove);
  const evaluated: ForgedTrainingOption[] = [];
  for (const move of moves) {
    const base = evaluateOption({ kwg, evaluator, board, rack, opponentRack, move });
    if (!base) continue;
    evaluated.push({
      ...base,
      finalSpread: 0,
      outcome: "draw",
    });
    if (evaluated.length >= MAX_OPTIONS_TO_EVALUATE + 1) break;
  }
  if (evaluated.length < MIN_OPTIONS) {
    dbg(`only ${evaluated.length} evaluated (moves ${moves.length})`);
    return null;
  }

  evaluated.sort((a, b) => b.margin - a.margin);
  const bestMargin = evaluated[0].margin;
  if (!Number.isFinite(bestMargin) || bestMargin < 4) {
    dbg(`best margin ${bestMargin}`);
    return null;
  }

  const greedy = evaluated.find((option) => option.key === greedyKey);
  if (!greedy) {
    dbg("greedy missing");
    return null;
  }

  if (strict) {
    if (greedy.key === evaluated[0].key) {
      dbg("strict: greedy is best");
      return null;
    }
    if (greedy.margin > bestMargin - 6) {
      dbg(`strict: gap too small (${bestMargin - greedy.margin})`);
      return null;
    }
    if (evaluated[0].move.score >= greedy.move.score) {
      dbg("strict: best scores as high as greedy");
      return null;
    }
    if (bestMargin < 6) {
      dbg(`strict: best margin ${bestMargin}`);
      return null;
    }
  }

  // Set the current score so the winning play wins by a small, tense margin,
  // and the greedy play still finishes behind.
  const gap = bestMargin - greedy.margin;
  const maxWinBy = Math.max(2, Math.min(8, gap - 1));
  const winBy = 2 + Math.floor(rng() * Math.max(1, maxWinBy - 1));
  const currentSpread = winBy - bestMargin;

  for (const option of evaluated) {
    option.finalSpread = currentSpread + option.margin;
    option.outcome =
      option.finalSpread > 0 ? "win" : option.finalSpread === 0 ? "draw" : "loss";
  }

  const winners = evaluated.filter((option) => option.finalSpread > 0);
  if (winners.length === 0) {
    dbg("no winner after spread");
    return null;
  }

  const answer = winners[0];
  if (strict && answer.key === greedy.key) return null;

  const losers = evaluated.filter(
    (option) => option.key !== answer.key && option.finalSpread < 0,
  );
  if (losers.length < MIN_OPTIONS - 1) {
    dbg(`only ${losers.length} losers`);
    return null;
  }

  const selectedLosers: ForgedTrainingOption[] = [];
  const includeGreedy = losers.find((option) => option.key === greedy.key);
  if (includeGreedy) selectedLosers.push(includeGreedy);
  for (const option of losers) {
    if (selectedLosers.length >= MIN_OPTIONS - 1) break;
    if (selectedLosers.some((selected) => selected.key === option.key)) continue;
    selectedLosers.push(option);
  }
  if (selectedLosers.length < MIN_OPTIONS - 1) return null;

  const options = [answer, ...selectedLosers];
  // Shuffle so the winning play is not always in the same slot.
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = options[i];
    options[i] = options[j];
    options[j] = tmp;
  }

  return {
    options,
    answerKey: answer.key,
    greedyKey: greedy.key,
    bestMargin,
    currentSpread,
  };
}

/* ------------------------------------------------------------------ */
/* Difficulty + copy                                                   */
/* ------------------------------------------------------------------ */

function difficultyFor(
  options: ForgedTrainingOption[],
  answerKey: string,
  opponentTileCount: number,
): TrainingDifficulty {
  const spreads = options.map((option) => option.finalSpread);
  const swing = Math.max(...spreads) - Math.min(...spreads);
  const tempting = options.filter(
    (option) => option.key !== answerKey && option.finalSpread > -12,
  ).length;
  let stars = 1 + Math.floor(swing / 30);
  if (tempting >= 2) stars += 1;
  if (opponentTileCount >= 4) stars += 1;
  stars = Math.max(1, Math.min(5, stars));
  const labels = ["Warm-up", "Sharp", "Hard", "Brutal", "Nightmare"];
  return { stars, label: labels[stars - 1], swing };
}

function trailingCopy(
  currentSpread: number,
  opponentTileCount: number,
  isTrap: boolean,
): string {
  const tiles = `${opponentTileCount} tile${opponentTileCount === 1 ? "" : "s"}`;
  const hook = isTrap
    ? "The biggest score is a trap."
    : "One play is clearly best.";
  if (currentSpread < 0) {
    return `You trail by ${Math.abs(currentSpread)}. The bag is empty and they have ${tiles} left. Four plays are on the table — only one still wins. ${hook}`;
  }
  if (currentSpread > 0) {
    return `You lead by ${currentSpread}. The bag is empty and they have ${tiles} left. Four plays are on the table — only one keeps you ahead. ${hook}`;
  }
  return `The game is level. The bag is empty and they have ${tiles} left. Four plays are on the table — only one still wins. ${hook}`;
}

/* ------------------------------------------------------------------ */
/* Public forge                                                        */
/* ------------------------------------------------------------------ */

export function forgeTrainingPuzzle(params: {
  kwg: KwgLexicon;
  evaluator: Evaluator;
  seed: number;
  mode?: TrainingMode;
  minStars?: number;
  requireTrap?: boolean;
}): ForgedTrainingPuzzle | null {
  const { kwg, evaluator, seed, mode = "read", minStars, requireTrap = false } = params;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const attemptSeed = (seed + attempt * 1000003) >>> 0;
    const rng = createRng(attemptSeed);
    const position = buildEndgamePosition(rng, kwg, evaluator);
    if (!position) {
      dbg(`attempt ${attempt}: no position`);
      continue;
    }

    const perspectives = choosePerspectives(
      kwg,
      position.board,
      position.rack,
      position.opponentRack,
    );
    if (perspectives.length === 0) {
      dbg(`attempt ${attempt}: no perspective`);
      continue;
    }

    // First pass demands the full "biggest score loses" story. If the engine
    // cannot find one, a later pass relaxes that demand but keeps the puzzle fair.
    const strict = requireTrap || attempt < MAX_ATTEMPTS - 3;
    let candidates: CandidateSet | null = null;
    let perspective: ForgePerspective | null = null;
    for (const option of perspectives) {
      const set = buildCandidateSet({
        kwg,
        evaluator,
        board: position.board,
        rack: option.rack,
        opponentRack: option.opponentRack,
        rng,
        strict,
        solved: option.solved,
      });
      if (set) {
        candidates = set;
        perspective = option;
        break;
      }
    }
    if (!candidates || !perspective) {
      dbg(`attempt ${attempt}: no candidate set`);
      continue;
    }

    const difficulty = difficultyFor(
      candidates.options,
      candidates.answerKey,
      perspective.opponentRack.length,
    );
    if (minStars && difficulty.stars < minStars) continue;

    const yourScore = 250 + Math.floor(rng() * 150);
    const theirScore = yourScore - candidates.currentSpread;
    const greedyOption = candidates.options.find(
      (option) => option.key === candidates.greedyKey,
    );
    const isTrap =
      candidates.greedyKey !== candidates.answerKey &&
      !!greedyOption &&
      greedyOption.finalSpread < 0;
    if (requireTrap && !isTrap) {
      dbg(`attempt ${attempt}: not a trap`);
      continue;
    }

    const puzzleNumber = 1000 + (seed % 9000);

    return {
      seed,
      puzzleNumber,
      mode,
      board: position.board,
      rack: perspective.rack,
      opponentRack: perspective.opponentRack,
      yourScore,
      theirScore,
      currentSpread: candidates.currentSpread,
      options: candidates.options,
      answerKey: candidates.answerKey,
      greedyKey: candidates.greedyKey,
      difficulty,
      brief: trailingCopy(
        candidates.currentSpread,
        perspective.opponentRack.length,
        isTrap,
      ),
      isTrap,
    };
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Payload + grading helpers                                           */
/* ------------------------------------------------------------------ */

function boardToPayload(board: Board): TrainingBoardMap {
  const map: TrainingBoardMap = {};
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

function optionToPayload(option: ForgedTrainingOption): TrainingOptionPayload {
  return {
    key: option.key,
    coord: option.move.coord,
    word: option.move.hookedWord,
    score: option.move.score,
    isBingo: option.move.tilesPlaced.length === 7,
    tilesPlaced: option.move.tilesPlaced.map((tp) => ({ ...tp })),
  };
}

function optionToResult(option: ForgedTrainingOption): TrainingOptionResult {
  return {
    ...optionToPayload(option),
    finalSpread: option.finalSpread,
    outcome: option.outcome,
    line: option.line,
    leave: option.leave,
  };
}

export function trainingPuzzlePayload(
  puzzle: ForgedTrainingPuzzle,
  meta: { id: string; dateKey?: string; isDaily: boolean; puzzleNumber?: number },
): TrainingPuzzlePayload {
  return {
    id: meta.id,
    puzzleNumber: meta.puzzleNumber ?? puzzle.puzzleNumber,
    ...(meta.dateKey ? { dateKey: meta.dateKey } : {}),
    mode: puzzle.mode,
    dictionary: "CSW24",
    board: boardToPayload(puzzle.board),
    rack: puzzle.rack.map((letter, index) => ({
      id: `${meta.id}-${index}`,
      letter,
      points: LETTER_SCORES[letter.toUpperCase()] ?? 0,
    })),
    opponentTileCount: puzzle.opponentRack.length,
    yourScore: puzzle.yourScore,
    theirScore: puzzle.theirScore,
    bagCount: 0,
    brief: puzzle.brief,
    options: puzzle.options.map(optionToPayload),
    difficulty: puzzle.difficulty,
    isDaily: meta.isDaily,
    isTrap: puzzle.isTrap,
  };
}

function displayWord(option: ForgedTrainingOption): string {
  return option.move.hookedWord.replace(/[()]/g, "");
}

function stepLabel(step: TrainingLineStep): string {
  return `${step.coord} ${step.word} +${step.score}`;
}

function normalizeRackGuess(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string") continue;
    const letter = value.trim().toUpperCase().slice(0, 1);
    if (letter === "?" || (letter >= "A" && letter <= "Z")) out.push(letter);
  }
  return out.slice(0, 7);
}

function gradeRackRead(
  opponentRack: string[],
  rawGuess: unknown,
): TrainingRackRead | undefined {
  const guess = normalizeRackGuess(rawGuess);
  if (guess.length !== opponentRack.length) return undefined;

  const remaining = [...opponentRack];
  const extra: string[] = [];
  let correct = 0;
  for (const letter of guess) {
    const index = remaining.indexOf(letter);
    if (index >= 0) {
      correct += 1;
      remaining.splice(index, 1);
    } else {
      extra.push(letter);
    }
  }

  return {
    guess,
    correct,
    total: opponentRack.length,
    exact: correct === opponentRack.length && extra.length === 0 && remaining.length === 0,
    missing: remaining,
    extra,
  };
}

export function gradeTrainingAnswer(
  puzzle: ForgedTrainingPuzzle,
  chosenKey: string,
  rackGuess?: unknown,
): TrainingResultPayload | null {
  const chosen = puzzle.options.find((option) => option.key === chosenKey);
  if (!chosen) return null;
  const answer = puzzle.options.find((option) => option.key === puzzle.answerKey)!;
  const greedy = puzzle.options.find((option) => option.key === puzzle.greedyKey);
  const correct = chosen.key === answer.key;

  const explanation: string[] = [];
  if (correct) {
    explanation.push(
      `You found it. ${displayWord(answer)} wins the game by ${answer.finalSpread}.`,
    );
  } else {
    explanation.push(
      `Not this time. ${displayWord(chosen)} ${chosen.outcome === "loss" ? `loses by ${Math.abs(chosen.finalSpread)}` : `only draws`}. ${displayWord(answer)} was the winning play.`,
    );
  }

  explanation.push(
    `They were holding ${puzzle.opponentRack.join(" ") || "nothing"}. That is why the board had to be read, not just searched.`,
  );

  if (greedy && greedy.key !== answer.key) {
    const greedyLine = greedy.line[1];
    const reply = greedyLine ? ` Their best reply was ${stepLabel(greedyLine)}.` : "";
    explanation.push(
      `The biggest score, ${displayWord(greedy)} (+${greedy.move.score}), ${greedy.finalSpread < 0 ? `loses by ${Math.abs(greedy.finalSpread)}` : `wins by ${greedy.finalSpread}`}.${reply}`,
    );
  }

  const kept = answer.leave
    ? `Your winning play kept ${answer.leave} — the tiles that mattered.`
    : "Your winning play used every tile at the right moment.";
  explanation.push(kept);

  const rackRead = gradeRackRead(puzzle.opponentRack, rackGuess);

  return {
    id: "",
    correct,
    chosenKey,
    chosen: optionToResult(chosen),
    answer: optionToResult(answer),
    options: puzzle.options.map(optionToResult),
    opponentRack: [...puzzle.opponentRack],
    perfectLine: answer.line,
    currentSpread: puzzle.currentSpread,
    finalSpread: answer.finalSpread,
    explanation,
    difficulty: puzzle.difficulty,
    ...(rackRead ? { rackRead } : {}),
  };
}
