/**
 * Santa's Twelve Doors — the Christmas event's single source of rules truth.
 *
 * Everything here is pure: date math, the daily series shape and the reward
 * ladder. The server and the event page both read from this file so a door
 * cannot mean one thing at midnight and another in the UI.
 */

import { BADGES } from "./achievements";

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

/**
 * End-of-event podium: three names in the record after the last door, ranked
 * by the same order as the leaderboard (series taken, wins, difference,
 * margin). Qualify by showing up or by grinding, so one lucky game cannot
 * take a place.
 */
export const SANTA_PODIUM = {
  places: 3,
  minDoors: 3,
  minGames: 10,
  /** Podium locks at the end of the last door (Christmas Day, UTC). */
  locksOn: "2026-12-26",
} as const;

export const SANTA_PODIUM_PRIZES: readonly [string, string, string] = [
  "A permanent Koala bot named after you",
  "Santa's Twelve Doors runner-up trophy",
  "Santa's Twelve Doors third-place trophy",
] as const;

export function santaPodiumEligible(row: {
  doorsOpened: number;
  gamesPlayed: number;
}): boolean {
  return (
    row.doorsOpened >= SANTA_PODIUM.minDoors || row.gamesPlayed >= SANTA_PODIUM.minGames
  );
}

/** Top three eligible rows, in leaderboard order (the input is already ranked). */
export function santaPodiumRows(
  rows: readonly SantaLeaderboardRow[],
): SantaLeaderboardRow[] {
  return rows.filter(santaPodiumEligible).slice(0, SANTA_PODIUM.places);
}

export interface SantaLeaderboardGameSeat {
  userId?: string | null;
  handle?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  countryCode?: string | null;
  botId?: string | null;
  highestBadgeId?: string | null;
  score?: number | null;
}

export interface SantaLeaderboardGame {
  seriesId: string;
  winnerIndex?: 0 | 1 | "draw" | null;
  playerOne?: SantaLeaderboardGameSeat | null;
  playerTwo?: SantaLeaderboardGameSeat | null;
}

export interface SantaLeaderboardRow {
  rank: number;
  userId: string;
  handle: string;
  name: string;
  avatarUrl: string;
  countryCode: string;
  seriesWon: number;
  doorsOpened: number;
  patronBadgeId: string | null;
  wins: number;
  santaWins: number;
  draws: number;
  margin: number;
  gamesPlayed: number;
}

/**
 * Public Santa leaderboard. Ranking (the announced named-bot prize order):
 * series taken, then total wins over Santa, then win/loss difference,
 * then total point margin. Pure aggregation over finished series games.
 */
export function buildSantaLeaderboard(
  games: readonly SantaLeaderboardGame[],
  limit = 50,
): SantaLeaderboardRow[] {
  interface DayBucket { wins: number; santaWins: number; draws: number; done: number }
  interface Agg {
    userId: string;
    handle: string;
    name: string;
    avatarUrl: string;
    countryCode: string;
    days: Map<string, DayBucket>;
    wins: number;
    santaWins: number;
    draws: number;
    margin: number;
    gamesPlayed: number;
    patronBadgeId: string | null;
  }
  const byUser = new Map<string, Agg>();

  for (const game of games) {
    if (!isSantaSeriesId(game.seriesId)) continue;
    const dayKey = santaDayFromSeriesId(game.seriesId);
    if (!dayKey) continue;
    const seats = [game.playerOne ?? null, game.playerTwo ?? null];
    const santaSeatIdx = seats.findIndex((s) => s?.botId === SANTA_BOT_ID);
    const humanSeatIdx = santaSeatIdx === 0 ? 1 : 0;
    const human = seats[humanSeatIdx];
    const santa = seats[santaSeatIdx];
    if (!human || human.botId === SANTA_BOT_ID) continue;
    const userId =
      human.userId ?? game.seriesId.split(":")[1] ?? "";
    if (!userId) continue;

    let agg = byUser.get(userId);
    if (!agg) {
      agg = {
        userId,
        handle: human.handle ?? userId,
        name: human.name ?? human.handle ?? userId,
        avatarUrl: human.avatarUrl ?? "",
        countryCode: human.countryCode ?? "",
        days: new Map(),
        wins: 0,
        santaWins: 0,
        draws: 0,
        margin: 0,
        gamesPlayed: 0,
        patronBadgeId: null,
      };
      byUser.set(userId, agg);
    }
    // Highest-priority patron badge seen across this player's games.
    if (human.highestBadgeId?.startsWith("patron_")) {
      const prevPriority = agg.patronBadgeId
        ? (BADGES[agg.patronBadgeId]?.priority ?? 0)
        : -1;
      const nextPriority = BADGES[human.highestBadgeId]?.priority ?? 0;
      if (nextPriority >= prevPriority) agg.patronBadgeId = human.highestBadgeId;
    }
    // Freshest profile snapshot wins.
    if (human.handle) agg.handle = human.handle;
    if (human.name) agg.name = human.name;
    if (human.avatarUrl) agg.avatarUrl = human.avatarUrl;
    if (human.countryCode) agg.countryCode = human.countryCode;

    let day = agg.days.get(dayKey);
    if (!day) {
      day = { wins: 0, santaWins: 0, draws: 0, done: 0 };
      agg.days.set(dayKey, day);
    }
    day.done += 1;
    agg.gamesPlayed += 1;
    agg.margin += (human.score ?? 0) - (santa?.score ?? 0);
    if (game.winnerIndex === humanSeatIdx) {
      day.wins += 1;
      agg.wins += 1;
    } else if (game.winnerIndex === "draw") {
      day.draws += 1;
      agg.draws += 1;
    } else {
      day.santaWins += 1;
      agg.santaWins += 1;
    }
  }

  const rows: SantaLeaderboardRow[] = [...byUser.values()].map((agg) => {
    let seriesWon = 0;
    for (const day of agg.days.values()) {
      if (
        santaSeriesProgress({
          gamesPlayed: day.done,
          userWins: day.wins,
          santaWins: day.santaWins,
          draws: day.draws,
        }).won
      ) {
        seriesWon += 1;
      }
    }
    return {
      rank: 0,
      userId: agg.userId,
      handle: agg.handle,
      name: agg.name,
      avatarUrl: agg.avatarUrl,
      countryCode: agg.countryCode,
      seriesWon,
      doorsOpened: agg.days.size,
      patronBadgeId: agg.patronBadgeId,
      wins: agg.wins,
      santaWins: agg.santaWins,
      draws: agg.draws,
      margin: agg.margin,
      gamesPlayed: agg.gamesPlayed,
    };
  });

  rows.sort(
    (a, b) =>
      b.seriesWon - a.seriesWon ||
      b.wins - a.wins ||
      b.wins - b.santaWins - (a.wins - a.santaWins) ||
      b.margin - a.margin ||
      a.handle.localeCompare(b.handle),
  );
  const limited = rows.slice(0, Math.max(0, limit));
  limited.forEach((row, idx) => {
    row.rank = idx + 1;
  });
  return limited;
}

/** Doors still to open, used for the "you can still reach X" line. */
export function santaReachableReward(winsDays: number, doorsOpened: number): SantaReward | null {
  const state = santaLadderState(winsDays, doorsOpened);
  const next = state.find((entry) => !entry.unlocked);
  return next ? next.reward : null;
}
