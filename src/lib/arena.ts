import type { DictionaryName } from "./gameFormat";
import { KOALA_BOTS } from "./scrabbleData";

/** The always-on arena boards. Shared by the server and the Watch page. */
export const ARENA_MATCHUPS: {
  slot: number;
  aliasId: string;
  bot1: string;
  bot2: string;
  dict: DictionaryName;
  minutes: number;
}[] = [
  { slot: 1, aliasId: "arena-1", bot1: "gumleaf", bot2: "dropbear", dict: "CSW24", minutes: 10 },
  { slot: 2, aliasId: "arena-2", bot1: "bramble", bot2: "gumleaf", dict: "NWL23", minutes: 15 },
  { slot: 3, aliasId: "arena-3", bot1: "dozey", bot2: "bramble", dict: "CSW24", minutes: 5 },
];

const ARENA_ACCENTS: Record<number, string> = {
  1: "#F5B800",
  2: "#87B3D1",
  3: "#229968",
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
    name: spec.slot === 1 ? "Championship" : spec.slot === 2 ? "Challenger" : "Blitz",
    blurb: `${first} vs ${second} · ${spec.dict} · ${spec.minutes} min`,
    accent: ARENA_ACCENTS[spec.slot] ?? "#F5B800",
  };
}
