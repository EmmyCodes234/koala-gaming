import { api } from "../../convex/_generated/api";
import {
  highestBadgeId,
  sanitizeAchievements,
  type UserAchievement,
} from "@/lib/achievements";
import type { StoredUser } from "./authStore";
import { convexMutation, convexQuery } from "./convex";

export interface AchievementAward {
  badgeId: string;
  eventId?: string;
  detail?: string;
}

/**
 * Adds achievements to a user, once per badge per event. Safe to call on every
 * Canopy status/profile read: existing awards are skipped.
 */
export async function awardAchievements(
  userId: string,
  awards: AchievementAward[],
): Promise<UserAchievement[]> {
  if (awards.length === 0) return [];
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user) return [];

  const existing = sanitizeAchievements(user.achievements);
  const keys = new Set(
    existing.map((achievement) => `${achievement.badgeId}:${achievement.eventId ?? "global"}`),
  );
  const next = [...existing];
  const now = Date.now();

  for (const award of awards) {
    const key = `${award.badgeId}:${award.eventId ?? "global"}`;
    if (keys.has(key)) continue;
    keys.add(key);
    next.push({
      badgeId: award.badgeId,
      earnedAt: now,
      ...(award.eventId ? { eventId: award.eventId } : {}),
      ...(award.detail ? { detail: award.detail } : {}),
    });
  }

  if (next.length === existing.length) return existing;

  await convexMutation(api.users.update, {
    id: userId,
    patch: {
      achievements: next,
      highestBadgeId: highestBadgeId(next),
    },
  });
  return next;
}
