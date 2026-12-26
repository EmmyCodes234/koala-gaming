import {
  AckeeCandidateMove,
  BINGO_BONUS,
  LETTER_SCORES,
  MULTIPLIER_GRID,
  SQ_2L,
  SQ_2W,
  SQ_3L,
  SQ_3W,
  SQ_START,
  TILE_BAG_DISTRIBUTION,
  TilePlacement,
} from "./constants";
import type { Board } from "./board";
import type { KwgLexicon } from "./kwg";
import { buildHookedWord, KwgMoveGenerator } from "./movegen";
import {
  AsymmetricDeadZoneEvaluator,
  Evaluator,
  FloaterDangerEvaluator,
} from "./eval";

export type BotDecision =
  | { kind: "play"; move: AckeeCandidateMove }
  | { kind: "swap"; tiles: string[] }
  | { kind: "pass" };

function rackSum(rack: string[]): number {
  let sum = 0;
  for (const ch of rack) {
    const u = ch.toUpperCase();
    sum += u === "?" ? 0 : (LETTER_SCORES[u] ?? 0);
  }
  return sum;
}

function sampleRack(pool: string[], count = 7): string[] {
  const copy = [...pool];
  const out: string[] = [];
  const take = Math.min(count, copy.length);
  for (let i = 0; i < take; i++) {
    const idx = Math.floor(Math.random() * copy.length);
    out.push(copy[idx]);
    copy.splice(idx, 1);
  }
  return out;
}

function applyTiles(board: Board, placed: TilePlacement[]): Board {
  const next = board.clone();
  for (const tp of placed) {
    next.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
  }
  return next;
}

/** Evaluates whether a smart bot should exchange clogged tiles instead of a weak play. */
function evaluateExchange(
  rack: string[],
  bestMove: AckeeCandidateMove | undefined,
  bestEquity: number,
  bagCount: number,
): string[] | null {
  if (bagCount < 7) return null;
  if (!bestMove) return [...rack];

  if (bestMove.score <= 11 || bestEquity <= 7.5) {
    const vowels = new Set(["A", "E", "I", "O", "U"]);
    const vList: string[] = [];
    const cList: string[] = [];
    const counts: Record<string, number> = {};

    for (const ch of rack) {
      const u = ch.toUpperCase();
      if (u === "?") continue;
      counts[u] = (counts[u] ?? 0) + 1;
      if (vowels.has(u)) vList.push(u);
      else cList.push(u);
    }

    if (vList.length >= 5) {
      const seen: Record<string, number> = {};
      const toEx: string[] = [];
      for (const v of vList) {
        seen[v] = (seen[v] ?? 0) + 1;
        if (seen[v] > 1 || toEx.length < 3) toEx.push(v);
      }
      if (toEx.length >= 3) return toEx.slice(0, 4);
    }

    if (vList.length === 0 && cList.length >= 6) {
      const keep = new Set(["S", "R", "T", "D", "L", "N"]);
      const toEx: string[] = [];
      for (const c of cList) {
        if (!keep.has(c) || toEx.length < 3) toEx.push(c);
      }
      if (toEx.length >= 3) return toEx.slice(0, 4);
    }

    const clunky = ["Q", "V", "W", "J"].filter((ch) => (counts[ch] ?? 0) >= 2);
    if (clunky.length > 0) return clunky;
  }

  return null;
}

export interface EndgameSolution {
  bestMove: AckeeCandidateMove;
  evalSpread: number;
  pvLine: string[];
}

