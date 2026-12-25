import { api } from "../../convex/_generated/api";
import {
  SANTA_DAYS,
  SANTA_EVENT,
  SANTA_LADDER,
  SANTA_PODIUM,
  SANTA_SERIES_TARGET,
  buildSantaLeaderboard,
  isSantaSeriesId,
  msUntilNextUtcDay,
  santaDayFromSeriesId,
  santaDayIndex,
  santaPhase,
  santaPodiumRows,
  santaSeriesId,
  santaSeriesProgress,
  type SantaLeaderboardGame,
  type SantaLeaderboardRow,
  type SantaPhase,
} from "@/lib/santa";
import type { PublicUser } from "./authStore";
import { awardAchievements } from "./achievements";
import { createGameRecord, LiveGameExistsError, type StoredGameRecord } from "./gameStore";
import { convexPublicQuery, convexQuery } from "./convex";

export interface SantaDayState {
  dayKey: string;
  index: number;
  /** Any game was started on this day. */
  opened: boolean;
  /** The series was won on this day. */
  won: boolean;
  wins: number;
  santaWins: number;
  gamesPlayed: number;
  complete: boolean;
  /** A game is still to be played or resumed. */
  liveGameId: string | null;
}

export interface SantaStatus {
  phase: SantaPhase;
  /** Today's door, or null outside the event. */
  today: SantaDayState | null;
  days: SantaDayState[];
  doorsOpened: number;
  winningDays: number;
  liveGameId: string | null;
  canStart: boolean;
  /** Why "Face Santa" is unavailable. Empty when it is available. */
  blockedReason: string;
  /** Epoch ms of the next UTC midnight. */
  nextDoorAt: number;
  /** Badge ids the ladder unlocked on this read. */
  newBadges: string[];
}

function seatIsPlayer(game: StoredGameRecord, userId: string): 0 | 1 | null {
  if (game.playerOne.userId === userId) return 0;
  if (game.playerTwo.userId === userId) return 1;
  return null;
}

function buildDayStates(games: StoredGameRecord[], userId: string): Map<string, SantaDayState> {
  const buckets = new Map<string, StoredGameRecord[]>();
  for (const game of games) {
    if (!isSantaSeriesId(game.seriesId)) continue;
    const dayKey = santaDayFromSeriesId(game.seriesId);
    if (!dayKey) continue;
    const list = buckets.get(dayKey);
    if (list) list.push(game);
    else buckets.set(dayKey, [game]);
  }

  const states = new Map<string, SantaDayState>();
  for (const day of SANTA_DAYS) {
    const dayGames = buckets.get(day.dayKey) ?? [];
    let wins = 0;
    let santaWins = 0;
    let draws = 0;
    let done = 0;
    let liveGameId: string | null = null;

    for (const game of dayGames) {
      const seat = seatIsPlayer(game, userId);
      if (seat === null) continue;
      if (game.status !== "done") {
        if (game.status === "live" && !liveGameId) liveGameId = game.id;
        continue;
      }
      done += 1;
      if (game.winnerIndex === seat) wins += 1;
      else if (game.winnerIndex === "draw") draws += 1;
      else santaWins += 1;
    }

    const progress = santaSeriesProgress({
      gamesPlayed: done,
      userWins: wins,
      santaWins,
      draws,
    });

    states.set(day.dayKey, {
      dayKey: day.dayKey,
      index: day.index,
      opened: dayGames.length > 0,
      won: progress.won,
      wins: progress.wins,
      santaWins: progress.santaWins,
      gamesPlayed: progress.gamesPlayed,
      complete: progress.complete,
      liveGameId,
    });
  }
  return states;
}

/** Every Santa series game this player has, newest first. */
async function listSantaGames(userId: string): Promise<StoredGameRecord[]> {
  const games = await convexQuery<StoredGameRecord[]>(api.games.listUserGames, { userId });
  return games.filter((game) => isSantaSeriesId(game.seriesId));
}

const EVENT_ID = `santa-${SANTA_EVENT.year}`;

