"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  formatChallengeBadge,
  formatCompactFormatTag,
  formatRatingDelta,
  formatRelativeTime,
  formatShortDate,
  RATING_BUCKETS,
} from "@/lib/gameFormat";
import { formatCanopySpread, formatCanopyWins } from "@/lib/canopy";
import { DEFAULT_RATING } from "@/lib/elo";
import { describePlayerActivity } from "@/lib/playerActivity";
import { usePlayerActivity } from "@/lib/usePlayerActivity";
import type { PublicUser } from "@/server/authStore";
import type { PlayerActivitySnapshot, UserGameHistoryItem } from "@/server/gameStore";
import type { AuthStatsSummary } from "./AuthProvider";
import type { CanopyProfile } from "@/server/canopyStore";
import {
  BADGES,
  achievementSignals,
  sanitizeAchievements,
  type UserAchievement,
} from "@/lib/achievements";
import { BadgesPanel } from "./badges/BadgesPanel";
import { TrophyCase } from "./badges/TrophyCase";
import { LeafIcon } from "./canopy/CanopyBits";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import {
  ACTIVITY_TONE,
  PlayerActivityGameSummary,
  PlayerActivityStatusLine,
} from "./PlayerActivitySummary";

export function PlayerProfileView({
  profileUser,
  stats,
  history,
  initialActivity,
  historyLoading = false,
  isOwner = false,
  avatarOverride,
  headerActions,
  profileExtras,
}: {
  profileUser: PublicUser;
  stats: AuthStatsSummary | null;
  history: UserGameHistoryItem[];
  initialActivity?: PlayerActivitySnapshot | null;
  historyLoading?: boolean;
  isOwner?: boolean;
  avatarOverride?: string;
  headerActions?: ReactNode;
  profileExtras?: ReactNode;
}) {
  const [canopy, setCanopy] = useState<CanopyProfile | null>(null);
  const [achievements, setAchievements] = useState<UserAchievement[]>(
    () => profileUser.achievements ?? [],
  );
  const { activity } = usePlayerActivity(profileUser.handle, {
    initialActivity,
    pollMs: 30_000,
  });

  useEffect(() => {
    setAchievements(profileUser.achievements ?? []);
  }, [profileUser.achievements]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    // Public profiles sync on the server; the owner's profile is client-rendered
    // from the auth context, so it asks for a backfill once on mount.
    void fetch("/api/badges/sync", { method: "POST" })
      .then(async (res) => (res.ok ? ((await res.json()) as { achievements?: UserAchievement[] }) : null))
      .then((data) => {
        if (active && data?.achievements) setAchievements(data.achievements);
      })
      .catch(() => {
        // Badges still render from whatever was already earned.
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  useEffect(() => {
    let active = true;
    void fetch(`/api/canopy?handle=${encodeURIComponent(profileUser.handle)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { profile?: CanopyProfile };
        if (active && data.profile) setCanopy(data.profile);
      })
      .catch(() => {
        // The profile still renders without a Canopy shelf.
      });
    return () => {
      active = false;
    };
  }, [profileUser.handle]);

  const statBoxes = [
    { label: "Games played", value: String(stats?.gamesPlayed ?? 0) },
    { label: "Games won", value: String(stats?.gamesWon ?? 0) },
    { label: "Points scored", value: (stats?.pointsScored ?? 0).toLocaleString() },
    { label: "Bingos played", value: String(stats?.bingosPlayed ?? 0) },
    { label: "Phonies played", value: String(stats?.phoniesPlayed ?? 0) },
    { label: "Challenges won", value: String(stats?.challengesWon ?? 0) },
  ];

  const ratingCards = RATING_BUCKETS.map((bucket) => ({
    key: bucket.id,
    title: bucket.profileTitle,
    rating: profileUser.ratings[bucket.id] ?? DEFAULT_RATING,
  }));

  const badgeSignals = achievementSignals({
    stats,
    ratings: profileUser.ratings,
    dailyBestStreak: profileUser.dailyBestStreak,
    forgeBestStreak: profileUser.forgeBestStreak,
  });
  const trophyCount = sanitizeAchievements(achievements).filter(
    (achievement) => BADGES[achievement.badgeId]?.kind === "trophy",
  ).length;

  const activityInfo = describePlayerActivity(activity ?? null);
  const headerStatus = activity
    ? activityInfo
    : {
        tone: profileUser.online ? ("idle" as const) : ("offline" as const),
        label: profileUser.online ? "Online" : "Offline",
        detail: "",
        game: null,
      };
  const activityTone = ACTIVITY_TONE[activityInfo.tone];
  const followGame = activityInfo.game;
  const followHref = followGame
    ? isOwner && activityInfo.tone === "playing"
      ? `/game/${followGame.id}`
      : `/watch/${followGame.id}`
    : null;
  const followLabel =
    isOwner && activityInfo.tone === "playing" ? "Open your board" : "Watch match";

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 sm:px-7 lg:py-10">
      <section className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
        <div className="rounded-[18px] border border-line bg-surface p-5 sm:p-6 md:col-span-5">
          <div className="flex flex-col gap-4">
            <div className="flex min-w-0 items-center gap-4 sm:gap-4">
              <PlayerAvatar
                src={avatarOverride ?? profileUser.avatarUrl}
                name={profileUser.fullName}
                size={56}
                statusDot={profileUser.online ? "online" : null}
              />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <h1
                    className="min-w-0 break-words text-lg font-bold tracking-tight text-ink sm:text-xl"
                    style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
                  >
                    {profileUser.fullName}
                  </h1>
                  <CountryFlag code={profileUser.countryCode} size={17} />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-muted">
                  <span className="break-words">@{profileUser.handle}</span>
                  <span aria-hidden="true">·</span>
                  <PlayerActivityStatusLine
                    description={headerStatus}
                    live={
                      headerStatus.tone === "playing" ||
                      headerStatus.tone === "watching"
                    }
                    className="text-[12px]"
                  />
                </div>
              </div>
            </div>

            {headerActions ?? (
              <div className="flex gap-2">
                <Link
                  href={`/play?challenge=${encodeURIComponent(profileUser.handle)}`}
                  className="koala-btn-amber flex min-h-[38px] flex-1 items-center justify-center rounded-[10px] px-4 py-2 text-xs font-extrabold"
                >
                  Challenge @{profileUser.handle}
                </Link>
              </div>
            )}
          </div>

          {profileExtras ?? (
            profileUser.bio ? (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-sm text-ink-3">{profileUser.bio}</p>
              </div>
            ) : null
          )}
        </div>

        {/* 3x2 Career Stats */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-line bg-line sm:grid-cols-3 md:col-span-7">
          {statBoxes.map((stat) => (
            <div key={stat.label} className="bg-surface px-4 py-5 text-center tabular-nums">
              <div
                className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                {stat.value}
              </div>
              <div className="mt-1 text-[11.5px] font-semibold text-muted">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {followGame && followHref ? (
        <section
          className={`mt-5 rounded-[16px] border p-4 sm:p-5 ${activityTone.ring} ${activityTone.wash}`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <PlayerActivityStatusLine
                  description={activityInfo}
                  live
                  className="text-[11px] uppercase tracking-wide"
                />
                <span className="text-[10.5px] font-medium text-muted">
                  {activityInfo.tone === "watching"
                    ? "Spectating live"
                    : followGame.status === "waiting"
                      ? "Table open"
                      : "Follow the board live"}
                </span>
              </div>
              <PlayerActivityGameSummary
                game={followGame}
                highlightHandle={profileUser.handle}
                className="mt-2 bg-surface/90"
              />
            </div>
            <Link
              href={followHref}
              className="koala-btn-amber inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-4 py-2 text-xs font-extrabold"
            >
              {followLabel}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      ) : null}

      {/* Game Ratings */}
      <section className="mt-10">
        <div className="mb-5 flex items-center gap-2">
          <h2 className="text-[15px] font-bold text-ink">Game ratings</h2>
          <span className="rounded-full bg-emerald/10 px-2 py-0.5 text-[10px] font-bold text-emerald-ink">
            Live
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ratingCards.map((card) => {
            const bucket = stats?.bucketStats?.[card.key];
            return (
              <div
                key={card.title}
                className="flex flex-col overflow-hidden rounded-[16px] border border-line bg-surface"
              >
                <div className="border-b border-line px-4 py-3.5">
                  <span className="text-[12.5px] font-bold text-ink">{card.title}</span>
                </div>
                <div className="flex-1 p-4">
                  <div
                    className="text-3xl font-extrabold leading-none tracking-tight tabular-nums text-ink"
                    style={{ fontVariationSettings: '"wght" 820, "ROND" 100' }}
                  >
                    {card.rating}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-2">
                    {bucket?.lastUpdatedAt ? `on ${formatShortDate(bucket.lastUpdatedAt)}` : "Unplayed yet"}
                  </div>

                  {(bucket?.gamesPlayed ?? 0) > 0 ? (
                    <div className="mt-3.5 space-y-1.5 border-t border-line pt-3 text-[11.5px] tabular-nums">
                      {[
                        { label: "games played", val: bucket?.gamesPlayed ?? 0 },
                        { label: "average game", val: bucket?.averageGame ?? 0 },
                        { label: "high game", val: bucket?.highGame ?? 0 },
                        { label: "best play", val: bucket?.bestPlay ?? 0 },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between">
                          <span className="text-muted">{row.label}</span>
                          <span className="font-bold text-ink">{row.val}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {canopy && canopy.eventsPlayed > 0 ? (
        <section className="mt-10 rounded-[16px] border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <LeafIcon size={16} className="text-emerald-ink" />
                <h2 className="text-[15px] font-bold text-ink">The Canopy</h2>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">
                {canopy.eventsPlayed} Canop{canopy.eventsPlayed === 1 ? "y" : "ies"} played · Best
                finish {canopy.bestFinish ? `#${canopy.bestFinish}` : "—"}
              </p>
            </div>
            <Link
              href="/canopy"
              className="text-[11.5px] font-semibold text-sky-ink hover:underline"
            >
              View standings →
            </Link>
          </div>
          <p className="mt-3 text-[11px] text-muted-2">
            This Canopy: {formatCanopyWins(canopy.wins, canopy.draws)} wins · {canopy.losses} losses ·{" "}
            {formatCanopySpread(canopy.spread)} spread
          </p>
        </section>
      ) : null}

      {trophyCount > 0 || isOwner ? (
        <section className="mt-10 rounded-[16px] border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-ink">Trophies</h2>
              <p className="mt-1 text-[11.5px] text-muted">
                Canopy placements, from the top ten to champion. Your highest trophy sits beside
                your name at the board.
              </p>
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-muted-2">
              {trophyCount} earned
            </span>
          </div>
          <div className="mt-4">
            <TrophyCase
              achievements={achievements}
              emptyText={
                isOwner
                  ? "No trophies yet. Finish in the top three of a Canopy to earn your first."
                  : "No trophies yet."
              }
            />
          </div>
        </section>
      ) : null}

      <section className="mt-6 rounded-[16px] border border-line bg-surface p-5">
        <BadgesPanel achievements={achievements} signals={badgeSignals} />
      </section>

      <section className="mt-10">
        <div className="mb-5">
          <h2 className="text-[15px] font-bold text-ink">Recent games</h2>
        </div>

        {historyLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="animate-pulse overflow-hidden rounded-[16px] border border-line bg-surface p-4"
              >
                <div className="h-5 w-24 rounded bg-wash" />
                <div className="mt-4 flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-wash" />
                  <div className="h-3.5 w-28 rounded bg-wash" />
                </div>
                <div className="mt-4 h-3 w-32 rounded bg-wash" />
              </div>
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 rounded-[16px] border border-line bg-surface px-6 py-14 text-center">
            <p className="max-w-sm text-[13px] leading-relaxed text-muted">
              No finished games yet.
              {isOwner
                ? " Once a game ends it will appear here so you can reopen the board and review it move by move."
                : ""}
            </p>
            {isOwner && (
              <Link
                href="/play"
                className="koala-btn-amber inline-flex min-h-[38px] items-center rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
              >
                Play a game
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {history.map((game) => {
              const badgeTone =
                game.result === "win"
                  ? "bg-emerald text-white"
                  : game.result === "loss"
                    ? "bg-crimson text-white"
                    : "bg-surface-3 text-ink-2";
              const hasDelta =
                game.rated && typeof game.ratingDelta === "number" && game.ratingDelta !== 0;

              return (
                <div
                  key={game.id}
                  className="flex flex-col overflow-hidden rounded-[16px] border border-line bg-surface transition hover:border-line-strong"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                    <div className="min-w-0">
                      <div className="text-base font-extrabold leading-tight tabular-nums text-ink">
                        {game.myScore} – {game.opponentScore}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-ink-3">
                        {formatRelativeTime(game.endedAt)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-[7px] px-2 py-0.5 text-[10.5px] font-extrabold capitalize ${badgeTone}`}
                    >
                      {game.result}
                    </span>
                  </div>

                  <Link
                    href={isOwner ? `/game/${game.id}` : `/watch/${game.id}`}
                    className="flex flex-1 flex-col justify-between p-4 transition hover:bg-surface-2/60"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar
                          src={game.opponent.avatarUrl}
                          name={game.opponent.name}
                          size={30}
                        />
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="break-words text-sm font-bold text-sky-ink">
                            {game.opponent.name}
                          </span>
                          <CountryFlag code={game.opponent.countryCode} size={12} />
                        </div>
                      </div>

                      <div className="mt-2.5 text-[11.5px] font-semibold tabular-nums text-ink-2">
                        {formatCompactFormatTag({
                          dictionary: game.dictionary,
                          minutesPerSide: game.minutesPerSide,
                          overtimeMaxSec: game.overtimeMaxSec,
                          incrementSec: game.incrementSec,
                        })}
                      </div>
                      {game.seriesGameNumber && game.seriesGameNumber > 1 && (
                        <div className="mt-0.5 text-[11px] font-semibold text-gold-ink">
                          Rematch Series · Game {game.seriesGameNumber}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-muted">
                        {game.endReason || "Completed"} · {game.moveCount} turns
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 text-[10px] font-extrabold tabular-nums">
                      <span
                        className={`rounded-[6px] px-1.5 py-0.5 ${
                          game.challengeRule === "void"
                            ? "bg-gold/15 text-gold-ink"
                            : "bg-sky/15 text-sky-ink"
                        }`}
                      >
                        {formatChallengeBadge(game.challengeRule)}
                      </span>
                      {hasDelta && game.ratingDelta !== undefined && (
                        <span
                          className={`rounded-[6px] px-1.5 py-0.5 ${
                            game.ratingDelta > 0
                              ? "bg-emerald/20 text-emerald-ink"
                              : "bg-crimson/20 text-crimson-ink"
                          }`}
                        >
                          {formatRatingDelta(game.ratingDelta)}
                        </span>
                      )}
                      <span className="rounded-[6px] bg-wash px-1.5 py-0.5 text-ink-2">
                        {game.viewerWentFirst ? "1st" : "2nd"}
                      </span>
                    </div>
                  </Link>

                  <Link
                    href={`/watch/${game.id}?analyze=1`}
                    className="border-t border-line bg-rail/60 py-2.5 text-center text-xs font-extrabold text-sky-ink transition hover:bg-surface-3 hover:text-ink"
                  >
                    Analyze
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

