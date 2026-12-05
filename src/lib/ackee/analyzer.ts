import { Board } from "./board";
import { TILE_BAG_DISTRIBUTION, TilePlacement } from "./constants";
import { Evaluator } from "./eval";
import type { KwgLexicon } from "./kwg";
import { KwgMoveGenerator } from "./movegen";
import { solveEndgameWithPv } from "./search";

export interface AnalysisCandidate {
  rank: number;
  coord: string;
  word: string;
  hookedWord: string;
  score: number;
  leave: string;
  leaveEquity: number;
  totalEquity: number;
  tilesPlaced: TilePlacement[];
  isBingo: boolean;
  // Optional Deep Sim / Endgame metrics
  winPct?: number;
  simSpread?: number;
  spreadStdev?: number;
  bingoPct?: number;
  endgameWdl?: "W" | "D" | "L";
  endgameSpread?: number;
  endgameLine?: string[];
}

export interface PositionAnalysisResult {
  lexicon: string;
  rack: string[];
  totalLegalMoves: number;
  candidates: AnalysisCandidate[];
  computeTimeMs: number;
  bagCount?: number;
  unseenCount?: number;
  simIterations?: number;
  endgameSolved?: boolean;
}

export interface PlayerMatchSummary {
  name: string;
  turnsAnalyzed: number;
  accuracyPct: number;
  avgEquityLoss: number;
  estimatedElo: number;
  bestPlaysCount: number;
  bingosCount: number;
  bestPlay: {
    ply: number;
    turnNumber: number;
    coord: string;
    word: string;
    points: number;
    equity: number;
  } | null;
  biggestMistake: {
    ply: number;
    turnNumber: number;
    playedWord: string;
    playedCoord: string;
    playedPoints: number;
    bestWord: string;
    bestCoord: string;
    bestPoints: number;
    equityLoss: number;
  } | null;
}

export interface MatchReportResult {
  lexicon: string;
  totalPliesAnalyzed: number;
  players: [PlayerMatchSummary, PlayerMatchSummary];
  turningPoint: {
    ply: number;
    turnNumber: number;
    playerIndex: 0 | 1;
    playerName: string;
    playedWord: string;
    playedCoord: string;
    playedPoints: number;
    bestWord: string;
    bestCoord: string;
    bestPoints: number;
    equityLoss: number;
  } | null;
  computeTimeMs: number;
}

/**
 * Instant Woogles-style Ackee Position Analyser:
 * Generates all legal plays via KWG DAWG+GADDAG and ranks Top 25 by
 * exact score + KLV2 leave equity (formatted e.g. 41.61) in < 50ms.
 */
export function analyzePosition(params: {
  board: Board;
  kwg: KwgLexicon;
  evaluator: Evaluator;
  rack: string[];
}): PositionAnalysisResult {
  const t0 = performance.now();
  const { board, kwg, evaluator, rack } = params;

  const cleanRack = rack
    .map((ch) => ch.trim().toUpperCase())
    .filter((ch) => ch === "?" || (ch >= "A" && ch <= "Z"))
    .slice(0, 7);

  if (cleanRack.length === 0) {
    return {
      lexicon: kwg.name,
      rack: [],
      totalLegalMoves: 0,
      candidates: [],
      computeTimeMs: 0,
    };
  }

  const rawMoves = new KwgMoveGenerator(board, kwg).generateAllMoves(cleanRack);

  const candidates: AnalysisCandidate[] = rawMoves
    .map((m) => {
      const leaveArr = evaluator.getRemainingLeave(cleanRack, m.tilesPlaced);
      const leaveEq = evaluator.calculateLeaveEquity(leaveArr);
      const totalEq = Number((m.score + leaveEq).toFixed(2));
      return {
        rank: 0,
        coord: m.coord,
        word: m.word,
        hookedWord: m.hookedWord,
        score: m.score,
        leave: leaveArr.join(""),
        leaveEquity: Number(leaveEq.toFixed(2)),
        totalEquity: totalEq,
        tilesPlaced: m.tilesPlaced,
        isBingo: m.tilesPlaced.length === 7,
      };
    })
    .sort((a, b) => b.totalEquity - a.totalEquity || b.score - a.score)
    .slice(0, 25);

  candidates.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  return {
    lexicon: kwg.name,
    rack: cleanRack,
    totalLegalMoves: rawMoves.length,
    candidates,
    computeTimeMs: Number((performance.now() - t0).toFixed(1)),
  };
}

