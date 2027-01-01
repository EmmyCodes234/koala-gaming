// Ported from src/lib/gameFormat.ts (web) + elo delta for seek rows.
import { OVERTIME_MAX_SEC } from './clock';

export const DEFAULT_RATING = 1500;
const RATING_K_FACTOR = 24;

export function expectedScore(rating: number, opponent: number): number {
  return 1 / (1 + Math.pow(10, (opponent - rating) / 400));
}

/** Expected rating swing shown on an open seek before joining (web parity). */
export function getEloDelta(myRating: number, opponentRating: number) {
  const expected = expectedScore(myRating, opponentRating);
  return {
    win: Math.max(2, Math.round(RATING_K_FACTOR * (1 - expected))),
    loss: Math.max(2, Math.round(RATING_K_FACTOR * expected)),
  };
}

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

export type ChallengeRuleId = 'void' | 'single' | 'double' | 'five' | 'ten' | 'triple';

export const CHALLENGE_RULES: ChallengeRuleId[] = ['void', 'single', 'double', 'five', 'ten', 'triple'];

// Labels used by the web seek-setup sheet segmented control.
export const CHALLENGE_RULE_SHEET_OPTIONS: Array<{ value: ChallengeRuleId; label: string }> = [
  { value: 'void', label: 'Void' },
  { value: 'single', label: 'Single' },
  { value: 'double', label: 'Double' },
  { value: 'five', label: '5 pts' },
  { value: 'ten', label: '10 pts' },
  { value: 'triple', label: 'Triple' },
];

const CHALLENGE_LABELS: Record<string, string> = {
  void: 'Void challenge',
  single: 'Single challenge',
  double: 'Lose turn challenge',
  five: '+5pt challenge',
  ten: '+10pt challenge',
  triple: 'Triple challenge',
};

const CHALLENGE_SHORTS: Record<string, string> = {
  void: 'Void',
  single: 'Single',
  double: 'Double',
  five: '+5pt',
  ten: '+10pt',
  triple: 'Triple',
};

export function formatChallengeRuleLabel(rule: string): string {
  return CHALLENGE_LABELS[rule] ?? CHALLENGE_LABELS.double;
}

export function formatChallengeRuleShort(rule: string): string {
  return CHALLENGE_SHORTS[rule] ?? CHALLENGE_SHORTS.double;
}

const CHALLENGE_BADGES: Record<string, string> = {
  void: 'VOID',
  single: '1X',
  double: '2X',
  five: '+5',
  ten: '+10',
  triple: '3X',
};

export function formatChallengeBadge(rule: string): string {
  return CHALLENGE_BADGES[rule] ?? CHALLENGE_BADGES.double;
}

export function formatCompactFormatTag(opts: {
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
}): string {
  const bracket = getSpeedBracketLabel(opts.minutesPerSide);
  const otMin = getOvertimeMinutes(opts.overtimeMaxSec);
  const inc = opts.incrementSec && opts.incrementSec > 0 ? `+${opts.incrementSec}` : '';
  return `${opts.dictionary} · ${bracket} ${opts.minutesPerSide}${inc}/${otMin}`;
}

export function formatRatingDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function formatShortDate(timestampMs: number): string {
  return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? 'year' : 'years'} ago`;
}

export function buildPostGameShareText(opts: {
  gameId: string;
  p1Name: string;
  p2Name: string;
  p1Score: number;
  p2Score: number;
  winnerIndex?: 0 | 1 | 'draw';
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  bestWord?: { word: string; points: number } | null;
  origin?: string;
}): string {
  const origin = opts.origin ?? 'https://koalas.lol';
  const url = `${origin}/watch/${encodeURIComponent(opts.gameId)}?analyze=1`;
  const format = formatCompactFormatTag({
    dictionary: opts.dictionary,
    minutesPerSide: opts.minutesPerSide,
    overtimeMaxSec: opts.overtimeMaxSec,
  });
  const outcome =
    opts.winnerIndex === 'draw'
      ? `Drew ${opts.p1Score}-${opts.p2Score}: ${opts.p1Name} vs ${opts.p2Name}`
      : opts.winnerIndex === 1
        ? `${opts.p2Name} beat ${opts.p1Name} (${opts.p2Score}-${opts.p1Score})`
        : `${opts.p1Name} beat ${opts.p2Name} (${opts.p1Score}-${opts.p2Score})`;
  const bestPart =
    opts.bestWord && opts.bestWord.points > 0
      ? ` | Best word: ${opts.bestWord.word} (+${opts.bestWord.points})`
      : '';
  return `🐨 ${outcome} on Koala (${format})${bestPart}\nAnalyze move by move → ${url}`;
}
