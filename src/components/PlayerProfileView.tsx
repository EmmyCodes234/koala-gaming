"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  formatChallengeBadge,
  formatCompactFormatTag,
  formatRatingDelta,
  formatRelativeTime,
  formatShortDate,
  type RatingBucketKey,
} from "@/lib/gameFormat";
import type { PublicUser } from "@/server/authStore";
import type { UserGameHistoryItem } from "@/server/gameStore";
import type { AuthStatsSummary } from "./AuthProvider";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";

export function PlayerProfileView({
  profileUser,
  stats,
  history,
  historyLoading = false,
  isOwner = false,
  avatarOverride,
  headerActions,
  profileExtras,
  footerSection,
}: {
  profileUser: PublicUser;
  stats: AuthStatsSummary | null;
  history: UserGameHistoryItem[];
  historyLoading?: boolean;
  isOwner?: boolean;
  avatarOverride?: string;
  headerActions?: ReactNode;
  profileExtras?: ReactNode;
  footerSection?: ReactNode;
}) {
  const statBoxes = [
    { label: "Games played", value: String(stats?.gamesPlayed ?? 0) },
    { label: "Games won", value: String(stats?.gamesWon ?? 0) },
    { label: "Points scored", value: (stats?.pointsScored ?? 0).toLocaleString() },
    { label: "Bingos played", value: String(stats?.bingosPlayed ?? 0) },
    { label: "Phonies played", value: String(stats?.phoniesPlayed ?? 0) },
    { label: "Challenges won", value: String(stats?.challengesWon ?? 0) },
  ];

  const ratingCards: {
    key: RatingBucketKey;
    title: string;
    rating: number;
    accent: string;
    softBg: string;
  }[] = [
    {
      key: "cswRapid",
      title: "CSW24 (Rapid)",
      rating: profileUser.ratings.cswRapid ?? 1500,
      accent: "#87B3D1",
      softBg: "rgba(59, 120, 168, 0.14)",
    },
    {
      key: "cswRegular",
      title: "CSW24 (Regular)",
      rating: profileUser.ratings.cswRegular ?? 1500,
      accent: "#4EE2A4",
      softBg: "rgba(34, 153, 104, 0.16)",
    },
    {
      key: "cswBlitz",
      title: "CSW24 (Blitz)",
      rating: profileUser.ratings.cswBlitz ?? 1500,
      accent: "#F5B800",
      softBg: "rgba(245, 184, 0, 0.14)",
    },
    {
      key: "nwlRapid",
      title: "NWL23 (Rapid)",
      rating: profileUser.ratings.nwlRapid ?? 1500,
      accent: "#D99B93",
      softBg: "rgba(201, 90, 90, 0.15)",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 sm:px-7 lg:py-10">
      <section className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
        <div className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-4 sm:p-6 md:col-span-5">
          <div className="flex flex-col gap-3.5">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <PlayerAvatar
                src={avatarOverride ?? profileUser.avatarUrl}
                name={profileUser.fullName}
                size={56}
                statusDot={profileUser.online ? "online" : null}
              />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <h1
                    className="truncate text-lg font-bold tracking-tight text-white sm:text-xl"
                    style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
                  >
                    {profileUser.fullName}
                  </h1>
                  <CountryFlag code={profileUser.countryCode} size={17} />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9E998E]">
                  <span className="truncate">@{profileUser.handle}</span>
                  {profileUser.online && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-[#4EE2A4]">Online</span>
                    </>
                  )}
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
              <div className="mt-4 border-t border-white/[0.06] pt-4">
                <p className="text-sm text-[#C8C3B8]">{profileUser.bio}</p>
              </div>
            ) : null
          )}
        </div>

        {/* 3x2 Career Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:col-span-7">
          {statBoxes.map((stat, idx) => (
            <div
              key={stat.label}
              className={`rounded-[16px] border p-5 text-center tabular-nums ${
                idx === 0
                  ? "border-[#F5B800]/40 bg-[#F5B800] text-[#181715]"
                  : "border-white/[0.08] bg-[#262421] text-white"
              }`}
            >
              <div
                className="text-2xl font-extrabold tracking-tight sm:text-3xl"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                {stat.value}
              </div>
              <div
                className={`mt-1 text-xs font-semibold ${
                  idx === 0 ? "text-[#181715]/75" : "text-[#9E998E]"
                }`}
              >
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Game Ratings */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
            Game ratings
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#9E998E]">
            <span>
              Avg game: <strong className="tabular-nums text-white">{stats?.averageGame ?? 0}</strong> pts
            </span>
            <span className="text-white/25">·</span>
            <span>
              High game: <strong className="tabular-nums text-white">{stats?.highGame ?? 0}</strong>
            </span>
            <span className="text-white/25">·</span>
            <span>
              Best play: <strong className="tabular-nums text-white">{stats?.bestPlay ?? 0}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ratingCards.map((card) => {
            const bucket = stats?.bucketStats?.[card.key];
            return (
              <div
                key={card.title}
                className="flex flex-col overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421]"
              >
                <div
                  className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3"
                  style={{ backgroundColor: card.softBg }}
                >
                  <span className="text-xs font-bold text-white">{card.title}</span>
                  <span className="text-[10.5px] font-bold" style={{ color: card.accent }}>
                    Live
                  </span>
                </div>
                <div className="flex-1 p-4">
                  <div
                    className="text-3xl font-extrabold leading-none tracking-tight tabular-nums"
                    style={{ color: card.accent, fontVariationSettings: '"wght" 820, "ROND" 100' }}
                  >
                    {card.rating}
                  </div>
                  <div className="mt-1 text-[11px] text-[#8C877D]">
                    {bucket?.lastUpdatedAt ? `on ${formatShortDate(bucket.lastUpdatedAt)}` : "Unplayed yet"}
                  </div>

                  <div className="mt-3.5 space-y-1 border-t border-white/[0.06] pt-3 text-xs tabular-nums">
                    {[
                      { label: "games played", val: bucket?.gamesPlayed ?? 0 },
                      { label: "average game", val: bucket?.averageGame ?? 0 },
                      { label: "average play", val: bucket?.averagePlay ?? 0 },
                      { label: "high game", val: bucket?.highGame ?? 0 },
                      { label: "best play", val: bucket?.bestPlay ?? 0 },
                      { label: "bingos", val: bucket?.bingos ?? 0 },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between">
                        <span className="text-[#9E998E]">{row.label}</span>
                        <span className="font-bold text-white">{row.val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
            Recent games
          </h2>
          <span className="text-xs text-[#9E998E]">
            <strong className="tabular-nums text-white">{history.length}</strong> finished games
          </span>
        </div>

        {historyLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="animate-pulse overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421] p-4"
              >
                <div className="h-5 w-24 rounded bg-white/[0.07]" />
                <div className="mt-4 flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-white/[0.07]" />
                  <div className="h-3.5 w-28 rounded bg-white/[0.07]" />
                </div>
                <div className="mt-4 h-3 w-32 rounded bg-white/[0.05]" />
              </div>
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-[16px] border border-white/[0.08] bg-[#262421] px-5 py-10 text-center">
            <p className="max-w-sm text-xs leading-relaxed text-[#9E998E]">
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
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {history.map((game) => {
              const headerTint =
                game.result === "win"
                  ? "border-[#229968]/25 bg-[#229968]/16"
                  : game.result === "loss"
                    ? "border-[#E03E52]/25 bg-[#E03E52]/14"
                    : "border-white/[0.07] bg-white/[0.04]";
              const badgeTone =
                game.result === "win"
                  ? "bg-[#229968] text-white"
                  : game.result === "loss"
                    ? "bg-[#E03E52] text-white"
                    : "bg-[#3D3A35] text-[#D8D3C8]";
              const hasDelta =
                game.rated && typeof game.ratingDelta === "number" && game.ratingDelta !== 0;

              return (
                <div
                  key={game.id}
                  className="flex flex-col overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421] transition hover:border-white/[0.14]"
                >
                  <div className={`flex items-start justify-between gap-2 border-b px-4 py-3 ${headerTint}`}>
                    <div className="min-w-0">
                      <div className="text-base font-extrabold leading-tight tabular-nums text-white">
                        {game.myScore} – {game.opponentScore}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-[#B5AFA4]">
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
                    className="flex flex-1 flex-col justify-between p-4 transition hover:bg-[#2E2C28]/60"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar
                          src={game.opponent.avatarUrl}
                          name={game.opponent.name}
                          size={30}
                        />
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="break-words text-sm font-bold text-[#87B3D1]">
                            {game.opponent.name}
                          </span>
                          <CountryFlag code={game.opponent.countryCode} size={12} />
                        </div>
                      </div>

                      <div className="mt-2.5 text-[11.5px] font-semibold tabular-nums text-[#D8D3C8]">
                        {formatCompactFormatTag({
                          dictionary: game.dictionary,
                          minutesPerSide: game.minutesPerSide,
                          overtimeMaxSec: game.overtimeMaxSec,
                          incrementSec: game.incrementSec,
                        })}
                      </div>
                      {game.seriesGameNumber && game.seriesGameNumber > 1 && (
                        <div className="mt-0.5 text-[11px] font-semibold text-[#F5B800]">
                          Rematch Series · Game {game.seriesGameNumber}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-[#9E998E]">
                        {game.endReason || "Completed"} · {game.moveCount} turns
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 text-[10px] font-extrabold tabular-nums">
                      <span
                        className={`rounded-[6px] px-1.5 py-0.5 ${
                          game.challengeRule === "void"
                            ? "bg-[#F5B800]/15 text-[#F5B800]"
                            : "bg-[#87B3D1]/15 text-[#87B3D1]"
                        }`}
                      >
                        {formatChallengeBadge(game.challengeRule)}
                      </span>
                      {hasDelta && game.ratingDelta !== undefined && (
                        <span
                          className={`rounded-[6px] px-1.5 py-0.5 ${
                            game.ratingDelta > 0
                              ? "bg-[#229968]/20 text-[#4EE2A4]"
                              : "bg-[#E03E52]/20 text-[#FF8A98]"
                          }`}
                        >
                          {formatRatingDelta(game.ratingDelta)}
                        </span>
                      )}
                      <span className="rounded-[6px] bg-white/[0.08] px-1.5 py-0.5 text-[#D8D3C8]">
                        {game.viewerWentFirst ? "1st" : "2nd"}
                      </span>
                    </div>
                  </Link>

                  <Link
                    href={`/watch/${game.id}?analyze=1`}
                    className="border-t border-white/[0.07] bg-[#21201D]/60 py-2.5 text-center text-xs font-extrabold text-[#87B3D1] transition hover:bg-[#33312D] hover:text-white"
                  >
                    Analyze
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {footerSection}
    </div>
  );
}
