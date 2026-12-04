"use client";

import { useMemo, useState } from "react";
import { StarSquareIcon } from "./ScrabbleIcons";

type BonusType = "TW" | "DW" | "TL" | "DL" | "STAR" | null;

type BoardTile = {
  letter: string;
  points: number;
  locked?: boolean;
};

type RackTile = {
  id: string;
  letter: string;
  points: number;
};

const LETTER_POINTS: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8,
  K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1,
  U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

const BONUS_MAP: Record<string, Exclude<BonusType, null>> = {};

function addSymmetry(coords: [number, number][], type: Exclude<BonusType, null>) {
  for (const [r, c] of coords) {
    const spots = [
      [r, c],
      [r, 14 - c],
      [14 - r, c],
      [14 - r, 14 - c],
    ];
    for (const [sr, sc] of spots) {
      BONUS_MAP[`${sr},${sc}`] = type;
    }
  }
}

addSymmetry(
  [
    [0, 0],
    [0, 7],
    [7, 0],
  ],
  "TW",
);
addSymmetry(
  [
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
  ],
  "DW",
);
addSymmetry(
  [
    [1, 5],
    [5, 1],
    [5, 5],
  ],
  "TL",
);
addSymmetry(
  [
    [0, 3],
    [2, 6],
    [3, 0],
    [3, 7],
    [6, 2],
    [6, 6],
    [7, 3],
  ],
  "DL",
);
BONUS_MAP["7,7"] = "STAR";

function makeInitialBoard(): Record<string, BoardTile> {
  const board: Record<string, BoardTile> = {};
  const placeWord = (row: number, col: number, dir: "H" | "V", word: string) => {
    for (let i = 0; i < word.length; i++) {
      const r = dir === "H" ? row : row + i;
      const c = dir === "H" ? col + i : col;
      const ch = word[i];
      board[`${r},${c}`] = {
        letter: ch,
        points: LETTER_POINTS[ch] ?? 1,
        locked: true,
      };
    }
  };

  placeWord(7, 5, "H", "KOALA");
  placeWord(5, 6, "V", "SCORE");
  placeWord(5, 3, "H", "WINS");
  placeWord(9, 6, "H", "EVENT");
  placeWord(9, 10, "V", "TILE");

  return board;
}

const DEFAULT_RACK: RackTile[] = [
  { id: "t1", letter: "B", points: 3 },
  { id: "t2", letter: "I", points: 1 },
  { id: "t3", letter: "N", points: 1 },
  { id: "t4", letter: "G", points: 2 },
  { id: "t5", letter: "O", points: 1 },
  { id: "t6", letter: "Z", points: 10 },
  { id: "t7", letter: "S", points: 1 },
];

const EXTRA_POOL = ["Q", "A", "E", "R", "T", "L", "D", "M", "P", "W", "K", "Y", "U", "C"];

