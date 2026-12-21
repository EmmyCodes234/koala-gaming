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

export interface RackDraftSlot {
  /** Tile currently out of the rack (drafted onto the board). */
  tileId: string;
  /**
   * Rack slot the tile left. Slots are stable for the whole turn: placing or
   * recalling tiles never shifts the others, like a physical rack.
   */
  slot: number;
}

/**
 * Lay a rack out into fixed slots. Drafted tiles leave a hole where they were,
 * so the remaining tiles keep their positions instead of collapsing together.
 */
export function buildRackSlots<T extends { id: string }>(
  rack: readonly T[],
  drafted: readonly RackDraftSlot[],
): (T | null)[] {
  const total = rack.length + drafted.length;
  if (total === 0) return [];
  const holes = new Set<number>();
  for (const entry of drafted) {
    let slot = Math.min(Math.max(Math.round(entry.slot), 0), total - 1);
    // Two drafts can claim one slot after an unusual pre-move restore; give
    // the later one the nearest free slot rather than losing a hole.
    while (holes.has(slot) && slot < total - 1) slot++;
    while (holes.has(slot) && slot > 0) slot--;
    holes.add(slot);
  }
  const slots: (T | null)[] = new Array(total).fill(null);
  let next = 0;
  for (let s = 0; s < total; s++) {
    if (holes.has(s)) continue;
    slots[s] = rack[next++] ?? null;
  }
  return slots;
}

/** Put a recalled tile back into its hole; other holes stay open. */
export function fillRackSlot<T>(
  slots: readonly (T | null)[],
  slot: number,
  tile: T,
): (T | null)[] {
  const next = [...slots];
  if (next.length === 0) return [tile];
  next[Math.min(Math.max(Math.round(slot), 0), next.length - 1)] = tile;
  return next;
}

/** Drop the holes, keeping the slot order of the real tiles. */
export function compactRack<T>(slots: readonly (T | null)[]): T[] {
  return slots.filter((tile): tile is T => tile !== null);
}

/**
 * Put every drafted tile back in its own slot (recall all). Unlike compacting
 * the slots, this never loses a tile that is out on the board.
 */
export function restoreRackSlots<T extends { id: string }, D extends RackDraftSlot>(
  rack: readonly T[],
  drafted: readonly D[],
  tileFor: (entry: D) => T,
): T[] {
  let slots = buildRackSlots(rack, drafted);
  for (const entry of drafted) {
    slots = fillRackSlot(slots, entry.slot, tileFor(entry));
  }
  return compactRack(slots);
}

/**
 * Move one tile within the occupied slots. Holes never move, so a reorder
 * cannot make the rest of the rack jump.
 */
export function reorderRackSlots<T>(
  slots: readonly (T | null)[],
  source: number,
  target: number,
): T[] {
  const occupied = slots.flatMap((tile, index) => (tile ? [index] : []));
  const fromPos = occupied.indexOf(source);
  const toPos = occupied.indexOf(target);
  if (fromPos < 0 || toPos < 0 || fromPos === toPos) return compactRack(slots);
  const next = [...slots];
  const tiles = occupied.map((index) => next[index] as T);
  const [moved] = tiles.splice(fromPos, 1);
  tiles.splice(toPos, 0, moved);
  occupied.forEach((index, k) => {
    next[index] = tiles[k];
  });
  return compactRack(next);
}

/** Shuffle the real tiles among the occupied slots, leaving holes in place. */
export function shuffleRackSlots<T>(
  slots: readonly (T | null)[],
  random: () => number = Math.random,
): T[] {
  const occupied = slots.flatMap((tile, index) => (tile ? [index] : []));
  const next = [...slots];
  const tiles = occupied.map((index) => next[index] as T);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  occupied.forEach((index, k) => {
    next[index] = tiles[k];
  });
  return compactRack(next);
}
