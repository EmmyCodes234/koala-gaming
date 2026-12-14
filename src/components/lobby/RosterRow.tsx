"use client";

import Link from "next/link";
import type { PublicUser } from "@/server/authStore";
import { BADGES, sanitizeAchievements } from "@/lib/achievements";
import { playTactileCue } from "@/lib/soundEffects";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";
import { BadgeMedal } from "../badges/BadgeMedal";
import { FoundingBadge } from "../badges/FoundingBadge";

/** One player row: avatar, name with flair, rating line, and a Challenge action. */
export function RosterRow({
  player,
  isSelf,
  onNavigate,
}: {
  player: PublicUser;
  isSelf: boolean;
  onNavigate?: () => void;
}) {
  const patronBadge = sanitizeAchievements(player.achievements)
    .filter((a) => BADGES[a.badgeId]?.family === "patrons")
    .sort((a, b) => (BADGES[b.badgeId]?.priority ?? 0) - (BADGES[a.badgeId]?.priority ?? 0))[0];

  return (
    <div className="flex items-center justify-between gap-2 px-1 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <PlayerAvatar
          src={player.avatarUrl}
          name={player.fullName}
          size={32}
          statusDot={player.online ? "online" : null}
        />
        <div className="min-w-0">
          <Link
            href={isSelf ? "/profile" : `/u/${encodeURIComponent(player.handle)}`}
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-ink hover:text-gold-ink"
          >
            <span className="truncate">{isSelf ? "You" : `@${player.handle}`}</span>
            {!isSelf && <CountryFlag code={player.countryCode} size={13} />}
            {player.isFoundingPlayer ? <FoundingBadge size={17} /> : null}
            {player.highestBadgeId ? (
              <BadgeMedal badgeId={player.highestBadgeId} size={16} />
            ) : null}
            {patronBadge ? (
              <BadgeMedal
                badgeId={patronBadge.badgeId}
                size={16}
                earnedAt={patronBadge.earnedAt}
              />
            ) : null}
          </Link>
          <div className="mt-0.5 truncate text-[11px] tabular-nums text-muted">
            {isSelf ? `@${player.handle}` : player.fullName} · {player.ratings.cswRapid}
          </div>
        </div>
      </div>
      {isSelf ? (
        <span className="shrink-0 rounded-full bg-emerald/15 px-2 py-0.5 text-[11px] font-bold text-emerald-ink">
          You
        </span>
      ) : (
        <Link
          href={`/play?challenge=${encodeURIComponent(player.handle)}`}
          onClick={() => {
            playTactileCue("tick");
            onNavigate?.();
          }}
          className="shrink-0 cursor-pointer rounded-full border border-line-strong px-3 py-1 text-[11px] font-bold text-muted transition hover:border-gold hover:text-gold-ink"
        >
          Challenge
        </Link>
      )}
    </div>
  );
}
