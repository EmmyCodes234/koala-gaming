import {
  achievementSignals,
  badgesCrossed,
  evaluateAchievements,
  sanitizeAchievements,
  BACKFILL_DETAIL,
  type AchievementSignals,
  type UserAchievement,
} from "@/lib/achievements";
import { getRatingBucket } from "@/lib/gameFormat";
import type { PublicUser } from "./authStore";
import { awardAchievements } from "./achievements";
import { computeUserStatsAroundGame, type StoredGameRecord, type UserStatsSummary } from "./gameStore";

export function signalsForUser(
  user: Pick<PublicUser, "ratings" | "dailyBestStreak" | "forgeBestStreak">,
  stats: UserStatsSummary | null,
): AchievementSignals {
  return achievementSignals({
    stats,
    ratings: user.ratings,
    dailyBestStreak: user.dailyBestStreak,
    forgeBestStreak: user.forgeBestStreak,
  });
}

/**
 * Awards every stat-based badge the player already qualifies for and returns
 * the full achievement list. Existing players are backfilled on first view;
 * when nothing is missing this only reads the array it was given.
 */
export async function syncAchievements(
  user: Pick<PublicUser, "id" | "ratings" | "dailyBestStreak" | "forgeBestStreak"> & {
    achievements?: UserAchievement[];
  },
  stats: UserStatsSummary | null,
): Promise<UserAchievement[]> {
  const existing = sanitizeAchievements(user.achievements);
  const have = new Set(existing.map((achievement) => achievement.badgeId));
  const missing = evaluateAchievements(signalsForUser(user, stats)).filter(
    (badgeId) => !have.has(badgeId),
  );

  if (missing.length === 0) return existing;

  return awardAchievements(
    user.id,
    missing.map((badgeId) => ({ badgeId, detail: BACKFILL_DETAIL })),
  );
}

export interface FinishedGameBadge {
  badgeId: string;
  earnedAt: number;
}

/** How long after the finish a client can claim the moment (profile sync catches the rest). */
const GAME_END_WINDOW_MS = 10 * 60_000;

/**
 * Awards only the stat badges this specific game pushed the player over, with
 * a real earned date. Seated registered players only; guests, spectators,
 * arena games and stale result screens get nothing (a profile view backfills).
 */
export async function awardBadgesForFinishedGame(
  user: Pick<
    PublicUser,
    "id" | "ratings" | "dailyBestStreak" | "forgeBestStreak" | "isGuest"
  > & {
    achievements?: UserAchievement[];
  },
  game: StoredGameRecord,
): Promise<FinishedGameBadge[]> {
  if (user.isGuest) return [];
  if (game.status !== "done" || game.mode === "arena") return [];

  const isP1 = game.playerOne.userId === user.id;
  const isP2 = game.playerTwo.userId === user.id;
  if (!isP1 && !isP2) return [];

  if (!Number.isFinite(game.updatedAt)) return [];
  if (Date.now() - game.updatedAt > GAME_END_WINDOW_MS) return [];

  const myIdx: 0 | 1 = isP1 ? 0 : 1;
  const ratingBefore = myIdx === 0 ? game.p1RatingBefore : game.p2RatingBefore;

  const { before: beforeStats, after: afterStats } = await computeUserStatsAroundGame(
    user.id,
    game.id,
  );

  // The stored rating before this game is the honest "before" for that bucket;
  // untouched buckets stay at their current value so they cannot fake a cross.
  const beforeRatings = { ...(user.ratings ?? {}) };
  if (typeof ratingBefore === "number" && Number.isFinite(ratingBefore)) {
    beforeRatings[getRatingBucket(game.dictionary, game.minutesPerSide)] = ratingBefore;
  }

  const streakSources = {
    dailyBestStreak: user.dailyBestStreak,
    forgeBestStreak: user.forgeBestStreak,
  };
  const beforeSignals = achievementSignals({
    stats: beforeStats,
    ratings: beforeRatings,
    ...streakSources,
  });
  const afterSignals = achievementSignals({
    stats: afterStats,
    ratings: user.ratings,
    ...streakSources,
  });

  const existing = sanitizeAchievements(user.achievements);
  const have = new Set(existing.map((achievement) => achievement.badgeId));
  const fresh = badgesCrossed(beforeSignals, afterSignals).filter(
    (badgeId) => !have.has(badgeId),
  );
  if (fresh.length === 0) return [];

  const updated = await awardAchievements(
    user.id,
    fresh.map((badgeId) => ({ badgeId })),
  );
  const awarded = new Map(
    updated
      .filter((achievement) => !have.has(achievement.badgeId))
      .map((achievement) => [achievement.badgeId, achievement]),
  );

  return fresh
    .map((badgeId) => awarded.get(badgeId))
    .filter((achievement): achievement is UserAchievement => Boolean(achievement))
    .map((achievement) => ({
      badgeId: achievement.badgeId,
      earnedAt: achievement.earnedAt,
    }));
}
