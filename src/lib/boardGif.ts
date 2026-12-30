import { drawBoard } from "@/lib/boardImage";
import { buildBoardAtPly } from "@/lib/gcg";
import { buildAdaptivePalette, encodeGif, quantizeFrameAdaptive } from "@/lib/gif";
import type { MoveLogItem } from "@/server/gameStore";

/**
 * HD board GIF exports with a presentation frame: player handles and live
 * scores up top, the last move captioned below, and the board rendered
 * large on a Koala-green stage. Colour goes through an adaptive palette
 * built from the frames themselves, so flat board colours survive intact.
 */
export const BOARD_GIF_WIDTH = 720;
export const BOARD_GIF_HEIGHT = 900;

const BOARD_SIZE = 648;
const BOARD_X = (BOARD_GIF_WIDTH - BOARD_SIZE) / 2;
const BOARD_Y = 150;
const MAX_FRAMES = 48;
const TARGET_SAMPLES = 90_000;

export interface BoardGifPlayer {
  handle?: string | null;
  name?: string | null;
}

export interface BoardGifResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  frameCount: number;
}

interface FrameInput {
  board: ReturnType<typeof buildBoardAtPly>["board"];
  lastWordKeys: string[];
  p1Score: number;
  p2Score: number;
  lastMoveText: string;
  lastMoverIndex: 0 | 1 | null;
}

function playerLabel(player: BoardGifPlayer | undefined, index: 0 | 1, moves: MoveLogItem[]): string {
  const handle = (player?.handle ?? "").trim().replace(/^@/, "");
  if (handle) return `@${handle}`;
  const fromMove = moves.find((m) => m.playerIndex === index)?.playerHandle?.trim();
  if (fromMove) return `@${fromMove.replace(/^@/, "")}`;
  const name = (player?.name ?? "").trim();
  return name || `Player ${index + 1}`;
}

function lastMoveCaption(mv: MoveLogItem | undefined, players: [BoardGifPlayer, BoardGifPlayer], moves: MoveLogItem[]): string {
  if (!mv) return "Opening position";
  const who = playerLabel(players[mv.playerIndex === 1 ? 1 : 0], mv.playerIndex === 1 ? 1 : 0, moves);
  switch (mv.kind) {
    case "play": {
      const word = (mv.word || mv.hookedWord || (mv.wordsFormed ?? []).join(" / ")).trim();
      return word ? `${who} · ${word} +${mv.points}` : `${who} · +${mv.points}`;
    }
    case "pass":
      return `${who} · pass`;
    case "swap":
      return `${who} · exchange`;
    case "challenge":
      return `${who} · challenge ${mv.challengeResult === "upheld" ? "upheld" : "denied"}`;
    case "overtime":
      return `${who} · overtime`;
    default:
      return who;
  }
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startPx: number,
  style: string,
): number {
  let px = startPx;
  const fontFor = (n: number) => `${style} ${n}px Arial, sans-serif`;
  ctx.font = fontFor(px);
  while (px > 12 && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = fontFor(px);
  }
  return px;
}

