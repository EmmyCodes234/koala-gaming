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
  };
}) {
  return (
    <>
      {seek.dictionary} · {seek.minutesPerSide}
      {seek.incrementSec ? `+${seek.incrementSec}` : "m"} · +{seek.overtimeMinutes ?? 5}m OT ·{" "}
      <RuleLabel rule={seek.challengeRule} /> · {seek.rated ? "Rated" : "Casual"}
    </>
  );
}
