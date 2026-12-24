"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { describePlayerActivity } from "@/lib/playerActivity";
import { usePlayerActivity } from "@/lib/usePlayerActivity";
import { BadgeMedal } from "./badges/BadgeMedal";
import { FoundingBadge } from "./badges/FoundingBadge";
import { CountryFlag } from "./CountryFlag";
import {
  ACTIVITY_TONE,
  PlayerActivityGameSummary,
  PlayerActivityStatusLine,
} from "./PlayerActivitySummary";
import { PlayerAvatar } from "./PlayerAvatar";
import { PlusTileIcon } from "./ScrabbleIcons";

export interface PlayerPeekTarget {
  handle: string;
  name: string;
  avatarUrl?: string;
  countryCode?: string;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  rating?: number;
  isSelf?: boolean;
}

/**
 * The board-HUD player card: a compact public profile plus what they are doing
 * right now (playing, watching, idle) and a one-tap way to follow their match.
 * Opens as a bottom sheet on phones and a centered card on desktop.
 */
export function PlayerProfilePeek({
  target,
  currentGameId,
  onClose,
}: {
  target: PlayerPeekTarget | null;
  currentGameId?: string;
  onClose: () => void;
}) {
  const open = Boolean(target);
  const { player, activity, loading } = usePlayerActivity(target?.handle ?? null, {
    enabled: open,
    pollMs: 20_000,
  });
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab") {
        const els = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ) ?? [],
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (els.length === 0) return;
        const firstEl = els[0];
        const lastEl = els[els.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      restoreRef.current?.focus?.();
    };
  }, [open]);

  if (!target) return null;

  const description = describePlayerActivity(activity);
  const tone = ACTIVITY_TONE[description.tone];
  const game = description.game;
  const isSameGame = Boolean(game && currentGameId && game.id === currentGameId);
  const avatarUrl = player?.avatarUrl ?? target.avatarUrl;
  const name = player?.fullName ?? target.name;
  const handle = player?.handle ?? target.handle;
  const countryCode = player?.countryCode ?? target.countryCode;
  const rating = player?.ratings?.cswRapid ?? target.rating;
  const badgeId = player?.highestBadgeId ?? target.highestBadgeId;
  const profileHref = target.isSelf ? "/profile" : `/u/${encodeURIComponent(handle)}`;
  const watchHref = game && !isSameGame ? `/watch/${game.id}` : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-[420px] overflow-y-auto rounded-t-[22px] border border-line bg-surface p-5 shadow-float sm:rounded-[18px]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong sm:hidden" />

        <div className="flex items-start gap-3">
          <PlayerAvatar
            src={avatarUrl}
            name={name}
            size={54}
            statusDot={
              description.tone === "playing"
                ? "playing"
                : description.tone === "watching"
                  ? "watching"
                  : description.tone === "idle"
                    ? "online"
                    : null
            }
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2
                id={titleId}
                className="min-w-0 break-words text-lg font-bold tracking-tight text-ink"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                {name}
              </h2>
              <CountryFlag code={countryCode} size={15} />
            </div>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-muted">
              <span className="min-w-0 truncate">@{handle}</span>
              {typeof rating === "number" && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{rating} CSW Rapid</span>
                </>
              )}
              {badgeId && <BadgeMedal badgeId={badgeId} size={18} className="ml-0.5" />}
              {(player?.isFoundingPlayer ?? target.isFoundingPlayer) ? (
                <FoundingBadge size={18} />
              ) : null}
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close player card"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[9px] bg-surface-3 text-ink transition hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            <PlusTileIcon size={15} className="rotate-45" />
          </button>
        </div>

        <div className={`mt-4 rounded-[12px] border px-3.5 py-3 ${tone.ring} ${tone.wash}`}>
          {!activity && loading ? (
            <div className="space-y-2" aria-hidden="true">
              <div className="h-3.5 w-28 animate-pulse rounded bg-wash" />
              <div className="h-7 animate-pulse rounded-[7px] bg-wash" />
              <div className="h-7 animate-pulse rounded-[7px] bg-wash" />
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <PlayerActivityStatusLine
                    description={description}
                    live={description.tone === "playing" || description.tone === "watching"}
                    className="text-[12.5px]"
                  />
                  {description.detail && (
                    <p className="mt-0.5 text-[11px] leading-snug text-muted">
                      {description.detail}
                    </p>
                  )}
                </div>
                {isSameGame && (
                  <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[9.5px] font-bold text-muted-2">
                    This match
                  </span>
                )}
              </div>

              {game && (
                <PlayerActivityGameSummary
                  game={game}
                  highlightHandle={handle}
                  className="mt-2.5"
                />
              )}
            </>
          )}
        </div>

        {player?.bio && (
          <p className="mt-3 break-words text-[11.5px] leading-relaxed text-ink-3">
            {player.bio}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            href={profileHref}
            onClick={onClose}
            className="koala-btn-slate inline-flex min-h-[40px] items-center justify-center rounded-[10px] px-4 py-2 text-xs font-extrabold"
          >
            {target.isSelf ? "Open your profile" : "View profile"}
          </Link>
          {watchHref && (
            <Link
              href={watchHref}
              onClick={onClose}
              className="koala-btn-amber inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] px-4 py-2 text-xs font-extrabold"
            >
              Watch match
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
