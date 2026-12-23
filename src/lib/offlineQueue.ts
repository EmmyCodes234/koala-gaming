"use client";

export interface QueuedTournamentAction {
  id: string;
  url: string;
  body: Record<string, unknown>;
  label: string;
  createdAt: number;
}

const STORAGE_KEY = "koala_tournament_offline_queue_v1";
/** A queued action older than this is stale (rounds move on) and is dropped. */
const MAX_AGE_MS = 10 * 60_000;

export function readOfflineQueue(): QueuedTournamentAction[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedTournamentAction[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(action: Omit<QueuedTournamentAction, "createdAt">): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const current = readOfflineQueue().filter((item) => now - item.createdAt < MAX_AGE_MS);
  // Latest payload for the same id wins: an offline correction replaces the
  // original result instead of being silently ignored as a duplicate.
  const next: QueuedTournamentAction[] = [
    ...current.filter((item) => item.id !== action.id),
    { ...action, createdAt: now },
  ].slice(-30);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
}

export function clearOfflineAction(id: string): void {
  if (typeof window === "undefined") return;
  const next = readOfflineQueue().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Replay queued actions in order on reconnect (Flow I1).
 * Stops and returns any conflict (409) so it surfaces to the user rather than
 * silently overwriting server state.
 */
export async function flushOfflineQueue(): Promise<{
  sent: number;
  /** Ids that were sent successfully, so callers can react to their own item. */
  sentIds: string[];
  conflictError: string | null;
}> {
  if (
    typeof window === "undefined" ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  ) {
    return { sent: 0, sentIds: [], conflictError: null };
  }
  const queue = readOfflineQueue();
  let sent = 0;
  const sentIds: string[] = [];

  for (const item of queue) {
    if (Date.now() - item.createdAt >= MAX_AGE_MS) {
      clearOfflineAction(item.id);
      continue;
    }
    try {
      const res = await fetch(item.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.body),
      });
      if (res.status === 409) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        clearOfflineAction(item.id);
        return {
          sent,
          sentIds,
          conflictError:
            data.error ?? `Conflict replaying "${item.label}". Review the table before retrying.`,
        };
      }
      if (res.ok || res.status === 400 || res.status === 403 || res.status === 404) {
        clearOfflineAction(item.id);
        if (res.ok) {
          sent += 1;
          sentIds.push(item.id);
        }
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  return { sent, sentIds, conflictError: null };
}
