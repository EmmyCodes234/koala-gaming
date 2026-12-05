export function getUtcDateKey(ms: number = Date.now()): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function getPrevUtcDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const prevMs = Date.UTC(y, (m || 1) - 1, (d || 1) - 1);
  return new Date(prevMs).toISOString().slice(0, 10);
}

export function advanceDailyStreak(params: {
  currentStreak?: number;
  bestStreak?: number;
  lastSolvedDate?: string;
  solvedDates?: string[];
  dateKey: string;
}): {
  dailyStreak: number;
  dailyBestStreak: number;
  dailyLastSolvedDate: string;
  dailySolvedDates: string[];
  alreadySolvedToday: boolean;
} {
  const { dateKey } = params;
  const cur = params.currentStreak ?? 0;
  const best = params.bestStreak ?? 0;
  const prevDates = Array.isArray(params.solvedDates) ? params.solvedDates : [];
  const alreadySolvedToday = params.lastSolvedDate === dateKey || prevDates.includes(dateKey);

  if (alreadySolvedToday) {
    const streakOut = Math.max(1, cur);
    return {
      dailyStreak: streakOut,
      dailyBestStreak: Math.max(best, streakOut),
      dailyLastSolvedDate: params.lastSolvedDate ?? dateKey,
      dailySolvedDates: prevDates.slice(-30),
      alreadySolvedToday: true,
    };
  }

  const yesterdayKey = getPrevUtcDateKey(dateKey);
  const nextStreak = params.lastSolvedDate === yesterdayKey ? cur + 1 : 1;
  const nextBest = Math.max(best, nextStreak);
  const nextDates = [...prevDates.filter((d) => d !== dateKey), dateKey].slice(-30);

  return {
    dailyStreak: nextStreak,
    dailyBestStreak: nextBest,
    dailyLastSolvedDate: dateKey,
    dailySolvedDates: nextDates,
    alreadySolvedToday: false,
  };
}
