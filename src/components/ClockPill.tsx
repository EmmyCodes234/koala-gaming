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
        className={`flex items-center justify-center whitespace-nowrap border border-line bg-surface-2 font-bold tracking-tight tabular-nums text-muted-2 ${
          compact ? "h-7 rounded-[7px] text-xs" : "h-9 rounded-[9px] text-sm"
        }`}
      >
        Final
      </div>
    );
  }

  const inOvertime = clockSec < 0;
  const lowTime = isLowTimeClock(clockSec, minutesPerSide);

  const toneClass = inOvertime
    ? "border-crimson/28 bg-crimson/10 text-crimson-ink"
    : lowTime
      ? "border-gold/28 bg-gold/10 text-gold-ink"
      : isActive
        ? "border-line-strong bg-surface-2 text-ink"
        : "border-line bg-surface-2 text-muted";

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
