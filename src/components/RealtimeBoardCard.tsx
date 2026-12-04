import { BONUS_MAP } from "@/lib/scrabbleData";
import type { BoardMap } from "@/server/gameStore";

export function RealtimeBoardCard({
  board,
  lastWordKeys = [],
}: {
  board: BoardMap;
  lastWordKeys?: string[];
}) {
  const lastSet = new Set(lastWordKeys);

  return (
    <div className="relative w-full overflow-hidden bg-[#1E1C19]">
      <div
        className="grid aspect-square w-full overflow-hidden bg-[#C7BFAE]"
        style={{
          gridTemplateColumns: "repeat(15, minmax(0, 1fr))",
          gridTemplateRows: "repeat(15, minmax(0, 1fr))",
        }}
      >
        {Array.from({ length: 15 * 15 }, (_, idx) => {
          const r = Math.floor(idx / 15);
          const c = idx % 15;
          const key = `${r},${c}`;
          const tile = board[key];
          const bonus = BONUS_MAP[key] ?? null;
          const isLast = lastSet.has(key);

          let cellBg = "#E4DDD0";
          if (bonus === "TW") cellBg = "#BD4B4B";
          else if (bonus === "DW" || bonus === "STAR") cellBg = "#DC9993";
          else if (bonus === "TL") cellBg = "#326F9E";
          else if (bonus === "DL") cellBg = "#86B6D4";

          const borderClasses = [
            c < 14 ? "border-r border-black/[0.14]" : "",
            r < 14 ? "border-b border-black/[0.14]" : "",
          ].join(" ");

          return (
            <div
              key={key}
              className={`relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden ${borderClasses}`}
              style={{
                backgroundColor: tile ? "#B8AF9C" : cellBg,
              }}
            >
              {tile ? (
                <div
                  className={`flex h-full w-full items-center justify-center rounded-[1.5px] text-[8.5px] font-extrabold leading-none tracking-tight select-none sm:text-[9px] ${
                    isLast
                      ? "bg-[linear-gradient(180deg,#FFD347_0%,#F5B800_100%)] text-[#161411] ring-1 ring-inset ring-[#C58E00] shadow-[inset_0_-1.5px_0_#AD7C00]"
                      : tile.isBlank
                        ? "bg-[linear-gradient(180deg,#F3ECD9_0%,#E2D6BA_100%)] text-[#4B4439] ring-1 ring-inset ring-[#BFB192] shadow-[inset_0_-1.5px_0_#B3A484]"
                        : "bg-[linear-gradient(180deg,#FFFDF8_0%,#F3E9D2_100%)] text-[#1A1815] ring-1 ring-inset ring-[#CFC1A4] shadow-[inset_0_-1.5px_0_#C2B393]"
                  }`}
                >
                  {tile.isBlank ? tile.letter.toLowerCase() : tile.letter}
                </div>
              ) : bonus === "STAR" ? (
                <svg
                  viewBox="0 0 12 12"
                  className="h-[58%] w-[58%] text-[#5C1B1B]/75"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M6 0.8L7.45 4.2L11.2 4.55L8.3 7L9.2 10.7L6 8.75L2.8 10.7L3.7 7L0.8 4.55L4.55 4.2Z"
                  />
                </svg>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px] bg-black/35" />
    </div>
  );
}
