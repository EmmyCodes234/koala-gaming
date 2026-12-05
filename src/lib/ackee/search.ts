import { AckeeCandidateMove, LETTER_SCORES, TilePlacement } from "./constants";
import type { Board } from "./board";
import type { KwgLexicon } from "./kwg";
import { KwgMoveGenerator } from "./movegen";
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

  function orderedMoves(b: Board, r: string[]): AckeeCandidateMove[] {
    const moves = new KwgMoveGenerator(b, kwg).generateAllMoves(r);
    moves.sort((a, bMove) => {
      const aOut = a.tilesPlaced.length === r.length ? 1 : 0;
      const bOut = bMove.tilesPlaced.length === r.length ? 1 : 0;
      if (aOut !== bOut) return bOut - aOut;
      return bMove.score - a.score;
    });
    const outPlays = moves.filter((m) => m.tilesPlaced.length === r.length);
    const others = moves.filter((m) => m.tilesPlaced.length < r.length).slice(0, 18);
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

  const rootMoves = orderedMoves(board, myRack);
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

function solveEndgame(
  kwg: KwgLexicon,
  board: Board,
  myRack: string[],
  oppRack: string[],
  maxDepth = 4,
  deadlineMs = 80,
): AckeeCandidateMove | null {
  return solveEndgameWithPv(kwg, board, myRack, oppRack, maxDepth, deadlineMs)?.bestMove ?? null;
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
    minMs = 4500;
    maxMs = 7500;
  } else if (botId === "dozey") {
    minMs = 1500;
    maxMs = 2800;
  } else if (botId === "bramble") {
    minMs = 2200;
    maxMs = 4200;
  } else if (botId === "gumleaf") {
    minMs = 3200;
    maxMs = 5800;
  } else if (botId === "dropbear") {
    minMs = 4200;
    maxMs = bagCount <= 14 || moveCount >= 14 ? 8000 : 6800;
  }

  const raw = Math.round(minMs + jitter * (maxMs - minMs));
  const maxSafe = Math.max(1200, (clockSec - 5) * 1000);
  return Math.min(raw, maxSafe);
}

