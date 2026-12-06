"use client";

import type { ReactNode } from "react";
import { formatChallengeRuleLabel, formatGameFormatLine } from "@/lib/gameFormat";

export function GameInfoStrip({
  dictionary,
  minutesPerSide,
  overtimeMaxSec,
  incrementSec,
  challengeRule,
  rated,
  compactMobile = false,
  trailing,
}: {
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
  challengeRule: string;
  rated: boolean;
  compactMobile?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <div
      className={
        compactMobile
          ? "flex w-full max-w-[540px] flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[12px] border border-white/[0.05] bg-[#262421] px-4 py-2.5"
          : "rounded-[16px] border border-white/[0.05] bg-[#262421] px-4 py-3.5"
      }
    >
      <div className="min-w-0">
        <div className="text-[12.5px] font-bold text-white tabular-nums">
          {formatGameFormatLine({
            dictionary,
            minutesPerSide,
            overtimeMaxSec,
            incrementSec,
            variant: "Classic",
          })}
        </div>
        <div className="mt-0.5 text-[11px] text-[#9E998E]">
          {formatChallengeRuleLabel(challengeRule)} · {rated ? "Rated" : "Casual"}
        </div>
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );
}
