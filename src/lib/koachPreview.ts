import { LETTER_SCORES } from "@/lib/ackee/constants";
import type { KoachMovePreview } from "@/lib/koach";

export type KoachPreviewMode = "both" | "best";

export interface KoachOverlayTile {
  letter: string;
  points: number;
  isBlank?: boolean;
}

export interface KoachBoardOverlay {
  ghostBoard: Record<string, KoachOverlayTile>;
  /** Best-move tiles whose square already holds a played tile with a different letter. */
  conflictBoard: Record<string, KoachOverlayTile>;
  /** Played tiles that the best move also uses on the same square. */
  sharedKeys: string[];
  /** Best-move tiles that collide with a different played tile. */
  conflicts: number;
}

interface BoardCellLike {
  letter: string;
  isBlank?: boolean;
}

/** True when the report actually has a second, different move to compare. */
export function hasDistinctBest(
  best: KoachMovePreview | null | undefined,
  played: KoachMovePreview | null | undefined,
): best is KoachMovePreview {
  if (!best) return false;
  if (!played) return true;
  return !(
    best.coord === played.coord &&
    best.word.toUpperCase() === played.word.toUpperCase() &&
    best.score === played.score
  );
}

/**
 * Build the best-move overlay against whatever board is currently displayed.
 * In "both" mode the played move is already on the board, so only best-move
 * tiles on empty squares become ghosts; shared squares become emerald rings.
 */
export function buildKoachBoardOverlay(params: {
  best: KoachMovePreview;
  mode: KoachPreviewMode;
  board: Record<string, BoardCellLike>;
}): KoachBoardOverlay {
  const ghostBoard: Record<string, KoachOverlayTile> = {};
  const conflictBoard: Record<string, KoachOverlayTile> = {};
  const sharedKeys: string[] = [];
  let conflicts = 0;

  for (const tile of params.best.tilesPlaced) {
    const key = `${tile.r},${tile.c}`;
    const existing = params.board[key];
    const rendered: KoachOverlayTile = {
      letter: tile.letter,
      points: tile.isBlank ? 0 : (LETTER_SCORES[tile.letter.toUpperCase()] ?? 0),
      isBlank: tile.isBlank,
    };
    if (existing) {
      if (
        params.mode === "both" &&
        existing.letter.toUpperCase() === tile.letter.toUpperCase()
      ) {
        sharedKeys.push(key);
      } else {
        conflicts += 1;
        conflictBoard[key] = rendered;
      }
      continue;
    }
    ghostBoard[key] = rendered;
  }

  return { ghostBoard, conflictBoard, sharedKeys, conflicts };
}
