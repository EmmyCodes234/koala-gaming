export const OVERTIME_MAX_SEC = 300; // default 5 minutes overtime allowance
export const OVERTIME_PENALTY_PER_MIN = 10; // -10 pts per started minute over 0:00

export function formatClock(sec: number, overtimeMaxSec: number = OVERTIME_MAX_SEC): string {
  if (sec < 0) {
    const abs = Math.min(overtimeMaxSec, Math.abs(Math.trunc(sec)));
    const m = Math.floor(abs / 60);
    const r = abs % 60;
    return `-${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }
  const s = Math.max(0, Math.trunc(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function computeOvertimeMinutes(
  clockSec: number,
  overtimeMaxSec: number = OVERTIME_MAX_SEC,
): number {
  if (clockSec >= 0) return 0;
  const maxMin = Math.ceil(overtimeMaxSec / 60);
  return Math.min(maxMin, Math.ceil(Math.abs(clockSec) / 60));
}

export function getOvertimePenaltyPoints(
  clockSec: number,
  overtimeMaxSec: number = OVERTIME_MAX_SEC,
): number {
  return computeOvertimeMinutes(clockSec, overtimeMaxSec) * OVERTIME_PENALTY_PER_MIN;
}

/** Woogles-style low-time threshold: max(20% of base time, 30s). */
export function isLowTimeClock(clockSec: number, minutesPerSide: number): boolean {
  const threshold = Math.max(30, Math.round(minutesPerSide * 60 * 0.2));
  return clockSec > 0 && clockSec <= threshold;
}

/**
 * Formats clocks with tenths precision (`mm:ss.d` / `-00:ss.d`) below 10 seconds
 * when `showTenthsBelow10` is enabled (matching Woogles ClockController).
 */
export function formatClockPrecise(
  sec: number,
  overtimeMaxSec: number = OVERTIME_MAX_SEC,
  showTenthsBelow10 = true,
): string {
  if (!showTenthsBelow10 || sec >= 10 || sec <= -10) {
    return formatClock(sec, overtimeMaxSec);
  }
  if (sec < 0) {
    const abs = Math.min(overtimeMaxSec, Math.abs(sec));
    const whole = Math.floor(abs);
    const tenths = Math.min(9, Math.floor((abs - whole) * 10));
    const m = Math.floor(whole / 60);
    const r = whole % 60;
    return `-${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}.${tenths}`;
  }
  const safe = Math.max(0, sec);
  const whole = Math.floor(safe);
  const tenths = Math.min(9, Math.floor((safe - whole) * 10));
  const m = Math.floor(whole / 60);
  const r = whole % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}.${tenths}`;
}