function drawFrame(ctx: CanvasRenderingContext2D, frame: FrameInput, labels: [string, string]): void {
  // Stage
  const bg = ctx.createLinearGradient(0, 0, 0, BOARD_GIF_HEIGHT);
  bg.addColorStop(0, "#0e4a34");
  bg.addColorStop(1, "#07271b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BOARD_GIF_WIDTH, BOARD_GIF_HEIGHT);

  const padX = 36;
  const halfW = (BOARD_GIF_WIDTH - padX * 2 - 64) / 2;
  const leader: 0 | 1 | null =
    frame.p1Score === frame.p2Score ? null : frame.p1Score > frame.p2Score ? 0 : 1;

  // Header: handle over score, per side; leader's score in gold.
  const sides: Array<{ index: 0 | 1; label: string; score: number; align: "left" | "right"; x: number }> = [
    { index: 0, label: labels[0], score: frame.p1Score, align: "left", x: padX },
    { index: 1, label: labels[1], score: frame.p2Score, align: "right", x: BOARD_GIF_WIDTH - padX },
  ];
  for (const side of sides) {
    const isRight = side.align === "right";
    ctx.textAlign = side.align;
    ctx.textBaseline = "alphabetic";
    const handlePx = fitFontSize(ctx, side.label, halfW, 36, "700");
    ctx.font = `700 ${handlePx}px Arial, sans-serif`;
    ctx.fillStyle = "#fff6e5";
    ctx.fillText(side.label, side.x, 52);

    ctx.font = "800 46px Arial, sans-serif";
    ctx.fillStyle = leader === side.index ? "#f5b800" : "#e9dfc9";
    ctx.fillText(String(side.score), side.x, 106);

    if (frame.lastMoverIndex === side.index) {
      const dotX = isRight ? side.x - 14 : side.x + 14;
      ctx.beginPath();
      ctx.arc(dotX, 122, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#f5b800";
      ctx.fill();
    }
  }

  ctx.textAlign = "center";
  ctx.font = "italic 700 30px Georgia, serif";
  ctx.fillStyle = "rgba(233,223,201,0.65)";
  ctx.fillText("vs", BOARD_GIF_WIDTH / 2, 62);

  ctx.fillStyle = "rgba(245,184,0,0.45)";
  ctx.fillRect(padX, 132, BOARD_GIF_WIDTH - padX * 2, 3);

  // Board
  drawBoard(ctx, frame.board, BOARD_SIZE, frame.lastWordKeys, { x: BOARD_X, y: BOARD_Y });

  // Caption band
  const captionY = BOARD_Y + BOARD_SIZE;
  ctx.fillStyle = "rgba(245,184,0,0.35)";
  ctx.fillRect(padX, captionY + 16, BOARD_GIF_WIDTH - padX * 2, 2);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const captionPx = fitFontSize(ctx, frame.lastMoveText, BOARD_GIF_WIDTH - padX * 2 - 170, 31, "600");
  ctx.font = `600 ${captionPx}px Arial, sans-serif`;
  ctx.fillStyle = "#f3ead9";
  ctx.fillText(frame.lastMoveText, padX, captionY + 64);

  ctx.textAlign = "right";
  ctx.font = "600 22px Arial, sans-serif";
  ctx.fillStyle = "rgba(157,184,168,0.85)";
  ctx.fillText("koalas.lol", BOARD_GIF_WIDTH - padX, captionY + 64);
}

function framePlies(totalMoves: number, maxFrames: number): number[] {
  if (totalMoves <= 0) return [0];
  const step = Math.max(1, Math.ceil(totalMoves / Math.max(1, maxFrames - 3)));
  const plies: number[] = [0];
  for (let ply = step; ply <= totalMoves; ply += step) plies.push(ply);
  if (plies[plies.length - 1] !== totalMoves) plies.push(totalMoves);
  // Hold the final position briefly.
  plies.push(totalMoves, totalMoves);
  return plies;
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function buildBoardGif(
  moves: MoveLogItem[],
  playerOne: BoardGifPlayer,
  playerTwo: BoardGifPlayer,
  opts: { maxFrames?: number; onProgress?: (fraction: number) => void } = {},
): Promise<BoardGifResult> {
  const labels: [string, string] = [
    playerLabel(playerOne, 0, moves),
    playerLabel(playerTwo, 1, moves),
  ];
  const plies = framePlies(moves.length, opts.maxFrames ?? MAX_FRAMES);
  const inputs: FrameInput[] = plies.map((ply) => {
    const view = buildBoardAtPly(moves, ply);
    const mv = ply > 0 ? moves[ply - 1] : undefined;
    return {
      board: view.board,
      lastWordKeys: view.lastWordKeys,
      p1Score: view.p1Score,
      p2Score: view.p2Score,
      lastMoveText: lastMoveCaption(mv, [playerOne, playerTwo], moves),
      lastMoverIndex: mv ? (mv.playerIndex === 1 ? 1 : 0) : null,
    };
  });

  const canvas = document.createElement("canvas");
  canvas.width = BOARD_GIF_WIDTH;
  canvas.height = BOARD_GIF_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const totalPixels = BOARD_GIF_WIDTH * BOARD_GIF_HEIGHT;
  const stride = Math.max(1, Math.ceil((totalPixels * inputs.length) / TARGET_SAMPLES));

  // Pass 1: sample colours for the adaptive palette.
  const samples: number[] = [];
  for (let i = 0; i < inputs.length; i++) {
    drawFrame(ctx, inputs[i], labels);
    const data = ctx.getImageData(0, 0, BOARD_GIF_WIDTH, BOARD_GIF_HEIGHT).data;
    for (let p = 0; p < totalPixels; p += stride) {
      samples.push((data[p * 4] << 16) | (data[p * 4 + 1] << 8) | data[p * 4 + 2]);
    }
    if (i % 8 === 7) {
      opts.onProgress?.((i + 1) / (inputs.length * 2));
      await tick();
    }
  }
  const palette = buildAdaptivePalette(samples);
  samples.length = 0;

  // Pass 2: render again and quantize against the palette.
  const cache = new Map<number, number>();
  const frames: { indices: Uint8Array }[] = [];
  for (let i = 0; i < inputs.length; i++) {
    drawFrame(ctx, inputs[i], labels);
    const data = ctx.getImageData(0, 0, BOARD_GIF_WIDTH, BOARD_GIF_HEIGHT).data;
    frames.push({ indices: quantizeFrameAdaptive(data, totalPixels, palette, cache) });
    opts.onProgress?.(0.5 + (i + 1) / (inputs.length * 2));
    if (i % 8 === 7) await tick();
  }

  const bytes = encodeGif(frames, BOARD_GIF_WIDTH, BOARD_GIF_HEIGHT, 50, palette);
  opts.onProgress?.(1);
  return { bytes, width: BOARD_GIF_WIDTH, height: BOARD_GIF_HEIGHT, frameCount: frames.length };
}
