import { LETTER_SCORES } from "@/lib/ackee/constants";
import type { RackTile } from "@/server/gameStore";

export function rackStrToTiles(rackStr: string | undefined, prefix: string): RackTile[] {
  if (!rackStr) return [];
  return rackStr.split("").map((ch, idx) => ({
    id: `${prefix}_${idx}_${ch}`,
    letter: ch,
    points: ch === "?" ? 0 : (LETTER_SCORES[ch] ?? 0),
  }));
}

/** Alphabetical rack order with a blank at the end. */
export function alphagramRack<T extends { letter: string }>(rack: readonly T[]): T[] {
  return [...rack].sort((a, b) => {
    if (a.letter === "?" && b.letter !== "?") return 1;
    if (b.letter === "?" && a.letter !== "?") return -1;
    return a.letter.localeCompare(b.letter);
  });
}

/** Group letters into alphabetical runs, e.g. ["A","A","B"] -> ["AA","B"]. */
export function groupAlphabetical(letters: string[]): string[] {
  const counts: Record<string, number> = {};
  for (const ch of letters) counts[ch] = (counts[ch] ?? 0) + 1;
  const order = "?ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const groups: string[] = [];
  for (const ch of order) {
    if (counts[ch]) groups.push(ch.repeat(counts[ch]));
  }
  return groups;
}
