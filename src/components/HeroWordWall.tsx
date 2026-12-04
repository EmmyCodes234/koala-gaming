"use client";

import { useState } from "react";
import {
  ArrowTileIcon,
  BlankTileIcon,
  BoardGridIcon,
  CheckTileIcon,
  ClockTileIcon,
  KoalaIcon,
  PairArrowsIcon,
  ScorePadIcon,
  SearchTileIcon,
  StarSquareIcon,
  TileBagIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";

type WordToken = {
  id: string;
  kind: "word" | "icon";
  label?: string;
  color: string;
  baseWeight: number;
  baseRound: number;
  popTag?: string;
  iconName?:
    | "star"
    | "koala"
    | "check"
    | "search"
    | "clock"
    | "board"
    | "trophy"
    | "arrowUp"
    | "pair"
    | "arrowRight"
    | "bag"
    | "score"
    | "blank";
};

const HERO_ROWS: WordToken[][] = [
  [
    { id: "r1-1", kind: "word", label: "Find", color: "#FF1F5A", baseWeight: 150, baseRound: 0, popTag: "2W" },
    { id: "r1-i1", kind: "icon", iconName: "star", color: "#FF1F5A", baseWeight: 400, baseRound: 50 },
    { id: "r1-2", kind: "word", label: "Bot", color: "#00C896", baseWeight: 140, baseRound: 10, popTag: "1850" },
    { id: "r1-i2", kind: "icon", iconName: "koala", color: "#00C896", baseWeight: 400, baseRound: 50 },
    { id: "r1-3", kind: "word", label: "Swap", color: "#0084FF", baseWeight: 900, baseRound: 100, popTag: "7" },
    { id: "r1-i3", kind: "icon", iconName: "check", color: "#0084FF", baseWeight: 400, baseRound: 50 },
    { id: "r1-4", kind: "word", label: "Play", color: "#FF8A00", baseWeight: 860, baseRound: 100, popTag: "3W" },
  ],
  [
    { id: "r2-2", kind: "word", label: "Chat", color: "#9E7B56", baseWeight: 170, baseRound: 0, popTag: "LIVE" },
    { id: "r2-i1", kind: "icon", iconName: "search", color: "#9E7B56", baseWeight: 400, baseRound: 50 },
    { id: "r2-3", kind: "word", label: "Bingo", color: "#FF1F5A", baseWeight: 900, baseRound: 100, popTag: "+50" },
    { id: "r2-amp", kind: "word", label: "&", color: "#FF1F5A", baseWeight: 860, baseRound: 100 },
    { id: "r2-4", kind: "word", label: "Score", color: "#00A8E8", baseWeight: 720, baseRound: 90, popTag: "469" },
    { id: "r2-i2", kind: "icon", iconName: "clock", color: "#00A8E8", baseWeight: 400, baseRound: 50 },
    { id: "r2-5", kind: "word", label: "Win", color: "#7C5CFF", baseWeight: 240, baseRound: 30, popTag: "#1" },
  ],
  [
    { id: "r3-1", kind: "word", label: "Draw", color: "#E5A500", baseWeight: 150, baseRound: 0, popTag: "7" },
    { id: "r3-i1", kind: "icon", iconName: "board", color: "#E5A500", baseWeight: 400, baseRound: 50 },
    { id: "r3-2", kind: "word", label: "Watch", color: "#00B86B", baseWeight: 900, baseRound: 100, popTag: "48" },
    { id: "r3-i2", kind: "icon", iconName: "trophy", color: "#00B86B", baseWeight: 400, baseRound: 50 },
    { id: "r3-3", kind: "word", label: "Rack", color: "#D900FF", baseWeight: 680, baseRound: 85, popTag: "Q10" },
    { id: "r3-i3", kind: "icon", iconName: "arrowUp", color: "#D900FF", baseWeight: 400, baseRound: 50 },
    { id: "r3-4", kind: "word", label: "Share", color: "#E11D48", baseWeight: 160, baseRound: 0, popTag: "LINK" },
  ],
  [
    { id: "r4-1", kind: "word", label: "Fast", color: "#00C896", baseWeight: 900, baseRound: 100, popTag: "3M" },
    { id: "r4-i1", kind: "icon", iconName: "pair", color: "#00C896", baseWeight: 400, baseRound: 50 },
    { id: "r4-2", kind: "word", label: "Clock", color: "#0084FF", baseWeight: 860, baseRound: 100, popTag: "18:00" },
    { id: "r4-i2", kind: "icon", iconName: "arrowRight", color: "#0084FF", baseWeight: 400, baseRound: 50 },
    { id: "r4-3", kind: "word", label: "Crowd", color: "#F38B00", baseWeight: 160, baseRound: 10, popTag: "CHAT" },
    { id: "r4-i3", kind: "icon", iconName: "bag", color: "#F38B00", baseWeight: 400, baseRound: 50 },
    { id: "r4-4", kind: "word", label: "Match", color: "#00B5D8", baseWeight: 700, baseRound: 90, popTag: "2L" },
  ],
  [
    { id: "r5-1", kind: "word", label: "Tile", color: "#9C7248", baseWeight: 880, baseRound: 100, popTag: "Z10" },
    { id: "r5-i1", kind: "icon", iconName: "score", color: "#9C7248", baseWeight: 400, baseRound: 50 },
    { id: "r5-2", kind: "word", label: "Rank", color: "#FF1F5A", baseWeight: 160, baseRound: 0, popTag: "2050" },
    { id: "r5-i2", kind: "icon", iconName: "blank", color: "#FF1F5A", baseWeight: 400, baseRound: 50 },
    { id: "r5-3", kind: "word", label: "Bag", color: "#00A8E8", baseWeight: 180, baseRound: 15, popTag: "51" },
    { id: "r5-hash", kind: "word", label: "#", color: "#00A8E8", baseWeight: 720, baseRound: 80 },
    { id: "r5-4", kind: "word", label: "Live", color: "#5B4BFF", baseWeight: 900, baseRound: 100, popTag: "NOW" },
  ],
];

function renderHeroIcon(name: WordToken["iconName"]) {
  const cls = "h-[0.68em] w-[0.68em] shrink-0";
  switch (name) {
    case "star":
      return <StarSquareIcon className={cls} />;
    case "koala":
      return <KoalaIcon className={cls} />;
    case "check":
      return <CheckTileIcon className={cls} />;
    case "search":
      return <SearchTileIcon className={cls} />;
    case "clock":
      return <ClockTileIcon className={cls} />;
    case "board":
      return <BoardGridIcon className={cls} />;
    case "trophy":
      return <TrophyTileIcon className={cls} />;
    case "arrowUp":
      return <ArrowTileIcon direction="up" className={cls} />;
    case "pair":
      return <PairArrowsIcon className={cls} />;
    case "arrowRight":
      return <ArrowTileIcon direction="right" className={cls} />;
    case "bag":
      return <TileBagIcon className={cls} />;
    case "score":
      return <ScorePadIcon className={cls} />;
    case "blank":
      return <BlankTileIcon className={cls} />;
    default:
      return null;
  }
}

export function HeroWordWall() {
  const [hoveredKey, setHoveredKey] = useState<{ row: number; col: number } | null>(null);
  const [popped, setPopped] = useState<{ id: string; tag: string; key: number } | null>(null);

  const handleTap = (token: WordToken) => {
    const tag = token.popTag ?? "GO";
    setPopped({ id: token.id, tag, key: Date.now() });
  };

  return (
    <section
      className="mx-auto flex w-full max-w-[1440px] flex-col justify-center px-3 pb-12 pt-2 sm:px-6 md:min-h-[calc(100vh-88px)] md:px-8 md:pb-16"
      onMouseLeave={() => setHoveredKey(null)}
    >
      <div className="flex select-none flex-col gap-1 leading-[0.88] tracking-[-0.04em] sm:gap-1.5 md:gap-1">
        {HERO_ROWS.map((row, rowIndex) => (
          <div
            key={rowIndex}
            style={{ animationDelay: `${rowIndex * 65}ms` }}
            className="animate-hero-row flex w-full items-center justify-between gap-x-0.5 text-[clamp(1.25rem,5.7vw,2.2rem)] sm:gap-x-1 sm:text-[clamp(2.1rem,6.7vw,6.8rem)] md:text-[clamp(3rem,6.9vw,7.1rem)]"
          >
            {row.map((token, colIndex) => {
              const isDirect =
                hoveredKey?.row === rowIndex && hoveredKey?.col === colIndex;
              const isNeighbor =
                hoveredKey !== null &&
                Math.abs(hoveredKey.row - rowIndex) <= 1 &&
                Math.abs(hoveredKey.col - colIndex) <= 1 &&
                !isDirect;

              if (token.kind === "icon") {
                return (
                  <button
                    key={token.id}
                    type="button"
                    aria-label={token.iconName}
                    onMouseEnter={() => setHoveredKey({ row: rowIndex, col: colIndex })}
                    onClick={() => handleTap(token)}
                    className="relative inline-flex cursor-pointer items-center justify-center transition-transform duration-200 ease-out"
                    style={{
                      color: token.color,
                      transform: isDirect
                        ? "scale(1.22) rotate(-10deg)"
                        : isNeighbor
                          ? "scale(1.08) rotate(5deg)"
                          : "scale(1) rotate(0deg)",
                    }}
                  >
                    {renderHeroIcon(token.iconName)}
                  </button>
                );
              }

              const targetWeight = isDirect
                ? token.baseWeight < 400
                  ? 900
                  : 140
                : isNeighbor
                  ? token.baseWeight < 400
                    ? 580
                    : 360
                  : token.baseWeight;

              const targetRound = isDirect
                ? token.baseRound < 50
                  ? 100
                  : 0
                : token.baseRound;

              return (
                <button
                  key={token.id}
                  type="button"
                  onMouseEnter={() => setHoveredKey({ row: rowIndex, col: colIndex })}
                  onClick={() => handleTap(token)}
                  className="relative cursor-pointer whitespace-nowrap transition-all duration-200 ease-out focus:outline-none"
                  style={{
                    color: token.color,
                    fontVariationSettings: `"wght" ${targetWeight}, "ROND" ${targetRound}`,
                    transform: isDirect
                      ? "scale(1.06)"
                      : isNeighbor
                        ? "scale(1.02)"
                        : "scale(1)",
                  }}
                >
                  {token.label}
                  {popped?.id === token.id && (
                    <span
                      key={popped.key}
                      className="animate-pop-badge pointer-events-none absolute left-1/2 top-0 z-20 rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold tracking-normal text-[#FFD200] shadow-md sm:text-xs"
                    >
                      {popped.tag}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
