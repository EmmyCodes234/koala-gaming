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
  tileBlank: "#e7d9ba",
  tileBorder: "#c9b48a",
  tileBlankBorder: "#a68f63",
  tileText: "#241a0f",
  tileBlankText: "#7d6c4f",
  tilePoints: "#5a4a34",
  lastMove: "#f5b800",
};

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  board: ImageBoard,
  size: number,
  lastWordKeys: string[] = [],
  origin: { x: number; y: number } = { x: 0, y: 0 },
): void {
  const cell = size / 15;
  const lastSet = new Set(lastWordKeys);
  const ox = origin.x;
  const oy = origin.y;

  ctx.clearRect(ox, oy, size, size);
  ctx.fillStyle = COLORS.frame;
  ctx.fillRect(ox, oy, size, size);

  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const key = `${r},${c}`;
      const x = ox + c * cell;
      const y = oy + r * cell;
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
        const tx = x + pad;
        const ty = y + pad;
        const tw = cell - pad * 2;
        const isBlank = !!tile.isBlank;
        const isLast = lastSet.has(key);
        const radius = Math.min(cell * 0.14, tw / 2);

        ctx.fillStyle = isLast ? COLORS.lastMove : isBlank ? COLORS.tileBlank : COLORS.tile;
        roundedRectPath(ctx, tx, ty, tw, tw, radius);
        ctx.fill();
        ctx.strokeStyle = isBlank ? COLORS.tileBlankBorder : COLORS.tileBorder;
        ctx.lineWidth = Math.max(1, size / 1000);
        if (isBlank) ctx.setLineDash([cell * 0.14, cell * 0.09]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Soft top highlight so tiles read as physical pieces at export size.
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        roundedRectPath(ctx, tx + tw * 0.08, ty + tw * 0.06, tw * 0.84, tw * 0.3, radius * 0.7);
        ctx.fill();

        ctx.fillStyle = isBlank ? COLORS.tileBlankText : COLORS.tileText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (isBlank) {
          // Blanks render as the letter they were played as, muted + italic,
          // so they never look like empty squares.
          const raw = (tile.letter ?? "").toUpperCase();
          const letter = /^[A-Z]$/.test(raw) ? raw : "?";
          ctx.font = `italic 600 ${Math.round(cell * 0.5)}px Georgia, serif`;
          ctx.fillText(letter, x + cell / 2, y + cell / 2 + cell * 0.02);
        } else {
          ctx.font = `700 ${Math.round(cell * 0.52)}px Arial, sans-serif`;
          ctx.fillText(tile.letter, x + cell / 2, y + cell / 2);
        }

        const pts = isBlank ? 0 : (tile.points ?? LETTER_SCORES[tile.letter] ?? 0);
        ctx.fillStyle = COLORS.tilePoints;
        ctx.font = `700 ${Math.round(cell * 0.2)}px Arial, sans-serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(String(pts), x + cell - pad * 1.5, y + cell - pad * 1.2);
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
