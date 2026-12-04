"use client";

import { useQuery } from "convex/react";
import { useEffect, useRef } from "react";
import { api } from "../../convex/_generated/api";

/**
 * Realtime invalidation over Convex.
 *
 * Convex holds the durable game/lobby state and pushes a tiny, sanitized
 * "revision" fingerprint to subscribed browsers. When it changes we re-run the
 * existing authenticated `/api` fetch, so racks, the bag and private chat never
 * cross the public realtime boundary.
 *
 * If `NEXT_PUBLIC_CONVEX_URL` is not configured the watchers render nothing and
 * the app falls back to its polling behaviour.
 */
export const convexRealtimeEnabled = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

function useRevisionEffect(fingerprint: string | null, onChange: () => void) {
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (fingerprint === null) return;
    if (last.current === null) {
      // First resolved value describes the state we already fetched.
      last.current = fingerprint;
      return;
    }
    if (last.current !== fingerprint) {
      last.current = fingerprint;
      onChange();
    }
  }, [fingerprint, onChange]);
}

function GameRevisionWatcherInner({
  gameId,
  includeViewers = false,
  onChange,
}: {
  gameId: string;
  includeViewers?: boolean;
  onChange: () => void;
}) {
  const revision = useQuery(api.games.revision, { id: gameId });

  let fingerprint: string | null = null;
  if (revision !== undefined) {
    fingerprint = revision
      ? `${revision.updatedAt}:${revision.status}:${revision.turnCount}${includeViewers ? `:${revision.viewerCount}` : ""}`
      : "missing";
  }

  useRevisionEffect(fingerprint, onChange);
  return null;
}

export function GameRevisionWatcher(props: {
  gameId: string;
  onChange: () => void;
  includeViewers?: boolean;
}) {
  if (!convexRealtimeEnabled) return null;
  return <GameRevisionWatcherInner {...props} />;
}

function LobbyRevisionWatcherInner({ onChange }: { onChange: () => void }) {
  const revision = useQuery(api.games.lobbyRevision);
  const fingerprint = revision === undefined ? null : String(revision);
  useRevisionEffect(fingerprint, onChange);
  return null;
}

export function LobbyRevisionWatcher({ onChange }: { onChange: () => void }) {
  if (!convexRealtimeEnabled) return null;
  return <LobbyRevisionWatcherInner onChange={onChange} />;
}
