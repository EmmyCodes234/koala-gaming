// Ported from src/lib/clock.ts (web).
export const OVERTIME_MAX_SEC = 300;

export function formatClock(sec: number, overtimeMaxSec: number = OVERTIME_MAX_SEC): string {
  if (sec < 0) {
    const abs = Math.min(overtimeMaxSec, Math.abs(Math.trunc(sec)));
    const m = Math.floor(abs / 60);
    const r = abs % 60;
    return `-${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  const s = Math.max(0, Math.trunc(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function isLowTimeClock(clockSec: number, minutesPerSide: number): boolean {
  const threshold = Math.max(30, Math.round(minutesPerSide * 60 * 0.2));
  return clockSec > 0 && clockSec <= threshold;
}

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
    return `-${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${tenths}`;
  }
  const safe = Math.max(0, sec);
  const whole = Math.floor(safe);
  const tenths = Math.min(9, Math.floor((safe - whole) * 10));
  const m = Math.floor(whole / 60);
  const r = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${tenths}`;
}
