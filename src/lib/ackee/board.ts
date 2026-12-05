import {
  ALL_LETTERS_MASK,
  BINGO_BONUS,
  codeToChar,
  LETTER_SCORES,
  MULTIPLIER_GRID,
  SQ_2L,
  SQ_2W,
  SQ_3L,
  SQ_3W,
  SQ_START,
  TilePlacement,
} from "./constants";
import type { KwgLexicon } from "./kwg";

export interface BoardCell {
  letter: string;
  isBlank: boolean;
  score: number;
}

export class Board {
  grid: (BoardCell | null)[] = new Array(225).fill(null);
  rowBitboards = new Uint16Array(15);
  colBitboards = new Uint16Array(15);
  crossChecksH = new Uint32Array(225).fill(ALL_LETTERS_MASK);
  crossChecksV = new Uint32Array(225).fill(ALL_LETTERS_MASK);
  crossScoresH = new Int16Array(225).fill(0);
  crossScoresV = new Int16Array(225).fill(0);
  isEmpty = true;
  totalTilesPlaced = 0;

  static fromRecord(
    boardRecord: Record<string, { letter: string; isBlank?: boolean; locked?: boolean }>,
  ): Board {
    const b = new Board();
    for (const [key, tile] of Object.entries(boardRecord)) {
      if (tile.locked === false) continue;
      const [rStr, cStr] = key.split(",");
      const r = Number(rStr);
      const c = Number(cStr);
      if (r >= 0 && r < 15 && c >= 0 && c < 15) {
        b.placeTile(r, c, tile.letter, !!tile.isBlank);
      }
    }
    return b;
  }

  clone(): Board {
    const b = new Board();
    for (let i = 0; i < 225; i++) {
      if (this.grid[i]) b.grid[i] = { ...this.grid[i]! };
    }
    b.rowBitboards.set(this.rowBitboards);
    b.colBitboards.set(this.colBitboards);
    b.crossChecksH.set(this.crossChecksH);
    b.crossChecksV.set(this.crossChecksV);
    b.crossScoresH.set(this.crossScoresH);
    b.crossScoresV.set(this.crossScoresV);
    b.isEmpty = this.isEmpty;
    b.totalTilesPlaced = this.totalTilesPlaced;
    return b;
  }

  placeTile(r: number, c: number, letter: string, isBlank = false): void {
    const idx = r * 15 + c;
    const upper = letter.toUpperCase();
    const blankBool = !!isBlank;
    if (!this.grid[idx]) {
      this.totalTilesPlaced++;
    }
    this.grid[idx] = {
      letter: upper,
      isBlank: blankBool,
      score: blankBool ? 0 : (LETTER_SCORES[upper] ?? 0),
    };
    this.rowBitboards[r] |= 1 << c;
    this.colBitboards[c] |= 1 << r;
    this.isEmpty = false;
  }

  removeTile(r: number, c: number): void {
    if (r < 0 || r >= 15 || c < 0 || c >= 15) return;
    const idx = r * 15 + c;
    if (!this.grid[idx]) return;
    this.grid[idx] = null;
    this.rowBitboards[r] &= ~(1 << c);
    this.colBitboards[c] &= ~(1 << r);
    this.totalTilesPlaced = Math.max(0, this.totalTilesPlaced - 1);
    this.isEmpty = this.totalTilesPlaced === 0;
  }

  hasTile(r: number, c: number): boolean {
    if (r < 0 || r >= 15 || c < 0 || c >= 15) return false;
    return (this.rowBitboards[r] & (1 << c)) !== 0;
  }

  getTile(r: number, c: number): BoardCell | null {
    if (r < 0 || r >= 15 || c < 0 || c >= 15) return null;
    return this.grid[r * 15 + c];
  }

  getAnchors(isHorizontal: boolean): [number, number][] {
    const anchors: [number, number][] = [];
    if (this.isEmpty) {
      anchors.push([7, 7]);
      return anchors;
    }

    if (isHorizontal) {
      for (let r = 0; r < 15; r++) {
        const row = this.rowBitboards[r];
        const up = r > 0 ? this.rowBitboards[r - 1] : 0;
        const down = r < 14 ? this.rowBitboards[r + 1] : 0;
        let anchorMask = ((row << 1) | (row >> 1) | up | down) & ~row & 0x7fff;

        while (anchorMask !== 0) {
          const lsb = anchorMask & -anchorMask;
          const c = Math.clz32(lsb) ^ 31;
          anchors.push([r, c]);
          anchorMask &= anchorMask - 1;
        }
      }
    } else {
      for (let c = 0; c < 15; c++) {
        const col = this.colBitboards[c];
        const left = c > 0 ? this.colBitboards[c - 1] : 0;
        const right = c < 14 ? this.colBitboards[c + 1] : 0;
        let anchorMask = ((col << 1) | (col >> 1) | left | right) & ~col & 0x7fff;

        while (anchorMask !== 0) {
          const lsb = anchorMask & -anchorMask;
          const r = Math.clz32(lsb) ^ 31;
          anchors.push([r, c]);
          anchorMask &= anchorMask - 1;
        }
      }
    }

    return anchors;
  }

