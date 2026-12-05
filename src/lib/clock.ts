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
