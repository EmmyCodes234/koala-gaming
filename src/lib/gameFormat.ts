import { OVERTIME_MAX_SEC } from "./clock";

export type DictionaryName = "CSW24" | "NWL23";
export type RatingBucketKey = "cswRapid" | "cswRegular" | "cswBlitz" | "nwlRapid";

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

export function formatChallengeRuleLabel(rule: string): string {
  switch (rule) {
    case "void":
      return "Void challenge";
    case "five":
      return "+5pt challenge";
    case "ten":
      return "+10pt challenge";
    case "single":
      return "Single challenge";
    case "triple":
      return "Triple challenge";
    default:
      return "Lose turn challenge";
  }
}

export function formatChallengeBadge(rule: string): string {
  switch (rule) {
    case "void":
      return "VOID";
    case "five":
      return "+5";
    case "ten":
      return "+10";
    case "single":
      return "1X";
    case "triple":
      return "3X";
    default:
      return "2X";
  }
}

export function formatRatingDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return "0";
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