/** Bounded Negamax Alpha-Beta solver when bag === 0 (< 80ms–600ms budget), with PV extraction. */
export function solveEndgameWithPv(
  kwg: KwgLexicon,
  board: Board,
  myRack: string[],
  oppRack: string[],
  maxDepth = 4,
  deadlineMs = 80,
  rootWidth = 18,
): EndgameSolution | null {
  const startMs = performance.now();
  const tt = new Map<
    string,
    { value: number; flag: "exact" | "lower" | "upper"; bestMove?: AckeeCandidateMove }
  >();
  const DEADLINE_ABORT = Symbol("DEADLINE_ABORT");

  function boardSignature(b: Board): string {
    let sig = "";
    for (let i = 0; i < 225; i++) {
      const cell = b.grid[i];
      if (cell) sig += `${i}:${cell.letter}`;
    }
    return sig;
  }

  function orderedMoves(b: Board, r: string[], width = 18): AckeeCandidateMove[] {
    const moves = new KwgMoveGenerator(b, kwg).generateAllMoves(r);
    moves.sort((a, bMove) => {
      const aOut = a.tilesPlaced.length === r.length ? 1 : 0;
      const bOut = bMove.tilesPlaced.length === r.length ? 1 : 0;
      if (aOut !== bOut) return bOut - aOut;
      return bMove.score - a.score;
    });
    const outPlays = moves.filter((m) => m.tilesPlaced.length === r.length);
    const others = moves.filter((m) => m.tilesPlaced.length < r.length).slice(0, width);
    return [...outPlays, ...others];
  }

  function remainingRack(r: string[], placed: TilePlacement[]): string[] {
    const rem = [...r];
    for (const p of placed) {
      const t = p.isBlank ? "?" : p.letter;
      const idx = rem.indexOf(t);
      if (idx !== -1) rem.splice(idx, 1);
    }
    return rem;
  }

  function stateKey(
    b: Board,
    activeRack: string[],
    waitingRack: string[],
    depth: number,
    prevPassed: boolean,
  ): string {
    return `${boardSignature(b)}|${[...activeRack].sort().join("")}|${[...waitingRack].sort().join("")}|${depth}|${prevPassed ? 1 : 0}`;
  }

  function negamax(
    b: Board,
    activeRack: string[],
    waitingRack: string[],
    depth: number,
    alpha: number,
    beta: number,
    prevPassed: boolean,
  ): number {
    if (activeRack.length === 0) return rackSum(waitingRack) * 2;
    if (performance.now() - startMs > deadlineMs) {
      throw DEADLINE_ABORT;
    }
    if (depth <= 0) return rackSum(waitingRack) - rackSum(activeRack);

    const origAlpha = alpha;
    const key = stateKey(b, activeRack, waitingRack, depth, prevPassed);
    const cached = tt.get(key);
    if (cached !== undefined) {
      if (cached.flag === "exact") return cached.value;
      if (cached.flag === "lower") alpha = Math.max(alpha, cached.value);
      else if (cached.flag === "upper") beta = Math.min(beta, cached.value);
      if (alpha >= beta) return cached.value;
    }

    const moves = orderedMoves(b, activeRack);
    if (moves.length === 0) {
      if (prevPassed) return rackSum(waitingRack) - rackSum(activeRack);
      return -negamax(b, waitingRack, activeRack, depth - 1, -beta, -alpha, true);
    }

    let maxEval = -Infinity;
    let chosen: AckeeCandidateMove | undefined;
    for (const m of moves) {
      const nextB = applyTiles(b, m.tilesPlaced);
      const rem = remainingRack(activeRack, m.tilesPlaced);
      const score =
        rem.length === 0
          ? m.score + rackSum(waitingRack) * 2
          : m.score - negamax(nextB, waitingRack, rem, depth - 1, -beta, -alpha, false);

      if (score > maxEval) {
        maxEval = score;
        chosen = m;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }

    const flag: "exact" | "lower" | "upper" =
      maxEval <= origAlpha ? "upper" : maxEval >= beta ? "lower" : "exact";
    tt.set(key, { value: maxEval, flag, bestMove: chosen });
    return maxEval;
  }

  const rootMoves = orderedMoves(board, myRack, rootWidth);
  if (rootMoves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMove = rootMoves[0];
  let alpha = -Infinity;

  for (const m of rootMoves) {
    if (performance.now() - startMs > deadlineMs) break;
    const nextB = applyTiles(board, m.tilesPlaced);
    const rem = remainingRack(myRack, m.tilesPlaced);
    try {
      const val =
        rem.length === 0
          ? m.score + rackSum(oppRack) * 2
          : m.score - negamax(nextB, oppRack, rem, maxDepth - 1, -Infinity, -alpha, false);

      if (val > bestScore) {
        bestScore = val;
        bestMove = m;
      }
      if (bestScore > alpha) alpha = bestScore;
    } catch (err) {
      if (err === DEADLINE_ABORT) break;
      throw err;
    }
  }

  // Reconstruct principal variation cleanly from cached TT transitions.
  const pvLine: string[] = [`${bestMove.coord} ${bestMove.word} +${bestMove.score}`];
  let curB = applyTiles(board, bestMove.tilesPlaced);
  let curActive = oppRack;
  let curWaiting = remainingRack(myRack, bestMove.tilesPlaced);
  let remDepth = maxDepth - 1;
  while (remDepth > 0 && curActive.length > 0 && curWaiting.length > 0) {
    const key = stateKey(curB, curActive, curWaiting, remDepth, false);
    const entry = tt.get(key);
    if (!entry?.bestMove) break;
    const mv = entry.bestMove;
    pvLine.push(`${mv.coord} ${mv.word} +${mv.score}`);
    curB = applyTiles(curB, mv.tilesPlaced);
    const nextRem = remainingRack(curActive, mv.tilesPlaced);
    curActive = curWaiting;
    curWaiting = nextRem;
    remDepth -= 1;
  }

  return {
    bestMove,
    evalSpread: Number.isFinite(bestScore) ? Math.round(bestScore) : bestMove.score,
    pvLine,
  };
}

/**
 * Computes realistic human-like think time (ms) calibrated to bot tier & board complexity.
 * Clamped safely so bots never waste or exceed remaining clock.
 */
export function estimateBotThinkMs(params: {
  botId: string;
  mode: "bot" | "friend" | "seek" | "arena";
  bagCount: number;
  moveCount: number;
  clockSec: number;
}): number {
  const { botId, mode, bagCount, moveCount, clockSec } = params;
  const jitter = Math.random();

  let minMs = 1500;
  let maxMs = 2800;

  if (mode === "arena") {
    if (botId === "santa") {
      minMs = 5600;
      maxMs = bagCount <= 14 || moveCount >= 14 ? 9000 : 8000;
    } else {
      minMs = 4500;
      maxMs = 7500;
    }
  } else if (botId === "pebble") {
    minMs = 1400;
    maxMs = 2600;
  } else if (botId === "baloney") {
    minMs = 1800;
    maxMs = 3200;
  } else if (botId === "dozey") {
    minMs = 1600;
    maxMs = 3000;
  } else if (botId === "bramble") {
    minMs = 2400;
    maxMs = 4500;
  } else if (botId === "gumleaf") {
    minMs = 3600;
    maxMs = 6200;
  } else if (botId === "santa") {
    minMs = 6200;
    maxMs = bagCount <= 14 || moveCount >= 14 ? 10_000 : 8600;
  } else if (botId === "mumin") {
    minMs = 5400;
    maxMs = bagCount <= 14 || moveCount >= 14 ? 9200 : 7800;
  } else if (botId === "dropbear") {
    minMs = 5000;
    maxMs = bagCount <= 14 || moveCount >= 14 ? 9000 : 7600;
  }

  const raw = Math.round(minMs + jitter * (maxMs - minMs));
  const maxSafe = Math.max(1200, (clockSec - 5) * 1000);
  return Math.min(raw, maxSafe);
}

interface BotScoredMove extends AckeeCandidateMove {
  leave: string;
  leaveEquity: number;
  totalEquity: number;
  isBingo: boolean;
}

function scoreBotMoves(
  moves: AckeeCandidateMove[],
  rack: string[],
  evaluator: Evaluator,
): BotScoredMove[] {
  const scored = moves.map((move) => {
    const leave = evaluator.getRemainingLeave(rack, move.tilesPlaced);
    const leaveEquity = evaluator.calculateLeaveEquity(leave);
    return {
      ...move,
      leave: leave.join(""),
      leaveEquity,
      totalEquity: Number((move.score + leaveEquity).toFixed(2)),
      isBingo: move.tilesPlaced.length === 7,
    };
  });
  scored.sort((a, b) => b.totalEquity - a.totalEquity || b.score - a.score);
  return scored;
}

function bestOpponentResponse(
  board: Board,
  oppRack: string[],
  kwg: KwgLexicon,
  evaluator: Evaluator,
): { move: AckeeCandidateMove | null; value: number; bingo: boolean } {
  if (oppRack.length === 0) return { move: null, value: 0, bingo: false };
  const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(oppRack);
  if (moves.length === 0) return { move: null, value: 0, bingo: false };
  moves.sort((a, b) => b.score - a.score);

  let best: AckeeCandidateMove | null = null;
  let bestValue = -Infinity;
  let bingo = false;
  for (const move of moves) {
    if (move.tilesPlaced.length === 7) bingo = true;
  }
  for (const move of moves.slice(0, 60)) {
    const leave = evaluator.getRemainingLeave(oppRack, move.tilesPlaced);
    const value = move.score + evaluator.calculateLeaveEquity(leave) * 0.55;
    if (value > bestValue) {
      bestValue = value;
      best = move;
    }
  }
  return { move: best, value: best ? bestValue : 0, bingo };
}

const THREAT_TILE_WEIGHTS: Record<string, number> = {
  "?": 130,
  S: 100,
  E: 72,
  R: 64,
  T: 58,
  A: 52,
  I: 46,
  O: 40,
  N: 36,
  L: 32,
  D: 28,
  C: 26,
  H: 24,
  M: 22,
  P: 20,
  U: 18,
  G: 16,
  B: 14,
  F: 12,
  W: 12,
  Y: 10,
  V: 8,
  K: 8,
  J: 6,
  X: 6,
  Z: 6,
  Q: 4,
};

function weightedThreatSample(pool: string[], size = 7): string[] {
  const copy = [...pool];
  const out: string[] = [];
  while (out.length < size && copy.length > 0) {
    let total = 0;
    for (const ch of copy) total += THREAT_TILE_WEIGHTS[ch] ?? 10;
    let roll = Math.random() * total;
    let index = 0;
    for (; index < copy.length; index++) {
      roll -= THREAT_TILE_WEIGHTS[copy[index]] ?? 10;
      if (roll <= 0) break;
    }
    index = Math.min(index, copy.length - 1);
    out.push(copy[index]);
    copy.splice(index, 1);
  }
  return out;
}

function buildOpponentSamples(
  bag: string[],
  oppRack: string[],
  count: number,
  useActualRack: boolean,
): string[][] {
  const unseen = [...bag, ...oppRack];
  const samples: string[][] = [];
  const seen = new Set<string>();
  const add = (rack: string[]) => {
    if (rack.length === 0) return;
    const key = [...rack].sort().join("");
    if (seen.has(key)) return;
    seen.add(key);
    samples.push(rack);
  };

  if (useActualRack && oppRack.length > 0) add([...oppRack]);
  if (unseen.length > 0) {
    add(weightedThreatSample(unseen, Math.min(7, unseen.length)));
    add(weightedThreatSample(unseen, Math.min(7, unseen.length)));
  }
  // Bounded: duplicate-heavy unseen pools (common in endgames) may have
  // fewer distinct sample racks than requested, and `add` dedupes — an
  // unbounded loop here pinned the event loop forever on such positions.
  let attempts = 0;
  while (samples.length < count && unseen.length > 0 && attempts < count * 8) {
    attempts += 1;
    add(sampleRack(unseen, Math.min(7, unseen.length)));
  }
  return samples.slice(0, count);
}

function drawSamples(pool: string[], count: number, samples: number): string[][] {
  if (count <= 0 || pool.length === 0 || samples <= 0) return [[]];
  const out: string[][] = [];
  for (let i = 0; i < samples; i++) {
    const copy = [...pool];
    const draw: string[] = [];
    for (let j = 0; j < count && copy.length > 0; j++) {
      const index = Math.floor(Math.random() * copy.length);
      draw.push(copy[index]);
      copy.splice(index, 1);
    }
    out.push(draw);
  }
  return out;
}

/**
 * Tiles the bot cannot see, computed legally: the full distribution minus
 * tiles on the board (blanks count as blanks, whatever letter they show)
 * minus the bot's own rack. Never touches the opponent's actual rack.
 */
function legalUnseenPool(board: Board, botRack: string[]): string[] {
  const counts = new Map<string, number>();
  for (const [letter, n] of Object.entries(TILE_BAG_DISTRIBUTION)) counts.set(letter, n);
  const take = (key: string) => counts.set(key, (counts.get(key) ?? 0) - 1);
  for (const cell of board.grid) {
    if (!cell) continue;
    take(cell.isBlank ? "?" : cell.letter.toUpperCase());
  }
  for (const t of botRack) take(t === "?" ? "?" : t.toUpperCase());
  const pool: string[] = [];
  for (const [letter, n] of counts) {
    for (let i = 0; i < n; i++) pool.push(letter);
  }
  return pool;
}

function bestFollowupValue(
  board: Board,
  rack: string[],
  kwg: KwgLexicon,
  evaluator: Evaluator,
): number {
  if (rack.length === 0) return 0;
  const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(rack);
  if (moves.length === 0) return 0;
  moves.sort((a, b) => b.score - a.score);
  let best = -Infinity;
  for (const move of moves.slice(0, 40)) {
    const leave = evaluator.getRemainingLeave(rack, move.tilesPlaced);
    const value = move.score + evaluator.calculateLeaveEquity(leave);
    if (value > best) best = value;
  }
  return best === -Infinity ? 0 : best;
}

function evaluateCandidateDeep(params: {
  boardBefore: Board;
  boardAfter: Board;
  candidate: BotScoredMove;
  botRack: string[];
  oppSamples: string[][];
  bag: string[];
  kwg: KwgLexicon;
  evaluator: Evaluator;
  scoreSpread: number;
  baselineOpp: number;
  followUp: boolean;
  deadline: number;
  fdi: FloaterDangerEvaluator;
  deadZone: AsymmetricDeadZoneEvaluator;
  /** Arena demon: the real bag order for follow-up draws. */
  perfectBag?: string[];
}): number {
  const {
    boardBefore,
    boardAfter,
    candidate,
    botRack,
    oppSamples,
    bag,
    kwg,
    evaluator,
    scoreSpread,
    baselineOpp,
    followUp,
    deadline,
    fdi,
    deadZone,
    perfectBag,
  } = params;

  const ourLeave = evaluator.getRemainingLeave(botRack, candidate.tilesPlaced);
  const oppValues: number[] = [];
  let oppBingo = false;
  let followSum = 0;
  let followCount = 0;
  const staysAhead = scoreSpread > 30;
  const isBehind = scoreSpread < -30;

  const drawCount = Math.min(Math.max(0, 7 - ourLeave.length), bag.length);
  const draws = followUp
    ? perfectBag && perfectBag.length > 0
      ? null
      : drawSamples(bag, drawCount, 2)
    : [[]];

  for (const sample of oppSamples) {
    if (performance.now() > deadline) break;
    const opp = bestOpponentResponse(boardAfter, sample, kwg, evaluator);
    oppValues.push(opp.value);
    if (opp.bingo) oppBingo = true;
    if (followUp && opp.move) {
      const b2 = applyTiles(boardAfter, opp.move.tilesPlaced);
      // The bot draws to seven immediately after its own play, before the
      // opponent moves. The real bag gives that next rack exactly.
      const followDraws =
        perfectBag && perfectBag.length > 0
          ? [perfectBag.slice(0, drawCount)]
          : (draws ?? [[]]);
      for (const draw of followDraws) {
        if (performance.now() > deadline) break;
        const nextRack = [...ourLeave, ...draw];
        followSum += bestFollowupValue(b2, nextRack, kwg, evaluator);
        followCount += 1;
      }
    }
  }

  const oppWorst = oppValues.length > 0 ? Math.max(...oppValues) : 0;
  const oppAverage =
    oppValues.length > 0
      ? oppValues.reduce((sum, value) => sum + value, 0) / oppValues.length
      : 0;
  const oppScore = 0.65 * oppWorst + 0.35 * oppAverage;
  const followAverage = followCount
    ? followSum / followCount
    : evaluator.calculateLeaveEquity(ourLeave) * 1.1;

  const danger = fdi.evaluateDanger(
    boardAfter,
    candidate.tilesPlaced,
    candidate.score,
    scoreSpread,
  );
  const deadZoneBonus = deadZone.evaluateAsymmetricEquity(
    boardBefore,
    boardAfter,
    scoreSpread,
    bag.length + (oppSamples[0]?.length ?? 0),
  );
  const bingoBonus = candidate.isBingo ? (isBehind ? 16 : 7) : 0;
  const blockWeight = staysAhead ? 0.72 : 0.5;
  const blockBonus = Math.max(0, baselineOpp - oppScore) * blockWeight;
  const oppWeight = staysAhead ? 0.8 : isBehind ? 0.45 : 0.62;
  const bagDepletion =
    bag.length > 0 && bag.length <= 6 && candidate.tilesPlaced.length > bag.length
      ? 6
      : 0;

  let value =
    candidate.totalEquity +
    followAverage * 0.55 +
    bingoBonus +
    blockBonus +
    bagDepletion +
    deadZoneBonus -
    oppScore * oppWeight -
    Math.min(danger * (staysAhead ? 0.38 : 0.22), 8);

  if (oppBingo && !candidate.isBingo) value -= 38;
  if (oppBingo && candidate.isBingo) value -= 8;
  return value;
}

function chooseDozeyMove(scored: BotScoredMove[]): BotDecision {
  const pool = scored.filter((move) => move.word.length >= 3).slice(0, 12);
  if (pool.length === 0) return { kind: "play", move: scored[0] };

  const bingo = pool.find((move) => move.isBingo);
  if (bingo && Math.random() < 0.65) return { kind: "play", move: bingo };

  const weights = [0.42, 0.23, 0.14, 0.09, 0.06, 0.03, 0.02, 0.01];
  const roll = Math.random();
  let cumulative = 0;
  let picked = pool[0];
  for (let i = 0; i < pool.length; i++) {
    cumulative += weights[i] ?? 0;
    if (roll <= cumulative) {
      picked = pool[i];
      break;
    }
  }

  const badLeave = (move: BotScoredMove) =>
    (move.leave.includes("Q") && !move.leave.includes("U")) ||
    (move.leave.length >= 4 && !/[AEIOU]/.test(move.leave)) ||
    (move.leave.length >= 4 && !/[BCDFGHJKLMNPQRSTVWXYZ?]/.test(move.leave));
  const safe = pool.slice(0, 5).find((move) => !badLeave(move));
  return { kind: "play", move: safe ?? picked };
}

/**
 * Pebble: the beginner's first opponent. Plays honest, legal words drawn
 * from the top of the scored list with a flatter (more forgiving) random
 * pick than Dozey, usually waves at an available bingo instead of taking
 * it, and occasionally asks for fresh tiles on a hopeless rack. No lane
 * blocking, no endgame solving — beatable, but never silly.
 */
function choosePebbleMove(
  scored: BotScoredMove[],
  bag: string[],
  botRack: string[],
): BotDecision {
  const best = scored[0];
  if (bag.length >= 7 && best.score < 16 && Math.random() < 0.35) {
    const consonants = botRack.filter((t) => !/[AEIOU?]/.test(t));
    const pool = consonants.length >= 2 ? consonants : [...botRack];
    const tiles = pool.slice(0, Math.min(3, pool.length));
    if (tiles.length > 0) return { kind: "swap", tiles };
  }

  // Pick by raw score only (a beginner chases points, not leave equity),
  // from a deep pool with geometric weights, plus an occasional whim pick.
  // Measured predecessors: v1 (top-10 equity pool) averaged 8.5 regret and
  // took 81% of bingos; v2 (top-18 score pool) 12.1 regret, 69% bingos —
  // multiple bingo placements crowd the top of the score pool, so bingos
  // are now explicitly waved at below. Target ~20+ regret, ~25% bingo take.
  const byScore = [...scored]
    .sort((a, b) => b.score - a.score)
    .filter((move) => move.word.length >= 2);
  const pool = byScore.slice(0, 30);
  if (pool.length === 0) return { kind: "play", move: scored[0] };

  let picked: BotScoredMove;
  if (Math.random() < 0.12) {
    const eligible = byScore.filter(
      (move) => move.score >= Math.max(8, byScore[0].score * 0.55),
    );
    picked = eligible[Math.floor(Math.random() * eligible.length)] ?? pool[0];
  } else {
    const raw = pool.map((_, i) => Math.pow(0.9, i));
    const total = raw.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    picked = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i++) {
      roll -= raw[i];
      if (roll <= 0) {
        picked = pool[i];
        break;
      }
    }
  }

  if (picked.isBingo && Math.random() < 0.65) {
    const alt = pool.find((move) => !move.isBingo);
    if (alt) picked = alt;
  }

  const disastrous = (move: BotScoredMove) =>
    (move.leave.includes("Q") && !move.leave.includes("U")) ||
    (move.leave.length >= 5 && !/[AEIOU]/.test(move.leave));
  if (disastrous(picked) && Math.random() < 0.15) {
    const safe = pool.slice(0, 3).find((move) => !disastrous(move));
    if (safe) picked = safe;
  }
  return { kind: "play", move: picked };
}

/** Baloney's honest play: Dozey-family judgment, slightly flatter picks, bingos usually taken. */
function chooseBaloneyLegalMove(scored: BotScoredMove[]): BotScoredMove {
  const pool = scored.filter((move) => move.word.length >= 3).slice(0, 10);
  if (pool.length === 0) return scored[0];

  const bingo = pool.find((move) => move.isBingo);
  if (bingo && Math.random() < 0.7) return bingo;

  const weights = [0.36, 0.22, 0.14, 0.1, 0.07, 0.05, 0.03, 0.02, 0.01];
  const roll = Math.random();
  let cumulative = 0;
  let picked = pool[0];
  for (let i = 0; i < pool.length; i++) {
    cumulative += weights[i] ?? 0;
    if (roll <= cumulative) {
      picked = pool[i];
      break;
    }
  }

  const badLeave = (move: BotScoredMove) =>
    (move.leave.includes("Q") && !move.leave.includes("U")) ||
    (move.leave.length >= 4 && !/[AEIOU]/.test(move.leave)) ||
    (move.leave.length >= 4 && !/[BCDFGHJKLMNPQRSTVWXYZ?]/.test(move.leave));
  const safe = pool.slice(0, 5).find((move) => !badLeave(move));
  return safe ?? picked;
}

function scorePlacement(
  board: Board,
  tilesPlaced: TilePlacement[],
  isHorizontal: boolean,
): { score: number; mainWord: string; mainLength: number; crossWords: string[] } {
  const after = applyTiles(board, tilesPlaced);
  const placedIdx = new Set(tilesPlaced.map((t) => t.r * 15 + t.c));
  const collectRun = (r: number, c: number, horiz: boolean) => {
    let sr = r;
    let sc = c;
    while (true) {
      const pr = horiz ? sr : sr - 1;
      const pc = horiz ? sc - 1 : sc;
      if (pr < 0 || pc < 0 || pr > 14 || pc > 14 || !after.grid[pr * 15 + pc]) break;
      sr = pr;
      sc = pc;
    }
    const cells: Array<{ r: number; c: number }> = [];
    let cr = sr;
    let cc = sc;
    while (cr >= 0 && cr < 15 && cc >= 0 && cc < 15 && after.grid[cr * 15 + cc]) {
      cells.push({ r: cr, c: cc });
      if (horiz) cc++;
      else cr++;
    }
    return cells;
  };
  const wordOf = (cells: Array<{ r: number; c: number }>) =>
    cells.map(({ r, c }) => after.grid[r * 15 + c]!.letter.toUpperCase()).join("");
  const scoreRun = (cells: Array<{ r: number; c: number }>) => {
    let sum = 0;
    let mult = 1;
    for (const { r, c } of cells) {
      const idx = r * 15 + c;
      let v = after.grid[idx]!.score;
      if (placedIdx.has(idx)) {
        const q = MULTIPLIER_GRID[idx];
        if (q === SQ_2L) v *= 2;
        else if (q === SQ_3L) v *= 3;
        else if (q === SQ_2W || q === SQ_START) mult *= 2;
        else if (q === SQ_3W) mult *= 3;
      }
      sum += v;
    }
    return sum * mult;
  };
  const first = tilesPlaced[0];
  const mainCells = collectRun(first.r, first.c, isHorizontal);
  const crossWords: string[] = [];
  let crossScore = 0;
  for (const t of tilesPlaced) {
    const cells = collectRun(t.r, t.c, !isHorizontal);
    if (cells.length >= 2) {
      crossWords.push(wordOf(cells));
      crossScore += scoreRun(cells);
    }
  }
  let score = scoreRun(mainCells) + crossScore;
  if (tilesPlaced.length === 7) score += BINGO_BONUS;
  return { score, mainWord: wordOf(mainCells), mainLength: mainCells.length, crossWords };
}

const PHONY_COMMON_BIGRAMS = new Set([
  "TH", "ER", "IN", "ED", "AN", "RE", "ON", "AT", "EN", "ND", "TI", "ES", "OR",
  "TE", "OF", "IS", "IT", "AL", "AR", "ST", "TO", "NT", "NG", "SE", "HA", "AS",
  "OU", "EA", "CO", "DE", "LE", "LI", "LO", "RA", "RI", "RO", "RU", "SA", "TA",
]);

/**
 * Build a believable phony by mutating one tile of a strong legal move:
 * the main word must NOT be in the dictionary, every cross-word must be,
 * and the fake must still score like a tempting play. Candidates are
 * ranked by believability (common bigrams, word-like endings, vowel
 * balance) so the bluff reads like a word a strong player would swear by.
 */
function tryBuildPhony(
  board: Board,
  baseMove: AckeeCandidateMove,
  botRack: string[],
  kwg: KwgLexicon,
): AckeeCandidateMove | null {
  const usedCounts = new Map<string, number>();
  for (const tp of baseMove.tilesPlaced) {
    const t = tp.isBlank ? "?" : tp.letter.toUpperCase();
    usedCounts.set(t, (usedCounts.get(t) ?? 0) + 1);
  }
  const spare = new Map<string, number>();
  for (const ch of botRack) {
    const t = ch.toUpperCase();
    spare.set(t, (spare.get(t) ?? 0) + 1);
  }
  for (const [t, c] of usedCounts) {
    const left = (spare.get(t) ?? 0) - c;
    if (left > 0) spare.set(t, left);
    else spare.delete(t);
  }
  const spareLetters = [...spare.keys()];

  let best: { move: AckeeCandidateMove; believability: number; score: number } | null = null;
  const consider = (tiles: TilePlacement[]) => {
    const { score, mainWord, mainLength, crossWords } = scorePlacement(
      board,
      tiles,
      baseMove.isHorizontal,
    );
    if (mainLength < 4) return;
    if (kwg.contains(mainWord)) return;
    if (!crossWords.every((w) => kwg.contains(w))) return;
    if (score < 24 || score < baseMove.score - 10) return;
    if (!/[AEIOU]/.test(mainWord)) return;
    if (/(.)\1\1/.test(mainWord)) return;
    let believability = score;
    for (let i = 0; i < mainWord.length - 1; i++) {
      if (PHONY_COMMON_BIGRAMS.has(mainWord.slice(i, i + 2))) believability += 3;
    }
    if (/(ED|ING|ER|EST|ES|S)$/.test(mainWord)) believability += 4;
    const vowels = (mainWord.match(/[AEIOU]/g) ?? []).length;
    if (vowels >= 1 && vowels <= Math.ceil(mainWord.length / 2)) believability += 3;
    if (mainWord.includes("Q") && !mainWord.includes("U")) believability -= 2;
    const move: AckeeCandidateMove = {
      ...baseMove,
      tilesPlaced: tiles,
      word: mainWord,
      hookedWord: buildHookedWord(
        board,
        baseMove.startRow,
        baseMove.startCol,
        baseMove.isHorizontal,
        mainLength,
        tiles,
      ),
      score,
      key: `${baseMove.key}|phony`,
    };
    if (
      !best ||
      believability > best.believability ||
      (believability === best.believability && score > best.score)
    ) {
      best = { move, believability, score };
    }
  };

  // Permutation mutations: swap the letters of two placed tiles. Needs no
  // spare rack tiles, so it covers racks where the legal move uses all 7.
  for (let i = 0; i < baseMove.tilesPlaced.length; i++) {
    for (let j = i + 1; j < baseMove.tilesPlaced.length; j++) {
      const a = baseMove.tilesPlaced[i];
      const b = baseMove.tilesPlaced[j];
      if (a.letter.toUpperCase() === b.letter.toUpperCase() && a.isBlank === b.isBlank) continue;
      consider(
        baseMove.tilesPlaced.map((t, k) =>
          k === i ? { ...b, r: a.r, c: a.c } : k === j ? { ...a, r: b.r, c: b.c } : t,
        ),
      );
    }
  }

  baseMove.tilesPlaced.forEach((tp, idx) => {
    for (const spareLetter of spareLetters) {
      if (spareLetter === "?") {
        for (let code = 65; code <= 90; code++) {
          const letter = String.fromCharCode(code);
          if (letter === tp.letter.toUpperCase()) continue;
          consider(
            baseMove.tilesPlaced.map((t, i) =>
              i === idx ? { ...t, letter, isBlank: true } : t,
            ),
          );
        }
      } else {
        if (spareLetter === tp.letter.toUpperCase()) continue;
        consider(
          baseMove.tilesPlaced.map((t, i) =>
            i === idx ? { ...t, letter: spareLetter, isBlank: false } : t,
          ),
        );
      }
    }
  });

  const getBest = () => best;
  return getBest()?.move ?? null;
}

/**
 * Ackee bot decision runner.
 *
 * Each tier has a distinct brain:
 * - Pebble: friendly beginner — honest top words, flatter picks, bingos waved away, no endgame solve.
 * - Baloney: strong bluffer — Dozey-grade legal play plus rare, highly believable phonies (5-point challenge only; enforced by callers).
 * - Dozey: improved club casual — top words with occasional human-shaped mistakes.
 * - Bramble: tight club player — leave equity, lane blocking, floater danger.
 * - Gumleaf: tournament player — KLV leaves, bingo awareness, sampled replies.
 * - Dropbear: boss — full table read, adversarial reply sampling, 3-ply lines,
 *   bingo blocking, bag management, and an exact endgame solver.
 */
export function chooseAckeeBotMove(params: {
  botId: string;
  board: Board;
  kwg: KwgLexicon;
  evaluator: Evaluator;
  botRack: string[];
  oppRack: string[];
  bag: string[];
  scoreSpread: number;
  deadlineMs?: number;
  /** Arena-only demon: perfect information and a much wider search. */
  arenaDemon?: boolean;
  /** Baloney only: server-computed bluff pacing so phonies stay rare, capped and state-dependent. */
  bluffContext?: {
    ply: number;
    phoniesPlayed: number;
    turnsSincePhony: number;
    lastPhonyCaught: boolean;
  };
}): BotDecision {
  const {
    botId,
    board,
    kwg,
    evaluator,
    botRack,
    oppRack,
    bag,
    scoreSpread,
    deadlineMs = 1200,
    arenaDemon = false,
    bluffContext,
  } = params;
  const deadline = performance.now() + deadlineMs;

  // Exact endgames. The arena demon solves deepest, then Dropbear, Gumleaf
  // and Bramble. Human Santa is the exception: no peeking at the opponent's
  // real rack — he solves against racks sampled from the legal unseen pool
  // and picks the move with the best average outcome (strength without cheating).
  if (bag.length === 0 && (botId === "santa" || botId === "mumin") && !arenaDemon) {
    const pool = legalUnseenPool(board, botRack);
    const oppSize = oppRack.length;
    if (oppSize > 0 && pool.length >= oppSize) {
      const samples = drawSamples(pool, oppSize, 5);
      const remaining = deadline - performance.now();
      const perSample = Math.max(
        80,
        Math.floor(Math.min(2400, remaining) / Math.max(1, samples.length)),
      );
      const agg = new Map<
        string,
        { move: AckeeCandidateMove; sum: number; count: number }
      >();
      for (const sample of samples) {
        if (performance.now() > deadline) break;
        const solved = solveEndgameWithPv(kwg, board, botRack, sample, 17, perSample, 38);
        if (!solved?.bestMove) continue;
        const mv = solved.bestMove;
        const key = `${mv.coord}|${mv.word}|${mv.tilesPlaced
          .map((t) => `${t.r},${t.c},${t.letter}${t.isBlank ? 1 : 0}`)
          .join(";")}`;
        const cur = agg.get(key);
        if (cur) {
          cur.sum += solved.evalSpread;
          cur.count += 1;
        } else {
          agg.set(key, { move: mv, sum: solved.evalSpread, count: 1 });
        }
      }
      let bestAgg: { move: AckeeCandidateMove; avg: number } | null = null;
      for (const entry of agg.values()) {
        const avg = entry.sum / entry.count;
        if (!bestAgg || avg > bestAgg.avg) bestAgg = { move: entry.move, avg };
      }
      if (bestAgg) return { kind: "play", move: bestAgg.move };
    }
  } else if (
    bag.length === 0 &&
    (arenaDemon || botId === "dropbear" || botId === "gumleaf" || botId === "bramble")
  ) {
    const depth = arenaDemon ? 20 : botId === "dropbear" ? 14 : botId === "gumleaf" ? 10 : 6;
    const budget = Math.max(
      60,
      Math.min(
        arenaDemon ? 2400 : botId === "dropbear" ? 1600 : botId === "gumleaf" ? 600 : 180,
        deadline - performance.now(),
      ),
    );
    const solved = solveEndgameWithPv(
      kwg,
      board,
      botRack,
      oppRack,
      depth,
      budget,
      arenaDemon ? 48 : botId === "dropbear" ? 30 : 20,
    );
    if (solved?.bestMove) return { kind: "play", move: solved.bestMove };
  }

  const rawMoves = new KwgMoveGenerator(board, kwg).generateAllMoves(botRack);
  if (rawMoves.length === 0) {
    if (bag.length >= 7) return { kind: "swap", tiles: [...botRack] };
    return { kind: "pass" };
  }

  const scored = scoreBotMoves(rawMoves, botRack, evaluator);

  if (botId === "dozey") {
    return chooseDozeyMove(scored);
  }

  if (botId === "pebble") {
    return choosePebbleMove(scored, bag, botRack);
  }

  if (botId === "baloney") {
    const legal = chooseBaloneyLegalMove(scored);
    const ctx = bluffContext;
    if (
      ctx &&
      ctx.ply >= 5 &&
      bag.length > 6 &&
      ctx.phoniesPlayed < 4 &&
      ctx.turnsSincePhony >= 2
    ) {
      let chance = ctx.ply < 10 ? 0.15 : 0.22;
      if (scoreSpread < -80) chance += 0.1;
      else if (scoreSpread > 60) chance += 0.08;
      if (ctx.lastPhonyCaught && ctx.turnsSincePhony <= 3) chance *= 0.4;
      if (Math.random() < chance) {
        const phony = tryBuildPhony(board, legal, botRack, kwg);
        if (phony) return { kind: "play", move: phony };
      }
    }
    return { kind: "play", move: legal };
  }

  const fdi = new FloaterDangerEvaluator();
  const deadZone = new AsymmetricDeadZoneEvaluator();
  const baseline = bestOpponentResponse(board, oppRack, kwg, evaluator);

  if (botId === "bramble") {
    const top = scored.slice(0, 10);
    const oppSamples = buildOpponentSamples(bag, oppRack, 2, false);
    let best = top[0];
    let bestValue = -Infinity;
    for (const candidate of top) {
      if (performance.now() > deadline) break;
      const boardAfter = applyTiles(board, candidate.tilesPlaced);
      let opponentWorst = 0;
      for (const sample of oppSamples) {
        const response = bestOpponentResponse(boardAfter, sample, kwg, evaluator);
        if (response.value > opponentWorst) opponentWorst = response.value;
      }
      const danger = fdi.evaluateDanger(
        boardAfter,
        candidate.tilesPlaced,
        candidate.score,
        scoreSpread,
      );
      const blockBonus = Math.max(0, baseline.value - opponentWorst) * 0.35;
      const value =
        candidate.totalEquity -
        opponentWorst * 0.35 -
        danger * 0.5 +
        blockBonus;
      if (value > bestValue) {
        bestValue = value;
        best = candidate;
      }
    }
    return { kind: "play", move: best };
  }

  const exchange = evaluateExchange(
    botRack,
    scored[0],
    scored[0].totalEquity,
    bag.length,
  );
  if (exchange && !scored.some((move) => move.isBingo)) {
    return { kind: "swap", tiles: exchange };
  }

  if (botId === "gumleaf") {
    const top = scored.slice(0, 8);
    const oppSamples = buildOpponentSamples(bag, oppRack, 4, false);
    let best = top[0];
    let bestValue = -Infinity;
    for (const candidate of top) {
      if (performance.now() > deadline) break;
      const boardAfter = applyTiles(board, candidate.tilesPlaced);
      const value = evaluateCandidateDeep({
        boardBefore: board,
        boardAfter,
        candidate,
        botRack,
        oppSamples,
        bag,
        kwg,
        evaluator,
        scoreSpread,
        baselineOpp: baseline.value,
        followUp: false,
        deadline,
        fdi,
        deadZone,
      });
      if (value > bestValue) {
        bestValue = value;
        best = candidate;
      }
    }
    return { kind: "play", move: best };
  }

  // Santa and Dropbear: the full table read. The arena demon widens the
  // candidate set further and, because it is a house exhibition, plays with
  // perfect information: Dropbear's actual rack is the only opponent line it
  // must answer, which frees the budget for more candidates and deeper follow-ups.
  const isSanta = botId === "santa" || botId === "mumin";
  const candidates = new Map<string, BotScoredMove>();
  for (const move of scored.slice(0, arenaDemon ? 30 : isSanta ? 24 : 12)) {
    candidates.set(move.key, move);
  }
  for (const move of scored.filter((item) => item.isBingo)) candidates.set(move.key, move);
  for (const move of [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, arenaDemon ? 14 : isSanta ? 14 : 6)) {
    candidates.set(move.key, move);
  }
  const list = [...candidates.values()];
  // Human Santa never sees the real rack: samples come from the unseen pool
  // (bag + opponent tiles as one unknown pool). The arena demon keeps its
  // disclosed perfect-information exhibition line.
  const oppSamples =
    arenaDemon && oppRack.length > 0
      ? [[...oppRack]]
      : buildOpponentSamples(bag, oppRack, isSanta ? 9 : 5, !isSanta);

  const sampledBaselineValues = oppSamples
    .slice(0, 3)
    .map((s) => bestOpponentResponse(board, s, kwg, evaluator).value);
  const legalBaseline =
    arenaDemon || sampledBaselineValues.length === 0
      ? baseline.value
      : Math.max(...sampledBaselineValues);

  let best = list[0];
  let bestValue = -Infinity;
  for (let i = 0; i < list.length; i++) {
    if (performance.now() > deadline) break;
    const candidate = list[i];
    const boardAfter = applyTiles(board, candidate.tilesPlaced);
    const value = evaluateCandidateDeep({
      boardBefore: board,
      boardAfter,
      candidate,
      botRack,
      oppSamples,
      bag,
      kwg,
      evaluator,
      scoreSpread,
      baselineOpp: legalBaseline,
      followUp: i < (arenaDemon ? 16 : isSanta ? 12 : 5),
      deadline,
      fdi,
      deadZone,
      perfectBag: arenaDemon ? bag : undefined,
    });
    if (value > bestValue) {
      bestValue = value;
      best = candidate;
    }
  }
  return { kind: "play", move: best };
}
// ---------------------------------------------------------------------------
// Async (event-loop-friendly) bot path. These mirror the synchronous
// implementations above exactly -- same moves chosen -- but yield to the
// event loop between work slices so one bot think cannot stall every
// other request on the single-process server. Server bot moves use these;
// the synchronous versions remain for analysis/tests.
// ---------------------------------------------------------------------------

function yieldToLoop(): Promise<void> {
  const g = globalThis as unknown as {
    setImmediate?: (cb: () => void) => void;
    setTimeout: (cb: () => void, ms: number) => void;
  };
  return new Promise((resolve) => {
    if (typeof g.setImmediate === "function") g.setImmediate(resolve);
    else g.setTimeout(resolve, 0);
  });
}

async function scoreBotMovesAsync(
  moves: AckeeCandidateMove[],
  rack: string[],
  evaluator: Evaluator,
): Promise<BotScoredMove[]> {
  const scored: BotScoredMove[] = new Array(moves.length);
  let lastYield = performance.now();
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const leave = evaluator.getRemainingLeave(rack, move.tilesPlaced);
    const leaveEquity = evaluator.calculateLeaveEquity(leave);
    scored[i] = {
      ...move,
      leave: leave.join(""),
      leaveEquity,
      totalEquity: Number((move.score + leaveEquity).toFixed(2)),
      isBingo: move.tilesPlaced.length === 7,
    };
    if (i % 48 === 47) {
      const n = performance.now();
      if (n - lastYield > 16) {
        lastYield = n;
        await yieldToLoop();
      }
    }
  }
  scored.sort((a, b) => b.totalEquity - a.totalEquity || b.score - a.score);
  return scored;
}

