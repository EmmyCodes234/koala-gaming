"use client";

import {
  BADGES,
  highestAchievement,
  sanitizeAchievements,
  type BadgeDefinition,
  type BadgeRarity,
  type UserAchievement,
} from "@/lib/achievements";
import { BadgeMedal } from "./BadgeMedal";

const RARITY_LABEL: Record<BadgeRarity, string> = {
  legendary: "Legendary",
  epic: "Epic",
  rare: "Rare",
  uncommon: "Uncommon",
  common: "Common",
};

const RARITY_TONE: Record<BadgeRarity, string> = {
  legendary: "text-gold-ink",
  epic: "text-sky-ink",
  rare: "text-bronze-ink",
  uncommon: "text-sky-ink",
  common: "text-emerald-ink",
};

export function TrophyCase({
  achievements,
  limit = 8,
  emptyText = "No trophies yet. Finish on a tournament podium to earn your first.",
}: {
  achievements?: UserAchievement[];
  limit?: number;
  emptyText?: string;
}) {
  const clean = sanitizeAchievements(achievements).filter(
    (achievement) => BADGES[achievement.badgeId]?.kind === "trophy",
  );
  const counts = new Map<string, { badge: BadgeDefinition; count: number }>();
  for (const achievement of clean) {
    const badge = BADGES[achievement.badgeId];
    if (!badge) continue;
    const current = counts.get(badge.id);
    if (current) current.count += 1;
    else counts.set(badge.id, { badge, count: 1 });
  }
  const items = [...counts.values()].sort((a, b) => b.badge.priority - a.badge.priority);
  const highest = highestAchievement(clean);
  const rest = items.filter((item) => item.badge.id !== highest?.badge.id).slice(0, limit);

  if (items.length === 0) {
    return <p className="text-[12px] leading-relaxed text-muted-2">{emptyText}</p>;
  }

  return (
    <div>
      {highest ? (
        <div className="flex items-center gap-4 rounded-[12px] bg-rail p-4">
          <BadgeMedal badgeId={highest.badge.id} size={64} />
          <div className="min-w-0">
            <div className={`text-[10px] font-bold uppercase tracking-[0.08em] ${RARITY_TONE[highest.badge.rarity]}`}>
              {RARITY_LABEL[highest.badge.rarity]}
            </div>
            <div className="mt-0.5 text-[15px] font-bold text-ink">{highest.badge.name}</div>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              {highest.badge.description}
            </p>
            {counts.get(highest.badge.id)?.count && counts.get(highest.badge.id)!.count > 1 ? (
              <div className="mt-1 text-[10.5px] font-bold text-muted-2">
                Earned {counts.get(highest.badge.id)!.count} times
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {rest.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rest.map(({ badge, count }) => (
            <div key={badge.id} className="flex items-center gap-2.5 rounded-[10px] bg-rail px-2.5 py-2">
              <BadgeMedal badgeId={badge.id} size={30} />
              <div className="min-w-0">
                <div className="break-words text-[11.5px] font-bold text-ink">{badge.name}</div>
                <div className="text-[9.5px] text-muted-2">
                  {RARITY_LABEL[badge.rarity]}
                  {count > 1 ? ` · ×${count}` : ""}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
