"use client";

import { formatClockPrecise, isLowTimeClock, OVERTIME_MAX_SEC } from "@/lib/clock";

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
        className={`flex items-center justify-center whitespace-nowrap border border-white/[0.06] bg-[#1E1D1B] font-bold tracking-tight tabular-nums text-[#7C776E] ${
          compact ? "h-7 rounded-[7px] text-xs" : "h-9 rounded-[9px] text-sm"
        }`}
      >
        --:--
      </div>
    );
  }

  const inOvertime = clockSec < 0;
  const lowTime = isLowTimeClock(clockSec, minutesPerSide);

  const toneClass = inOvertime
    ? "border-[#E03E52]/28 bg-[#251E1E] text-[#EB8B96]"
    : lowTime
      ? "border-[#F5B800]/28 bg-[#24221C] text-[#F2C94C]"
      : isActive
        ? "border-white/[0.12] bg-[#282622] text-[#F5F3EE]"
        : "border-white/[0.06] bg-[#1E1D1B] text-[#A8A398]";

  return (
    <div
      className={`flex items-center justify-center whitespace-nowrap border font-bold tracking-tight tabular-nums transition-colors ${toneClass} ${
        compact ? "h-7 rounded-[7px] px-1.5 text-xs" : "h-9 rounded-[9px] px-2.5 text-sm"
      }`}
    >
      {formatClockPrecise(clockSec, overtimeMaxSec, isActive)}
    </div>
  );
}