async function bestOpponentResponseAsync(
  board: Board,
  oppRack: string[],
  kwg: KwgLexicon,
  evaluator: Evaluator,
): Promise<{ move: AckeeCandidateMove | null; value: number; bingo: boolean }> {
  if (oppRack.length === 0) return { move: null, value: 0, bingo: false };
  const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(oppRack);
  if (moves.length === 0) return { move: null, value: 0, bingo: false };
  moves.sort((a, b) => b.score - a.score);

  let best: AckeeCandidateMove | null = null;
  let bestValue = -Infinity;
  let bingo = false;
  for (const move of moves) {
    if (move.tilesPlaced.length === 7) bingo = true;
  }
  let idx = 0;
  for (const move of moves.slice(0, 60)) {
    const leave = evaluator.getRemainingLeave(oppRack, move.tilesPlaced);
    const value = move.score + evaluator.calculateLeaveEquity(leave) * 0.55;
    if (value > bestValue) {
      bestValue = value;
      best = move;
    }
    idx += 1;
    if (idx % 20 === 0) await yieldToLoop();
  }
  return { move: best, value: best ? bestValue : 0, bingo };
}

async function bestFollowupValueAsync(
  board: Board,
  rack: string[],
  kwg: KwgLexicon,
  evaluator: Evaluator,
): Promise<number> {
  if (rack.length === 0) return 0;
  const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(rack);
  if (moves.length === 0) return 0;
  moves.sort((a, b) => b.score - a.score);
  let best = -Infinity;
  let idx = 0;
  for (const move of moves.slice(0, 40)) {
    const leave = evaluator.getRemainingLeave(rack, move.tilesPlaced);
    const value = move.score + evaluator.calculateLeaveEquity(leave);
    if (value > best) best = value;
    idx += 1;
    if (idx % 20 === 0) await yieldToLoop();
  }
  return best === -Infinity ? 0 : best;
}

