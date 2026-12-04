import { MULTIPLIER_GRID, SQ_3W, TilePlacement } from "./constants";
import type { Board } from "./board";
import type { KlvLexicon } from "./klv";

const BASE_LEAVE_VALUES: Record<string, number> = {
  "?": 25.0, S: 8.5, Z: 4.0, R: 3.2, E: 3.0, N: 2.5, T: 2.4,
  D: 2.0, L: 1.8, A: 1.5, I: 1.0, C: 0.8, H: 0.5, M: 0.4,
  P: 0.2, O: 0.0, B: -1.2, F: -1.5, G: -1.6, K: -1.8, W: -2.5,
  U: -3.0, Y: -3.2, J: -3.5, X: -3.8, V: -5.0, Q: -7.5,
};

const VOWELS = new Set(["A", "E", "I", "O", "U"]);

export class Evaluator {
  klv: KlvLexicon | null;

  constructor(klv: KlvLexicon | null = null) {
    this.klv = klv;
  }

  getRemainingLeave(fullRack: string[], tilesPlaced: TilePlacement[]): string[] {
    const leave = [...fullRack];
    for (let i = 0; i < tilesPlaced.length; i++) {
      const placed = tilesPlaced[i];
      const target = placed.isBlank ? "?" : placed.letter.toUpperCase();
      const idx = leave.indexOf(target);
      if (idx !== -1) leave.splice(idx, 1);
    }
    return leave;
  }

  calculateLeaveEquity(leaveTiles: string[]): number {
    if (leaveTiles.length === 0) return 0;

    if (this.klv && this.klv.isLoaded && leaveTiles.length <= 6) {
      return this.klv.getLeaveEquity(leaveTiles);
    }

    let equity = 0;
    let vowelCount = 0;
    let consonantCount = 0;
    const tileCounts: Record<string, number> = {};
    let hasQ = false;
    let hasU = false;

    for (let i = 0; i < leaveTiles.length; i++) {
      const t = leaveTiles[i].toUpperCase();
      equity += BASE_LEAVE_VALUES[t] ?? 0;
      tileCounts[t] = (tileCounts[t] ?? 0) + 1;

      if (VOWELS.has(t)) vowelCount++;
      else if (t !== "?") consonantCount++;

      if (t === "Q") hasQ = true;
      if (t === "U") hasU = true;
    }

    const totalLetters = vowelCount + consonantCount;
    if (totalLetters >= 3) {
      if (vowelCount === 0) equity -= 7.0;
      else if (vowelCount === totalLetters) equity -= 8.0;
      else if (vowelCount >= 4) equity -= (vowelCount - 3) * 3.5;
      else if (consonantCount >= 5) equity -= (consonantCount - 4) * 2.5;
    }

    for (const [letter, count] of Object.entries(tileCounts)) {
      if (count >= 2) {
        if (letter === "I") equity -= 5.0 * (count - 1);
        else if (letter === "U") equity -= 6.0 * (count - 1);
        else if (letter === "V") equity -= 7.0 * (count - 1);
        else if (letter === "O") equity -= 4.5 * (count - 1);
        else if (letter === "E") equity -= 1.5 * (count - 1);
        else if (letter === "S") equity -= 0.5 * (count - 1);
        else equity -= 3.0 * (count - 1);
      }
    }

    if (hasQ && !hasU) equity -= 4.0;

    const leaveStr = [...leaveTiles].sort().join("");
    if (leaveStr.includes("ERS") || leaveStr.includes("INR") || leaveStr.includes("RET")) {
      equity += 3.5;
    }

    return equity;
  }
}

export class FloaterDangerEvaluator {
  evaluateDanger(
    boardAfter: Board,
    tilesPlaced: TilePlacement[],
    moveScore: number,
    scoreMargin = 0,
  ): number {
    let fdiScore = 0;

    for (const tile of tilesPlaced) {
      fdiScore += this.check3WRays(boardAfter, tile.r, tile.c);
      const openNeighbors = this.countOpenNeighbors(boardAfter, tile.r, tile.c);
      if (openNeighbors >= 3) fdiScore += 4.5;
      if (tile.letter === "Q" || tile.letter === "Z" || tile.letter === "X" || tile.letter === "J") {
        fdiScore += openNeighbors * 3.5;
      }
    }

    let lambda = 0.35;
    if (scoreMargin > 60) lambda = 0.75;
    else if (scoreMargin > 20) lambda = 0.5;
    else if (scoreMargin < -30) lambda = 0.15;

    if (moveScore >= 55 || tilesPlaced.length >= 7) {
      lambda *= 0.2;
    }

    return Number((fdiScore * lambda).toFixed(2));
  }

