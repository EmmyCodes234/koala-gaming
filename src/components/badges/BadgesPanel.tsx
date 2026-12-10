"use client";

import { useMemo, useState } from "react";
import {
  BADGE_FAMILIES,
  BADGES,
  BACKFILL_DETAIL,
  achievementProgress,
  familyLabel,
  sanitizeAchievements,
  type AchievementSignals,
  type BadgeDefinition,
  type BadgeFamily,
  type BadgeRarity,
  type UserAchievement,
} from "@/lib/achievements";
import { formatShortDate } from "@/lib/gameFormat";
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

const NEW_WINDOW_MS = 1000 * 60 * 60 * 24 * 7;
/** Earned badges plus the closest locked ones, before "View all". */
const INITIAL_VISIBLE = 8;

function formatNumber(value: number): string {
  return value.toLocaleString("en-GB");
}

export function BadgesPanel({
  achievements,
  signals,
}: {
  achievements?: UserAchievement[];
  signals: AchievementSignals;
}) {
  const [family, setFamily] = useState<BadgeFamily | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const catalog = useMemo(
    () =>
      Object.values(BADGES)
        .filter((badge) => badge.kind === "badge")
        .sort((a, b) => b.priority - a.priority),
    [],
  );

  const earned = useMemo(() => {
    const map = new Map<string, UserAchievement>();
    for (const achievement of sanitizeAchievements(achievements)) {
      const badge = BADGES[achievement.badgeId];
      if (badge?.kind !== "badge" || map.has(achievement.badgeId)) continue;
      map.set(achievement.badgeId, achievement);
    }
    return map;
  }, [achievements]);

  const earnedCount = catalog.filter((badge) => earned.has(badge.id)).length;

  // Earned first (newest wins), then locked badges closest to completion. A
  // raw priority sort would open the panel on a wall of locked legendaries.
  const visible = useMemo(() => {
    const pool = family === "all" ? catalog : catalog.filter((badge) => badge.family === family);
    return pool
      .map((badge) => {
        const record = earned.get(badge.id) ?? null;
        const progress = record ? null : achievementProgress(badge.id, signals);
        return { badge, record, progress, ratio: progress?.ratio ?? 0 };
      })
      .sort((a, b) => {
        if (a.record && !b.record) return -1;
        if (!a.record && b.record) return 1;
        if (a.record && b.record) return b.record.earnedAt - a.record.earnedAt;
        if (b.ratio !== a.ratio) return b.ratio - a.ratio;
        // Nothing in progress yet: lead with the easiest next step, not a
        // legendary badge that is thousands of games away.
        const targetA = a.badge.target ?? Number.MAX_SAFE_INTEGER;
        const targetB = b.badge.target ?? Number.MAX_SAFE_INTEGER;
        if (targetA !== targetB) return targetA - targetB;
        return b.badge.priority - a.badge.priority;
      });
  }, [catalog, earned, family, signals]);

  const selected: BadgeDefinition | null = selectedId ? (BADGES[selectedId] ?? null) : null;
  const collapsed =
    family === "all" && !expanded && visible.length > INITIAL_VISIBLE;
  const shown = collapsed ? visible.slice(0, INITIAL_VISIBLE) : visible;
  const selectedEarned = selected ? earned.get(selected.id) : undefined;
  const selectedProgress = selected ? achievementProgress(selected.id, signals) : null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-ink">Badges</h2>
          <p className="mt-1 max-w-[58ch] text-[11.5px] leading-relaxed text-muted">
            Milestones and habits, from your first bingo to a thousand games. Trophies are
            placements; badges are everything else.
          </p>
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-muted-2">
          {earnedCount} of {catalog.length}
        </span>
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-wash"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={catalog.length}
        aria-valuenow={earnedCount}
        aria-label="Badges earned"
      >
        <div
          className="h-full rounded-full bg-gold-ink/80 transition-[width] duration-500"
          style={{ width: `${catalog.length ? (earnedCount / catalog.length) * 100 : 0}%` }}
        />
      </div>

      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => {
            setFamily("all");
            setExpanded(false);
          }}
          aria-pressed={family === "all"}
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition ${
            family === "all"
              ? "border-gold-ink/40 bg-gold/15 text-gold-ink"
              : "border-line bg-rail text-muted hover:text-ink"
          }`}
        >
          All{" "}
          <span className="tabular-nums opacity-70">
            {earnedCount}/{catalog.length}
          </span>
        </button>
        {BADGE_FAMILIES.filter((entry) => catalog.some((badge) => badge.family === entry.id)).map(
          (entry) => {
            const familyBadges = catalog.filter((badge) => badge.family === entry.id);
            const familyEarned = familyBadges.filter((badge) => earned.has(badge.id)).length;
            const active = family === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  setFamily(entry.id);
                  setExpanded(false);
                }}
                aria-pressed={active}
                title={entry.blurb}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition ${
                  active
                    ? "border-gold-ink/40 bg-gold/15 text-gold-ink"
                    : "border-line bg-rail text-muted hover:text-ink"
                }`}
              >
                {entry.label}{" "}
                <span className="tabular-nums opacity-70">
                  {familyEarned}/{familyBadges.length}
                </span>
              </button>
            );
          },
        )}
      </div>

      {selected ? (
        <div
          aria-live="polite"
          className="relative mt-4 flex items-start gap-4 rounded-[12px] border border-line bg-rail p-4"
        >
          <span className={selectedEarned ? "" : "opacity-50 grayscale"}>
            <BadgeMedal badgeId={selected.id} size={60} />
          </span>
          <div className="min-w-0 flex-1 pr-7">
            <div className={`text-[9.5px] font-bold uppercase tracking-[0.08em] ${RARITY_TONE[selected.rarity]}`}>
              {RARITY_LABEL[selected.rarity]} · {familyLabel(selected.family)}
            </div>
            <div className="mt-0.5 text-[14px] font-bold text-ink">{selected.name}</div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{selected.description}</p>
            <div className="mt-2 text-[11px] font-semibold text-muted-2">
              {selectedEarned
                ? selectedEarned.detail === BACKFILL_DETAIL
                  ? "Earned earlier — recognised from career stats."
                  : `Earned ${formatShortDate(selectedEarned.earnedAt)}`
                : selectedProgress
                  ? `${formatNumber(selectedProgress.current)} / ${formatNumber(selectedProgress.target)} ${selectedProgress.unit}`
                  : "Not earned yet."}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            aria-label="Close badge details"
            className="absolute right-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line text-[12px] text-muted transition hover:text-ink"
          >
            ✕
          </button>
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map(({ badge, record, progress }) => {
          const backfilled = record?.detail === BACKFILL_DETAIL;
          const isNew = record
            ? !backfilled && Date.now() - record.earnedAt < NEW_WINDOW_MS
            : false;
          const selectedNow = selectedId === badge.id;

          return (
            <button
              key={badge.id}
              type="button"
              onClick={() => setSelectedId(selectedNow ? null : badge.id)}
              aria-pressed={selectedNow}
              className={`relative flex flex-col items-center rounded-[12px] border px-2.5 pb-3 pt-4 text-center transition ${
                selectedNow
                  ? "border-gold-ink/50 bg-rail"
                  : record
                    ? "border-line bg-rail/70 hover:bg-rail"
                    : "border-line/70 bg-transparent hover:border-line-strong hover:bg-rail/40"
              }`}
            >
              {isNew ? (
                <span className="absolute right-2 top-2 rounded-full bg-gold px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.08em] text-[#2B1B00]">
                  New
                </span>
              ) : null}

              <span className={record ? "" : "opacity-45 grayscale"}>
                <BadgeMedal badgeId={badge.id} size={52} />
              </span>

              <span className="mt-2 block w-full text-[11px] font-bold leading-tight text-ink">
                {badge.name}
              </span>
              <span className={`mt-0.5 block text-[8.5px] font-bold uppercase tracking-[0.1em] ${RARITY_TONE[badge.rarity]}`}>
                {RARITY_LABEL[badge.rarity]}
              </span>

              {record ? (
                backfilled ? null : (
                  <span className="mt-1 block text-[9.5px] text-muted-2">
                    {formatShortDate(record.earnedAt)}
                  </span>
                )
              ) : progress ? (
                <span className="mt-1.5 block w-full">
                  <span className="block h-1 w-full overflow-hidden rounded-full bg-wash">
                    <span
                      className="block h-full rounded-full bg-gold-ink/60"
                      style={{ width: `${progress.ratio * 100}%` }}
                    />
                  </span>
                  <span className="mt-1 block text-[9px] tabular-nums text-muted-2">
                    {formatNumber(progress.current)} / {formatNumber(progress.target)}{" "}
                    {progress.unit}
                  </span>
                </span>
              ) : (
                <span className="mt-1 block text-[9.5px] text-muted-2">Not yet</span>
              )}
            </button>
          );
        })}
      </div>

      {family === "all" && visible.length > INITIAL_VISIBLE ? (
        <button
          type="button"
          onClick={() => {
            setExpanded((value) => !value);
            setSelectedId(null);
          }}
          aria-expanded={expanded}
          className="mt-3 w-full rounded-[10px] border border-line bg-rail/40 px-3 py-2 text-[11px] font-bold text-muted transition hover:border-line-strong hover:text-ink"
        >
          {expanded ? "Show fewer" : `View all ${visible.length} badges`}
        </button>
      ) : null}
    </div>
  );
}
