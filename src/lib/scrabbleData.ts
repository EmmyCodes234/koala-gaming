export type BonusType = "TW" | "DW" | "TL" | "DL" | "STAR" | null;

export const LETTER_POINTS: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8,
  K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1,
  U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, "?": 0,
};

export const TILE_DISTRIBUTION: Record<string, number> = {
  A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1,
  K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6,
  U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1, "?": 2,
};

export const VOWELS = new Set(["A", "E", "I", "O", "U"]);

export const BONUS_MAP: Record<string, Exclude<BonusType, null>> = {};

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

addSymmetry([[0, 0], [0, 7], [7, 0]], "TW");
addSymmetry([[1, 1], [2, 2], [3, 3], [4, 4]], "DW");
addSymmetry([[1, 5], [5, 1], [5, 5]], "TL");
addSymmetry([[0, 3], [2, 6], [3, 0], [3, 7], [6, 2], [6, 6], [7, 3]], "DL");
BONUS_MAP["7,7"] = "STAR";

export const KOALA_BOTS = [
  {
    id: "dozey",
    name: "Dozey",
    handle: "DozeyBot",
    rating: 1250,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-dozey.jpg",
    color: "#87B3D1",
    tag: "Chill",
    blurb: "Casual club play. Takes the easy word, but punishes loose leaves now.",
  },
  {
    id: "bramble",
    name: "Bramble",
    handle: "BrambleBot",
    rating: 1600,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-bramble.jpg",
    color: "#229968",
    tag: "Tight",
    blurb: "Blocks your lanes and protects the rack like a club regular.",
  },
  {
    id: "gumleaf",
    name: "Gumleaf",
    handle: "GumleafBot",
    rating: 1950,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-gumleaf.jpg",
    color: "#F5B800",
    tag: "Sharp",
    blurb: "Tournament leaves, bingo awareness, and smart swaps.",
  },
  {
    id: "dropbear",
    name: "Dropbear",
    handle: "DropbearBot",
    rating: 2400,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-dropbear.jpg",
    color: "#E03E52",
    tag: "Boss",
    blurb: "Reads the bag, blocks your bingos, and owns the endgame. Almost nobody beats it.",
  },
] as const;

export type KoalaBot = (typeof KOALA_BOTS)[number];

export function getBotById(botId?: string | null): KoalaBot {
  return KOALA_BOTS.find((b) => b.id === botId) ?? KOALA_BOTS[1];
}
