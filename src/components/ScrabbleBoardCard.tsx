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
  letter: string;
  points: number;
  fresh?: boolean;
}

const SHOWCASE_RACK: ShowcaseTile[] = [
  { letter: "B", points: 3 },
  { letter: "I", points: 1 },
  { letter: "N", points: 1 },
  { letter: "G", points: 2 },
  { letter: "O", points: 1 },
  { letter: "Z", points: 10 },
  { letter: "S", points: 1 },
];

const TW_COORDS = new Set([
  "0,0",
  "0,7",
  "0,14",
  "7,0",
  "7,14",
  "14,0",
  "14,7",
  "14,14",
]);

const DW_COORDS = new Set([
  "1,1",
  "2,2",
  "3,3",
  "4,4",
  "1,13",
  "2,12",
  "3,11",
  "4,10",
  "13,1",
  "12,2",
  "11,3",
  "10,4",
  "13,13",
  "12,12",
  "11,11",
  "10,10",
]);

const TL_COORDS = new Set([
  "1,5",
  "1,9",
  "5,1",
  "5,5",
  "5,9",
  "5,13",
  "9,1",
  "9,5",
  "9,9",
  "9,13",
  "13,5",
  "13,9",
]);

const DL_COORDS = new Set([
  "0,3",
  "0,11",
  "2,6",
  "2,8",
  "3,0",
  "3,7",
  "3,14",
  "6,2",
  "6,6",
  "6,8",
  "6,12",
  "7,3",
  "7,11",
  "8,2",
  "8,6",
  "8,8",
  "8,12",
  "11,0",
  "11,7",
  "11,14",
  "12,6",
  "12,8",
  "14,3",
  "14,11",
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
  return (
    <div
      aria-label="Static Koala Scrabble board preview"
      className="flex flex-col justify-between rounded-[28px] bg-[#FFD200] p-4 select-none sm:p-5"
    >
      {/* Top Showcase Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-[#141413] px-2.5 py-1 text-[11px] font-bold tracking-tight text-white">
            Clubroom board
          </span>
          <span className="hidden text-xs font-medium text-[#141413]/75 sm:inline">
            CSW24 · 10m Rapid preview
          </span>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#141413] tabular-nums shadow-xs">
          <span>Score</span>
          <span className="text-[#12B76A]">142</span>
        </div>
      </div>

      {/* 15x15 Static Mockup Board */}
      <div className="mx-auto w-full max-w-[490px] rounded-[16px] bg-[#141413] p-1.5 shadow-sm">
        <div className="grid grid-cols-15 gap-[2px]">
          {Array.from({ length: 15 }).map((_, r) =>
            Array.from({ length: 15 }).map((__, c) => {
              const key = `${r},${c}`;
              const tile = SHOWCASE_BOARD[key];
              const bonus = getBonus(r, c);
              const style = getBonusStyles(bonus);

              return (
                <div
                  key={key}
                  className={`relative flex aspect-square items-center justify-center rounded-[3px] text-[10px] font-bold ${
                    tile
                      ? tile.fresh
                        ? "bg-[#FFF8DF] text-[#141413] ring-1 ring-[#F5B800] shadow-[inset_0_-1px_0_rgba(20,20,19,0.2)]"
                        : "bg-[#FFFDF6] text-[#141413] shadow-[inset_0_-1px_0_rgba(20,20,19,0.2)]"
                      : style.bg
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
                </div>
              );
            }),
          )}
        </div>
      </div>

      {/* Static Showcase Rack Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
        <div
          aria-hidden="true"
          className="flex items-center gap-1 rounded-[12px] bg-[#141413]/12 px-2 py-1.5"
        >
          {SHOWCASE_RACK.map((tile, idx) => (
            <div
              key={`${tile.letter}-${idx}`}
              className="relative flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#141413]/15 bg-[#FFFDF6] text-[#141413] shadow-[0_2px_0_#C7B882] sm:h-8 sm:w-8"
            >
              <span className="text-xs leading-none font-extrabold sm:text-sm">
                {tile.letter}
              </span>
              <span className="absolute right-[3px] bottom-[2px] text-[7px] leading-none font-bold opacity-70">
                {tile.points}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold text-[#141413]/80">
          <span className="rounded-lg bg-white/80 px-2.5 py-1.5 tabular-nums shadow-xs">
            76 tiles in bag
          </span>
          <span className="hidden rounded-lg bg-[#141413] px-2.5 py-1.5 text-white sm:inline-block">
            Live 15×15
          </span>
        </div>
      </div>
    </div>
  );
}
