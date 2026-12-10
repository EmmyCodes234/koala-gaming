import type { DictionaryName } from "./gameFormat";
import { KOALA_BOTS } from "./scrabbleData";

/** The always-on arena board. Shared by the server and the Watch page. */
export const ARENA_MATCHUPS: {
  slot: number;
  aliasId: string;
  bot1: string;
  bot2: string;
  dict: DictionaryName;
  minutes: number;
}[] = [
  { slot: 1, aliasId: "arena-1", bot1: "santa", bot2: "dropbear", dict: "CSW24", minutes: 10 },
];

/** Old arena links still point at the main event. */
export function arenaSlotForAlias(id: string): number | null {
  const spec = ARENA_MATCHUPS.find((item) => item.aliasId === id);
  if (spec) return spec.slot;
  if (id === "arena-2" || id === "arena-3") return 1;
  return null;
}

// ---------------------------------------------------------------- head-to-head

export const ARENA_RECENT_LIMIT = 12;

export interface ArenaGameResult {
  id: string;
  santaScore: number;
  dropbearScore: number;
  at: number;
}

export type ArenaWinner = "santa" | "dropbear" | "draw";

export interface ArenaSummary {
  games: number;
  santaWins: number;
  dropbearWins: number;
  draws: number;
  santaPoints: number;
  dropbearPoints: number;
  biggestMargin: number;
  biggestMarginWinner: "santa" | "dropbear" | null;
  /** Newest first. */
  lastResults: ArenaGameResult[];
  updatedAt: number;
}

export function emptyArenaSummary(): ArenaSummary {
  return {
    games: 0,
    santaWins: 0,
    dropbearWins: 0,
    draws: 0,
    santaPoints: 0,
    dropbearPoints: 0,
    biggestMargin: 0,
    biggestMarginWinner: null,
    lastResults: [],
    updatedAt: 0,
  };
}

export function arenaWinner(result: ArenaGameResult): ArenaWinner {
  if (result.santaScore === result.dropbearScore) return "draw";
  return result.santaScore > result.dropbearScore ? "santa" : "dropbear";
}

/** Add one finished game to a summary without mutating the input. */
export function appendArenaResult(
  summary: ArenaSummary | null | undefined,
  result: ArenaGameResult,
): ArenaSummary {
  const base = summary ?? emptyArenaSummary();
  const winner = arenaWinner(result);
  const margin = Math.abs(result.santaScore - result.dropbearScore);
  const marginWinner: "santa" | "dropbear" | null =
    winner === "draw" ? null : winner;
  const beatsRecord = margin > base.biggestMargin;

  return {
    games: base.games + 1,
    santaWins: base.santaWins + (winner === "santa" ? 1 : 0),
    dropbearWins: base.dropbearWins + (winner === "dropbear" ? 1 : 0),
    draws: base.draws + (winner === "draw" ? 1 : 0),
    santaPoints: base.santaPoints + result.santaScore,
    dropbearPoints: base.dropbearPoints + result.dropbearScore,
    biggestMargin: beatsRecord ? margin : base.biggestMargin,
    biggestMarginWinner: beatsRecord ? marginWinner : base.biggestMarginWinner,
    lastResults: [result, ...base.lastResults].slice(0, ARENA_RECENT_LIMIT),
    updatedAt: Math.max(base.updatedAt, result.at),
  };
}

/** Rebuild totals from a batch of finished games, oldest first. */
export function buildArenaSummary(results: ArenaGameResult[]): ArenaSummary {
  return [...results]
    .sort((a, b) => a.at - b.at)
    .reduce<ArenaSummary>((summary, result) => appendArenaResult(summary, result), emptyArenaSummary());
}

/** Current run of consecutive results, newest first. */
export function arenaStreak(summary: ArenaSummary): { winner: ArenaWinner | null; count: number } {
  const [first] = summary.lastResults;
  if (!first) return { winner: null, count: 0 };
  const winner = arenaWinner(first);
  let count = 0;
  for (const result of summary.lastResults) {
    if (arenaWinner(result) !== winner) break;
    count += 1;
  }
  return { winner, count };
}

const ARENA_ACCENTS: Record<number, string> = {
  1: "#F5B800",
};

export interface ArenaSlotMeta {
  slot: number;
  name: string;
  blurb: string;
  accent: string;
}

export function arenaMetaForSlot(slot: number | null | undefined): ArenaSlotMeta | null {
  if (slot == null) return null;
  const spec = ARENA_MATCHUPS.find((item) => item.slot === slot);
  if (!spec) return null;
  const first = KOALA_BOTS.find((bot) => bot.id === spec.bot1)?.name ?? spec.bot1;
  const second = KOALA_BOTS.find((bot) => bot.id === spec.bot2)?.name ?? spec.bot2;
  return {
    slot: spec.slot,
    name: "Championship",
    blurb: `${first} vs ${second} · ${spec.dict} · ${spec.minutes} min`,
    accent: ARENA_ACCENTS[spec.slot] ?? "#F5B800",
  };
}