async function evaluateCandidateDeepAsync(params: {
  boardBefore: Board;
  boardAfter: Board;
  candidate: BotScoredMove;
  botRack: string[];
  oppSamples: string[][];
  bag: string[];
  kwg: KwgLexicon;
  evaluator: Evaluator;
  scoreSpread: number;
  baselineOpp: number;
  followUp: boolean;
  deadline: number;
  fdi: FloaterDangerEvaluator;
  deadZone: AsymmetricDeadZoneEvaluator;
  perfectBag?: string[];
}): Promise<number> {
  const {
    boardBefore,
    boardAfter,
    candidate,
    botRack,
    oppSamples,
    bag,
    kwg,
    evaluator,
    scoreSpread,
    baselineOpp,
    followUp,
    deadline,
    fdi,
    deadZone,
    perfectBag,
  } = params;

  const ourLeave = evaluator.getRemainingLeave(botRack, candidate.tilesPlaced);
  const oppValues: number[] = [];
  let oppBingo = false;
  let followSum = 0;
  let followCount = 0;
  const staysAhead = scoreSpread > 30;
  const isBehind = scoreSpread < -30;

  const drawCount = Math.min(Math.max(0, 7 - ourLeave.length), bag.length);
  const draws = followUp
    ? perfectBag && perfectBag.length > 0
      ? null
      : drawSamples(bag, drawCount, 2)
    : [[]];

  for (const sample of oppSamples) {
    if (performance.now() > deadline) break;
    const opp = await bestOpponentResponseAsync(boardAfter, sample, kwg, evaluator);
    oppValues.push(opp.value);
    if (opp.bingo) oppBingo = true;
    if (followUp && opp.move) {
      const b2 = applyTiles(boardAfter, opp.move.tilesPlaced);
      const followDraws =
        perfectBag && perfectBag.length > 0
          ? [perfectBag.slice(0, drawCount)]
          : (draws ?? [[]]);
      for (const draw of followDraws) {
        if (performance.now() > deadline) break;
        const nextRack = [...ourLeave, ...draw];
        followSum += await bestFollowupValueAsync(b2, nextRack, kwg, evaluator);
        followCount += 1;
      }
    }
    await yieldToLoop();
  }

  const oppWorst = oppValues.length > 0 ? Math.max(...oppValues) : 0;
  const oppAverage =
    oppValues.length > 0
      ? oppValues.reduce((sum, value) => sum + value, 0) / oppValues.length
      : 0;
  const oppScore = 0.65 * oppWorst + 0.35 * oppAverage;
  const followAverage = followCount
    ? followSum / followCount
    : evaluator.calculateLeaveEquity(ourLeave) * 1.1;

  const danger = fdi.evaluateDanger(
    boardAfter,
    candidate.tilesPlaced,
    candidate.score,
    scoreSpread,
  );
  const deadZoneBonus = deadZone.evaluateAsymmetricEquity(
    boardBefore,
    boardAfter,
    scoreSpread,
    bag.length + (oppSamples[0]?.length ?? 0),
  );
  const bingoBonus = candidate.isBingo ? (isBehind ? 16 : 7) : 0;
  const blockWeight = staysAhead ? 0.72 : 0.5;
  const blockBonus = Math.max(0, baselineOpp - oppScore) * blockWeight;
  const oppWeight = staysAhead ? 0.8 : isBehind ? 0.45 : 0.62;
  const bagDepletion =
    bag.length > 0 && bag.length <= 6 && candidate.tilesPlaced.length > bag.length
      ? 6
      : 0;

  let value =
    candidate.totalEquity +
    followAverage * 0.55 +
    bingoBonus +
    blockBonus +
    bagDepletion +
    deadZoneBonus -
    oppScore * oppWeight -
    Math.min(danger * (staysAhead ? 0.38 : 0.22), 8);

  if (oppBingo && !candidate.isBingo) value -= 38;
  if (oppBingo && candidate.isBingo) value -= 8;
  return value;
}

