"use client";

import { memo } from "react";
import { BOARD_THEMES, tileStyleClassName } from "@/lib/preferences";
import { BONUS_MAP } from "@/lib/scrabbleData";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import type { BoardMap } from "@/server/gameStore";
import { StarSquareIcon } from "./ScrabbleIcons";

export interface GhostBoardTile {
  letter: string;
  points: number;
  isBlank?: boolean;
}

export const LiveGameBoard = memo(function LiveGameBoard({
  board,
  ghostBoard = {},
  lastWordKeys = [],
  aimCell = null,
  interactive = false,
  flipped = false,
  blindfold = false,
  highlightKeys = [],
  highlightTone = "sky",
  onCellClick,
  onTileDrop,
  onDraftDragStart,
  draftTitle,
  forceLastMoveHighlight = false,
}: {
  board: BoardMap;
  ghostBoard?: Record<string, GhostBoardTile>;
  lastWordKeys?: string[];
  aimCell?: { r: number; c: number; dir: "H" | "V" } | null;
  interactive?: boolean;
  /** Rotate the board 180° for the second player's perspective. */
  flipped?: boolean;
  /** Hide tile letters (blindfold practice). */
  blindfold?: boolean;
  /** Squares to outline, e.g. hooks or threats. */
  highlightKeys?: string[];
  highlightTone?: "sky" | "emerald" | "amber";
  onCellClick?: (row: number, col: number) => void;
  onTileDrop?: (row: number, col: number, e: React.DragEvent<HTMLButtonElement>) => void;
  onDraftDragStart?: (key: string, e: React.DragEvent<HTMLButtonElement>) => void;
  /** Tooltip shown on uncommitted tiles, e.g. how to withdraw them. */
  draftTitle?: string;
  /** Outline the last move even when the viewer disabled that preference. */
  forceLastMoveHighlight?: boolean;
}) {
  const [prefs] = useKoalaPreferences();
  const theme = BOARD_THEMES[prefs.boardTheme];
  const tileSurfaceClass = tileStyleClassName(prefs.tileStyle);
  const lastSet =
    prefs.highlightLastMove || forceLastMoveHighlight
      ? new Set(lastWordKeys)
      : new Set<string>();
  const highlightSet = new Set(highlightKeys);
  const highlightRing =
    highlightTone === "emerald"
      ? "ring-emerald"
      : highlightTone === "amber"
        ? "ring-gold"
        : "ring-sky";
  const cols = Array.from({ length: 15 }, (_, i) => String.fromCharCode(65 + i));

  return (
    <div
      className="w-full rounded-[12px] border border-line p-1.5 shadow-card sm:p-2"
      style={{ backgroundColor: theme.frameBg }}
    >
      {/* Column labels A-O */}
      {prefs.showBoardCoords && (
        <div
          className="mb-0.5 grid pl-[13px] text-center text-[8px] font-bold tracking-wide text-white/45 sm:pl-[17px] sm:text-[9.5px]"
          style={{ gridTemplateColumns: "repeat(15, minmax(0, 1fr))" }}
        >
          {(flipped ? [...cols].reverse() : cols).map((col) => (
            <span key={col}>{col}</span>
          ))}
        </div>
      )}

      <div className="flex items-stretch gap-0.5 sm:gap-1">
        {/* Row numbers 1-15 */}
        {prefs.showBoardCoords && (
          <div
            className="grid w-[12px] shrink-0 items-center text-right text-[7.5px] font-bold tabular-nums text-white/45 sm:w-[15px] sm:text-[9.5px]"
            style={{ gridTemplateRows: "repeat(15, minmax(0, 1fr))" }}
          >
            {Array.from({ length: 15 }, (_, r) => (
              <span key={r}>{flipped ? 15 - r : r + 1}</span>
            ))}
          </div>
        )}

        {/* 15x15 Board Squares */}
        <div
          className="relative grid aspect-square flex-1 overflow-visible rounded-[8px] border border-black/30"
          style={{
            backgroundColor: theme.gridBg,
            gridTemplateColumns: "repeat(15, minmax(0, 1fr))",
            gridTemplateRows: "repeat(15, minmax(0, 1fr))",
          }}
        >
          {Array.from({ length: 15 * 15 }, (_, idx) => {
            const dr = Math.floor(idx / 15);
            const dc = idx % 15;
            const r = flipped ? 14 - dr : dr;
            const c = flipped ? 14 - dc : dc;
            const key = `${r},${c}`;
            const bonus = BONUS_MAP[key] ?? null;
            const tile = board[key];
            const ghost = !tile ? ghostBoard[key] : undefined;
            const isLastMove = lastSet.has(key);
            const isAim = aimCell && aimCell.r === r && aimCell.c === c;
            const isHighlight = highlightSet.has(key);
            const seamClasses = `${dc < 14 ? "border-r border-black/[0.15]" : ""} ${
              dr < 14 ? "border-b border-black/[0.15]" : ""
            }`;

            let bg = theme.cellBg;
            let textColor = theme.cellText;
            let bonusLabel = "";

            if (bonus === "TW") {
              bg = theme.twBg;
              textColor = "#FFF8F7";
              bonusLabel = "3W";
            } else if (bonus === "DW" || bonus === "STAR") {
              bg = theme.dwBg;
              textColor = "#5C1B1B";
              bonusLabel = "2W";
            } else if (bonus === "TL") {
              bg = theme.tlBg;
              textColor = "#F4F9FD";
              bonusLabel = "3L";
            } else if (bonus === "DL") {
              bg = theme.dlBg;
              textColor = "#143752";
              bonusLabel = "2L";
            }

            if (tile) {
              const isDraft = !tile.locked;
              const shapeClass = tile.isBlank
                ? "rounded-full"
                : "rounded-[3px] sm:rounded-[4px]";
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!interactive}
                  draggable={interactive && isDraft}
                  onDragStart={(e) => interactive && isDraft && onDraftDragStart?.(key, e)}
                  onDragOver={(e) => interactive && e.preventDefault()}
                  onDrop={(e) => interactive && onTileDrop?.(r, c, e)}
                  onClick={() => interactive && onCellClick?.(r, c)}
                  title={isDraft ? draftTitle : undefined}
                  aria-label={`${tile.letter}${tile.isBlank ? " blank" : ""} tile`}
                  className={`relative flex min-h-0 min-w-0 items-center justify-center p-[1px] ${seamClasses}`}
                  style={{ backgroundColor: theme.gridBg }}
                >
                  <span
                    className={`relative flex h-full w-full items-center justify-center ${shapeClass} ${
                      isDraft
                        ? "koala-tile-draft cursor-pointer"
                        : isLastMove
                          ? "koala-tile-gold"
                          : tileSurfaceClass
                    }`}
                  >
                    <span className="text-[9.5px] font-extrabold leading-none sm:text-[12.5px]">
                      {blindfold ? "•" : tile.letter}
                    </span>
                    {!tile.isBlank && !blindfold && (
                      <span className="absolute right-[1.5px] bottom-[1px] text-[5px] font-bold leading-none tabular-nums opacity-65 sm:text-[6px]">
                        {tile.points}
                      </span>
                    )}
                  </span>
                </button>
              );
            }

            if (ghost) {
              return (
                <div
                  key={key}
                  className={`relative flex min-h-0 min-w-0 items-center justify-center p-[1px] ${seamClasses}`}
                  style={{ backgroundColor: bg }}
                >
                  <span
                    className={`relative flex h-full w-full items-center justify-center ${
                      ghost.isBlank ? "rounded-full" : "rounded-[3px] sm:rounded-[4px]"
                    } koala-tile-ghost`}
                  >
                    <span className="text-[9.5px] font-extrabold leading-none sm:text-[12.5px]">
                      {blindfold ? "•" : ghost.letter}
                    </span>
                    {!ghost.isBlank && !blindfold && (
                      <span className="absolute right-[1.5px] bottom-[1px] text-[5px] font-bold leading-none tabular-nums opacity-80 sm:text-[6px]">
                        {ghost.points}
                      </span>
                    )}
                  </span>
                </div>
              );
            }

            return (
              <button
                key={key}
                type="button"
                disabled={!interactive}
                onDragOver={(e) => interactive && e.preventDefault()}
                onDrop={(e) => interactive && onTileDrop?.(r, c, e)}
                onClick={() => interactive && onCellClick?.(r, c)}
                aria-label={`Row ${r + 1} Column ${c + 1}`}
                className={`relative flex min-h-0 min-w-0 items-center justify-center ${seamClasses} ${
                  interactive ? "cursor-pointer hover:brightness-95" : "cursor-default"
                } ${isAim ? "ring-2 ring-gold ring-inset" : ""} ${
                  isHighlight && !isAim ? `ring-2 ring-inset ${highlightRing}` : ""
                }`}
                style={{ backgroundColor: bg, color: textColor }}
              >
                {isAim ? (
                  <span
                    className="flex h-[74%] w-[74%] items-center justify-center rounded-[3px] bg-[#181715]/85 text-[11px] font-extrabold text-[#F5B800] sm:text-xs"
                    aria-hidden="true"
                  >
                    {aimCell.dir === "H" ? "→" : "↓"}
                  </span>
                ) : bonus === "STAR" ? (
                  <StarSquareIcon className="h-[62%] w-[62%] text-[#5C1B1B]" />
                ) : bonusLabel ? (
                  <span className="text-[5.5px] font-extrabold leading-none tracking-tight sm:text-[7px]">
                    {bonusLabel}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
