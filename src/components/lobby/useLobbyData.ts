"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicUser } from "@/server/authStore";
import type { LobbyChatMessage } from "@/server/chatStore";
import type { LobbyWatchCard } from "@/server/gameStore";
import type { OpenSeekRecord } from "@/server/seekStore";
import { useAuth } from "../AuthProvider";
import { convexRealtimeEnabled } from "../ConvexRealtime";

export interface ActiveGameRow {
  id: string;
  dictionary: "CSW24" | "NWL23";
  minutesPerSide: number;
  playerOne: { name: string; handle: string; score: number; rating: number };
  playerTwo: {
    name: string;
    handle: string;
    avatarUrl: string;
    countryCode: string;
    score: number;
    rating: number;
  };
  turnIndex: 0 | 1;
  status: "waiting" | "live" | "done";
}

export interface UseLobbyDataOptions {
  includeUser?: boolean;
  includeGames?: boolean;
  includeSeeks?: boolean;
  includeChat?: boolean;
  /** Pass 0 to disable polling (e.g. static pages). */
  pollMs?: number;
}

export function useLobbyData({
  includeUser = true,
  includeGames = true,
  includeSeeks = false,
  includeChat = false,
  pollMs,
}: UseLobbyDataOptions = {}) {
  const router = useRouter();
  const { user, onlinePlayers, stats, authLoaded, refreshAuth } = useAuth();

  const [liveWatchGames, setLiveWatchGames] = useState<LobbyWatchCard[]>([]);
  const [userActiveGames, setUserActiveGames] = useState<ActiveGameRow[]>([]);
  const [openSeeks, setOpenSeeks] = useState<OpenSeekRecord[]>([]);
  const [lobbyChat, setLobbyChat] = useState<LobbyChatMessage[]>([]);
  const [dataReady, setDataReady] = useState(!includeGames && !includeSeeks && !includeChat);

  const refreshCountRef = useRef(0);

  const refresh = useCallback(
    async (includeStats = false) => {
      try {
        const wantsStats = includeStats || refreshCountRef.current % 6 === 0;
        refreshCountRef.current += 1;

        const [, gamesRes, seeksRes, chatRes] = await Promise.all([
          includeUser && (wantsStats || !authLoaded)
            ? refreshAuth({ includeStats: wantsStats, includePlayers: true })
            : null,
          includeGames ? fetch("/api/games", { cache: "no-store" }) : null,
          includeSeeks ? fetch("/api/seeks", { cache: "no-store" }) : null,
          includeChat ? fetch("/api/chat/lobby", { cache: "no-store" }) : null,
        ]);

        if (gamesRes?.ok) {
          const gData = (await gamesRes.json()) as {
            liveWatchGames: LobbyWatchCard[];
            userActiveGames: ActiveGameRow[];
          };
          const nextLive = gData.liveWatchGames ?? [];
          const nextActive = gData.userActiveGames ?? [];
          setLiveWatchGames((prev) =>
            JSON.stringify(prev) === JSON.stringify(nextLive) ? prev : nextLive,
          );
          setUserActiveGames((prev) =>
            JSON.stringify(prev) === JSON.stringify(nextActive) ? prev : nextActive,
          );
        }

        if (seeksRes?.ok) {
          const sData = (await seeksRes.json()) as {
            seeks: OpenSeekRecord[];
            matchedGameId?: string | null;
          };
          const nextSeeks = sData.seeks ?? [];
          setOpenSeeks((prev) =>
            JSON.stringify(prev) === JSON.stringify(nextSeeks) ? prev : nextSeeks,
          );
          if (sData.matchedGameId) {
            router.push(`/game/${sData.matchedGameId}`);
          }
        }

        if (chatRes?.ok) {
          const cData = (await chatRes.json()) as { messages: LobbyChatMessage[] };
          const nextChat = cData.messages ?? [];
          setLobbyChat((prev) =>
            JSON.stringify(prev) === JSON.stringify(nextChat) ? prev : nextChat,
          );
        }
      } catch {
        // Keep the last good lobby snapshot during a transient network failure.
      } finally {
        setDataReady(true);
      }
    },
    [includeUser, includeGames, includeSeeks, includeChat, authLoaded, refreshAuth, router],
  );

  useEffect(() => {
    void refresh(true);

    const interval = pollMs ?? (convexRealtimeEnabled ? 40_000 : 6_000);
    const timer =
      interval > 0
        ? setInterval(() => {
            if (typeof document !== "undefined" && document.hidden) return;
            void refresh(false);
          }, interval)
        : null;

    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void refresh(false);
      }
    };
    const onAuthChanged = () => void refresh(true);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("koala-auth-changed", onAuthChanged);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("koala-auth-changed", onAuthChanged);
    };
  }, [refresh, pollMs]);

  const ready = dataReady && (!includeUser || authLoaded);

  return {
    user,
    userGamesPlayed: user ? (stats?.gamesPlayed ?? 0) : 0,
    onlinePlayers,
    liveWatchGames,
    userActiveGames,
    openSeeks,
    lobbyChat,
    ready,
    refresh,
  };
}
