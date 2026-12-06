export type BadgeRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type BadgeKind = "trophy" | "badge";
export type BadgeSymbol = "crown" | "leaf" | "star" | "laurel" | "flame";
export type BadgeMetal = "gold" | "silver" | "bronze";

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  rarity: BadgeRarity;
  kind: BadgeKind;
  symbol: BadgeSymbol;
  metal?: BadgeMetal;
  /** Higher wins the HUD slot. */
  priority: number;
}

export interface UserAchievement {
  badgeId: string;
  earnedAt: number;
  eventId?: string;
  season?: string;
  detail?: string;
}

export const BADGES: Record<string, BadgeDefinition> = {
  canopy_champion: {
    id: "canopy_champion",
    name: "Canopy Champion",
    description: "Finished first in a Canopy.",
    rarity: "legendary",
    kind: "trophy",
    symbol: "crown",
    metal: "gold",
    priority: 1000,
  },
  canopy_runner_up: {
    id: "canopy_runner_up",
    name: "Canopy Runner-up",
    description: "Finished second in a Canopy.",
    rarity: "epic",
    kind: "trophy",
    symbol: "laurel",
    metal: "silver",
    priority: 900,
  },
  canopy_third: {
    id: "canopy_third",
    name: "Canopy Third",
    description: "Finished third in a Canopy.",
    rarity: "rare",
    kind: "trophy",
    symbol: "laurel",
    metal: "bronze",
    priority: 800,
  },
  canopy_finalist: {
    id: "canopy_finalist",
    name: "Canopy Finalist",
    description: "Finished in the top ten of a Canopy.",
    rarity: "uncommon",
    kind: "badge",
    symbol: "star",
    priority: 700,
  },
  canopy_player: {
    id: "canopy_player",
    name: "Canopy Player",
    description: "Completed three or more games in a Canopy.",
    rarity: "common",
    kind: "badge",
    symbol: "leaf",
    priority: 600,
  },
  first_win: {
    id: "first_win",
    name: "First Win",
    description: "Won your first rated game.",
    rarity: "common",
    kind: "badge",
    symbol: "star",
    priority: 500,
  },
  ten_wins: {
    id: "ten_wins",
    name: "Ten Wins",
    description: "Won ten rated games.",
    rarity: "uncommon",
    kind: "badge",
    symbol: "flame",
    priority: 550,
  },
  fifty_games: {
    id: "fifty_games",
    name: "Fifty Games",
    description: "Played fifty rated games.",
    rarity: "rare",
    kind: "badge",
    symbol: "laurel",
    priority: 650,
  },
  rating_1500: {
    id: "rating_1500",
    name: "1500 Club",
    description: "Reached a 1500 rating.",
    rarity: "uncommon",
    kind: "badge",
    symbol: "star",
    priority: 450,
  },
  rating_1800: {
    id: "rating_1800",
    name: "1800 Club",
    description: "Reached an 1800 rating.",
    rarity: "rare",
    kind: "badge",
    symbol: "star",
    priority: 470,
  },
  rating_2000: {
    id: "rating_2000",
    name: "2000 Club",
    description: "Reached a 2000 rating.",
    rarity: "epic",
    kind: "badge",
    symbol: "star",
    priority: 490,
  },
};

export function badgeDefinition(id: string | null | undefined): BadgeDefinition | null {
  if (!id) return null;
  return BADGES[id] ?? null;
}

export function sanitizeAchievements(raw: unknown): UserAchievement[] {
  if (!Array.isArray(raw)) return [];
  const out: UserAchievement[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const badgeId = typeof obj.badgeId === "string" ? obj.badgeId : "";
    const eventId = typeof obj.eventId === "string" ? obj.eventId : undefined;
    const key = `${badgeId}:${eventId ?? "global"}`;
    if (!BADGES[badgeId] || seen.has(key)) continue;
    seen.add(key);
    out.push({
      badgeId,
      earnedAt:
        typeof obj.earnedAt === "number" && Number.isFinite(obj.earnedAt)
          ? obj.earnedAt
          : Date.now(),
      ...(eventId ? { eventId } : {}),
      ...(typeof obj.season === "string" ? { season: obj.season } : {}),
      ...(typeof obj.detail === "string" ? { detail: obj.detail.slice(0, 120) } : {}),
    });
  }
  return out;
}

export function highestAchievement(
  achievements: UserAchievement[] | undefined,
): { achievement: UserAchievement; badge: BadgeDefinition } | null {
  const entries = sanitizeAchievements(achievements)
    .map((achievement) => ({ achievement, badge: BADGES[achievement.badgeId] }))
    .filter((entry): entry is { achievement: UserAchievement; badge: BadgeDefinition } =>
      Boolean(entry.badge),
    )
    .sort((a, b) => b.badge.priority - a.badge.priority);
  return entries[0] ?? null;
}

export function highestBadgeId(achievements: UserAchievement[] | undefined): string | undefined {
  return highestAchievement(achievements)?.badge.id;
}
