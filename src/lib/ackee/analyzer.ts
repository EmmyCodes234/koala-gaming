import type { Board } from "./board";
import { TilePlacement } from "./constants";
import { Evaluator } from "./eval";
import type { KwgLexicon } from "./kwg";
import { KwgMoveGenerator } from "./movegen";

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
}

export interface PositionAnalysisResult {
  lexicon: string;
  rack: string[];
  totalLegalMoves: number;
  candidates: AnalysisCandidate[];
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
