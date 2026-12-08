"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicUser } from "@/server/authStore";
import type { PlayerActivitySnapshot } from "@/server/gameStore";

interface PlayerCardResponse {
  player?: PublicUser;
  activity?: PlayerActivitySnapshot;
}

/**
 * Fetch a player's public card and keep their live status fresh while the card
 * is open. Polling pauses while the tab is hidden.
 */
export function usePlayerActivity(
  handle: string | null | undefined,
  options: {
    initialPlayer?: PublicUser | null;
    initialActivity?: PlayerActivitySnapshot | null;
    enabled?: boolean;
    pollMs?: number;
  } = {},
) {
  const {
    initialPlayer = null,
    initialActivity = null,
    enabled = true,
    pollMs = 25_000,
  } = options;

  const [player, setPlayer] = useState<PublicUser | null>(initialPlayer);
  const [activity, setActivity] = useState<PlayerActivitySnapshot | null>(
    initialActivity,
  );
  const [loading, setLoading] = useState(
    Boolean(handle && enabled && !initialActivity),
  );
  const activeRef = useRef(true);

  const load = useCallback(async () => {
    if (!handle || !enabled) return;
    try {
      const res = await fetch(`/api/players/${encodeURIComponent(handle)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as PlayerCardResponse;
      if (!activeRef.current) return;
      if (data.player) setPlayer(data.player);
      if (data.activity) setActivity(data.activity);
    } catch {
      // Keep the last known status through a transient network blip.
    } finally {
      if (activeRef.current) setLoading(false);
    }
  }, [handle, enabled]);

  useEffect(() => {
    activeRef.current = true;
    setPlayer(initialPlayer);
    setActivity(initialActivity);
    setLoading(Boolean(handle && enabled && !initialActivity));
    void load();

    if (!enabled || !handle || pollMs <= 0) {
      return () => {
        activeRef.current = false;
      };
    }

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void load();
    }, pollMs);
    const onVisibility = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      activeRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // initialPlayer/initialActivity are seeds; changing handle is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, enabled, pollMs, load]);

  return { player, activity, loading, refresh: load };
}
