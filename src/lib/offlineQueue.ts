"use client";

export interface QueuedTournamentAction {
  id: string;
  url: string;
  body: Record<string, unknown>;
  label: string;
  createdAt: number;
}

const STORAGE_KEY = "koala_tournament_offline_queue_v1";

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
  const current = readOfflineQueue();
  if (current.some((item) => item.id === action.id)) return;
  const next: QueuedTournamentAction[] = [
    ...current,
    { ...action, createdAt: Date.now() },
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
  conflictError: string | null;
}> {
  if (
    typeof window === "undefined" ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  ) {
    return { sent: 0, conflictError: null };
  }
  const queue = readOfflineQueue();
  let sent = 0;

  for (const item of queue) {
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
          conflictError:
            data.error ?? `Conflict replaying "${item.label}". Review the table before retrying.`,
        };
      }
      if (res.ok || res.status === 400 || res.status === 403 || res.status === 404) {
        clearOfflineAction(item.id);
        if (res.ok) sent += 1;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  return { sent, conflictError: null };
}