/** Counts tiles still unseen (bag + opponent rack) given current board and active rack. */
export function getUnseenTilesForPosition(board: Board, rack: string[]): string[] {
  const counts: Record<string, number> = { ...TILE_BAG_DISTRIBUTION };
  for (let i = 0; i < 225; i++) {
    const cell = board.grid[i];
    if (!cell) continue;
    const key = cell.isBlank ? "?" : cell.letter.toUpperCase();
    counts[key] = Math.max(0, (counts[key] ?? 0) - 1);
  }
  for (const ch of rack) {
    const key = ch.trim().toUpperCase();
    if (key === "?" || (key >= "A" && key <= "Z")) {
      counts[key] = Math.max(0, (counts[key] ?? 0) - 1);
    }
  }
  const unseen: string[] = [];
  for (const [letter, qty] of Object.entries(counts)) {
    for (let i = 0; i < qty; i++) unseen.push(letter);
  }
  return unseen;
}

function deterministicShuffle(arr: string[], seedInput: number): string[] {
  const out = [...arr];
  let seed = seedInput >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Deep Ackee Analysis:
 * Augments top candidates with seeded CRN Monte Carlo lookahead (`Win%`, `σ`, `Bingo%`)
 * and exact Negamax Endgame solving (`W/D/L` + `PV` line) when `unseen <= 7` (bag empty).
 */
export function analyzePositionDeep(params: {
  board: Board;
  kwg: KwgLexicon;
  evaluator: Evaluator;
  rack: string[];
  scoreSpread?: number;
  unseenTiles?: string[];
  simIterations?: number;
}): PositionAnalysisResult {
  const t0 = performance.now();
  const base = analyzePosition(params);
  const { board, kwg, evaluator } = params;
  const cleanRack = base.rack;
  if (cleanRack.length === 0 || base.candidates.length === 0) {
    return base;
  }

  const unseen = params.unseenTiles ?? getUnseenTilesForPosition(board, cleanRack);
  const bagCount = Math.max(0, unseen.length - 7);
  const scoreSpread = params.scoreSpread ?? 0;

  // Deterministic endgame proof when bag is empty (all unseen tiles are on opponent's rack)
  let endgameSolved = false;
  if (bagCount === 0 && unseen.length > 0 && unseen.length <= 7) {
    const solved = solveEndgameWithPv(kwg, board, cleanRack, unseen, 5, 160);
    if (solved) {
      endgameSolved = true;
      const target = base.candidates.find(
        (c) =>
          c.coord === solved.bestMove.coord &&
          c.word.toUpperCase() === solved.bestMove.word.toUpperCase(),
      );
      const net = scoreSpread + solved.evalSpread;
      const wdl: "W" | "D" | "L" = net > 0 ? "W" : net === 0 ? "D" : "L";
      if (target) {
        target.endgameWdl = wdl;
        target.endgameSpread = solved.evalSpread;
        target.endgameLine = solved.pvLine;
        target.winPct = wdl === "W" ? 100 : wdl === "D" ? 50 : 0;
        target.simSpread = solved.evalSpread;
      }
    }
  }

  // Fast CRN Monte Carlo multi-ply lookahead on top 6 candidates (< 130ms budget)
  const beam = base.candidates.slice(0, 6);
  const iterations = Math.min(12, Math.max(6, params.simIterations ?? 10));
  const simDeadline = t0 + 165;
  const simRuns = Array.from({ length: beam.length }, () => [] as number[]);
  const bingoHits = new Array<number>(beam.length).fill(0);
  let completedIters = 0;

  for (let it = 0; it < iterations; it++) {
    if (it > 0 && performance.now() > simDeadline) break;
    const shuffledUnseen = deterministicShuffle(unseen, 7919 + it * 104729);
    const oppRack = shuffledUnseen.slice(0, Math.min(7, shuffledUnseen.length));
    const bagAfterOpp = shuffledUnseen.slice(oppRack.length);

    for (let bi = 0; bi < beam.length; bi++) {
      const cand = beam[bi];
      const b1 = board.clone();
      for (const tp of cand.tilesPlaced) {
        b1.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
      }

      // Draw your refill for ply 3 response evaluation
      const leaveArr = evaluator.getRemainingLeave(cleanRack, cand.tilesPlaced);
      const drawNeed = Math.min(bagAfterOpp.length, Math.max(0, 7 - leaveArr.length));
      const myNextRack = [...leaveArr, ...bagAfterOpp.slice(0, drawNeed)];
      const oppAfterDraw = bagAfterOpp.slice(drawNeed);

      // Opponent ply 2 best static+KLV counterplay
      let oppScore = 0;
      let oppLeaveEq = 0;
      const b2 = b1.clone();
      if (oppRack.length > 0) {
        const oppMoves = new KwgMoveGenerator(b1, kwg).generateAllMoves(oppRack);
        if (oppMoves.length > 0) {
          let bestOpp = oppMoves[0];
          let bestOppEq = -Infinity;
          for (let oi = 0; oi < Math.min(18, oppMoves.length); oi++) {
            const om = oppMoves[oi];
            const ol = evaluator.getRemainingLeave(oppRack, om.tilesPlaced);
            const oeq = om.score + evaluator.calculateLeaveEquity(ol);
            if (oeq > bestOppEq) {
              bestOppEq = oeq;
              bestOpp = om;
              oppLeaveEq = evaluator.calculateLeaveEquity(ol);
            }
          }
          oppScore = bestOpp.score;
          for (const tp of bestOpp.tilesPlaced) {
            b2.placeTile(tp.r, tp.c, tp.letter, tp.isBlank);
          }
        }
      }

      // Player ply 3 response (tracks follow-up equity & bingo rate)
      let ply3Score = 0;
      let ply3LeaveEq = 0;
      let hitFollowupBingo = cand.isBingo;
      if (myNextRack.length > 0) {
        const myNextMoves = new KwgMoveGenerator(b2, kwg).generateAllMoves(myNextRack);
        if (myNextMoves.length > 0) {
          let bestNext = myNextMoves[0];
          let bestNextEq = -Infinity;
          for (let mi = 0; mi < Math.min(18, myNextMoves.length); mi++) {
            const mm = myNextMoves[mi];
            const ml = evaluator.getRemainingLeave(myNextRack, mm.tilesPlaced);
            const meq = mm.score + evaluator.calculateLeaveEquity(ml);
            if (meq > bestNextEq) {
              bestNextEq = meq;
              bestNext = mm;
              ply3LeaveEq = evaluator.calculateLeaveEquity(ml);
            }
          }
          ply3Score = bestNext.score;
          if (bestNext.tilesPlaced.length === 7) hitFollowupBingo = true;
        }
      } else if (oppAfterDraw.length === 0) {
        // Out on ply 1 bonus
        ply3Score += oppRack.length * 4;
      }

      const rolloutNet = cand.score - oppScore + ply3Score * 0.55 + (ply3LeaveEq - oppLeaveEq) * 0.6;
      simRuns[bi].push(rolloutNet);
      if (hitFollowupBingo) bingoHits[bi] += 1;
    }
    completedIters += 1;
  }

  for (let bi = 0; bi < beam.length; bi++) {
    const samples = simRuns[bi];
    const cand = beam[bi];
    if (samples.length === 0) continue;
    const mean = samples.reduce((s, v) => s + v, 0) / samples.length;
    const variance =
      samples.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, samples.length);
    const stdev = Math.sqrt(variance);
    let wins = 0;
    for (const s of samples) {
      const projected = scoreSpread + s;
      if (projected > 0) wins += 1;
      else if (projected === 0) wins += 0.5;
    }
    if (cand.winPct === undefined) {
      cand.winPct = Math.round((wins / samples.length) * 100);
    }
    cand.simSpread = Number(mean.toFixed(1));
    cand.spreadStdev = Number(stdev.toFixed(1));
    cand.bingoPct = Math.round((bingoHits[bi] / samples.length) * 100);
  }

  return {
    ...base,
    bagCount,
    unseenCount: unseen.length,
    simIterations: completedIters,
    endgameSolved,
    computeTimeMs: Number((performance.now() - t0).toFixed(1)),
  };
}