  private check3WRays(board: Board, r: number, c: number): number {
    let danger = 0;
    const rays: [number, number][] = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    for (const [dr, dc] of rays) {
      let nr = r + dr;
      let nc = c + dc;
      let dist = 1;
      while (nr >= 0 && nr < 15 && nc >= 0 && nc < 15) {
        if (board.hasTile(nr, nc)) break;
        if (MULTIPLIER_GRID[nr * 15 + nc] === SQ_3W && dist >= 2 && dist <= 7) {
          danger += (8 - dist) * 4.0;
        }
        nr += dr;
        nc += dc;
        dist++;
      }
    }
    return danger;
  }

  private countOpenNeighbors(board: Board, r: number, c: number): number {
    let open = 0;
    if (r > 0 && !board.hasTile(r - 1, c)) open++;
    if (r < 14 && !board.hasTile(r + 1, c)) open++;
    if (c > 0 && !board.hasTile(r, c - 1)) open++;
    if (c < 14 && !board.hasTile(r, c + 1)) open++;
    return open;
  }
}

export class AsymmetricDeadZoneEvaluator {
  private readonly QUADRANTS = [
    { r0: 0, r1: 6, c0: 0, c1: 6 },
    { r0: 0, r1: 6, c0: 8, c1: 14 },
    { r0: 8, r1: 14, c0: 0, c1: 6 },
    { r0: 8, r1: 14, c0: 8, c1: 14 },
  ];

  private analyzeBoard(board: Board) {
    return this.QUADRANTS.map((quad) => {
      let tileCount = 0;
      let anchorCount = 0;
      let maxOpenSpan = 0;

      for (let r = quad.r0; r <= quad.r1; r++) {
        let span = 0;
        for (let c = quad.c0; c <= quad.c1; c++) {
          if (board.hasTile(r, c)) {
            tileCount++;
            span = 0;
          } else {
            span++;
            if (span > maxOpenSpan) maxOpenSpan = span;
            if (
              (r > 0 && board.hasTile(r - 1, c)) ||
              (r < 14 && board.hasTile(r + 1, c)) ||
              (c > 0 && board.hasTile(r, c - 1)) ||
              (c < 14 && board.hasTile(r, c + 1))
            ) {
              anchorCount++;
            }
          }
        }
      }

      return {
        isDeadZone: tileCount >= 6 && maxOpenSpan < 5 && anchorCount <= 3,
        isRunway: maxOpenSpan >= 6 && anchorCount >= 1,
      };
    });
  }

  evaluateAsymmetricEquity(
    boardBefore: Board,
    boardAfter: Board,
    scoreSpread = 0,
    unseenCount = 50,
  ): number {
    if (unseenCount <= 7) return 0;

    const beforeStats = this.analyzeBoard(boardBefore);
    const afterStats = this.analyzeBoard(boardAfter);

    let dzBefore = 0;
    let dzAfter = 0;
    let rwBefore = 0;
    let rwAfter = 0;

    for (let i = 0; i < 4; i++) {
      if (beforeStats[i].isDeadZone) dzBefore++;
      if (afterStats[i].isDeadZone) dzAfter++;
      if (beforeStats[i].isRunway) rwBefore++;
      if (afterStats[i].isRunway) rwAfter++;
    }

    let mod = 0;
    if (dzAfter > dzBefore && rwAfter >= 1) mod += 2.5;

    if (scoreSpread >= 25) {
      const factor = Math.min((scoreSpread - 20) / 40, 1.5);
      if (rwAfter < rwBefore) mod += 2.0 * factor;
      if (dzAfter > dzBefore) mod += 2.0 * factor;
      if (rwAfter > rwBefore) mod -= 3.5 * factor;
    } else if (scoreSpread <= -25) {
      const factor = Math.min((-scoreSpread - 20) / 40, 1.5);
      if (rwAfter > rwBefore) mod += 2.5 * factor;
      if (dzAfter > dzBefore) mod -= 2.0 * factor;
    }

    return mod;
  }
}
