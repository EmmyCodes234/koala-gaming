// Ported from src/lib/gameFormat.ts (web) — labels only.
import { OVERTIME_MAX_SEC } from './clock';

export function getSpeedBracketLabel(minutesPerSide: number): 'Blitz' | 'Rapid' | 'Regular' {
  if (minutesPerSide <= 4) return 'Blitz';
  if (minutesPerSide <= 12) return 'Rapid';
  return 'Regular';
}

export function getOvertimeMinutes(overtimeMaxSec?: number): number {
  const sec = typeof overtimeMaxSec === 'number' ? overtimeMaxSec : OVERTIME_MAX_SEC;
  return Math.max(0, Math.round(sec / 60));
}

export function formatGameFormatLine(opts: {
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
  variant?: string;
}): string {
  const bracket = getSpeedBracketLabel(opts.minutesPerSide);
  const otMin = getOvertimeMinutes(opts.overtimeMaxSec);
  const inc = opts.incrementSec && opts.incrementSec > 0 ? `+${opts.incrementSec}` : '';
  const variant = opts.variant ?? 'Classic';
  return `${bracket} ${opts.minutesPerSide}${inc}/${otMin} · ${variant} · ${opts.dictionary}`;
}

const CHALLENGE_LABELS: Record<string, string> = {
  void: 'Void challenge',
  single: 'Single challenge',
  double: 'Lose turn challenge',
  five: '+5pt challenge',
  ten: '+10pt challenge',
  triple: 'Triple challenge',
};

export function formatChallengeRuleLabel(rule: string): string {
  return CHALLENGE_LABELS[rule] ?? CHALLENGE_LABELS.double;
}