export async function solveEndgameWithPvAsync(
  kwg: KwgLexicon,
  board: Board,
  myRack: string[],
  oppRack: string[],
  maxDepth = 4,
  deadlineMs = 80,
  rootWidth = 18,
): Promise<EndgameSolution | null> {
  const startMs = performance.now();
  const tt = new Map<
    string,
    { value: number; flag: "exact" | "lower" | "upper"; bestMove?: AckeeCandidateMove }
  >();
  const DEADLINE_ABORT = Symbol("DEADLINE_ABORT");
  let nodes = 0;

  function boardSignature(b: Board): string {
    let sig = "";
    for (let i = 0; i < 225; i++) {
      const cell = b.grid[i];
      if (cell) sig += `${i}:${cell.letter}`;
    }
    return sig;
  }

  function orderedMoves(b: Board, r: string[], width = 18): AckeeCandidateMove[] {
    const moves = new KwgMoveGenerator(b, kwg).generateAllMoves(r);
    moves.sort((a, bMove) => {
      const aOut = a.tilesPlaced.length === r.length ? 1 : 0;
      const bOut = bMove.tilesPlaced.length === r.length ? 1 : 0;
      if (aOut !== bOut) return bOut - aOut;
      return bMove.score - a.score;
    });
    const outPlays = moves.filter((m) => m.tilesPlaced.length === r.length);
    const others = moves.filter((m) => m.tilesPlaced.length < r.length).slice(0, width);
    return [...outPlays, ...others];
  }

  function remainingRack(r: string[], placed: TilePlacement[]): string[] {
    const rem = [...r];
    for (const p of placed) {
      const t = p.isBlank ? "?" : p.letter;
      const idx = rem.indexOf(t);
      if (idx !== -1) rem.splice(idx, 1);
    }
    return rem;
  }

  function stateKey(
    b: Board,
    activeRack: string[],
    waitingRack: string[],
    depth: number,
    prevPassed: boolean,
  ): string {
    return `${boardSignature(b)}|${[...activeRack].sort().join("")}|${[...waitingRack].sort().join("")}|${depth}|${prevPassed ? 1 : 0}`;
  }

  async function negamax(
    b: Board,
    activeRack: string[],
    waitingRack: string[],
    depth: number,
    alpha: number,
    beta: number,
    prevPassed: boolean,
  ): Promise<number> {
    if (activeRack.length === 0) return rackSum(waitingRack) * 2;
    nodes += 1;
    if ((nodes & 1023) === 0) {
      if (performance.now() - startMs > deadlineMs) {
        throw DEADLINE_ABORT;
      }
      await yieldToLoop();
    }
    if (depth <= 0) return rackSum(waitingRack) - rackSum(activeRack);

    const origAlpha = alpha;
    const key = stateKey(b, activeRack, waitingRack, depth, prevPassed);
    const cached = tt.get(key);
    if (cached !== undefined) {
      if (cached.flag === "exact") return cached.value;
      if (cached.flag === "lower") alpha = Math.max(alpha, cached.value);
      else if (cached.flag === "upper") beta = Math.min(beta, cached.value);
      if (alpha >= beta) return cached.value;
    }

    const moves = orderedMoves(b, activeRack);
    if (moves.length === 0) {
      if (prevPassed) return rackSum(waitingRack) - rackSum(activeRack);
      return -(await negamax(b, waitingRack, activeRack, depth - 1, -beta, -alpha, true));
    }

    let maxEval = -Infinity;
    let chosen: AckeeCandidateMove | undefined;
    for (const m of moves) {
      const nextB = applyTiles(b, m.tilesPlaced);
      const rem = remainingRack(activeRack, m.tilesPlaced);
      const score =
        rem.length === 0
          ? m.score + rackSum(waitingRack) * 2
          : m.score - (await negamax(nextB, waitingRack, rem, depth - 1, -beta, -alpha, false));

      if (score > maxEval) {
        maxEval = score;
        chosen = m;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }

    const flag: "exact" | "lower" | "upper" =
      maxEval <= origAlpha ? "upper" : maxEval >= beta ? "lower" : "exact";
    tt.set(key, { value: maxEval, flag, bestMove: chosen });
    return maxEval;
  }

  const rootMoves = orderedMoves(board, myRack, rootWidth);
  if (rootMoves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMove = rootMoves[0];
  let alpha = -Infinity;

  for (const m of rootMoves) {
    if (performance.now() - startMs > deadlineMs) break;
    const nextB = applyTiles(board, m.tilesPlaced);
    const rem = remainingRack(myRack, m.tilesPlaced);
    try {
      const val =
        rem.length === 0
          ? m.score + rackSum(oppRack) * 2
          : m.score - (await negamax(nextB, oppRack, rem, maxDepth - 1, -Infinity, -alpha, false));

      if (val > bestScore) {
        bestScore = val;
        bestMove = m;
      }
      if (bestScore > alpha) alpha = bestScore;
    } catch (err) {
      if (err === DEADLINE_ABORT) break;
      throw err;
    }
    await yieldToLoop();
  }

  const pvLine: string[] = [`${bestMove.coord} ${bestMove.word} +${bestMove.score}`];
  let curB = applyTiles(board, bestMove.tilesPlaced);
  let curActive = oppRack;
  let curWaiting = remainingRack(myRack, bestMove.tilesPlaced);
  let remDepth = maxDepth - 1;
  while (remDepth > 0 && curActive.length > 0 && curWaiting.length > 0) {
    const key = stateKey(curB, curActive, curWaiting, remDepth, false);
    const entry = tt.get(key);
    if (!entry?.bestMove) break;
    const mv = entry.bestMove;
    pvLine.push(`${mv.coord} ${mv.word} +${mv.score}`);
    curB = applyTiles(curB, mv.tilesPlaced);
    const nextRem = remainingRack(curActive, mv.tilesPlaced);
    curActive = curWaiting;
    curWaiting = nextRem;
    remDepth -= 1;
  }

  return {
    bestMove,
    evalSpread: Number.isFinite(bestScore) ? Math.round(bestScore) : bestMove.score,
    pvLine,
  };
}

export async function chooseAckeeBotMoveAsync(
  params: Parameters<typeof chooseAckeeBotMove>[0],
): Promise<ReturnType<typeof chooseAckeeBotMove>> {
  const {
    botId,
    board,
    kwg,
    evaluator,
    botRack,
    oppRack,
    bag,
    scoreSpread,
    deadlineMs = 1200,
    arenaDemon = false,
    bluffContext,
  } = params;
  const deadline = performance.now() + deadlineMs;

  if (bag.length === 0 && (botId === "santa" || botId === "mumin") && !arenaDemon) {
    const pool = legalUnseenPool(board, botRack);
    const oppSize = oppRack.length;
    if (oppSize > 0 && pool.length >= oppSize) {
      const samples = drawSamples(pool, oppSize, 5);
      const remaining = deadline - performance.now();
      const perSample = Math.max(
        80,
        Math.floor(Math.min(2400, remaining) / Math.max(1, samples.length)),
      );
      const agg = new Map<
        string,
        { move: AckeeCandidateMove; sum: number; count: number }
      >();
      for (const sample of samples) {
        if (performance.now() > deadline) break;
        const solved = await solveEndgameWithPvAsync(kwg, board, botRack, sample, 17, perSample, 38);
        if (!solved?.bestMove) continue;
        const mv = solved.bestMove;
        const key = `${mv.coord}|${mv.word}|${mv.tilesPlaced
          .map((t) => `${t.r},${t.c},${t.letter}${t.isBlank ? 1 : 0}`)
          .join(";")}`;
        const cur = agg.get(key);
        if (cur) {
          cur.sum += solved.evalSpread;
          cur.count += 1;
        } else {
          agg.set(key, { move: mv, sum: solved.evalSpread, count: 1 });
        }
      }
      let bestAgg: { move: AckeeCandidateMove; avg: number } | null = null;
      for (const entry of agg.values()) {
        const avg = entry.sum / entry.count;
        if (!bestAgg || avg > bestAgg.avg) bestAgg = { move: entry.move, avg };
      }
      if (bestAgg) return { kind: "play", move: bestAgg.move };
    }
  } else if (
    bag.length === 0 &&
    (arenaDemon || botId === "dropbear" || botId === "gumleaf" || botId === "bramble")
  ) {
    const depth = arenaDemon ? 20 : botId === "dropbear" ? 14 : botId === "gumleaf" ? 10 : 6;
    const budget = Math.max(
      60,
      Math.min(
        arenaDemon ? 2400 : botId === "dropbear" ? 1600 : botId === "gumleaf" ? 600 : 180,
        deadline - performance.now(),
      ),
    );
    const solved = await solveEndgameWithPvAsync(
      kwg,
      board,
      botRack,
      oppRack,
      depth,
      budget,
      arenaDemon ? 48 : botId === "dropbear" ? 30 : 20,
    );
    if (solved?.bestMove) return { kind: "play", move: solved.bestMove };
  }

  const rawMoves = new KwgMoveGenerator(board, kwg).generateAllMoves(botRack);
  if (rawMoves.length === 0) {
    if (bag.length >= 7) return { kind: "swap", tiles: [...botRack] };
    return { kind: "pass" };
  }

  const scored = await scoreBotMovesAsync(rawMoves, botRack, evaluator);

  if (botId === "dozey") {
    return chooseDozeyMove(scored);
  }

  if (botId === "pebble") {
    return choosePebbleMove(scored, bag, botRack);
  }

  if (botId === "baloney") {
    const legal = chooseBaloneyLegalMove(scored);
    const ctx = bluffContext;
    if (
      ctx &&
      ctx.ply >= 5 &&
      bag.length > 6 &&
      ctx.phoniesPlayed < 4 &&
      ctx.turnsSincePhony >= 2
    ) {
      let chance = ctx.ply < 10 ? 0.15 : 0.22;
      if (scoreSpread < -80) chance += 0.1;
      else if (scoreSpread > 60) chance += 0.08;
      if (ctx.lastPhonyCaught && ctx.turnsSincePhony <= 3) chance *= 0.4;
      if (Math.random() < chance) {
        const phony = tryBuildPhony(board, legal, botRack, kwg);
        if (phony) return { kind: "play", move: phony };
      }
    }
    return { kind: "play", move: legal };
  }

  const fdi = new FloaterDangerEvaluator();
  const deadZone = new AsymmetricDeadZoneEvaluator();
  const baseline = await bestOpponentResponseAsync(board, oppRack, kwg, evaluator);

  if (botId === "bramble") {
    const top = scored.slice(0, 10);
    const oppSamples = buildOpponentSamples(bag, oppRack, 2, false);
    let best = top[0];
    let bestValue = -Infinity;
    for (const candidate of top) {
      if (performance.now() > deadline) break;
      const boardAfter = applyTiles(board, candidate.tilesPlaced);
      let opponentWorst = 0;
      for (const sample of oppSamples) {
        const response = await bestOpponentResponseAsync(boardAfter, sample, kwg, evaluator);
        if (response.value > opponentWorst) opponentWorst = response.value;
      }
      const danger = fdi.evaluateDanger(
        boardAfter,
        candidate.tilesPlaced,
        candidate.score,
        scoreSpread,
      );
      const blockBonus = Math.max(0, baseline.value - opponentWorst) * 0.35;
      const value =
        candidate.totalEquity -
        opponentWorst * 0.35 -
        danger * 0.5 +
        blockBonus;
      if (value > bestValue) {
        bestValue = value;
        best = candidate;
      }
      await yieldToLoop();
    }
    return { kind: "play", move: best };
  }

  const exchange = evaluateExchange(
    botRack,
    scored[0],
    scored[0].totalEquity,
    bag.length,
  );
  if (exchange && !scored.some((move) => move.isBingo)) {
    return { kind: "swap", tiles: exchange };
  }

  if (botId === "gumleaf") {
    const top = scored.slice(0, 8);
    const oppSamples = buildOpponentSamples(bag, oppRack, 4, false);
    let best = top[0];
    let bestValue = -Infinity;
    for (const candidate of top) {
      if (performance.now() > deadline) break;
      const boardAfter = applyTiles(board, candidate.tilesPlaced);
      const value = await evaluateCandidateDeepAsync({
        boardBefore: board,
        boardAfter,
        candidate,
        botRack,
        oppSamples,
        bag,
        kwg,
        evaluator,
        scoreSpread,
        baselineOpp: baseline.value,
        followUp: false,
        deadline,
        fdi,
        deadZone,
      });
      if (value > bestValue) {
        bestValue = value;
        best = candidate;
      }
    }
    return { kind: "play", move: best };
  }

  const isSanta = botId === "santa" || botId === "mumin";
  const candidates = new Map<string, BotScoredMove>();
  for (const move of scored.slice(0, arenaDemon ? 30 : isSanta ? 24 : 12)) {
    candidates.set(move.key, move);
  }
  for (const move of scored.filter((item) => item.isBingo)) candidates.set(move.key, move);
  for (const move of [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, arenaDemon ? 14 : isSanta ? 14 : 6)) {
    candidates.set(move.key, move);
  }
  const list = [...candidates.values()];
  const oppSamples =
    arenaDemon && oppRack.length > 0
      ? [[...oppRack]]
      : buildOpponentSamples(bag, oppRack, isSanta ? 9 : 5, !isSanta);

  const sampledBaselineValues: number[] = [];
  for (const s of oppSamples.slice(0, 3)) {
    sampledBaselineValues.push(
      (await bestOpponentResponseAsync(board, s, kwg, evaluator)).value,
    );
  }
  const legalBaseline =
    arenaDemon || sampledBaselineValues.length === 0
      ? baseline.value
      : Math.max(...sampledBaselineValues);

  let best = list[0];
  let bestValue = -Infinity;
  for (let i = 0; i < list.length; i++) {
    if (performance.now() > deadline) break;
    const candidate = list[i];
    const boardAfter = applyTiles(board, candidate.tilesPlaced);
    const value = await evaluateCandidateDeepAsync({
      boardBefore: board,
      boardAfter,
      candidate,
      botRack,
      oppSamples,
      bag,
      kwg,
      evaluator,
      scoreSpread,
      baselineOpp: legalBaseline,
      followUp: i < (arenaDemon ? 16 : isSanta ? 12 : 5),
      deadline,
      fdi,
      deadZone,
      perfectBag: arenaDemon ? bag : undefined,
    });
    if (value > bestValue) {
      bestValue = value;
      best = candidate;
    }
  }
  return { kind: "play", move: best };
}
