"use client";

import Link from "next/link";
import { useState } from "react";
import { playTactileCue } from "@/lib/soundEffects";

const LETTER_POINTS: Record<string, number> = {
  A: 1,
  B: 3,
  C: 3,
  D: 2,
  E: 1,
  F: 4,
  G: 2,
  H: 4,
  I: 1,
  J: 8,
  K: 5,
  L: 1,
  M: 3,
  N: 1,
  O: 1,
  P: 3,
  Q: 10,
  R: 1,
  S: 1,
  T: 1,
  U: 1,
  V: 4,
  W: 4,
  X: 8,
  Y: 4,
  Z: 10,
};

type BonusType = "TW" | "DW" | "TL" | "DL" | "STAR" | null;

interface ShowcaseTile {
  id?: string;
  letter: string;
  points: number;
  fresh?: boolean;
}

const SHOWCASE_RACK: ShowcaseTile[] = [
  { id: "r0", letter: "S", points: 1 },
  { id: "r1", letter: "P", points: 3 },
  { id: "r2", letter: "L", points: 1 },
  { id: "r3", letter: "A", points: 1 },
  { id: "r4", letter: "Y", points: 4 },
  { id: "r5", letter: "Z", points: 10 },
  { id: "r6", letter: "E", points: 1 },
];

// Suggested horizontal slot extending KOALA (7,5..9 -> 7,10 = S -> 7,14 = TW!)
const TARGET_SLOTS = ["7,10", "7,11", "7,12", "7,13", "7,14"] as const;

const TW_COORDS = new Set(["0,0", "0,7", "0,14", "7,0", "7,14", "14,0", "14,7", "14,14"]);
const DW_COORDS = new Set([
  "1,1", "2,2", "3,3", "4,4", "1,13", "2,12", "3,11", "4,10",
  "13,1", "12,2", "11,3", "10,4", "13,13", "12,12", "11,11", "10,10",
]);
const TL_COORDS = new Set([
  "1,5", "1,9", "5,1", "5,5", "5,9", "5,13",
  "9,1", "9,5", "9,9", "9,13", "13,5", "13,9",
]);
const DL_COORDS = new Set([
  "0,3", "0,11", "2,6", "2,8", "3,0", "3,7", "3,14",
  "6,2", "6,6", "6,8", "6,12", "7,3", "7,11",
  "8,2", "8,6", "8,8", "8,12", "11,0", "11,7", "11,14",
  "12,6", "12,8", "14,3", "14,11",
]);

function getBonus(r: number, c: number): BonusType {
  if (r === 7 && c === 7) return "STAR";
  const key = `${r},${c}`;
  if (TW_COORDS.has(key)) return "TW";
  if (DW_COORDS.has(key)) return "DW";
  if (TL_COORDS.has(key)) return "TL";
  if (DL_COORDS.has(key)) return "DL";
  return null;
}

function buildShowcaseBoard(): Record<string, ShowcaseTile> {
  const tiles: Record<string, ShowcaseTile> = {};
  const placeWord = (
    startR: number,
    startC: number,
    dir: "H" | "V",
    word: string,
    fresh = false,
  ) => {
    for (let i = 0; i < word.length; i++) {
      const r = dir === "H" ? startR : startR + i;
      const c = dir === "H" ? startC + i : startC;
      const letter = word[i];
      tiles[`${r},${c}`] = {
        letter,
        points: LETTER_POINTS[letter] ?? 1,
        fresh,
      };
    }
  };

  placeWord(7, 5, "H", "KOALA");
  placeWord(5, 6, "V", "SCORE");
  placeWord(5, 3, "H", "WINS");
  placeWord(9, 6, "H", "EVENT");
  placeWord(9, 10, "V", "TILE", true);

  return tiles;
}

const SHOWCASE_BOARD = buildShowcaseBoard();

function getBonusStyles(bonus: BonusType) {
  switch (bonus) {
    case "TW":
      return { bg: "bg-[#F31F44] text-white", label: "3W" };
    case "DW":
      return { bg: "bg-[#F7A3AF] text-[#141413]", label: "2W" };
    case "TL":
      return { bg: "bg-[#0074F2] text-white", label: "3L" };
    case "DL":
      return { bg: "bg-[#7FC9F9] text-[#141413]", label: "2L" };
    case "STAR":
      return { bg: "bg-[#F7A3AF] text-[#141413]", label: "★" };
    default:
      return { bg: "bg-[#EFEAD6] text-[#141413]", label: "" };
  }
}