export interface GameMoveForReport {
  playerIndex: 0 | 1;
  kind: "play" | "swap" | "pass" | "challenge" | "overtime";
  coord: string;
  word: string;
  points: number;
  rackStr?: string;
  challenged?: boolean;
  challengeResult?: "upheld" | "denied";
  tilesPlaced?: TilePlacement[];
}

function sameMovePlacement(
  cand: AnalysisCandidate,
  mv: GameMoveForReport,
): boolean {
  if (mv.kind !== "play") return false;
  if (
    cand.coord === mv.coord &&
    cand.word.toUpperCase() === mv.word.toUpperCase() &&
    cand.score === mv.points
  ) {
    return true;
  }
  if (mv.tilesPlaced && mv.tilesPlaced.length === cand.tilesPlaced.length && mv.tilesPlaced.length > 0) {
    const a = new Set(
      cand.tilesPlaced.map((t) => `${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`),
    );
    return mv.tilesPlaced.every((t) =>
      a.has(`${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`),
    );
  }
  return false;
}

/**
 * Walks an entire recorded game turn-by-turn with Ackee Top-1 evaluation to produce
 * accuracy %, average equity loss, estimated rating, best plays, and key turning point.
 */
export function computeWholeGameReport(params: {
  gameMoves: GameMoveForReport[];
  playerOneName: string;
  playerTwoName: string;
  kwg: KwgLexicon;
  evaluator: Evaluator;
}): MatchReportResult {
  const t0 = performance.now();
  const { gameMoves, playerOneName, playerTwoName, kwg, evaluator } = params;
  const board = new Board();

  const lossTotals = [0, 0];
  const turnCounts = [0, 0];
  const bestCounts = [0, 0];
  const bingoCounts = [0, 0];
  const bestPlays: [PlayerMatchSummary["bestPlay"], PlayerMatchSummary["bestPlay"]] = [null, null];
  const biggestMistakes: [PlayerMatchSummary["biggestMistake"], PlayerMatchSummary["biggestMistake"]] = [null, null];
  let turningPoint: MatchReportResult["turningPoint"] = null;
  let totalPliesAnalyzed = 0;

  for (let i = 0; i < gameMoves.length; i++) {
    const mv = gameMoves[i];
    const seat = mv.playerIndex;
    const isValidPlay = mv.kind === "play" && !(mv.challenged && mv.challengeResult === "upheld");

    if ((mv.kind === "play" || mv.kind === "swap" || mv.kind === "pass") && mv.rackStr) {
      const rack = mv.rackStr.split("").filter((ch) => ch === "?" || (ch >= "A" && ch <= "Z"));
      if (rack.length > 0) {
        const res = analyzePosition({ board, kwg, evaluator, rack });
        const top = res.candidates[0];
        if (top) {
          totalPliesAnalyzed += 1;
          turnCounts[seat] += 1;

          let playedEq = 0;
          if (isValidPlay) {
            const matched = res.candidates.find((c) => sameMovePlacement(c, mv));
            if (matched) {
              playedEq = matched.totalEquity;
            } else {
              const leave = evaluator.getRemainingLeave(rack, mv.tilesPlaced ?? []);
              playedEq = mv.points + evaluator.calculateLeaveEquity(leave);
            }
            if ((mv.tilesPlaced?.length ?? 0) === 7) bingoCounts[seat] += 1;

            const prevBest = bestPlays[seat];
            if (!prevBest || playedEq > prevBest.equity) {
              bestPlays[seat] = {
                ply: i,
                turnNumber: i + 1,
                coord: mv.coord,
                word: mv.word,
                points: mv.points,
                equity: Number(playedEq.toFixed(1)),
              };
            }
          } else {
            // Pass / swap: approximate leave equity preserved
            playedEq = mv.kind === "pass" ? evaluator.calculateLeaveEquity(rack) : 0;
          }

          const loss = Math.max(0, Number((top.totalEquity - playedEq).toFixed(2)));
          lossTotals[seat] += loss;
          if (loss <= 0.75) bestCounts[seat] += 1;

          const mistakeCandidate = {
            ply: i,
            turnNumber: i + 1,
            playedWord: isValidPlay ? mv.word : mv.kind === "swap" ? "Swap" : "Pass",
            playedCoord: isValidPlay ? mv.coord : "-",
            playedPoints: isValidPlay ? mv.points : 0,
            bestWord: top.word,
            bestCoord: top.coord,
            bestPoints: top.score,
            equityLoss: Number(loss.toFixed(1)),
          };

          const curMax = biggestMistakes[seat];
          if (!curMax || mistakeCandidate.equityLoss > curMax.equityLoss) {
            biggestMistakes[seat] = mistakeCandidate;
          }
          if (!turningPoint || mistakeCandidate.equityLoss > turningPoint.equityLoss) {
            turningPoint = {
              ...mistakeCandidate,
              playerIndex: seat,
              playerName: seat === 0 ? playerOneName : playerTwoName,
            };
          }
        }
      }
    }

    if (isValidPlay && mv.tilesPlaced) {
      for (const tp of mv.tilesPlaced) {
        board.placeTile(tp.r, tp.c, tp.letter, !!tp.isBlank);
      }
    }
  }

  const buildPlayerSummary = (idx: 0 | 1, name: string): PlayerMatchSummary => {
    const n = turnCounts[idx];
    const avgLoss = n > 0 ? Number((lossTotals[idx] / n).toFixed(2)) : 0;
    const accuracyPct = n > 0 ? Math.round(Math.max(30, Math.min(100, 100 - avgLoss * 3.6))) : 100;
    const estimatedElo = Math.round(Math.max(850, Math.min(2350, 2220 - avgLoss * 62)));
    return {
      name,
      turnsAnalyzed: n,
      accuracyPct,
      avgEquityLoss: avgLoss,
      estimatedElo,
      bestPlaysCount: bestCounts[idx],
      bingosCount: bingoCounts[idx],
      bestPlay: bestPlays[idx],
      biggestMistake: biggestMistakes[idx],
    };
  };

  return {
    lexicon: kwg.name,
    totalPliesAnalyzed,
    players: [buildPlayerSummary(0, playerOneName), buildPlayerSummary(1, playerTwoName)],
    turningPoint,
    computeTimeMs: Number((performance.now() - t0).toFixed(1)),
  };
}