/**
 * Reads the player's twelve doors, awards any ladder rung they have newly
 * reached, and reports what today still allows. Reads are idempotent: the
 * award call short-circuits when nothing is missing.
 */
export async function getSantaStatus(user: PublicUser): Promise<SantaStatus> {
  const phase = santaPhase();
  const games = await listSantaGames(user.id);
  const states = buildDayStates(games, user.id);
  const days = SANTA_DAYS.map((day) => states.get(day.dayKey)).filter(
    (day): day is SantaDayState => Boolean(day),
  );

  const doorsOpened = days.filter((day) => day.opened).length;
  const winningDays = days.filter((day) => day.won).length;
  const dayKey = todayKey();
  const todayState = phase === "open" ? (states.get(dayKey) ?? null) : null;

  // Ladder rungs this player now qualifies for. Awarding is lazy, like badges.
  const newBadges: string[] = [];
  if (!user.isGuest) {
    const earned = new Set((user.achievements ?? []).map((entry) => entry.badgeId));
    const unlocked = SANTA_LADDER.filter((reward) => {
      const current = reward.doorsNeeded > 0 ? doorsOpened : winningDays;
      const target = reward.doorsNeeded > 0 ? reward.doorsNeeded : reward.winsNeeded;
      return current >= target && !earned.has(reward.id);
    });
    if (unlocked.length > 0) {
      await awardAchievements(
        user.id,
        unlocked.map((reward) => ({ badgeId: reward.id, eventId: EVENT_ID })),
      );
      newBadges.push(...unlocked.map((reward) => reward.id));
    }
  }

  let canStart = false;
  let blockedReason = "";
  if (phase === "before") blockedReason = "The first door opens on 14 December.";
  else if (phase === "after") blockedReason = "Santa has gone back to the North Pole.";
  else if (user.isGuest) blockedReason = "Create a free account to take the official attempt.";
  else if (!todayState) blockedReason = "Today's door is not open yet.";
  else if (todayState.liveGameId) blockedReason = "";
  else if (todayState.complete && todayState.won) blockedReason = "Door taken. Santa will see you tomorrow.";
  else if (todayState.complete) blockedReason = "Door used. Santa will see you tomorrow.";
  else canStart = true;

  return {
    phase,
    today: todayState,
    days,
    doorsOpened,
    winningDays,
    liveGameId: todayState?.liveGameId ?? null,
    canStart,
    blockedReason,
    nextDoorAt: Date.now() + msUntilNextUtcDay(),
    newBadges,
  };
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Anonymous view of the event: the calendar, no doors to open. */
export function guestSantaStatus(): SantaStatus {
  const phase = santaPhase();
  const blockedReason =
    phase === "before"
      ? "The first door opens on 14 December."
      : phase === "after"
        ? "Santa has gone back to the North Pole."
        : "Create a free account to take the official attempt.";
  return {
    phase,
    today: null,
    days: SANTA_DAYS.map((day) => ({
      dayKey: day.dayKey,
      index: day.index,
      opened: false,
      won: false,
      wins: 0,
      santaWins: 0,
      gamesPlayed: 0,
      complete: false,
      liveGameId: null,
    })),
    doorsOpened: 0,
    winningDays: 0,
    liveGameId: null,
    canStart: false,
    blockedReason,
    nextDoorAt: Date.now() + msUntilNextUtcDay(),
    newBadges: [],
  };
}

export interface SantaStartResult {
  ok: boolean;
  gameId?: string;
  resumed?: boolean;
  error?: string;
  status?: number;
}

/**
 * Opens today's door. One official series per UTC day: the first click creates
 * game one, later clicks resume the live game, and a finished series is closed
 * until tomorrow.
 */
export async function startSantaSeries(user: PublicUser): Promise<SantaStartResult> {
  if (user.isGuest) {
    return { ok: false, error: "Create a free account to face Santa.", status: 401 };
  }
  const phase = santaPhase();
  if (phase === "before") {
    return { ok: false, error: "The first door opens on 14 December.", status: 409 };
  }
  if (phase === "after") {
    return { ok: false, error: "Santa has gone back to the North Pole.", status: 409 };
  }

  const dayKey = todayKey();
  if (!santaDayIndex(dayKey)) {
    return { ok: false, error: "Today's door is not open.", status: 409 };
  }

  const seriesId = santaSeriesId(user.id, dayKey);
  const games = await listSantaGames(user.id);
  const seriesGames = games.filter((game) => game.seriesId === seriesId);

  const live = seriesGames.find((game) => game.status === "live");
  if (live) return { ok: true, gameId: live.id, resumed: true };

  let wins = 0;
  let santaWins = 0;
  let draws = 0;
  for (const game of seriesGames) {
    if (game.status !== "done") continue;
    const seat = seatIsPlayer(game, user.id);
    if (seat === null) continue;
    if (game.winnerIndex === seat) wins += 1;
    else if (game.winnerIndex === "draw") draws += 1;
    else santaWins += 1;
  }

  const progress = santaSeriesProgress({
    gamesPlayed: seriesGames.filter((game) => game.status === "done").length,
    userWins: wins,
    santaWins,
    draws,
  });
  if (progress.complete) {
    return {
      ok: false,
      error: progress.won
        ? "You already took today's door. Come back tomorrow."
        : "Today's door is used. Come back tomorrow.",
      status: 409,
    };
  }

  let game: StoredGameRecord;
  try {
    game = await createGameRecord({
      mode: "bot",
      creator: user,
      botId: "santa",
      dictionary: SANTA_EVENT.dictionary,
      minutesPerSide: SANTA_EVENT.minutesPerSide,
      overtimeMaxSec: SANTA_EVENT.overtimeMaxSec,
      incrementSec: 0,
      challengeRule: SANTA_EVENT.challengeRule,
      rated: false,
      seriesId,
      seriesGameNumber: progress.gamesPlayed + 1,
      // Alternate who opens each game of the series.
      firstSeatIsBot: progress.gamesPlayed % 2 === 1,
    });
  } catch (e) {
    if (e instanceof LiveGameExistsError) {
      return { ok: false, error: "Finish your current game first.", status: 409 };
    }
    throw e;
  }

  return { ok: true, gameId: game.id };
}

export type { SantaLeaderboardRow };

let leaderboardCache: { at: number; rows: SantaLeaderboardRow[] } | null = null;
let leaderboardInflight: Promise<SantaLeaderboardRow[]> | null = null;

/** Fresh window: serve from cache without touching Convex. */
const LEADERBOARD_TTL_MS = 5 * 60_000;

/**
 * Public leaderboard: everyone who has finished games against Santa.
 * Prefers the dedicated done-games query; on failure it falls back to
 * per-user game lists for recently active registered players.
 *
 * Stale-while-revalidate: past the TTL, the last good rows are served
 * immediately while a single refresh runs in the background, so nobody
 * waits on the cold Convex scan. Empty results from a *failed* load are
 * never cached (that is what made the board flash empty for a minute).
 */
async function loadSantaLeaderboard(
  limit: number,
): Promise<{ rows: SantaLeaderboardRow[]; cacheable: boolean }> {
  let games: SantaLeaderboardGame[] | null = null;
  try {
    games = await convexQuery<SantaLeaderboardGame[]>(api.games.listSantaSeriesDone, {});
  } catch {
    games = null;
  }
  if (!games) {
    const users = await convexPublicQuery<PublicUser[]>(api.users.listRegistered, { limit: 50 });
    const perUser = await Promise.all(
      users.map(async (u) => {
        try {
          return await listSantaGames(u.id);
        } catch {
          return [] as StoredGameRecord[];
        }
      }),
    );
    games = perUser
      .flat()
      .filter((g) => g.status === "done")
      .map((g) => ({
        seriesId: g.seriesId ?? "",
        winnerIndex: g.winnerIndex ?? null,
        playerOne: {
          userId: g.playerOne.userId,
          handle: g.playerOne.handle,
          name: g.playerOne.name,
          avatarUrl: g.playerOne.avatarUrl,
          countryCode: g.playerOne.countryCode,
          botId: g.playerOne.botId ?? null,
          highestBadgeId: g.playerOne.highestBadgeId ?? null,
          score: g.playerOne.score,
        },
        playerTwo: {
          userId: g.playerTwo.userId,
          handle: g.playerTwo.handle,
          name: g.playerTwo.name,
          avatarUrl: g.playerTwo.avatarUrl,
          countryCode: g.playerTwo.countryCode,
          botId: g.playerTwo.botId ?? null,
          highestBadgeId: g.playerTwo.highestBadgeId ?? null,
          score: g.playerTwo.score,
        },
      }));
    const rows = buildSantaLeaderboard(games, Math.max(limit, 50));
    return { rows, cacheable: rows.length > 0 };
  }
  return { rows: buildSantaLeaderboard(games, Math.max(limit, 50)), cacheable: true };
}

export async function getSantaLeaderboard(limit = 50): Promise<SantaLeaderboardRow[]> {
  if (leaderboardCache && Date.now() - leaderboardCache.at < LEADERBOARD_TTL_MS) {
    return leaderboardCache.rows.slice(0, limit);
  }
  if (!leaderboardInflight) {
    leaderboardInflight = loadSantaLeaderboard(limit)
      .then(({ rows, cacheable }) => {
        if (cacheable) leaderboardCache = { at: Date.now(), rows };
        return rows;
      })
      .finally(() => {
        leaderboardInflight = null;
      });
  }
  if (leaderboardCache) {
    // Refresh already running in the background; serve the last good rows.
    return leaderboardCache.rows.slice(0, limit);
  }
  const rows = await leaderboardInflight;
  return rows.slice(0, limit);
}

/**
 * Award the 2nd/3rd-place podium trophies once the podium locks
 * (00:00 UTC on SANTA_PODIUM.locksOn). Idempotent: awardAchievements
 * skips badges the players already hold, so sweeper calls are safe.
 * First place's prize is the permanent bot, handled in the roster.
 */
export async function awardSantaPodiumTrophies(
  now = Date.now(),
): Promise<{ awarded: number; locked: boolean }> {
  const lockAt = Date.parse(`${SANTA_PODIUM.locksOn}T00:00:00.000Z`);
  if (!Number.isFinite(lockAt) || now < lockAt) return { awarded: 0, locked: false };
  const rows = await getSantaLeaderboard(50);
  const podium = santaPodiumRows(rows);
  let awarded = 0;
  const second = podium[1];
  const third = podium[2];
  if (second?.userId) {
    await awardAchievements(second.userId, [
      {
        badgeId: "santa_runner_up",
        eventId: "santa-twelve-doors-2026",
        detail: "2nd place — Santa's Twelve Doors 2026",
      },
    ]);
    awarded += 1;
  }
  if (third?.userId) {
    await awardAchievements(third.userId, [
      {
        badgeId: "santa_third_place",
        eventId: "santa-twelve-doors-2026",
        detail: "3rd place — Santa's Twelve Doors 2026",
      },
    ]);
    awarded += 1;
  }
  return { awarded, locked: true };
}

/** Series score helpers for the result screen. */
export function santaSeriesSummaryFor(
  games: StoredGameRecord[],
  userId: string,
): { wins: number; santaWins: number; draws: number; gamesPlayed: number; target: number } {
  let wins = 0;
  let santaWins = 0;
  let draws = 0;
  let gamesPlayed = 0;
  for (const game of games) {
    if (game.status !== "done") continue;
    const seat = seatIsPlayer(game, userId);
    if (seat === null) continue;
    gamesPlayed += 1;
    if (game.winnerIndex === seat) wins += 1;
    else if (game.winnerIndex === "draw") draws += 1;
    else santaWins += 1;
  }
  return { wins, santaWins, draws, gamesPlayed, target: SANTA_SERIES_TARGET };
}
