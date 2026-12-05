import {
  forgeTrainingPuzzle,
  gradeTrainingAnswer,
  hashTrainingSeed,
  trainingPuzzlePayload,
  type ForgedTrainingPuzzle,
  type TrainingPuzzlePayload,
  type TrainingResultPayload,
} from "@/lib/ackee/training";
import { getUtcDateKey } from "@/lib/dailyUtils";
import { getAckeeEvaluator, getKwgLexicon } from "./ackeePool";

interface TrainingCacheEntry {
  id: string;
  puzzle: ForgedTrainingPuzzle;
  dateKey?: string;
  isDaily: boolean;
  puzzleNumber: number;
  createdAt: number;
}

interface TrainingCache {
  entries: Map<string, TrainingCacheEntry>;
}

const globalForTraining = globalThis as unknown as {
  __koalaTrainingCache?: TrainingCache;
};

const MAX_CACHE_ENTRIES = 240;
const TRAINING_EPOCH_MS = Date.UTC(2026, 0, 1);

function getCache(): TrainingCache {
  if (!globalForTraining.__koalaTrainingCache) {
    globalForTraining.__koalaTrainingCache = { entries: new Map() };
  }
  return globalForTraining.__koalaTrainingCache;
}

function cacheEntry(entry: TrainingCacheEntry): TrainingCacheEntry {
  const cache = getCache();
  cache.entries.set(entry.id, entry);
  if (cache.entries.size > MAX_CACHE_ENTRIES) {
    for (const [key, value] of cache.entries) {
      if (value.isDaily) continue; // keep the current daily stable
      cache.entries.delete(key);
      break;
    }
  }
  return entry;
}

export function getTrainingPuzzleNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  return Math.max(1, Math.floor((utc - TRAINING_EPOCH_MS) / 86_400_000) + 1);
}

function buildPuzzleEntry(params: {
  id: string;
  seed: number;
  dateKey?: string;
  isDaily: boolean;
  puzzleNumber: number;
  minStars?: number;
  requireTrap?: boolean;
}): TrainingCacheEntry | null {
  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);
  const puzzle = forgeTrainingPuzzle({
    kwg,
    evaluator,
    seed: params.seed,
    mode: "read",
    minStars: params.minStars,
    requireTrap: params.requireTrap,
  });
  if (!puzzle) return null;

  return cacheEntry({
    id: params.id,
    puzzle,
    dateKey: params.dateKey,
    isDaily: params.isDaily,
    puzzleNumber: params.puzzleNumber,
    createdAt: Date.now(),
  });
}

export function getDailyTrainingEntry(dateKey: string = getUtcDateKey()): TrainingCacheEntry {
  const id = `daily.${dateKey}`;
  const cached = getCache().entries.get(id);
  if (cached) return cached;

  const baseSeed = hashTrainingSeed(`koala-forge:${dateKey}`);

  // The daily should always be a real trap: the biggest score must lose.
  for (let attempt = 0; attempt < 2; attempt++) {
    const entry = buildPuzzleEntry({
      id,
      seed: (baseSeed + attempt * 0x9e3779b9) >>> 0,
      dateKey,
      isDaily: true,
      puzzleNumber: getTrainingPuzzleNumber(dateKey),
      requireTrap: true,
    });
    if (entry) return entry;
  }

  // A deterministic fallback keeps a bad day from breaking the daily.
  const fallback = buildPuzzleEntry({
    id,
    seed: hashTrainingSeed(`koala-forge-backup:${dateKey}`),
    dateKey,
    isDaily: true,
    puzzleNumber: getTrainingPuzzleNumber(dateKey),
  });
  if (!fallback) {
    throw new Error("Could not forge the daily puzzle.");
  }
  return fallback;
}

export function getPracticeTrainingEntry(
  rawSeed: number,
  minStars = 0,
): TrainingCacheEntry | null {
  const seed = rawSeed >>> 0;
  const stars = Math.max(0, Math.min(5, Math.floor(minStars)));
  const id = `practice.${seed}.${stars}`;
  const cached = getCache().entries.get(id);
  if (cached) return cached;

  // Try a couple of nearby seeds before giving up on a difficulty request.
  let attemptSeed = seed;
  for (let attempt = 0; attempt < 2; attempt++) {
    const entry = buildPuzzleEntry({
      id,
      seed: attemptSeed,
      isDaily: false,
      puzzleNumber: 1000 + (attemptSeed % 9000),
      minStars: stars > 0 ? stars : undefined,
    });
    if (entry) return entry;
    attemptSeed = (attemptSeed + 0x9e3779b9) >>> 0;
  }

  // Last resort: any difficulty, so practice never dead-ends.
  return buildPuzzleEntry({
    id,
    seed,
    isDaily: false,
    puzzleNumber: 1000 + (seed % 9000),
  });
}

export function getTrainingEntryById(id: string): TrainingCacheEntry | null {
  const dailyMatch = /^daily\.(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (dailyMatch) {
    return getDailyTrainingEntry(dailyMatch[1]);
  }
  const practiceMatch = /^practice\.(\d{1,10})(?:\.([0-5]))?$/.exec(id);
  if (practiceMatch) {
    const seed = Number(practiceMatch[1]);
    if (!Number.isFinite(seed) || seed < 0 || seed > 0xffffffff) return null;
    return getPracticeTrainingEntry(seed, practiceMatch[2] ? Number(practiceMatch[2]) : 0);
  }
  return null;
}

export function trainingPayload(entry: TrainingCacheEntry): TrainingPuzzlePayload {
  return trainingPuzzlePayload(entry.puzzle, {
    id: entry.id,
    dateKey: entry.dateKey,
    isDaily: entry.isDaily,
    puzzleNumber: entry.puzzleNumber,
  });
}

export function gradeTrainingEntry(
  entry: TrainingCacheEntry,
  optionKey: string,
  rackGuess?: unknown,
): TrainingResultPayload | null {
  const result = gradeTrainingAnswer(entry.puzzle, optionKey, rackGuess);
  if (!result) return null;
  return { ...result, id: entry.id };
}
