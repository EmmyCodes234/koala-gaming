import { advanceDailyStreak, getPrevUtcDateKey } from "@/lib/dailyUtils";

export interface TrainingHistoryEntry {
  won: boolean;
  stars: number;
  at: number;
}

export interface TrainingDailyResult {
  dateKey: string;
  won: boolean;
  puzzleNumber: number;
}

export interface TrainingStats {
  rating: number;
  solved: number;
  attempted: number;
  streak: number;
  bestStreak: number;
  lastDailySolved?: string;
  dailyResult?: TrainingDailyResult;
  history: TrainingHistoryEntry[];
}

const STORAGE_KEY = "koala-forge-v2";
const DEFAULT_RATING = 1200;
const K_FACTOR = 28;

export function emptyTrainingStats(): TrainingStats {
  return {
    rating: DEFAULT_RATING,
    solved: 0,
    attempted: 0,
    streak: 0,
    bestStreak: 0,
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
      ...(typeof parsed.lastDailySolved === "string"
        ? { lastDailySolved: parsed.lastDailySolved }
        : {}),
      ...(parsed.dailyResult &&
      typeof parsed.dailyResult === "object" &&
      typeof parsed.dailyResult.dateKey === "string"
        ? {
            dailyResult: {
              dateKey: parsed.dailyResult.dateKey,
              won: Boolean(parsed.dailyResult.won),
              puzzleNumber:
                typeof parsed.dailyResult.puzzleNumber === "number"
                  ? parsed.dailyResult.puzzleNumber
                  : 0,
            },
          }
        : {}),
      history: Array.isArray(parsed.history)
        ? parsed.history
            .filter(
              (entry): entry is TrainingHistoryEntry =>
                !!entry &&
                typeof entry.won === "boolean" &&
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

export function forgeRatingFor(stars: number): number {
  return 1050 + Math.max(1, Math.min(5, stars)) * 190;
}

export function recordTrainingResult(params: {
  stats: TrainingStats;
  won: boolean;
  stars: number;
  puzzleNumber: number;
  dateKey?: string;
  isDaily: boolean;
}): TrainingStats {
  const { stats, won, stars, puzzleNumber, dateKey, isDaily } = params;

  // The daily is a single scored attempt. Replays are for review only.
  if (isDaily && dateKey && stats.dailyResult?.dateKey === dateKey) {
    return stats;
  }

  const puzzleRating = forgeRatingFor(stars);
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - stats.rating) / 400));
  const rating = Math.max(
    800,
    Math.min(2400, Math.round(stats.rating + K_FACTOR * ((won ? 1 : 0) - expected))),
  );

  let streak = stats.streak;
  let bestStreak = stats.bestStreak;
  let lastDailySolved = stats.lastDailySolved;
  if (isDaily && dateKey) {
    if (won && lastDailySolved !== dateKey) {
      const advanced = advanceDailyStreak({
        currentStreak: stats.streak,
        bestStreak: stats.bestStreak,
        lastSolvedDate: lastDailySolved,
        dateKey,
      });
      streak = advanced.dailyStreak;
      bestStreak = advanced.dailyBestStreak;
      lastDailySolved = advanced.dailyLastSolvedDate;
    } else if (!won && lastDailySolved === getPrevUtcDateKey(dateKey)) {
      // A missed daily does not erase history; the next win restarts the run.
      streak = 0;
    }
  }

  return {
    rating,
    solved: stats.solved + (won ? 1 : 0),
    attempted: stats.attempted + 1,
    streak,
    bestStreak,
    ...(lastDailySolved ? { lastDailySolved } : {}),
    ...(isDaily && dateKey
      ? { dailyResult: { dateKey, won, puzzleNumber } }
      : stats.dailyResult
        ? { dailyResult: stats.dailyResult }
        : {}),
    history: [
      ...stats.history,
      { won, stars, at: Date.now() },
    ].slice(-40),
  };
}

export function weeklyTrainingAccuracy(stats: TrainingStats): number {
  const cutoff = Date.now() - 7 * 86_400_000;
  const recent = stats.history.filter((entry) => entry.at >= cutoff);
  if (recent.length === 0) return 0;
  return Math.round((recent.filter((entry) => entry.won).length / recent.length) * 100);
}
