import { formatSigned } from "./gameFormat";

/**
 * The Canopy — Koala's recurring 5-minute arena.
 *
 * Events run for 60 minutes, every two hours, on even UTC hours:
 * 00:00–01:00, 02:00–03:00, … 22:00–23:00.
 * The schedule is derived from the clock so the pilot needs no event table.
 */

export const CANOPY_GAME_MINUTES = 5;
export const CANOPY_DURATION_MINUTES = 60;
export const CANOPY_INTERVAL_HOURS = 2;
export const CANOPY_MIN_GAMES_FOR_AWARDS = 3;
/** Players must be present in the queue recently; polls refresh this. */
export const CANOPY_QUEUE_STALE_MS = 30_000;
/** A short grace before the first Canopy clock starts, so both clients can load. */
export const CANOPY_START_GRACE_MS = 15_000;
/** Wait for overtime games to finish before locking trophies. */
export const CANOPY_FINALIZE_GRACE_MS = 15 * 60_000;
/** Placement trophies need at least two qualified players. */
export const CANOPY_MIN_PLAYERS_FOR_PLACEMENTS = 2;

export function canopyEventWindow(eventId: string): { start: number; end: number } | null {
  const start = Number(eventId.replace("canopy-", ""));
  if (!Number.isFinite(start)) return null;
  return { start, end: start + CANOPY_DURATION_MINUTES * 60_000 };
}

export interface CanopyEvent {
  id: string;
  name: string;
  startsAt: number;
  endsAt: number;
  live: boolean;
  /** True during the live hour and during the one-hour lobby before it. */
  joinable: boolean;
  /** The start of the next event when live; otherwise the start of this upcoming event. */
  nextStartsAt: number;
  startsInMs: number;
  endsInMs: number;
}

export function getCanopyEvent(now = Date.now()): CanopyEvent {
  const d = new Date(now);
  const hour = d.getUTCHours();
  const startHour = hour - (hour % 2);
  let start = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    startHour,
    0,
    0,
    0,
  );
  let end = start + CANOPY_DURATION_MINUTES * 60_000;
  let next = start + CANOPY_INTERVAL_HOURS * 60 * 60_000;

  if (now >= end) {
    start = next;
    end = start + CANOPY_DURATION_MINUTES * 60_000;
    next = start + CANOPY_INTERVAL_HOURS * 60 * 60_000;
  }

  const live = now >= start && now < end;
  const joinable = now >= start - CANOPY_DURATION_MINUTES * 60_000 && now < end;

  return {
    id: `canopy-${start}`,
    name: "Canopy Open",
    startsAt: start,
    endsAt: end,
    live,
    joinable,
    nextStartsAt: live ? next : start,
    startsInMs: live ? 0 : Math.max(0, start - now),
    endsInMs: live ? Math.max(0, end - now) : 0,
  };
}

export function formatCanopyCountdown(ms: number): string {
  if (ms <= 0) return "now";
  const totalMinutes = Math.ceil(ms / 60_000);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

/** A tie scores half a win in the Canopy standings. */
export function formatCanopyWins(wins: number, draws: number): string {
  const value = wins + draws * 0.5;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function formatCanopySpread(spread: number): string {
  return formatSigned(spread);
}

export function canopySpreadTone(spread: number): string {
  if (spread > 0) return "text-emerald-ink";
  if (spread < 0) return "text-crimson-ink";
  return "text-muted-2";
}


