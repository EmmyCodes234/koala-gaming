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
  const isCsw = dictionary === "CSW24";
  return (
    <span
      title={isCsw ? "CSW24 — Collins Scrabble Words" : "NWL23 — NASPA Word List"}
      className={`inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[10px] font-extrabold tracking-tight ${
        isCsw
          ? "bg-[#3B78A8]/20 text-[#9AC6EA] ring-1 ring-[#3B78A8]/35"
          : "bg-[#F5B800]/15 text-[#F5C642] ring-1 ring-[#F5B800]/30"
      }`}
    >
      {dictionary}
    </span>
  );
}

export function RuleLabel({
  rule,
}: {
  rule: ChallengeRule | "double";
}) {
  return (
    <>
      {rule === "void"
        ? "Void"
        : rule === "five"
          ? "+5pt"
          : rule === "ten"
            ? "+10pt"
            : "Lose turn"}
    </>
  );
}

export function AccountStrip({
  user,
  eyebrow = "Clubroom",
}: {
  user: PublicUser | null;
  eyebrow?: string;
}) {
  if (!user) {
    return (
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="text-[10.5px] font-extrabold tracking-[0.14em] text-[#F5B800] uppercase">
            {eyebrow}
          </div>
          <div className="text-sm font-bold text-white">Ready for a game?</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAuthModal("signup")}
            className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold"
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => openAuthModal("signin")}
            className="koala-btn-slate min-h-[38px] cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-bold"
          >
            Sign in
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
          <span className="truncate text-sm font-bold text-white sm:text-base">
            {user.fullName}
          </span>
          <CountryFlag code={user.countryCode} size={15} />
        </div>
        <div className="mt-0.5 truncate text-[11px] font-semibold text-[#9E998E]">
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
      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#262421] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap tabular-nums text-white transition hover:border-white/25 hover:bg-[#33312D] sm:text-xs"
    >
      <ClockTileIcon size={13} className="text-[#F5B800]" />
      <span>{rating} Rapid</span>
      <span className="text-white/30">·</span>
      <span className="text-[#B6B1A6]">{gamesPlayed} Games</span>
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
    <div className="flex min-h-[38px] items-center gap-1 rounded-[10px] border border-white/[0.08] bg-[#262421] p-1">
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
        className="cursor-pointer rounded-[6px] px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-[#C8C3B8] transition hover:bg-[#383531] hover:text-white"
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
    <div className="mb-3 flex items-start justify-between gap-3 rounded-[12px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3.5 py-2.5 text-xs font-semibold text-[#FF8A98]">
      <span className="min-w-0 leading-relaxed">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="shrink-0 cursor-pointer font-bold text-white"
      >
        <PlusTileIcon size={13} className="rotate-45" />
      </button>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="text-[10.5px] font-extrabold tracking-[0.16em] text-[#F5B800] uppercase">
          {eyebrow}
        </div>
        <h1
          className="mt-1 text-[26px] leading-none font-bold tracking-[-0.02em] text-white sm:text-[32px]"
          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
        >
          {title}
        </h1>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#9E998E] sm:text-sm">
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
      className={`overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#262421] ${className}`}
    >
      {children}
    </section>
  );
}
