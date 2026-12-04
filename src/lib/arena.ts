/**
 * Display metadata for the always-on Koala Arena boards.
 *
 * The server owns the actual matchup configuration (`ARENA_MATCHUPS` in
 * `gameStore.ts`); this only supplies the spectator-facing labels used by the
 * Watch and Events pages.
 */
export const ARENA_SLOTS = [
  {
    slot: 1,
    name: "Championship",
    blurb: "Gumleaf vs Dropbear · CSW24 · 10 min",
    accent: "#F5B800",
  },
  {
    slot: 2,
    name: "Challenger",
    blurb: "Bramble vs Gumleaf · NWL23 · 15 min",
    accent: "#87B3D1",
  },
  {
    slot: 3,
    name: "Blitz",
    blurb: "Dozey vs Bramble · CSW24 · 5 min",
    accent: "#229968",
  },
] as const;

export type ArenaSlotMeta = (typeof ARENA_SLOTS)[number];

export function arenaMetaForSlot(slot: number | null | undefined): ArenaSlotMeta | null {
  if (slot == null) return null;
  return ARENA_SLOTS.find((item) => item.slot === slot) ?? null;
}
