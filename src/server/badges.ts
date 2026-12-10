import {
  achievementSignals,
  evaluateAchievements,
  sanitizeAchievements,
  BACKFILL_DETAIL,
  type AchievementSignals,
  type UserAchievement,
} from "@/lib/achievements";
import type { PublicUser } from "./authStore";
import { awardAchievements } from "./achievements";
import type { UserStatsSummary } from "./gameStore";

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