export function ScrabbleBoardCard() {
  const [placed, setPlaced] = useState<Record<string, ShowcaseTile>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const usedIds = new Set(Object.values(placed).map((t) => t.id));
  const remainingRack = SHOWCASE_RACK.filter((t) => !usedIds.has(t.id));

  const placeAtKey = (key: string, tile: ShowcaseTile) => {
    if (SHOWCASE_BOARD[key]) return;
    playTactileCue("tile");
    setPlaced((prev) => ({
      ...prev,
      [key]: { ...tile, fresh: true },
    }));
    setSelectedId(null);
  };

  const handleBoardCellClick = (key: string) => {
    if (SHOWCASE_BOARD[key]) return;
    if (placed[key]) {
      playTactileCue("tick");
      setPlaced((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    const chosen =
      (selectedId && remainingRack.find((t) => t.id === selectedId)) || remainingRack[0];
    if (chosen) {
      placeAtKey(key, chosen);
    }
  };

  const handleRackTileClick = (tile: ShowcaseTile) => {
    // Next open slot or select tile
    const nextSlot = TARGET_SLOTS.find((k) => !placed[k]);
    if (!selectedId && nextSlot) {
      placeAtKey(nextSlot, tile);
      return;
    }
    playTactileCue("tick");
    setSelectedId((prev) => (prev === tile.id ? null : (tile.id ?? null)));
  };

  const extraPts = Object.entries(placed).reduce((sum, [key, tile]) => {
    const [r, c] = key.split(",").map(Number);
    const b = getBonus(r, c);
    const mult = b === "DL" ? 2 : b === "TL" ? 3 : 1;
    return sum + tile.points * mult;
  }, 0);
  const wordBonus = Object.keys(placed).some((k) => {
    const [r, c] = k.split(",").map(Number);
    return getBonus(r, c) === "TW";
  })
    ? 3
    : 1;
  const draftCount = Object.keys(placed).length;
  const previewScore = 142 + extraPts * wordBonus;

  return (
    <div
      aria-label="Interactive Koala Scrabble board preview"
      className="flex flex-col justify-between rounded-[28px] bg-[#FFD200] p-4 select-none sm:p-5"
    >
      {/* Top Showcase Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-[#141413] px-2.5 py-1 text-[11px] font-bold tracking-tight text-white">
            Try a move
          </span>
          <span className="hidden text-xs font-medium text-[#141413]/80 sm:inline">
            {draftCount > 0 ? "Tap placed tiles to return" : "Tap tiles to place on board"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#141413] tabular-nums shadow-xs">
          <span>Score</span>
          <span className="text-[#12B76A]">{previewScore}</span>
        </div>
      </div>

      {/* 15x15 Interactive Teaser Board */}
      <div className="mx-auto w-full max-w-[490px] rounded-[16px] bg-[#141413] p-1.5 shadow-sm">
        <div className="grid grid-cols-15 gap-[2px]">
          {Array.from({ length: 15 }).map((_, r) =>
            Array.from({ length: 15 }).map((__, c) => {
              const key = `${r},${c}`;
              const tile = SHOWCASE_BOARD[key] ?? placed[key];
              const isDrafted = Boolean(placed[key]);
              const isHintSlot = !tile && key === "7,10";
              const bonus = getBonus(r, c);
              const style = getBonusStyles(bonus);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleBoardCellClick(key)}
                  aria-label={`Board square ${String.fromCharCode(65 + c)}${r + 1}`}
                  className={`relative flex aspect-square cursor-pointer items-center justify-center rounded-[3px] text-[10px] font-bold transition ${
                    tile
                      ? isDrafted
                        ? "bg-[#229968] text-white ring-1 ring-[#4EE2A4]"
                        : tile.fresh
                          ? "bg-[#FFF8DF] text-[#141413] ring-1 ring-[#F5B800] shadow-[inset_0_-1px_0_rgba(20,20,19,0.2)]"
                          : "bg-[#FFFDF6] text-[#141413] shadow-[inset_0_-1px_0_rgba(20,20,19,0.2)]"
                      : isHintSlot
                        ? `${style.bg} ring-2 ring-[#F5B800]`
                        : `${style.bg} hover:brightness-95`
                  }`}
                >
                  {tile ? (
                    <div className="relative flex h-full w-full items-center justify-center">
                      <span className="text-[10px] leading-none font-extrabold sm:text-[12px]">
                        {tile.letter}
                      </span>
                      <span className="absolute right-[2px] bottom-[1px] text-[6px] leading-none font-bold opacity-75 sm:text-[7px]">
                        {tile.points}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[7px] leading-none font-bold opacity-85 sm:text-[8px]">
                      {style.label}
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {/* Interactive Showcase Rack Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-h-[42px] items-center gap-1 rounded-[12px] bg-[#141413]/12 px-2 py-1.5">
          {remainingRack.map((tile) => {
            const active = selectedId === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleRackTileClick(tile)}
                className={`relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] border bg-[#FFFDF6] text-[#141413] shadow-[0_2px_0_#C7B882] transition sm:h-8 sm:w-8 ${
                  active
                    ? "-translate-y-1 border-[#141413] ring-2 ring-[#141413]"
                    : "border-[#141413]/15 hover:-translate-y-0.5"
                }`}
              >
                <span className="text-xs leading-none font-extrabold sm:text-sm">
                  {tile.letter}
                </span>
                <span className="absolute right-[3px] bottom-[2px] text-[7px] leading-none font-bold opacity-70">
                  {tile.points}
                </span>
              </button>
            );
          })}
          {remainingRack.length === 0 && (
            <span className="px-2 text-[11px] font-bold text-[#141413]/80">All tiles placed!</span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold">
          {draftCount > 0 && (
            <button
              type="button"
              onClick={() => {
                playTactileCue("tick");
                setPlaced({});
                setSelectedId(null);
              }}
              className="cursor-pointer rounded-lg bg-white/80 px-2.5 py-1.5 text-[#141413] shadow-xs hover:bg-white"
            >
              Reset
            </button>
          )}
          <Link
            href="/play"
            className="rounded-lg bg-[#141413] px-3 py-1.5 text-white transition hover:bg-[#262421]"
          >
            Play live →
          </Link>
        </div>
      </div>
    </div>
  );
}
