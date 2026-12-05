import { LETTER_SCORES } from "@/lib/ackee/constants";
import { BONUS_MAP } from "@/lib/scrabbleData";

type ImageTile = { letter: string; isBlank?: boolean; points?: number };
type ImageBoard = Record<string, ImageTile>;

const COLORS = {
  frame: "#463829",
  grid: "#2b2620",
  empty: "#d8c9a5",
  tw: "#c0402f",
  dw: "#e08b7c",
  tl: "#3a74a6",
  dl: "#8fb6d6",
  star: "#c0402f",
  tile: "#f3e4c6",
  tileBorder: "#c9b48a",
  tileText: "#241a0f",
  tilePoints: "#5a4a34",
  lastMove: "#f5b800",
};

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  board: ImageBoard,
  size: number,
  lastWordKeys: string[] = [],
): void {
  const cell = size / 15;
  const lastSet = new Set(lastWordKeys);

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = COLORS.frame;
  ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const key = `${r},${c}`;
      const x = c * cell;
      const y = r * cell;
      const bonus = BONUS_MAP[key] ?? null;

      let bg = COLORS.empty;
      if (bonus === "TW" || bonus === "STAR") bg = COLORS.tw;
      else if (bonus === "DW") bg = COLORS.dw;
      else if (bonus === "TL") bg = COLORS.tl;
      else if (bonus === "DL") bg = COLORS.dl;

      ctx.fillStyle = bg;
      ctx.fillRect(x, y, cell, cell);
      ctx.strokeStyle = "rgba(0,0,0,0.18)";
      ctx.lineWidth = Math.max(1, size / 900);
      ctx.strokeRect(x, y, cell, cell);

      const tile = board[key];
      if (tile) {
        const pad = cell * 0.06;
        ctx.fillStyle = lastSet.has(key) ? COLORS.lastMove : COLORS.tile;
        ctx.fillRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
        ctx.strokeStyle = COLORS.tileBorder;
        ctx.lineWidth = Math.max(1, size / 1000);
        ctx.strokeRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);

        ctx.fillStyle = COLORS.tileText;
        ctx.font = `700 ${Math.round(cell * 0.52)}px Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const letter = tile.isBlank ? "" : tile.letter;
        ctx.fillText(letter, x + cell / 2, y + cell / 2);

        if (!tile.isBlank) {
          const pts = tile.points ?? LETTER_SCORES[tile.letter] ?? 0;
          ctx.fillStyle = COLORS.tilePoints;
          ctx.font = `700 ${Math.round(cell * 0.2)}px Arial, sans-serif`;
          ctx.textAlign = "right";
          ctx.textBaseline = "bottom";
          ctx.fillText(String(pts), x + cell - pad * 1.5, y + cell - pad * 1.2);
        }
      } else if (bonus) {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.font = `700 ${Math.round(cell * 0.22)}px Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const label =
          bonus === "STAR" ? "★" : bonus === "TW" ? "3W" : bonus === "DW" ? "2W" : bonus === "TL" ? "3L" : "2L";
        ctx.fillText(label, x + cell / 2, y + cell / 2);
      }
    }
  }
}

export function renderBoardCanvas(
  board: ImageBoard,
  size: number,
  lastWordKeys: string[] = [],
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) drawBoard(ctx, board, size, lastWordKeys);
  return canvas;
}
