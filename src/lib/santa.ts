/**
 * Santa's Twelve Doors — the Christmas event's single source of rules truth.
 *
 * Everything here is pure: date math, the daily series shape and the reward
 * ladder. The server and the event page both read from this file so a door
 * cannot mean one thing at midnight and another in the UI.
 */

export const SANTA_BOT_ID = "santa";

export const SANTA_EVENT = {
  year: 2026,
  /** First and last UTC day the doors are open, inclusive. */
  firstDay: "2026-12-14",
  lastDay: "2026-12-25",
  days: 12,
  /** A series is first to three wins. */
  winsToTakeSeries: 3,
  /** Hard cap so a 2–2 series still ends. */
  maxGames: 5,
  minutesPerSide: 5,
  overtimeMaxSec: 60,
  challengeRule: "five" as const,
  dictionary: "CSW24" as const,
} as const;

export const SANTA_SERIES_TARGET = SANTA_EVENT.winsToTakeSeries;

export type SantaPhase = "before" | "open" | "after";

/** UTC day key, `YYYY-MM-DD`. The event resets at 00:00 UTC. */
export function utcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(dayKey: string, delta: number): string {
  const date = new Date(`${dayKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export interface SantaDay {
  /** 1-based door number. */
  index: number;
  dayKey: string;
  /** "Day 1" */
  label: string;
  /** "Mon 14" */
  shortDate: string;
}

function buildDays(): SantaDay[] {
  const days: SantaDay[] = [];
  for (let index = 1; index <= SANTA_EVENT.days; index += 1) {
    const dayKey = addUtcDays(SANTA_EVENT.firstDay, index - 1);
    const date = new Date(`${dayKey}T00:00:00.000Z`);
    days.push({
      index,
      dayKey,
      label: `Day ${index}`,
      shortDate: date.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
    });
  }
  return days;
}

export const SANTA_DAYS: SantaDay[] = buildDays();

export function santaDayIndex(dayKey: string): number | null {
  const found = SANTA_DAYS.find((day) => day.dayKey === dayKey);
  return found ? found.index : null;
}

export function santaPhase(now: Date = new Date()): SantaPhase {
  const day = utcDayKey(now);
  if (day < SANTA_EVENT.firstDay) return "before";
  if (day > SANTA_EVENT.lastDay) return "after";
  return "open";
}

/** Milliseconds until the next UTC midnight — the next door. */
export function msUntilNextUtcDay(now: Date = new Date()): number {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

/**
 * Series ids are namespaced so every other series in the app (rematches,
 * tournaments) stays untouched: `santa:<userId>:<dayKey>`.
 */
export function santaSeriesId(userId: string, dayKey: string): string {
  return `santa:${userId}:${dayKey}`;
}

export function isSantaSeriesId(seriesId: string | null | undefined): boolean {
  return typeof seriesId === "string" && seriesId.startsWith("santa:");
}

export function santaDayFromSeriesId(seriesId: string | null | undefined): string | null {
  if (!isSantaSeriesId(seriesId)) return null;
  const parts = (seriesId as string).split(":");
  const dayKey = parts[2] ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : null;
}

export interface SantaSeriesProgress {
  /** The player's wins in this series. */
  wins: number;
  /** Santa's wins in this series. */
  santaWins: number;
  draws: number;
  gamesPlayed: number;
  /** No more games will be played in this series. */
  complete: boolean;
  /** The player took the series. */
  won: boolean;
  /** Games still available before the cap. */
  remainingGames: number;
}

export function santaSeriesProgress(input: {
  gamesPlayed: number;
  userWins: number;
  santaWins: number;
  draws: number;
}): SantaSeriesProgress {
  const wins = Math.max(0, input.userWins);
  const santaWins = Math.max(0, input.santaWins);
  const gamesPlayed = Math.max(0, input.gamesPlayed);
  const won = wins >= SANTA_SERIES_TARGET;
  const lost = santaWins >= SANTA_SERIES_TARGET;
  const complete = won || lost || gamesPlayed >= SANTA_EVENT.maxGames;
  return {
    wins,
    santaWins,
    draws: Math.max(0, input.draws),
    gamesPlayed,
    complete,
    won: won && !lost,
    remainingGames: Math.max(0, SANTA_EVENT.maxGames - gamesPlayed),
  };
}

export interface SantaReward {
  id: string;
  title: string;
  detail: string;
  /** Winning days needed; 0 when the reward is about opening doors. */
  winsNeeded: number;
  /** Doors opened needed; 0 when the reward is about winning. */
  doorsNeeded: number;
  kind: "badge" | "trophy";
}

/** Status ladder. Every rung is visible from day one, so progress reads early. */
export const SANTA_LADDER: SantaReward[] = [
  {
    id: "santa_slayer",
    title: "Santa Slayer",
    detail: "Take one series from Santa.",
    winsNeeded: 1,
    doorsNeeded: 0,
    kind: "trophy",
  },
  {
    id: "santa_nice_list",
    title: "Nice List",
    detail: "Take a series on three different days.",
    winsNeeded: 3,
    doorsNeeded: 0,
    kind: "badge",
  },
  {
    id: "santa_reindeer",
    title: "Reindeer",
    detail: "Take a series on seven different days.",
    winsNeeded: 7,
    doorsNeeded: 0,
    kind: "badge",
  },
  {
    id: "santa_twelve_days",
    title: "Twelve Days",
    detail: "Open all twelve doors.",
    winsNeeded: 0,
    doorsNeeded: 12,
    kind: "badge",
  },
  {
    id: "santa_legend",
    title: "Christmas Legend",
    detail: "Take every one of the twelve series.",
    winsNeeded: 12,
    doorsNeeded: 0,
    kind: "trophy",
  },
];

export function santaLadderState(winsDays: number, doorsOpened: number): {
  reward: SantaReward;
  unlocked: boolean;
  current: number;
  target: number;
}[] {
  return SANTA_LADDER.map((reward) => {
    const target = reward.doorsNeeded > 0 ? reward.doorsNeeded : reward.winsNeeded;
    const current = reward.doorsNeeded > 0 ? doorsOpened : winsDays;
    return {
      reward,
      unlocked: current >= target,
      current: Math.min(current, target),
      target,
    };
  });
}

/** Doors still to open, used for the "you can still reach X" line. */
export function santaReachableReward(winsDays: number, doorsOpened: number): SantaReward | null {
  const state = santaLadderState(winsDays, doorsOpened);
  const next = state.find((entry) => !entry.unlocked);
  return next ? next.reward : null;
}
