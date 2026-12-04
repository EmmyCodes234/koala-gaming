export const BOARD_SIZE = 15;
export const BINGO_BONUS = 50;
export const MAX_RACK_SIZE = 7;

export const LETTER_SCORES: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1,
  J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1,
  S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, "?": 0,
};

export const TILE_BAG_DISTRIBUTION: Record<string, number> = {
  A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9,
  J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6,
  S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1, "?": 2,
};

export const SQ_NORMAL = 0;
export const SQ_2L = 1;
export const SQ_3L = 2;
export const SQ_2W = 3;
export const SQ_3W = 4;
export const SQ_START = 5;

export const MULTIPLIER_GRID = new Uint8Array(225);

(function initMultiplierGrid() {
  const coords3W: [number, number][] = [
    [0, 0], [0, 7], [0, 14],
    [7, 0],         [7, 14],
    [14, 0], [14, 7], [14, 14],
  ];
  for (const [r, c] of coords3W) MULTIPLIER_GRID[r * 15 + c] = SQ_3W;

  const coords2W: [number, number][] = [
    [1, 1], [2, 2], [3, 3], [4, 4],
    [1, 13], [2, 12], [3, 11], [4, 10],
    [13, 1], [12, 2], [11, 3], [10, 4],
    [13, 13], [12, 12], [11, 11], [10, 10],
  ];
  for (const [r, c] of coords2W) MULTIPLIER_GRID[r * 15 + c] = SQ_2W;

  MULTIPLIER_GRID[7 * 15 + 7] = SQ_START;

  const coords3L: [number, number][] = [
    [1, 5], [1, 9],
    [5, 1], [5, 5], [5, 9], [5, 13],
    [9, 1], [9, 5], [9, 9], [9, 13],
    [13, 5], [13, 9],
  ];
  for (const [r, c] of coords3L) MULTIPLIER_GRID[r * 15 + c] = SQ_3L;

  const coords2L: [number, number][] = [
    [0, 3], [0, 11],
    [2, 6], [2, 8],
    [3, 0], [3, 7], [3, 14],
    [6, 2], [6, 6], [6, 8], [6, 12],
    [7, 3], [7, 11],
    [8, 2], [8, 6], [8, 8], [8, 12],
    [11, 0], [11, 7], [11, 14],
    [12, 6], [12, 8],
    [14, 3], [14, 11],
  ];
  for (const [r, c] of coords2L) MULTIPLIER_GRID[r * 15 + c] = SQ_2L;
})();

export const ALL_LETTERS_MASK = (1 << 26) - 1;
export const COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"];

export function codeToChar(code: number): string {
  return String.fromCharCode(65 + code);
}

export function formatCoord(row: number, col: number, isHorizontal: boolean): string {
  return isHorizontal ? `${row + 1}${COLS[col]}` : `${COLS[col]}${row + 1}`;
}

export interface TilePlacement {
  r: number;
  c: number;
  letter: string;
  isBlank: boolean;
}

export interface AckeeCandidateMove {
  key: string;
  word: string;
  hookedWord: string;
  startRow: number;
  startCol: number;
  isHorizontal: boolean;
  tilesPlaced: TilePlacement[];
  coord: string;
  score: number;
  leave?: string;
  leaveEquity?: number;
  totalEquity?: number;
}
