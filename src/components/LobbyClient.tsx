"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { KOALA_BOTS, KoalaBot } from "@/lib/scrabbleData";
import { playTactileCue } from "@/lib/soundEffects";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import type { PublicUser } from "@/server/authStore";
import type { LobbyChatMessage } from "@/server/chatStore";
import type { LobbyWatchCard } from "@/server/gameStore";
import type { OpenSeekRecord } from "@/server/seekStore";
import { AppShell, NavSection, openAuthModal } from "./AppShell";
import { LobbyRevisionWatcher, convexRealtimeEnabled } from "./ConvexRealtime";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { RealtimeBoardCard } from "./RealtimeBoardCard";
import {
  ArrowTileIcon,
  CheckTileIcon,
  ClockTileIcon,
  EyeTileIcon,
  KoalaIcon,
  PairArrowsIcon,
  PlusTileIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";

interface ActiveGameRow {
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

function getEloDelta(myRating: number, opponentRating: number) {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - myRating) / 400));
  const win = Math.max(2, Math.round(24 * (1 - expected)));
  const loss = Math.max(2, Math.round(24 * expected));
  return { win, loss };
}

function LexiconBadge({ dictionary }: { dictionary: "CSW24" | "NWL23" }) {
  const isCsw = dictionary === "CSW24";
  return (
    <span
      title={isCsw ? "CSW24 — Collins Scrabble Words" : "NWL23 — NASPA Word List"}
      className={`inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[10px] font-extrabold tracking-tight ${
        isCsw
          ? "bg-[#3B78A8]/20 text-[#9AC6EA] ring-1 ring-[#3B78A8]/35"
          : "bg-[#F5B800]/15 text-[#F5C642] ring-1 ring-[#F5B800]/30"
      }`}
    >
      {dictionary}
    </span>
  );
}

