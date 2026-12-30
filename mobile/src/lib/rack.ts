// Ported 1:1 from src/lib/rack.ts (web) so mobile rack behaviour matches.
export interface RackTileLike {
  id: string;
  letter: string;
  points: number;
}

export interface RackDraftSlot {
  tileId: string;
  slot: number;
}

export function buildRackSlots<T extends { id: string }>(
  rack: readonly T[],
  drafted: readonly RackDraftSlot[],
): (T | null)[] {
  const total = rack.length + drafted.length;
  if (total === 0) return [];
  const holes = new Set<number>();
  for (const entry of drafted) {
    let slot = Math.min(Math.max(Math.round(entry.slot), 0), total - 1);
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

export function fillRackSlot<T>(slots: readonly (T | null)[], slot: number, tile: T): (T | null)[] {
  const next = [...slots];
  if (next.length === 0) return [tile];
  next[Math.min(Math.max(Math.round(slot), 0), next.length - 1)] = tile;
  return next;
}

export function compactRack<T>(slots: readonly (T | null)[]): T[] {
  return slots.filter((tile): tile is T => tile !== null);
}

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

export function reorderRackSlots<T>(slots: readonly (T | null)[], source: number, target: number): T[] {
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
