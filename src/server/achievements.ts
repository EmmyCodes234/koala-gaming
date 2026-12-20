import { api } from "../../convex/_generated/api";
import {
  highestBadgeId,
  sanitizeAchievements,
  type UserAchievement,
} from "@/lib/achievements";
import { PATRON_DRIVE_EVENT_ID, patronTierByBadgeId } from "@/lib/patrons";
import type { StoredUser } from "./authStore";
import { convexMutation, convexQuery } from "./convex";

export interface AchievementAward {
  badgeId: string;
  eventId?: string;
  detail?: string;
}

/**
 * Adds achievements to a user, once per badge per event. Safe to call on every
 * profile read: existing awards are skipped.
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

/**
 * Grants the patron badge for a confirmed gift. Patron badges replace lower
 * patron badges rather than stacking, and a later smaller gift never
 * downgrades an existing higher tier.
 */
export async function awardPatronTier(
  userId: string,
  badgeId: string,
  detail?: string,
): Promise<{ granted: boolean }> {
  const tier = patronTierByBadgeId(badgeId);
  if (!tier) return { granted: false };
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user) return { granted: false };

  const existing = sanitizeAchievements(user.achievements);
  const existingPatrons = existing.filter((entry) => patronTierByBadgeId(entry.badgeId));
  const highestExistingPriority = existingPatrons.reduce(
    (max, entry) => Math.max(max, patronTierByBadgeId(entry.badgeId)?.priority ?? 0),
    0,
  );
  const alreadyHasExact = existingPatrons.some(
    (entry) => entry.badgeId === tier.badgeId && entry.eventId === PATRON_DRIVE_EVENT_ID,
  );
  if (alreadyHasExact || tier.priority < highestExistingPriority) {
    return { granted: false };
  }

  const next: UserAchievement[] = [
    ...existing.filter((entry) => !patronTierByBadgeId(entry.badgeId)),
    {
      badgeId: tier.badgeId,
      earnedAt: Date.now(),
      eventId: PATRON_DRIVE_EVENT_ID,
      ...(detail ? { detail } : {}),
    },
  ];

  await convexMutation(api.users.update, {
    id: userId,
    patch: {
      achievements: next,
      highestBadgeId: highestBadgeId(next),
    },
  });
  return { granted: true };
}
