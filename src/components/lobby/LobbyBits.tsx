"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { playTactileCue } from "@/lib/soundEffects";
import type { PublicUser } from "@/server/authStore";
import { openAuthModal } from "../AppShell";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";
import { ClockTileIcon, PlusTileIcon } from "../ScrabbleIcons";
import type { ChallengeRule, DictionaryChoice } from "./lobbyApi";

export function LexiconBadge({ dictionary }: { dictionary: DictionaryChoice }) {
  return (
    <span
      title={dictionary === "CSW24" ? "CSW24 — Collins Scrabble Words" : "NWL23 — NASPA Word List"}
      className="inline-flex items-center rounded-[5px] bg-wash px-1.5 py-0.5 text-[10.5px] font-bold tracking-tight text-ink-3"
    >
      {dictionary}
    </span>
  );
}

export function RuleLabel({ rule }: { rule: ChallengeRule }) {
  return (
    <>
      {rule === "void"
        ? "Void"
        : rule === "single"
          ? "Single"
          : rule === "double"
            ? "Double"
            : rule === "five"
              ? "+5pt"
              : rule === "ten"
                ? "+10pt"
                : "Triple"}
    </>
  );
}

export function AccountStrip({
  user,
}: {
  user: PublicUser | null;
}) {
  if (!user) {
    return (
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="text-sm font-bold text-ink">Ready for a game?</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAuthModal("signup")}
            className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold"
          >
            Create account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <PlayerAvatar src={user.avatarUrl} name={user.fullName} size={38} statusDot="online" />
      <div className="min-w-0 leading-tight">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 break-words text-sm font-bold text-ink sm:text-base">
            {user.fullName}
          </span>
          <CountryFlag code={user.countryCode} size={15} />
        </div>
        <div className="mt-0.5 break-words text-[11px] font-semibold text-muted">
          @{user.handle}
        </div>
      </div>
    </div>
  );
}

export function RatingPill({ rating, gamesPlayed }: { rating: number; gamesPlayed: number }) {
  return (
    <Link
      href="/profile"
      onClick={() => playTactileCue("tick")}
      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap tabular-nums text-ink transition hover:border-line-strong hover:bg-surface-3 sm:text-xs"
    >
      <ClockTileIcon size={13} className="text-gold-ink" />
      <span>{rating} Rapid</span>
      <span className="text-ink/30">·</span>
      <span className="text-ink-3">{gamesPlayed} Games</span>
    </Link>
  );
}

export function SetupPills({
  dictionary,
  challengeRule,
  onToggleDictionary,
  onCycleRule,
}: {
  dictionary: DictionaryChoice;
  challengeRule: ChallengeRule;
  onToggleDictionary: () => void;
  onCycleRule: () => void;
}) {
  return (
    <div className="flex min-h-[40px] items-center gap-1 rounded-[10px] border border-line bg-surface p-1">
      <button
        type="button"
        onClick={() => {
          playTactileCue("tick");
          onToggleDictionary();
        }}
        title="Switch dictionary"
        className="cursor-pointer transition hover:opacity-85"
      >
        <LexiconBadge dictionary={dictionary} />
      </button>
      <button
        type="button"
        onClick={() => {
          playTactileCue("tick");
          onCycleRule();
        }}
        title="Switch challenge rule"
        className="cursor-pointer rounded-[6px] px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-ink-3 transition hover:bg-surface-4 hover:text-ink"
      >
        <RuleLabel rule={challengeRule} />
      </button>
    </div>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  if (!message) return null;
  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-[12px] border border-crimson/30 bg-crimson/12 px-4 py-3 text-[13px] font-semibold text-crimson-ink">
      <span className="min-w-0 leading-relaxed">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="shrink-0 cursor-pointer font-bold text-ink"
      >
        <PlusTileIcon size={13} className="rotate-45" />
      </button>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1
          className="text-[28px] leading-none font-bold tracking-[-0.02em] text-ink sm:text-[34px]"
          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
        >
          {title}
        </h1>
        <p className="mt-2.5 max-w-[560px] text-[13px] leading-relaxed text-muted sm:text-sm">
          {description}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`overflow-hidden rounded-[16px] border border-line bg-surface ${className}`}
    >
      {children}
    </section>
  );
}
