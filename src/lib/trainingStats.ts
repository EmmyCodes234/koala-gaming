import type { TrainingDifficulty, TrainingResultPayload } from "@/lib/ackee/training";
import { getPrevUtcDateKey } from "@/lib/dailyUtils";

export interface TrainingHistoryEntry {
  id: string;
  correct: boolean;
  stars: number;
  at: number;
}

export interface TrainingStats {
  rating: number;
  solved: number;
  attempted: number;
  streak: number;
  bestStreak: number;
  exactReads: number;
  lastDailySolved?: string;
  dailyResult?: {
    dateKey: string;
    id: string;
    result: TrainingResultPayload;
  };
  history: TrainingHistoryEntry[];
}

const STORAGE_KEY = "koala-training-v1";
const DEFAULT_RATING = 1200;
const K_FACTOR = 28;

export function emptyTrainingStats(): TrainingStats {
  return {
    rating: DEFAULT_RATING,
    solved: 0,
    attempted: 0,
    streak: 0,
    bestStreak: 0,
    exactReads: 0,
    history: [],
  };
}

export function loadTrainingStats(): TrainingStats {
  if (typeof window === "undefined") return emptyTrainingStats();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyTrainingStats();
    const parsed = JSON.parse(raw) as Partial<TrainingStats>;
    return {
      rating:
        typeof parsed.rating === "number" && Number.isFinite(parsed.rating)
          ? Math.max(800, Math.min(2400, Math.round(parsed.rating)))
          : DEFAULT_RATING,
      solved: typeof parsed.solved === "number" ? Math.max(0, Math.floor(parsed.solved)) : 0,
      attempted:
        typeof parsed.attempted === "number" ? Math.max(0, Math.floor(parsed.attempted)) : 0,
      streak: typeof parsed.streak === "number" ? Math.max(0, Math.floor(parsed.streak)) : 0,
      bestStreak:
        typeof parsed.bestStreak === "number" ? Math.max(0, Math.floor(parsed.bestStreak)) : 0,
      exactReads:
        typeof parsed.exactReads === "number" ? Math.max(0, Math.floor(parsed.exactReads)) : 0,
      ...(typeof parsed.lastDailySolved === "string"
        ? { lastDailySolved: parsed.lastDailySolved }
        : {}),
      ...(parsed.dailyResult &&
      typeof parsed.dailyResult === "object" &&
      typeof parsed.dailyResult.result === "object"
        ? { dailyResult: parsed.dailyResult }
        : {}),
      history: Array.isArray(parsed.history)
        ? parsed.history
            .filter(
              (entry): entry is TrainingHistoryEntry =>
                !!entry &&
                typeof entry.id === "string" &&
                typeof entry.correct === "boolean" &&
                typeof entry.stars === "number",
            )
            .slice(-40)
        : [],
    };
  } catch {
    return emptyTrainingStats();
  }
}

export function saveTrainingStats(stats: TrainingStats): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // A full or blocked localStorage should never break the puzzle.
  }
}

export function puzzleRatingFor(difficulty: TrainingDifficulty): number {
  return 1050 + difficulty.stars * 190;
}

export function recordTrainingResult(params: {
  stats: TrainingStats;
  result: TrainingResultPayload;
  dateKey?: string;
  isDaily: boolean;
}): TrainingStats {
  const { stats, result, dateKey, isDaily } = params;
  const puzzleRating = puzzleRatingFor(result.difficulty);
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - stats.rating) / 400));
  const score = result.correct ? 1 : 0;
  const rating = Math.max(
    800,
    Math.min(2400, Math.round(stats.rating + K_FACTOR * (score - expected))),
  );

  let streak = stats.streak;
  let bestStreak = stats.bestStreak;
  let lastDailySolved = stats.lastDailySolved;
  if (isDaily && result.correct && dateKey) {
    if (lastDailySolved !== dateKey) {
      streak =
        lastDailySolved && lastDailySolved === getPrevUtcDateKey(dateKey)
          ? streak + 1
          : 1;
      bestStreak = Math.max(bestStreak, streak);
      lastDailySolved = dateKey;
    }
  }

  return {
    rating,
    solved: stats.solved + (result.correct ? 1 : 0),
    attempted: stats.attempted + 1,
    streak,
    bestStreak,
    exactReads: stats.exactReads + (result.rackRead?.exact ? 1 : 0),
    ...(lastDailySolved ? { lastDailySolved } : {}),
    ...(isDaily && dateKey
      ? {
          dailyResult: {
            dateKey,
            id: result.id,
            result,
          },
        }
      : stats.dailyResult
        ? { dailyResult: stats.dailyResult }
        : {}),
    history: [
      ...stats.history,
      {
        id: result.id,
        correct: result.correct,
        stars: result.difficulty.stars,
        at: Date.now(),
      },
    ].slice(-40),
  };
}

export function weeklyTrainingAccuracy(stats: TrainingStats): number {
  const cutoff = Date.now() - 7 * 86_400_000;
  const recent = stats.history.filter((entry) => entry.at >= cutoff);
  if (recent.length === 0) return 0;
  return Math.round((recent.filter((entry) => entry.correct).length / recent.length) * 100);
}
