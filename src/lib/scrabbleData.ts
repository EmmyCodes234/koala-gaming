import { LETTER_SCORES } from "@/lib/ackee/constants";

export type BonusType = "TW" | "DW" | "TL" | "DL" | "STAR" | null;

export const LETTER_POINTS: Record<string, number> = LETTER_SCORES;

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
    id: "pebble",
    name: "Pebble",
    handle: "PebbleBot",
    rating: 900,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-pebble.jpg",
    color: "#C9A227",
    tag: "Beginner",
    blurb: "Your first friendly opponent. Plays honest words, misses the fancy stuff, and is genuinely happy to lose.",
  },
  {
    id: "baloney",
    name: "Baloney",
    handle: "BaloneyBot",
    rating: 1100,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-baloney.jpg",
    color: "#A96A35",
    tag: "Bluffer",
    blurb: "Plays proper Scrabble, then occasionally invents a word and plays it with total conviction. Five-point challenge only — challenge at your own risk.",
  },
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
  {
    id: "mumin",
    name: "Mumin",
    handle: "MuminBot",
    rating: 2500,
    countryCode: "NG",
    avatarUrl: "/avatars/bot-mumin.jpg",
    color: "#0E7A5F",
    tag: "Champion",
    blurb:
      "Took four series off Santa Koalaus in the Twelve Doors — the only human to take more than one. Now he plays for Koala, permanently. Beat him if you can.",
  },
  {
    id: "santa",
    name: "Santa Koalaus",
    handle: "SantaBot",
    rating: 2600,
    countryCode: "AU",
    avatarUrl: "/avatars/bot-santa.png",
    color: "#C63548",
    tag: "Boss",
    blurb: "A deeper bag read and a longer endgame solve than Dropbear. He keeps the points.",
  },
] as const;

export type KoalaBot = (typeof KOALA_BOTS)[number];

export function getBotById(botId?: string | null): KoalaBot {
  return (
    KOALA_BOTS.find((b) => b.id === botId) ??
    KOALA_BOTS.find((b) => b.id === "dozey") ??
    KOALA_BOTS[0]
  );
}
