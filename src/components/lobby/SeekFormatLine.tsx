"use client";

import { RuleLabel } from "./LobbyBits";
import type { ChallengeRule } from "./lobbyApi";

/** The compact table-format line shared by the lobby and the Seeks board. */
export function SeekFormatLine({
  seek,
}: {
  seek: {
    dictionary: string;
    minutesPerSide: number;
    incrementSec?: number;
    overtimeMinutes?: number;
    challengeRule: ChallengeRule;
    rated: boolean;
    vegasScoring?: boolean;
    vegasTerms?: { stakeKobo: number; biggieValueKobo: number; bestOf: number } | null;
  };
}) {
  const fmtNaira = (kobo: number) =>
    `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(kobo / 100)}`;
  return (
    <>
      {seek.dictionary} · {seek.minutesPerSide}
      {seek.incrementSec ? `+${seek.incrementSec}` : "m"} · +{seek.overtimeMinutes ?? 5}m OT ·{" "}
      <RuleLabel rule={seek.challengeRule} /> · {seek.rated ? "Rated" : "Casual"}
      {seek.vegasScoring ? (
        <span className="font-bold text-gold-ink">
          {" "}
          · Vegas{seek.vegasTerms ? ` · Best of ${seek.vegasTerms.bestOf} · ${fmtNaira(seek.vegasTerms.stakeKobo)} per game` : ""}
        </span>
      ) : null}
    </>
  );
}