export function LobbyClient() {
  const router = useRouter();
  const params = useSearchParams();
  const sectionParam = params.get("section") ?? params.get("tab");
  const initialBotMode = params.get("mode") === "bot";

  const initialFeed: "open" | "watch" | "yours" | "events" =
    sectionParam === "watch"
      ? "watch"
      : sectionParam === "events"
        ? "events"
        : sectionParam === "yours"
          ? "yours"
          : "open";

  const [feedTab, setFeedTab] = useState<"open" | "watch" | "yours" | "events">(initialFeed);
  const [speedChoice, setSpeedChoice] = useState<number>(10);
  const [rightSocialTab, setRightSocialTab] = useState<"players" | "chat">("players");

  const [user, setUser] = useState<PublicUser | null>(null);
  const [userGamesPlayed, setUserGamesPlayed] = useState<number>(0);
  const [onlinePlayers, setOnlinePlayers] = useState<PublicUser[]>([]);
  const [liveWatchGames, setLiveWatchGames] = useState<LobbyWatchCard[]>([]);
  const [userActiveGames, setUserActiveGames] = useState<ActiveGameRow[]>([]);
  const [openSeeks, setOpenSeeks] = useState<OpenSeekRecord[]>([]);
  const [lobbyChat, setLobbyChat] = useState<LobbyChatMessage[]>([]);

  const [botModalOpen, setBotModalOpen] = useState(initialBotMode);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [friendInvite, setFriendInvite] = useState<{ gameId: string; inviteToken?: string } | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const [selectedBot, setSelectedBot] = useState<KoalaBot>(KOALA_BOTS[1]);
  const [prefs, , prefsLoaded] = useKoalaPreferences();
  const prefsHydratedRef = useRef(false);
  const [dict, setDict] = useState<"CSW24" | "NWL23">(prefs.defaultDictionary);
  const [minutes, setMinutes] = useState<number>(prefs.defaultMinutes);
  const [rule, setRule] = useState<"void" | "double" | "five">(prefs.defaultChallengeRule);
  const [rated, setRated] = useState<boolean>(prefs.defaultRated);

  useEffect(() => {
    if (!prefsLoaded || prefsHydratedRef.current) return;
    prefsHydratedRef.current = true;
    setDict(prefs.defaultDictionary);
    setMinutes(prefs.defaultMinutes);
    setSpeedChoice(prefs.defaultMinutes);
    setRule(prefs.defaultChallengeRule);
    setRated(prefs.defaultRated);
  }, [prefs, prefsLoaded]);

  const [lobbyChatInput, setLobbyChatInput] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const lobbyRefreshCountRef = useRef(0);

  const refreshLobbyData = useCallback(async (includeStats = false) => {
    try {
      const fetchStats = includeStats || lobbyRefreshCountRef.current % 6 === 0;
      lobbyRefreshCountRef.current += 1;
      const [meRes, gamesRes, seeksRes, chatRes] = await Promise.all([
        fetch(fetchStats ? "/api/auth/me" : "/api/auth/me?lite=1", { cache: "no-store" }),
        fetch("/api/games", { cache: "no-store" }),
        fetch("/api/seeks", { cache: "no-store" }),
        fetch("/api/chat/lobby", { cache: "no-store" }),
      ]);

      if (meRes.ok) {
        const me = (await meRes.json()) as {
          user?: PublicUser | null;
          onlinePlayers?: PublicUser[];
          stats?: { gamesPlayed: number } | null;
        };
        const nextUser = me.user ?? null;
        const nextPlayers = me.onlinePlayers ?? [];
        setUser((prev) => (JSON.stringify(prev) === JSON.stringify(nextUser) ? prev : nextUser));
        setOnlinePlayers((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextPlayers) ? prev : nextPlayers,
        );
        if (me.stats) {
          const nextGamesPlayed = me.stats.gamesPlayed ?? 0;
          setUserGamesPlayed((prev) => (prev === nextGamesPlayed ? prev : nextGamesPlayed));
        } else if (!nextUser) {
          setUserGamesPlayed(0);
        }
      }
      if (gamesRes.ok) {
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
      if (seeksRes.ok) {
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
      if (chatRes.ok) {
        const cData = (await chatRes.json()) as { messages: LobbyChatMessage[] };
        const nextChat = cData.messages ?? [];
        setLobbyChat((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextChat) ? prev : nextChat,
        );
      }
    } catch {
      // keep silent during background poll
    }
  }, [router]);

  useEffect(() => {
    void refreshLobbyData(true);
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void refreshLobbyData(false);
    }, convexRealtimeEnabled ? 25000 : 3500);

    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void refreshLobbyData(false);
      }
    };
    const onAuthChanged = () => void refreshLobbyData(true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("koala-auth-changed", onAuthChanged);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("koala-auth-changed", onAuthChanged);
    };
  }, [refreshLobbyData]);

  useEffect(() => {
    if (!botModalOpen && !createModalOpen && !friendInvite) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBotModalOpen(false);
        setCreateModalOpen(false);
        setFriendInvite(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [botModalOpen, createModalOpen, friendInvite]);

  useEffect(() => {
    if (sectionParam === "watch") setFeedTab("watch");
    else if (sectionParam === "events") setFeedTab("events");
    else if (sectionParam === "yours") setFeedTab("yours");
    else setFeedTab("open");
    if (params.get("mode") === "bot") setBotModalOpen(true);
  }, [sectionParam, params]);

  const activeNav: NavSection = botModalOpen
    ? "bots"
    : feedTab === "watch"
      ? "watch"
      : feedTab === "events"
        ? "events"
        : "play";

  const handleQuickStart = async () => {
    if (!user) {
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setBusyAction(true);
    setActionError(null);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "quick",
          dictionary: dict,
          minutesPerSide: speedChoice,
          challengeRule: rule,
          rated,
        }),
      });
      if (res.status === 401) {
        openAuthModal("signup");
        return;
      }
      const data = (await res.json()) as { gameId?: string; error?: string };
      if (data.gameId) router.push(`/game/${data.gameId}`);
      else setActionError(data.error ?? "Could not start game.");
    } finally {
      setBusyAction(false);
    }
  };

  const startBotMatch = async (bot: KoalaBot) => {
    if (!user) {
      setBotModalOpen(false);
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setBusyAction(true);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "bot",
          botId: bot.id,
          dictionary: dict,
          minutesPerSide: minutes,
          challengeRule: rule,
          rated,
        }),
      });
      if (res.status === 401) {
        setBotModalOpen(false);
        openAuthModal("signup");
        return;
      }
      const data = (await res.json()) as { gameId?: string; error?: string };
      if (data.gameId) router.push(`/game/${data.gameId}`);
      else if (data.error) setActionError(data.error);
    } finally {
      setBusyAction(false);
    }
  };

  const startFriendMatch = async () => {
    if (!user) {
      openAuthModal("signup");
      return;
    }
    playTactileCue("tick");
    setBusyAction(true);
    setActionError(null);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "friend",
          dictionary: dict,
          minutesPerSide: minutes,
          challengeRule: rule,
        }),
      });
      if (res.status === 401) {
        openAuthModal("signup");
        return;
      }
      const data = (await res.json()) as { gameId?: string; inviteToken?: string; error?: string };
      if (data.gameId) {
        setInviteCopied(false);
        setFriendInvite({ gameId: data.gameId, inviteToken: data.inviteToken });
      } else if (data.error) {
        setActionError(data.error);
      }
    } catch {
      setActionError("Network error creating friend board.");
    } finally {
      setBusyAction(false);
    }
  };

  const publishOpenSeek = async () => {
    if (!user) {
      setCreateModalOpen(false);
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setBusyAction(true);
    setActionError(null);
    try {
      const res = await fetch("/api/seeks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dictionary: dict,
          minutesPerSide: minutes,
          challengeRule: rule,
          rated,
        }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setActionError(d.error ?? "Failed to create open table.");
        return;
      }
      setCreateModalOpen(false);
      setFeedTab("open");
      await refreshLobbyData();
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinSeek = async (seekId: string) => {
    if (!user) {
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    try {
      const res = await fetch(`/api/seeks/${seekId}/accept`, { method: "POST" });
      const data = (await res.json()) as { gameId?: string; error?: string };
      if (data.gameId) router.push(`/game/${data.gameId}`);
      else setActionError(data.error ?? "Could not join table.");
    } catch {
      setActionError("Network error joining table.");
    }
  };

  const handleCancelSeek = async (seekId: string) => {
    playTactileCue("tick");
    try {
      await fetch(`/api/seeks?id=${encodeURIComponent(seekId)}`, { method: "DELETE" });
      await refreshLobbyData();
    } catch {
      setActionError("Could not cancel table.");
    }
  };

  const handleSendLobbyChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lobbyChatInput.trim()) return;
    if (!user) {
      openAuthModal("signin");
      return;
    }
    const text = lobbyChatInput.trim();
    setLobbyChatInput("");
    playTactileCue("tick");
    try {
      const res = await fetch("/api/chat/lobby", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (res.ok) {
        await refreshLobbyData();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setLobbyChatInput(text);
        setActionError(d.error ?? "Could not send chat message.");
      }
    } catch {
      setLobbyChatInput(text);
      setActionError("Network error sending message.");
    }
  };

  const myRating = user?.ratings.cswRapid ?? 1500;
  const watchCards = liveWatchGames.slice(0, 3);

  const realtimeWatcher = <LobbyRevisionWatcher onChange={() => void refreshLobbyData()} />;

  return (
    <AppShell active={activeNav}>
      {realtimeWatcher}
      <div className="mx-auto w-full max-w-[1160px] px-4 pt-5 pb-12 sm:px-6 lg:pt-6">
        {/* Streamlined Top Player Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {user ? (
            <div className="flex items-center gap-3">
              <PlayerAvatar
                src={user.avatarUrl}
                name={user.fullName}
                size={38}
                statusDot="online"
              />
              <div className="leading-tight">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white sm:text-base">
                    {user.fullName}
                  </span>
                  <CountryFlag code={user.countryCode} size={16} />
                  <span className="text-xs font-semibold text-[#9E998E]">@{user.handle}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => openAuthModal("signup")}
                className="koala-btn-amber cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold"
              >
                Create account
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-bold"
              >
                Sign in
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {/* Clickable Lexicon + Challenge Selector Pill */}
            <div className="flex items-center gap-1 rounded-[10px] border border-white/[0.08] bg-[#262421] p-1">
              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setDict((d) => (d === "CSW24" ? "NWL23" : "CSW24"));
                }}
                title="Switch dictionary"
                className="cursor-pointer transition hover:opacity-85"
              >
                <LexiconBadge dictionary={dict} />
              </button>
              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setRule((r) => (r === "void" ? "five" : r === "five" ? "double" : "void"));
                }}
                title="Switch challenge rule"
                className="cursor-pointer rounded-[6px] px-2 py-0.5 text-[11px] font-bold text-[#C8C3B8] transition hover:bg-[#383531] hover:text-white"
              >
                {rule === "void" ? "Void" : rule === "five" ? "+5pt" : "Lose turn"}
              </button>
            </div>

            {user && (
              <Link
                href="/profile"
                onClick={() => playTactileCue("tick")}
                className="inline-flex items-center gap-2 rounded-[10px] border border-white/[0.08] bg-[#262421] px-3 py-1.5 text-xs font-bold tabular-nums text-white transition hover:border-white/25 hover:bg-[#33312D]"
              >
                <ClockTileIcon size={13} className="text-[#F5B800]" />
                <span>{myRating} Rapid</span>
                <span className="text-white/30">·</span>
                <span className="text-[#B6B1A6]">{userGamesPlayed} Games</span>
              </Link>
            )}
          </div>
        </div>

        {actionError && (
          <div className="mb-3 flex items-center justify-between rounded-[12px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3.5 py-2 text-xs font-semibold text-[#FF8A98]">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="cursor-pointer font-bold text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Chess.com-Style Hero: Left Controls + 3 REAL-TIME 15x15 Live Watch Boards */}
        <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Left Matchmaker Control Column */}
          <div className="flex flex-col justify-between gap-2.5">
            <div>
              <div className="mb-2 text-xs font-bold tracking-wide text-[#F5F3EE]">
                Play Online
              </div>

              <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                {[
                  { m: 10, label: "10 min" },
                  { m: 5, label: "5 min" },
                  { m: 3, label: "3 min" },
                ].map((item) => {
                  const active = speedChoice === item.m;
                  return (
                    <button
                      key={item.m}
                      type="button"
                      onClick={() => {
                        playTactileCue("tile");
                        setSpeedChoice(item.m);
                      }}
                      className={`cursor-pointer rounded-[10px] border py-2 text-xs font-bold transition duration-150 ${
                        active
                          ? "border-[#F5B800] bg-[#3D3A35] text-white"
                          : "border-white/[0.08] bg-[#262421] text-[#A8A39A] hover:bg-[#33312D] hover:text-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={handleQuickStart}
                className="koala-btn-amber mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-3.5 text-[17px] font-extrabold tracking-tight transition duration-100 disabled:opacity-60"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                <span>Start Game</span>
              </button>
            </div>

            <div className="flex flex-1 flex-col justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  if (!user) {
                    openAuthModal("signup");
                    return;
                  }
                  setCreateModalOpen(true);
                }}
                className="koala-btn-slate flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] px-4 py-2.5 text-[13px] font-bold transition duration-100"
              >
                <PlusTileIcon size={15} className="text-[#87B3D1]" />
                <span>Open Table</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setFeedTab("watch");
                }}
                className="koala-btn-slate flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] px-4 py-2.5 text-[13px] font-bold transition duration-100"
              >
                <EyeTileIcon size={15} className="text-[#E03E52]" />
                <span>Live Matches</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setBotModalOpen(true);
                }}
                className="koala-btn-slate flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] px-4 py-2.5 text-[13px] font-bold transition duration-100"
              >
                <KoalaIcon size={15} className="text-[#229968]" />
                <span>Play a Koala</span>
              </button>

              <button
                type="button"
                onClick={startFriendMatch}
                className="koala-btn-slate flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] px-4 py-2.5 text-[13px] font-bold transition duration-100"
              >
                <PairArrowsIcon size={15} className="text-[#D99B93]" />
                <span>Play a Friend</span>
              </button>
            </div>
          </div>

          {/* Right 3 Real-Time 15x15 Watch Boards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {watchCards.map((g, idx) => (
              <div
                key={g.id}
                className="group flex flex-col justify-between overflow-hidden rounded-[12px] border border-white/[0.08] bg-[#262421] shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
              >
                <Link href={`/watch/${g.id}`} className="block shrink-0">
                  <RealtimeBoardCard board={g.board} lastWordKeys={g.lastWordKeys} />
                </Link>

                <div className="flex flex-1 flex-col justify-between bg-[#262421] p-3">
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <PlayerAvatar
                          src={g.playerOne.avatarUrl}
                          name={g.playerOne.name}
                          size={22}
                        />
                        <PlayerAvatar
                          src={g.playerTwo.avatarUrl}
                          name={g.playerTwo.name}
                          size={22}
                          className="-ml-2 ring-[#262421]"
                        />
                        <span className="truncate text-[12.5px] font-bold text-white">
                          {g.playerOne.name} · {g.playerTwo.name}
                        </span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-[#E03E52]/18 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#FF7B8B]">
                        <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-[#E03E52]" />
                        {g.viewerCount}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums text-[#9E998E]">
                      <span className="text-white">
                        {g.playerOne.score}–{g.playerTwo.score}
                      </span>
                      <span className="truncate">
                        {g.lastMoveWord
                          ? `${g.lastMoveWord} +${g.lastMovePoints ?? 0}`
                          : "Starting"}
                      </span>
                      <LexiconBadge dictionary={g.dictionary} />
                    </div>
                  </div>

                  <Link
                    href={`/watch/${g.id}`}
                    onClick={() => playTactileCue("tick")}
                    className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-[10px] py-2 text-center text-xs font-extrabold tracking-tight transition duration-100 ${
                      idx === 0 ? "koala-btn-crimson" : "koala-btn-slate"
                    }`}
                  >
                    {idx > 0 && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E03E52]" />
                    )}
                    <span>Watch Live</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Lower Lobby Deck (Real Seeks, Live Matches, Your Games & Real Clubroom Chat) */}
        <section className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#262421]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: "open", label: "Open tables", count: openSeeks.length },
                    { id: "watch", label: "Live matches", count: liveWatchGames.length },
                    { id: "yours", label: "Your games", count: userActiveGames.length },
                    { id: "events", label: "Arena", count: KOALA_BOTS.length },
                  ] as const
                ).map((t) => {
                  const active = feedTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        playTactileCue("tick");
                        setFeedTab(t.id);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-bold transition duration-150 ${
                        active
                          ? "bg-[#3D3A35] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "text-[#9E998E] hover:bg-[#33312D] hover:text-white"
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`rounded-[5px] px-1.5 py-0.5 text-[10px] tabular-nums ${
                          active
                            ? "bg-[#F5B800]/20 text-[#F5B800]"
                            : "bg-white/[0.06] text-[#8C877D]"
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="divide-y divide-white/[0.05]">
              {feedTab === "open" &&
                (openSeeks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 px-6 py-8 text-center">
                    <p className="text-xs font-medium text-[#9E998E]">
                      No open human seeks at this second. Create an open table or challenge a Koala bot.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            openAuthModal("signup");
                            return;
                          }
                          setCreateModalOpen(true);
                        }}
                        className="koala-btn-emerald cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-extrabold"
                      >
                        + Open Table
                      </button>
                      <button
                        type="button"
                        onClick={() => setBotModalOpen(true)}
                        className="koala-btn-slate cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-bold"
                      >
                        Play a Koala
                      </button>
                    </div>
                  </div>
                ) : (
                  openSeeks.map((seek) => {
                    const delta = getEloDelta(myRating, seek.rating);
                    const isMine = user?.id === seek.creatorUserId;
                    return (
                      <div
                        key={seek.id}
                        className="group flex items-center justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <PlayerAvatar src={seek.avatarUrl} name={seek.hostName} size={36} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-white">
                                @{seek.hostHandle}
                              </span>
                              <CountryFlag code={seek.countryCode} size={14} />
                              <span className="text-xs font-bold tabular-nums text-[#C8C3B8]">
                                {seek.rating}
                              </span>
                              {!isMine && (
                                <span className="hidden rounded-[5px] bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F5B800] group-hover:inline-block">
                                  +{delta.win} / -{delta.loss}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <LexiconBadge dictionary={seek.dictionary} />
                              <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums text-[#D8D3C8]">
                                {seek.minutesPerSide}m
                              </span>
                              <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#9E998E]">
                                {seek.challengeRule === "void"
                                  ? "Void"
                                  : seek.challengeRule === "five"
                                    ? "+5pt"
                                    : "Lose turn"}
                              </span>
                            </div>
                          </div>
                        </div>

                        {isMine ? (
                          <button
                            type="button"
                            onClick={() => handleCancelSeek(seek.id)}
                            className="koala-btn-slate shrink-0 cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-bold"
                          >
                            Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJoinSeek(seek.id)}
                            className="koala-btn-emerald shrink-0 cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-extrabold"
                          >
                            Join
                          </button>
                        )}
                      </div>
                    );
                  })
                ))}

              {feedTab === "watch" &&
                liveWatchGames.map((g) => (
                  <Link
                    key={g.id}
                    href={`/watch/${g.id}`}
                    onClick={() => playTactileCue("tick")}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]"
                  >
                    <div className="flex min-w-0 items-center gap-3 tabular-nums">
                      <PlayerAvatar src={g.playerOne.avatarUrl} name={g.playerOne.name} size={34} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
                          <span>{g.playerOne.name}</span>
                          <CountryFlag code={g.playerOne.countryCode} size={13} />
                          <span className="text-[#F5B800]">({g.playerOne.score})</span>
                          <span className="text-[#8C877D]">vs</span>
                          <span>{g.playerTwo.name}</span>
                          <CountryFlag code={g.playerTwo.countryCode} size={13} />
                          <span className="text-[#F5B800]">({g.playerTwo.score})</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <LexiconBadge dictionary={g.dictionary} />
                          <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-bold text-[#D8D3C8]">
                            {g.minutesPerSide}m
                          </span>
                          {g.lastMoveWord && (
                            <span className="text-[11px] font-semibold text-[#9E998E]">
                              Last: {g.lastMoveWord} +{g.lastMovePoints ?? 0}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className="koala-btn-crimson inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-bold tabular-nums">
                      <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-white" />
                      Watch ({g.viewerCount})
                    </span>
                  </Link>
                ))}

              {feedTab === "yours" &&
                (userActiveGames.length === 0 ? (
                  <div className="px-6 py-8 text-center text-xs text-[#9E998E]">
                    No active games yet. Click <strong className="text-white">Start Game</strong>{" "}
                    or pick a Koala bot to play.
                  </div>
                ) : (
                  userActiveGames.map((ug) => (
                    <Link
                      key={ug.id}
                      href={`/game/${ug.id}`}
                      onClick={() => playTactileCue("tick")}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]"
                    >
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          src={ug.playerTwo.avatarUrl}
                          name={ug.playerTwo.name}
                          size={34}
                        />
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                            <span>vs {ug.playerTwo.name}</span>
                            <CountryFlag code={ug.playerTwo.countryCode} size={13} />
                            <span className="text-xs font-semibold tabular-nums text-[#9E998E]">
                              {ug.playerTwo.rating}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-[#B6B1A6]">
                            <LexiconBadge dictionary={ug.dictionary} />
                            <span>
                              Score {ug.playerOne.score}–{ug.playerTwo.score}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="koala-btn-amber rounded-[9px] px-3 py-1.5 text-xs font-extrabold">
                        Resume
                      </span>
                    </Link>
                  ))
                ))}

              {feedTab === "events" &&
                KOALA_BOTS.map((bot) => (
                  <div
                    key={bot.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]"
                  >
                    <div className="flex items-center gap-3">
                      <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={36} statusDot="online" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{bot.name}</span>
                          <CountryFlag code={bot.countryCode} size={13} />
                          <span className="rounded-[5px] bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F5B800]">
                            {bot.rating}
                          </span>
                          <span className="text-[10.5px] font-bold text-[#9E998E]">{bot.tag}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#9E998E]">{bot.blurb}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startBotMatch(bot)}
                      className="koala-btn-emerald shrink-0 cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-extrabold"
                    >
                      Challenge
                    </button>
                  </div>
                ))}
            </div>
          </div>

          {/* Right Social Card: Real Clubroom Players & Persistent Lobby Chat */}
          <div className="flex flex-col rounded-[14px] border border-white/[0.07] bg-[#262421] p-3.5">
            <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setRightSocialTab("players");
                }}
                className={`cursor-pointer rounded-[8px] py-1.5 transition duration-150 ${
                  rightSocialTab === "players"
                    ? "bg-[#383531] text-white"
                    : "text-[#9E998E] hover:text-white"
                }`}
              >
                Players ({onlinePlayers.length + KOALA_BOTS.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setRightSocialTab("chat");
                }}
                className={`cursor-pointer rounded-[8px] py-1.5 transition duration-150 ${
                  rightSocialTab === "chat"
                    ? "bg-[#383531] text-white"
                    : "text-[#9E998E] hover:text-white"
                }`}
              >
                Lobby chat
              </button>
            </div>

            {rightSocialTab === "players" ? (
              <div className="mt-3 space-y-2">
                {onlinePlayers.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-[11px] border border-white/[0.05] bg-[#2E2C28] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar
                        src={p.avatarUrl}
                        name={p.fullName}
                        size={30}
                        statusDot={p.online ? "online" : null}
                      />
                      <div className="min-w-0 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-bold text-white">@{p.handle}</span>
                          <CountryFlag code={p.countryCode} size={13} />
                        </div>
                        <div className="text-[10.5px] tabular-nums text-[#9E998E]">
                          {p.ratings.cswRapid} · {p.online ? "Online" : "Club member"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          openAuthModal("signup");
                          return;
                        }
                        setCreateModalOpen(true);
                      }}
                      className="koala-btn-slate shrink-0 cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-bold"
                    >
                      Invite
                    </button>
                  </div>
                ))}

                {KOALA_BOTS.slice(0, onlinePlayers.length >= 2 ? 2 : 4).map((bot) => (
                  <div
                    key={bot.id}
                    className="flex items-center justify-between rounded-[11px] border border-white/[0.05] bg-[#2E2C28] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar
                        src={bot.avatarUrl}
                        name={bot.name}
                        size={30}
                        statusDot="online"
                      />
                      <div className="min-w-0 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-bold text-white">{bot.name}</span>
                          <CountryFlag code={bot.countryCode} size={13} />
                          <span className="font-semibold tabular-nums text-[#9E998E]">
                            {bot.rating}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#8C877D]">{bot.tag} Bot</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startBotMatch(bot)}
                      className="koala-btn-emerald shrink-0 cursor-pointer rounded-[8px] px-3 py-1 text-[11px] font-extrabold"
                    >
                      Play
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 flex flex-1 flex-col justify-between">
                <div className="max-h-52 space-y-1.5 overflow-y-auto">
                  {lobbyChat.length === 0 ? (
                    <p className="rounded-[10px] bg-[#2E2C28] p-3 text-center text-xs text-[#9E998E]">
                      Clubroom chat is quiet — say hello to start a conversation.
                    </p>
                  ) : (
                    lobbyChat.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start gap-2 rounded-[10px] border border-white/[0.05] bg-[#2E2C28] px-2.5 py-2 text-xs"
                      >
                        <PlayerAvatar src={c.avatarUrl} name={c.sender} size={22} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-[#F5B800]">@{c.handle}</span>
                            <CountryFlag code={c.countryCode} size={12} />
                            <span className="ml-auto text-[10px] text-[#8C877D]">{c.time}</span>
                          </div>
                          <p className="mt-0.5 text-[#E6E2D8]">{c.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                {user ? (
                  <form onSubmit={handleSendLobbyChat} className="mt-2.5 flex gap-1.5">
                    <input
                      type="text"
                      value={lobbyChatInput}
                      onChange={(e) => setLobbyChatInput(e.target.value)}
                      placeholder="Say hello..."
                      className="min-w-0 flex-1 rounded-[9px] border border-white/[0.1] bg-[#21201D] px-3 py-1.5 text-xs text-white placeholder:text-[#8C877D] focus:border-[#F5B800] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="koala-btn-amber cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
                    >
                      Send
                    </button>
                  </form>
                ) : (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-white/[0.07] bg-[#21201D] px-3 py-2 text-xs">
                    <span className="text-[#9E998E]">Sign in to join clubroom chat</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openAuthModal("signin")}
                        className="koala-btn-slate cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-bold"
                      >
                        Sign in
                      </button>
                      <button
                        type="button"
                        onClick={() => openAuthModal("signup")}
                        className="koala-btn-amber cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-extrabold"
                      >
                        Sign up
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Pick Your Koala Modal (With Generated Avatars) */}
      {botModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setBotModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Face a Koala"
            className="w-full max-w-[510px] rounded-[20px] border border-white/[0.1] bg-[#262421] p-6 text-white shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#F5B800] text-[#181715]">
                  <KoalaIcon size={19} />
                </span>
                <h3
                  className="text-xl font-bold tracking-tight text-white"
                  style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
                >
                  Pick your Koala
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBotModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] bg-[#33312D] text-white"
              >
                <PlusTileIcon size={15} className="rotate-45" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {KOALA_BOTS.map((bot) => {
                const picked = selectedBot.id === bot.id;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => {
                      playTactileCue("tile");
                      setSelectedBot(bot);
                    }}
                    className={`cursor-pointer rounded-[14px] border p-3.5 text-left transition duration-150 ${
                      picked
                        ? "border-[#F5B800] bg-[#33312D]"
                        : "border-white/[0.08] bg-[#2E2C28] hover:bg-[#383531]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={36} />
                        <div>
                          <div className="text-sm font-bold text-white">{bot.name}</div>
                          <span className="inline-block rounded-[5px] bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold text-[#D8D3C8]">
                            {bot.tag}
                          </span>
                        </div>
                      </div>
                      <span className="rounded-[7px] bg-[#F5B800] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#181715]">
                        {bot.rating}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#A8A39A]">{bot.blurb}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-semibold text-[#9E998E]">Words</span>
                <div className="mt-1 grid grid-cols-2 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
                  {(["CSW24", "NWL23"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDict(d)}
                      className={`cursor-pointer rounded-[8px] py-1.5 ${
                        dict === d ? "bg-[#383531] text-white" : "text-[#8C877D]"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#9E998E]">Clock</span>
                <div className="mt-1 grid grid-cols-3 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold tabular-nums">
                  {[3, 10, 20].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMinutes(m)}
                      className={`cursor-pointer rounded-[8px] py-1.5 ${
                        minutes === m ? "bg-[#383531] text-white" : "text-[#8C877D]"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction}
              onClick={() => startBotMatch(selectedBot)}
              className="koala-btn-amber mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-60"
            >
              <span>Play {selectedBot.name}</span>
              <ArrowTileIcon size={15} direction="right" />
            </button>
          </div>
        </div>
      )}

      {/* Open Table / Create Seek Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setCreateModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Open table"
            className="w-full max-w-[420px] rounded-[20px] border border-white/[0.1] bg-[#262421] p-6 text-white shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3
                className="text-xl font-bold tracking-tight text-white"
                style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
              >
                Open a table
              </h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] bg-[#33312D] text-white"
              >
                <PlusTileIcon size={15} className="rotate-45" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <span className="block text-xs font-semibold text-[#9E998E]">Word list</span>
                <div className="mt-1.5 grid grid-cols-2 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
                  {(["CSW24", "NWL23"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDict(d)}
                      className={`cursor-pointer rounded-[8px] py-2 ${
                        dict === d ? "bg-[#383531] text-white" : "text-[#8C877D]"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#9E998E]">Speed</span>
                <div className="mt-1.5 grid grid-cols-3 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold tabular-nums">
                  {[
                    { m: 3, label: "Blitz 3m" },
                    { m: 10, label: "Rapid 10m" },
                    { m: 20, label: "Classic 20m" },
                  ].map((item) => (
                    <button
                      key={item.m}
                      type="button"
                      onClick={() => setMinutes(item.m)}
                      className={`cursor-pointer rounded-[8px] py-2 ${
                        minutes === item.m ? "bg-[#383531] text-white" : "text-[#8C877D]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#9E998E]">Challenge rule</span>
                <div className="mt-1.5 grid grid-cols-3 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
                  {(
                    [
                      { id: "void", label: "Void" },
                      { id: "double", label: "Lose turn" },
                      { id: "five", label: "+5 pts" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRule(r.id)}
                      className={`cursor-pointer rounded-[8px] py-2 ${
                        rule === r.id ? "bg-[#383531] text-white" : "text-[#8C877D]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[10px] bg-[#21201D] px-3 py-2 text-xs">
                <span className="font-semibold text-[#C8C3B8]">Rated game</span>
                <button
                  type="button"
                  onClick={() => setRated((v) => !v)}
                  className={`cursor-pointer rounded-[7px] px-2.5 py-1 text-[11px] font-bold ${
                    rated ? "bg-[#229968] text-white" : "bg-[#383531] text-[#9E998E]"
                  }`}
                >
                  {rated ? "Rated" : "Casual"}
                </button>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={publishOpenSeek}
                className="koala-btn-emerald mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-3 text-sm font-extrabold"
              >
                <span>{user ? "Publish open table" : "Sign up & open table"}</span>
                <ArrowTileIcon size={15} direction="right" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Friend Link Ready Modal */}
      {friendInvite && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setFriendInvite(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Invite a friend"
            className="w-full max-w-[420px] rounded-[20px] border border-white/[0.1] bg-[#262421] p-6 text-center text-white shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#229968]/20 text-[#3AD093]">
              <CheckTileIcon size={22} />
            </div>
            <h3 className="mt-4 text-xl font-bold text-white">Board ready</h3>
            <p className="mt-1 text-xs text-[#A8A39A]">
              Share this invite link with your friend so they join seat 2 automatically.
            </p>
            <div className="mt-4 overflow-x-auto rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2.5 text-[11px] font-bold whitespace-nowrap text-[#F5B800] select-all">
              {`/game/${friendInvite.gameId}?join=1${friendInvite.inviteToken ? `&invite=${friendInvite.inviteToken}` : ""}`}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  const path = `/game/${friendInvite.gameId}?join=1${friendInvite.inviteToken ? `&invite=${friendInvite.inviteToken}` : ""}`;
                  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
                  try {
                    await navigator.clipboard.writeText(url);
                    setInviteCopied(true);
                  } catch {
                    // clipboard blocked
                  }
                }}
                className="koala-btn-slate cursor-pointer rounded-[12px] py-3 text-xs font-extrabold"
              >
                {inviteCopied ? "Copied!" : "Copy link"}
              </button>
              <button
                type="button"
                onClick={() => {
                  playTactileCue("start");
                  router.push(`/game/${friendInvite.gameId}`);
                }}
                className="koala-btn-emerald cursor-pointer rounded-[12px] py-3 text-xs font-extrabold"
              >
                Enter board
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
