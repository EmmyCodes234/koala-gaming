"use client";

import {
  formatClockPrecise,
  getOvertimePenaltyPoints,
  isLowTimeClock,
  OVERTIME_MAX_SEC,
} from "@/lib/clock";

export function ClockPill({
  clockSec,
  minutesPerSide,
  overtimeMaxSec = OVERTIME_MAX_SEC,
  isDone = false,
  isActive = false,
  compact = false,
}: {
  clockSec: number;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  isDone?: boolean;
  isActive?: boolean;
  compact?: boolean;
}) {
  if (isDone) {
    return (
      <div
        className={`whitespace-nowrap border border-white/[0.08] bg-[#21201D] font-bold text-[#9E998E] ${
          compact
            ? "rounded-[7px] py-0.5 text-xs leading-5"
            : "rounded-[9px] py-1.5 text-sm"
        }`}
      >
        --:--
      </div>
    );
  }

  const inOvertime = clockSec < 0;
  const lowTime = isLowTimeClock(clockSec, minutesPerSide);
  const overtimePenalty = inOvertime ? getOvertimePenaltyPoints(clockSec, overtimeMaxSec) : 0;

  const toneClass = inOvertime
    ? "border-[#E03E52]/65 bg-[#E03E52]/18 text-[#FF8A98]"
    : lowTime
      ? "border-[#F5B800]/65 bg-[#F5B800]/16 text-[#F5B800]"
      : "border-white/[0.08] bg-[#21201D] text-white";

  return (
    <div
      className={`flex items-center justify-center gap-1 whitespace-nowrap border font-bold tabular-nums transition-colors ${toneClass} ${
        compact ? "rounded-[7px] px-1 py-0.5 text-xs leading-5" : "rounded-[9px] px-2 py-1.5 text-sm"
      }`}
    >
      <span>{formatClockPrecise(clockSec, overtimeMaxSec, isActive)}</span>
      {overtimePenalty > 0 && (
        <span className="rounded bg-[#E03E52]/30 px-1 py-0.2 text-[9px] font-extrabold text-[#FFB3BD]">
          -{overtimePenalty}
        </span>
      )}
    </div>
  );
}
