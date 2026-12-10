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