/**
 * Unified Ackee Bot Decision Runner calibrated to Koala's 4 bots.
 * Runs deep B2 + CRN Monte Carlo / endgame solver search inside the bot's turn budget.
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
}): BotDecision {
  const { botId, board, kwg, evaluator, botRack, oppRack, bag, scoreSpread } = params;

  // Deep deterministic endgame solver for Dropbear & Gumleaf when bag is empty
  if (bag.length === 0 && (botId === "dropbear" || botId === "gumleaf")) {
    const solved = solveEndgame(
      kwg,
      board,
      botRack,
      oppRack,
      botId === "dropbear" ? 6 : 4,
      botId === "dropbear" ? 600 : 250,
    );
    if (solved) return { kind: "play", move: solved };
  }

  const rawMoves = new KwgMoveGenerator(board, kwg).generateAllMoves(botRack);
  if (rawMoves.length === 0) {
    if (bag.length >= 7) return { kind: "swap", tiles: [...botRack] };
    return { kind: "pass" };
  }

  // Dozey (1050): friendly club beginner, prefers short 2-5 letter everyday words (~30th pct)
  if (botId === "dozey") {
    const natural = rawMoves.filter((m) => m.word.length <= 5 && m.tilesPlaced.length <= 5);
    const pool = natural.length > 0 ? natural : rawMoves;
    const asc = [...pool].sort((a, b) => a.score - b.score);
    const pickIdx = Math.min(asc.length - 1, Math.floor(asc.length * 0.35));
    return { kind: "play", move: asc[pickIdx] };
  }

  // Evaluate candidate plays using Evaluator (heuristic for Bramble fallback, exact KLV2 for Gumleaf/Dropbear)
  const scored = rawMoves.slice(0, 60).map((m) => {
    const leave = evaluator.getRemainingLeave(botRack, m.tilesPlaced);
    const leaveEquity = evaluator.calculateLeaveEquity(leave);
    return {
      ...m,
      leave: leave.join(""),
      leaveEquity,
      totalEquity: Number((m.score + leaveEquity).toFixed(2)),
    };
  });
  scored.sort((a, b) => (b.totalEquity ?? b.score) - (a.totalEquity ?? a.score));

  const fdi = new FloaterDangerEvaluator();

  // Bramble (1450): steady defensive player, penalizes exposed 3W floaters on top 10 moves
  if (botId === "bramble") {
    const topSlice = scored.slice(0, 10).map((m) => {
      const b1 = applyTiles(board, m.tilesPlaced);
      const danger = fdi.evaluateDanger(b1, m.tilesPlaced, m.score, scoreSpread);
      return { m, eq: (m.totalEquity ?? m.score) - danger * 0.5 };
    });
    topSlice.sort((a, b) => b.eq - a.eq);
    // Pick between #1 and #2 with small club-level variance when not a bingo
    const top = topSlice[0].m;
    if (top.score >= 45 || topSlice.length < 2) return { kind: "play", move: top };
    return { kind: "play", move: Math.random() < 0.78 ? top : topSlice[1].m };
  }

  // Exchange check for Gumleaf & Dropbear
  const bestStatic = scored[0];
  const ex = evaluateExchange(botRack, bestStatic, bestStatic.totalEquity ?? bestStatic.score, bag.length);
  if (ex) return { kind: "swap", tiles: ex };

  // Gumleaf (1850): KLV2 exact leaves + 5-sample 2-ply counter check
  if (botId === "gumleaf") {
    const unseenPool = [...bag, ...oppRack];
    const samples = unseenPool.length >= 7 ? 5 : 2;
    const sampleDraws = Array.from({ length: samples }, () =>
      unseenPool.length > 0 ? sampleRack(unseenPool, Math.min(7, unseenPool.length)) : [],
    );

    const topBeam = scored.slice(0, 8).map((m) => {
      const b1 = applyTiles(board, m.tilesPlaced);
      const danger = fdi.evaluateDanger(b1, m.tilesPlaced, m.score, scoreSpread);
      let oppSum = 0;
      for (const oppSample of sampleDraws) {
        if (oppSample.length > 0) {
          const oppMoves = new KwgMoveGenerator(b1, kwg).generateAllMoves(oppSample);
          if (oppMoves.length > 0) oppSum += oppMoves[0].score;
        }
      }
      const avgOpp = oppSum / samples;
      const oppPenalty = Math.max(0, (avgOpp - 28) * 0.14);
      return { m, eq: (m.totalEquity ?? m.score) - oppPenalty - Math.min(danger * 0.25, 4) };
    });
    topBeam.sort((a, b) => b.eq - a.eq);
    return { kind: "play", move: topBeam[0].m };
  }

  // Dropbear (2150): Championship Deep 2-Ply B2 + CRN Monte Carlo Search + FDI + Asymmetric DeadZone
  const unseenPool = [...bag, ...oppRack];
  const deadZone = new AsymmetricDeadZoneEvaluator();
  const beamWidth = Math.min(10, scored.length);
  const samples = unseenPool.length >= 7 ? 8 : Math.max(1, Math.min(4, unseenPool.length));
  const leadFactor = Math.max(0.12, Math.min(0.45, 0.22 + scoreSpread / 300));
  const sampleDraws = Array.from({ length: samples }, () =>
    unseenPool.length > 0 ? sampleRack(unseenPool, Math.min(7, unseenPool.length)) : [],
  );

  let bestMove = scored[0];
  let bestB2 = -Infinity;

  for (let i = 0; i < beamWidth; i++) {
    const cand = scored[i];
    const b1 = applyTiles(board, cand.tilesPlaced);
    const danger = fdi.evaluateDanger(b1, cand.tilesPlaced, cand.score, scoreSpread);

    // Pre-endgame out-play / bag-depletion bonus when 1 <= bag <= 5
    const remLen = Math.max(0, botRack.length - cand.tilesPlaced.length);
    const bagDepletionBonus =
      bag.length > 0 && bag.length <= 5 && cand.tilesPlaced.length > bag.length && remLen <= 3
        ? 4.5
        : 0;

    let oppSum = 0;
    for (const oppSample of sampleDraws) {
      if (oppSample.length > 0) {
        const oppMoves = new KwgMoveGenerator(b1, kwg).generateAllMoves(oppSample);
        if (oppMoves.length > 0) oppSum += oppMoves[0].score;
      }
    }
    const avgOpp = oppSum / samples;
    const oppThreatPenalty = Math.max(0, (avgOpp - 26) * leadFactor);
    const cappedDanger = Math.min(danger * 0.15, 5.0);
    const dzMod = deadZone.evaluateAsymmetricEquity(board, b1, scoreSpread, unseenPool.length);

    const b2Score =
      (cand.totalEquity ?? cand.score) +
      bagDepletionBonus +
      dzMod -
      oppThreatPenalty -
      cappedDanger;
    if (b2Score > bestB2) {
      bestB2 = b2Score;
      bestMove = cand;
    }
  }

  return { kind: "play", move: bestMove };
}
