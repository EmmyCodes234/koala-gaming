import { OVERTIME_MAX_SEC } from "./clock";
import { expectedScore, RATING_K_FACTOR } from "./elo";

export type DictionaryName = "CSW24" | "NWL23";
export type ChallengeRule = "void" | "single" | "double" | "five" | "ten" | "triple";
export type RatingBucketKey = "cswRapid" | "cswRegular" | "cswBlitz" | "nwlRapid";

/** Shared labels for the four live rating buckets. */
export const RATING_BUCKETS: {
  id: RatingBucketKey;
  profileTitle: string;
  rankLabel: string;
  region: string;
}[] = [
  { id: "cswRapid", profileTitle: "CSW24 (Rapid)", rankLabel: "CSW Rapid", region: "International" },
  { id: "cswRegular", profileTitle: "CSW24 (Regular)", rankLabel: "CSW Regular", region: "International" },
  { id: "cswBlitz", profileTitle: "CSW24 (Blitz)", rankLabel: "CSW Blitz", region: "International" },
  { id: "nwlRapid", profileTitle: "NWL23 (Rapid)", rankLabel: "NWL Rapid", region: "North America" },
];

/** Map a game's dictionary and time control to the corresponding Koala rating bucket. */
export function getRatingBucket(dictionary: DictionaryName, minutesPerSide: number): RatingBucketKey {
  if (dictionary === "NWL23") return "nwlRapid";
  if (minutesPerSide <= 4) return "cswBlitz";
  if (minutesPerSide <= 12) return "cswRapid";
  return "cswRegular";
}

export function getSpeedBracketLabel(minutesPerSide: number): "Blitz" | "Rapid" | "Regular" {
  if (minutesPerSide <= 4) return "Blitz";
  if (minutesPerSide <= 12) return "Rapid";
  return "Regular";
}

export function getOvertimeMinutes(overtimeMaxSec?: number): number {
  const sec = typeof overtimeMaxSec === "number" ? overtimeMaxSec : OVERTIME_MAX_SEC;
  return Math.max(0, Math.round(sec / 60));
}

/** Woogles-style match info headline, e.g. "Rapid 10/5 · Classic · CSW24" or "Rapid 10+5/5 · Classic · CSW24". */
export function formatGameFormatLine(opts: {
  dictionary: DictionaryName | string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
  variant?: string;
}): string {
  const bracket = getSpeedBracketLabel(opts.minutesPerSide);
  const otMin = getOvertimeMinutes(opts.overtimeMaxSec);
  const inc = opts.incrementSec && opts.incrementSec > 0 ? `+${opts.incrementSec}` : "";
  const variant = opts.variant ?? "Classic";
  return `${bracket} ${opts.minutesPerSide}${inc}/${otMin} · ${variant} · ${opts.dictionary}`;
}

export function formatCompactFormatTag(opts: {
  dictionary: DictionaryName | string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
}): string {
  const bracket = getSpeedBracketLabel(opts.minutesPerSide);
  const otMin = getOvertimeMinutes(opts.overtimeMaxSec);
  const inc = opts.incrementSec && opts.incrementSec > 0 ? `+${opts.incrementSec}` : "";
  return `${opts.dictionary} · ${bracket} ${opts.minutesPerSide}${inc}/${otMin}`;
}

export function isChallengeRule(value: unknown): value is ChallengeRule {
  return (
    value === "void" ||
    value === "single" ||
    value === "double" ||
    value === "five" ||
    value === "ten" ||
    value === "triple"
  );
}

const CHALLENGE_COPY: Record<
  string,
  { badge: string; short: string; label: string; description: string }
> = {
  void: {
    badge: "VOID",
    short: "Void",
    label: "Void challenge",
    description:
      "If their play is phony it is removed and you keep your turn. If it is valid, play continues.",
  },
  single: {
    badge: "1X",
    short: "Single",
    label: "Single challenge",
    description:
      "Single challenge: challenge freely. If their play is valid, you keep your turn.",
  },
  double: {
    badge: "2X",
    short: "Double",
    label: "Lose turn challenge",
    description: "Double challenge: if their play is valid, you lose your next turn.",
  },
  five: {
    badge: "+5",
    short: "+5pt",
    label: "+5pt challenge",
    description: "Five-point challenge: if their play is valid, they gain 5 points.",
  },
  ten: {
    badge: "+10",
    short: "+10pt",
    label: "+10pt challenge",
    description: "Ten-point challenge: if their play is valid, they gain 10 points.",
  },
  triple: {
    badge: "3X",
    short: "Triple",
    label: "Triple challenge",
    description: "Triple challenge: whoever is wrong immediately loses the game.",
  },
};

function challengeCopy(rule: string) {
  return CHALLENGE_COPY[rule] ?? CHALLENGE_COPY.double;
}

export function formatChallengeRuleLabel(rule: string): string {
  return challengeCopy(rule).label;
}

export function formatChallengeRuleShort(rule: string): string {
  return challengeCopy(rule).short;
}

export function formatChallengeBadge(rule: string): string {
  return challengeCopy(rule).badge;
}

export function formatChallengeDescription(rule: string): string {
  return challengeCopy(rule).description;
}

/** Expected rating swing shown on an open seek before joining. */
export function getEloDelta(myRating: number, opponentRating: number) {
  const expected = expectedScore(myRating, opponentRating);
  return {
    win: Math.max(2, Math.round(RATING_K_FACTOR * (1 - expected))),
    loss: Math.max(2, Math.round(RATING_K_FACTOR * expected)),
  };
}

export function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function formatRatingDelta(delta: number): string {
  return formatSigned(delta);
}

export function formatShortDate(timestampMs: number): string {
  return new Date(timestampMs).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${months === 1 ? "month" : "months"} ago`;
  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}

export function buildPostGameShareText(opts: {
  gameId: string;
  p1Name: string;
  p2Name: string;
  p1Score: number;
  p2Score: number;
  winnerIndex?: 0 | 1 | "draw";
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  bestWord?: { word: string; points: number } | null;
  origin?: string;
}): string {
  const origin = opts.origin ?? "https://koalas.lol";
  const url = `${origin}/watch/${encodeURIComponent(opts.gameId)}?analyze=1`;
  const format = formatCompactFormatTag({
    dictionary: opts.dictionary,
    minutesPerSide: opts.minutesPerSide,
    overtimeMaxSec: opts.overtimeMaxSec,
  });
  const outcome =
    opts.winnerIndex === "draw"
      ? `Drew ${opts.p1Score}–${opts.p2Score}: ${opts.p1Name} vs ${opts.p2Name}`
      : opts.winnerIndex === 1
        ? `${opts.p2Name} beat ${opts.p1Name} (${opts.p2Score}–${opts.p1Score})`
        : `${opts.p1Name} beat ${opts.p2Name} (${opts.p1Score}–${opts.p2Score})`;
  const bestPart =
    opts.bestWord && opts.bestWord.points > 0
      ? ` | Best word: ${opts.bestWord.word} (+${opts.bestWord.points})`
      : "";
  return `🐨 ${outcome} on Koala (${format})${bestPart}\nAnalyze move by move → ${url}`;
}