export function ScrabbleBoardCard() {
  const [board, setBoard] = useState<Record<string, BoardTile>>(() => makeInitialBoard());
  const [rack, setRack] = useState<RackTile[]>(DEFAULT_RACK);
  const [selectedRackId, setSelectedRackId] = useState<string | null>("t1");
  const [totalScore, setTotalScore] = useState(142);

  const draftCoords = useMemo(
    () => Object.entries(board).filter(([, tile]) => !tile.locked),
    [board],
  );

  const draftPoints = useMemo(() => {
    if (draftCoords.length === 0) return 0;
    let sum = 0;
    let wordMult = 1;
    for (const [key, tile] of draftCoords) {
      const bonus = BONUS_MAP[key] ?? null;
      let letterPts = tile.points;
      if (bonus === "DL") letterPts *= 2;
      if (bonus === "TL") letterPts *= 3;
      if (bonus === "DW" || bonus === "STAR") wordMult *= 2;
      if (bonus === "TW") wordMult *= 3;
      sum += letterPts;
    }
    const bingo = draftCoords.length === 7 ? 50 : 0;
    return sum * wordMult + bingo;
  }, [draftCoords]);

  const handleCellClick = (r: number, c: number) => {
    const key = `${r},${c}`;
    const existing = board[key];

    if (existing) {
      if (existing.locked) return;
      setBoard((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      const returnedTile: RackTile = {
        id: `ret-${Date.now()}-${Math.random()}`,
        letter: existing.letter,
        points: existing.points,
      };
      setRack((prev) => [...prev, returnedTile]);
      setSelectedRackId(returnedTile.id);
      return;
    }

    const activeTile = rack.find((t) => t.id === selectedRackId) ?? rack[0];
    if (!activeTile) return;

    setBoard((prev) => ({
      ...prev,
      [key]: { letter: activeTile.letter, points: activeTile.points, locked: false },
    }));
    const remaining = rack.filter((t) => t.id !== activeTile.id);
    setRack(remaining);
    setSelectedRackId(remaining[0]?.id ?? null);
  };

  const handlePlayMove = () => {
    if (draftCoords.length === 0) return;
    setTotalScore((prev) => prev + draftPoints);
    setBoard((prev) => {
      const next: Record<string, BoardTile> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = { ...v, locked: true };
      }
      return next;
    });

    setRack((prev) => {
      const needed = Math.max(0, 7 - prev.length);
      const drawn: RackTile[] = Array.from({ length: needed }, (_, i) => {
        const ch = EXTRA_POOL[Math.floor(Math.random() * EXTRA_POOL.length)];
        return {
          id: `draw-${Date.now()}-${i}`,
          letter: ch,
          points: LETTER_POINTS[ch] ?? 1,
        };
      });
      const updated = [...prev, ...drawn];
      setSelectedRackId(updated[0]?.id ?? null);
      return updated;
    });
  };

  const handleShuffle = () => {
    setRack((prev) => [...prev].sort(() => Math.random() - 0.5));
  };

  const handleClear = () => {
    const returned: RackTile[] = draftCoords.map(([, tile], idx) => ({
      id: `clr-${Date.now()}-${idx}`,
      letter: tile.letter,
      points: tile.points,
    }));
    setBoard((prev) => {
      const next: Record<string, BoardTile> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v.locked) next[k] = v;
      }
      return next;
    });
    setRack((prev) => {
      const merged = [...prev, ...returned];
      setSelectedRackId(merged[0]?.id ?? null);
      return merged;
    });
  };

  return (
    <div className="flex flex-col justify-between rounded-[28px] bg-[#FFD200] p-4 sm:p-5">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#111111] px-3 py-1 text-xs font-bold text-[#FFD200]">
            Try a move
          </span>
          <span className="text-xs font-semibold text-[#111111]/80">
            Tap a tile, tap a square
          </span>
        </div>
        <div className="flex items-center gap-2 tabular-nums">
          {draftPoints > 0 && (
            <span className="rounded-full bg-[#1ED760] px-2.5 py-0.5 text-xs font-bold text-[#111111]">
              +{draftPoints}
            </span>
          )}
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#111111]">
            Score {totalScore}
          </span>
        </div>
      </div>

      {/* 15x15 Official Scrabble Board */}
      <div className="rounded-[18px] bg-[#1E1E1E] p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.14)] sm:p-2">
        <div
          className="grid aspect-square w-full grid-cols-15 gap-[1.5px] sm:gap-[2px]"
          style={{ gridTemplateColumns: "repeat(15, minmax(0, 1fr))" }}
        >
          {Array.from({ length: 15 * 15 }, (_, index) => {
            const r = Math.floor(index / 15);
            const c = index % 15;
            const key = `${r},${c}`;
            const bonus = BONUS_MAP[key] ?? null;
            const tile = board[key];

            let bg = "#EDE7D5";
            let textColor = "#6B6251";
            let bonusLabel = "";

            if (bonus === "TW") {
              bg = "#FF1F5A";
              textColor = "#FFFFFF";
              bonusLabel = "3W";
            } else if (bonus === "DW" || bonus === "STAR") {
              bg = "#FF99B4";
              textColor = "#7A0A28";
              bonusLabel = "2W";
            } else if (bonus === "TL") {
              bg = "#0084FF";
              textColor = "#FFFFFF";
              bonusLabel = "3L";
            } else if (bonus === "DL") {
              bg = "#67C6FF";
              textColor = "#063C66";
              bonusLabel = "2L";
            }

            if (tile) {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCellClick(r, c)}
                  aria-label={`${tile.letter} tile`}
                  className={`relative flex aspect-square items-center justify-center rounded-[3px] transition sm:rounded-[4px] ${
                    tile.locked
                      ? "bg-[#FFF5D6] text-[#111111] shadow-[inset_0_-1.5px_0_rgba(0,0,0,0.18)]"
                      : "cursor-pointer bg-[#1ED760] text-[#111111] ring-1 ring-[#111111] shadow-sm"
                  }`}
                >
                  <span className="text-[9px] font-extrabold leading-none sm:text-[12px]">
                    {tile.letter}
                  </span>
                  <span className="absolute bottom-[1px] right-[1.5px] text-[5px] font-bold leading-none tabular-nums opacity-75 sm:text-[6.5px]">
                    {tile.points}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleCellClick(r, c)}
                aria-label={`Row ${r + 1} Column ${c + 1}${bonusLabel ? ` ${bonusLabel}` : ""}`}
                className="flex aspect-square cursor-pointer items-center justify-center rounded-[2.5px] transition hover:brightness-95 sm:rounded-[3.5px]"
                style={{ backgroundColor: bg, color: textColor }}
              >
                {bonus === "STAR" ? (
                  <StarSquareIcon className="h-[68%] w-[68%] text-[#7A0A28]" />
                ) : bonusLabel ? (
                  <span className="text-[6px] font-extrabold leading-none tracking-tight sm:text-[7.5px]">
                    {bonusLabel}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Playable 7-Tile Rack + Actions */}
      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#111111] px-2.5 py-2">
          {rack.length === 0 ? (
            <span className="px-3 py-1.5 text-xs font-semibold text-white/70">
              All tiles placed
            </span>
          ) : (
            rack.map((tile) => {
              const isSelected = tile.id === selectedRackId;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedRackId(tile.id)}
                  className={`relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-[#FFF5D6] text-[#111111] transition sm:h-10 sm:w-10 ${
                    isSelected
                      ? "-translate-y-1.5 ring-2 ring-[#FFD200] shadow-md"
                      : "hover:-translate-y-0.5"
                  }`}
                >
                  <span className="text-base font-extrabold leading-none">{tile.letter}</span>
                  <span className="absolute bottom-1 right-1 text-[8px] font-bold leading-none tabular-nums text-[#555555]">
                    {tile.points}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={handleShuffle}
            className="rounded-full bg-white/80 px-3 py-2 text-xs font-bold text-[#111111] transition hover:bg-white"
          >
            Shuffle
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={draftCoords.length === 0}
            className="rounded-full bg-white/80 px-3 py-2 text-xs font-bold text-[#111111] transition hover:bg-white disabled:opacity-40"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handlePlayMove}
            disabled={draftCoords.length === 0}
            className="rounded-full bg-[#111111] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#2A2A2A] disabled:opacity-40"
          >
            Play
          </button>
        </div>
      </div>
    </div>
  );
}