  updateCrossChecks(kwg: KwgLexicon): void {
    this.crossChecksH.fill(ALL_LETTERS_MASK);
    this.crossChecksV.fill(ALL_LETTERS_MASK);
    this.crossScoresH.fill(0);
    this.crossScoresV.fill(0);

    if (this.isEmpty) return;

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const idx = r * 15 + c;
        if (this.hasTile(r, c)) continue;

        if (this.hasTile(r - 1, c) || this.hasTile(r + 1, c)) {
          let validMask = 0;
          let prefix = "";
          let suffix = "";
          let staticCrossScore = 0;

          let pr = r - 1;
          while (pr >= 0 && this.hasTile(pr, c)) pr--;
          for (let row = pr + 1; row < r; row++) {
            const t = this.getTile(row, c)!;
            prefix += t.letter;
            staticCrossScore += t.score;
          }

          let sr = r + 1;
          while (sr < 15 && this.hasTile(sr, c)) {
            const t = this.getTile(sr, c)!;
            suffix += t.letter;
            staticCrossScore += t.score;
            sr++;
          }

          for (let letterCode = 0; letterCode < 26; letterCode++) {
            const ch = codeToChar(letterCode);
            if (kwg.contains(prefix + ch + suffix)) {
              validMask |= 1 << letterCode;
            }
          }

          this.crossChecksH[idx] = validMask;
          this.crossScoresH[idx] = staticCrossScore;
        }

        if (this.hasTile(r, c - 1) || this.hasTile(r, c + 1)) {
          let validMask = 0;
          let prefix = "";
          let suffix = "";
          let staticCrossScore = 0;

          let pc = c - 1;
          while (pc >= 0 && this.hasTile(r, pc)) pc--;
          for (let col = pc + 1; col < c; col++) {
            const t = this.getTile(r, col)!;
            prefix += t.letter;
            staticCrossScore += t.score;
          }

          let sc = c + 1;
          while (sc < 15 && this.hasTile(r, sc)) {
            const t = this.getTile(r, sc)!;
            suffix += t.letter;
            staticCrossScore += t.score;
            sc++;
          }

          for (let letterCode = 0; letterCode < 26; letterCode++) {
            const ch = codeToChar(letterCode);
            if (kwg.contains(prefix + ch + suffix)) {
              validMask |= 1 << letterCode;
            }
          }

          this.crossChecksV[idx] = validMask;
          this.crossScoresV[idx] = staticCrossScore;
        }
      }
    }
  }

  scoreMove(move: {
    startRow: number;
    startCol: number;
    isHorizontal: boolean;
    word: string;
    tilesPlaced: TilePlacement[];
  }): number {
    const { startRow, startCol, isHorizontal, tilesPlaced } = move;
    let mainWordScore = 0;
    let wordMultiplier = 1;
    let totalCrossScore = 0;
    let placedCount = 0;

    let r = startRow;
    let c = startCol;

    for (let i = 0; i < move.word.length; i++) {
      const idx = r * 15 + c;
      const existing = this.grid[idx];
      const mul = MULTIPLIER_GRID[idx];

      if (existing) {
        mainWordScore += existing.score;
      } else {
        placedCount++;
        const placed = tilesPlaced.find((p) => p.r === r && p.c === c);
        const letterScore = placed && placed.isBlank ? 0 : (LETTER_SCORES[move.word[i]] ?? 0);

        if (mul === SQ_2L) mainWordScore += letterScore * 2;
        else if (mul === SQ_3L) mainWordScore += letterScore * 3;
        else mainWordScore += letterScore;

        if (mul === SQ_2W || mul === SQ_START) wordMultiplier *= 2;
        else if (mul === SQ_3W) wordMultiplier *= 3;

        const hasPerp = isHorizontal
          ? this.hasTile(r - 1, c) || this.hasTile(r + 1, c)
          : this.hasTile(r, c - 1) || this.hasTile(r, c + 1);

        if (hasPerp) {
          const staticCross = isHorizontal ? this.crossScoresH[idx] : this.crossScoresV[idx];
          let crossLetterScore = letterScore;
          let crossWordMul = 1;

          if (mul === SQ_2L) crossLetterScore *= 2;
          else if (mul === SQ_3L) crossLetterScore *= 3;

          if (mul === SQ_2W || mul === SQ_START) crossWordMul *= 2;
          else if (mul === SQ_3W) crossWordMul *= 3;

          totalCrossScore += (staticCross + crossLetterScore) * crossWordMul;
        }
      }

      if (isHorizontal) c++;
      else r++;
    }

    let finalScore = mainWordScore * wordMultiplier + totalCrossScore;
    if (placedCount >= 7) {
      finalScore += BINGO_BONUS;
    }

    return finalScore;
  }
}
