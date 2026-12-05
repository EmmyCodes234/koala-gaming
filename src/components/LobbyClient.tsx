"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { KOALA_BOTS, type KoalaBot } from "@/lib/scrabbleData";
import { playTactileCue } from "@/lib/soundEffects";
import { AppShell, openAuthModal } from "./AppShell";
import { LobbyRevisionWatcher } from "./ConvexRealtime";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import {
  EyeTileIcon,
  KoalaIcon,
  PairArrowsIcon,
  PlusTileIcon,
} from "./ScrabbleIcons";
import { SkeletonList } from "./skeleton/Skeleton";
import {
  AccountStrip,
  ErrorBanner,
  LexiconBadge,
  Panel,
  RatingPill,
  SetupPills,
} from "./lobby/LobbyBits";
import { BotPickerModal, SeekModal, type SeekAudience } from "./lobby/LobbyModals";
import { LobbySocialCard } from "./lobby/LobbySocialCard";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import {
  cancelOpenTable,
  createFriendInviteTable,
  ensureGuestSession,
  joinOpenTable,
  publishOpenTable,
  quickStart,
  sendLobbyChatMessage,
  startBotGame,
} from "./lobby/lobbyApi";

function getEloDelta(myRating: number, opponentRating: number) {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - myRating) / 400));
  const win = Math.max(2, Math.round(24 * (1 - expected)));
  const loss = Math.max(2, Math.round(24 * expected));
  return { win, loss };
}

export function LobbyClient() {
  const router = useRouter();
  const params = useSearchParams();
  const minuteParam = Number(params.get("minutes"));
  const challengeParam = (params.get("challenge") ?? "").trim().replace(/^@/, "");
  const overrideMinutes = [3, 5, 10, 20].includes(minuteParam) ? minuteParam : undefined;
  const legacySection = params.get("section") ?? params.get("tab");
  const legacyBotMode = params.get("mode") === "bot";

  useEffect(() => {
    // Keep old bookmarked links working now that these features have routes.
    if (legacySection === "watch") router.replace("/watch");
    else if (legacySection === "streams" || legacySection === "events") router.replace("/streams");
    else if (legacyBotMode) router.replace("/bots");
  }, [legacySection, legacyBotMode, router]);

  useEffect(() => {
    if (challengeParam.length >= 2) {
      setSeekAudience("direct");
      setSeekModalOpen(true);
    }
  }, [challengeParam]);

  const {
    user,
    userGamesPlayed,
    onlinePlayers,
    liveWatchGames,
    userActiveGames,
    openSeeks,
    lobbyChat,
    ready,
    refresh,
  } = useLobbyData({
    includeUser: true,
    includeGames: true,
    includeSeeks: true,
    includeChat: true,
  });

  const setup = useGameSetup(overrideMinutes ? { minutes: overrideMinutes } : undefined);

  const [botModalOpen, setBotModalOpen] = useState(false);
  const [seekModalOpen, setSeekModalOpen] = useState(false);
  const [seekAudience, setSeekAudience] = useState<SeekAudience>("anyone");
  const [seekNotice, setSeekNotice] = useState<string | null>(null);
  const [selectedBot, setSelectedBot] = useState<KoalaBot>(KOALA_BOTS[1]);
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");

  useEffect(() => {
    if (!botModalOpen && !seekModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBotModalOpen(false);
        setSeekModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [botModalOpen, seekModalOpen]);

  const openSeekSetup = (audience: SeekAudience) => {
    playTactileCue("tick");
    if (!user && audience === "anyone") {
      openAuthModal("signup");
      return;
    }
    setActionError(null);
    setSeekAudience(audience);
    setSeekModalOpen(true);
  };

  const handleQuickStart = async () => {
    playTactileCue("start");
    setBusyAction(true);
    setActionError(null);
    if (!user) {
      const guestRes = await ensureGuestSession();
      if (!guestRes.ok) {
        setBusyAction(false);
        openAuthModal("signup");
        return;
      }
      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: guestRes.data.user }));
    }
    const result = await quickStart(setup);
    setBusyAction(false);
    if (!result.ok) {
      if (result.unauthorized) {
        openAuthModal("signup");
        return;
      }
      setActionError(result.error);
      return;
    }
    if (result.data.gameId) router.push(`/game/${result.data.gameId}`);
    else setActionError(result.data.error ?? "Could not start game.");
  };

  const handleStartBot = async (bot: KoalaBot) => {
    playTactileCue("start");
    setBusyAction(true);
    setActionError(null);
    if (!user) {
      const guestRes = await ensureGuestSession();
      if (!guestRes.ok) {
        setBusyAction(false);
        setBotModalOpen(false);
        openAuthModal("signup");
        return;
      }
      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: guestRes.data.user }));
    }
    const result = await startBotGame(bot.id, setup);
    setBusyAction(false);
    if (!result.ok) {
      if (result.unauthorized) {
        setBotModalOpen(false);
        openAuthModal("signup");
        return;
      }
      setActionError(result.error);
      return;
    }
    setBotModalOpen(false);
    if (result.data.gameId) router.push(`/game/${result.data.gameId}`);
    else setActionError(result.data.error ?? "Could not start bot game.");
  };

  const handleCreateInviteLink = async () => {
    playTactileCue("start");
    setBusyAction(true);
    setActionError(null);
    if (!user) {
      const guestRes = await ensureGuestSession();
      if (!guestRes.ok) {
        setBusyAction(false);
        setSeekModalOpen(false);
        openAuthModal("signup");
        return;
      }
      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: guestRes.data.user }));
    }
    const result = await createFriendInviteTable(setup);
    setBusyAction(false);
    if (!result.ok || !result.data.gameId) {
      setActionError(!result.ok ? result.error : (result.data.error ?? "Could not create friend table."));
      return;
    }
    const path = `/game/${result.data.gameId}?join=1${
      result.data.inviteToken ? `&invite=${encodeURIComponent(result.data.inviteToken)}` : ""
    }`;
    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard denial
    }
    setSeekModalOpen(false);
    router.push(`/game/${result.data.gameId}`);
  };

  const handleCreateSeek = async (targetHandle?: string) => {
    if (!user || user.isGuest) {
      setSeekModalOpen(false);
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setBusyAction(true);
    setActionError(null);
    const result = await publishOpenTable(setup, targetHandle);
    setBusyAction(false);
    if (!result.ok) {
      if (result.unauthorized) {
        setSeekModalOpen(false);
        openAuthModal("signup");
        return;
      }
      setActionError(result.error);
      return;
    }
    setSeekModalOpen(false);
    setSeekNotice(
      targetHandle
        ? `Direct challenge sent to @${targetHandle.replace(/^@/, "")}.`
        : "Your seek is live — anyone online can join.",
    );
    await refresh();
  };

  const handleJoinSeek = async (seekId: string) => {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setActionError(null);
    const result = await joinOpenTable(seekId);
    if (!result.ok) {
      if (result.unauthorized) {
        openAuthModal("signup");
        return;
      }
      setActionError(result.error);
      return;
    }
    if (result.data.gameId) router.push(`/game/${result.data.gameId}`);
    else setActionError(result.data.error ?? "Could not join table.");
  };

  const handleCancelSeek = async (seekId: string) => {
    playTactileCue("tick");
    const result = await cancelOpenTable(seekId);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    await refresh();
  };

  const handleSendChat = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    if (!user || user.isGuest) {
      openAuthModal(user?.isGuest ? "signup" : "signin");
      return;
    }
    setChatInput("");
    playTactileCue("tick");
    const result = await sendLobbyChatMessage(text);
    if (!result.ok) {
      setChatInput(text);
      setActionError(result.error);
      return;
    }
    await refresh();
  };

  const handleSocialBot = (bot: KoalaBot) => {
    setSelectedBot(bot);
    setBotModalOpen(true);
  };

  const myRating = user?.ratings.cswRapid ?? 1500;

  return (
    <AppShell active="play">
      <LobbyRevisionWatcher onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1160px] px-4 pt-4 pb-5 sm:px-6 sm:pt-5 lg:pb-10">
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {ready ? <AccountStrip user={user} /> : <div className="h-10 w-48 rounded-[10px] bg-white/[0.04]" />}

          <div className="flex flex-wrap items-center gap-2">
            <SetupPills
              dictionary={setup.dictionary}
              challengeRule={setup.challengeRule}
              onToggleDictionary={() =>
                setup.setDictionary(setup.dictionary === "CSW24" ? "NWL23" : "CSW24")
              }
              onCycleRule={() => {
                const order = ["void", "single", "double", "five", "ten", "triple"] as const;
                const idx = order.indexOf(setup.challengeRule);
                setup.setChallengeRule(order[(idx + 1) % order.length]);
              }}
            />
            {user ? <RatingPill rating={myRating} gamesPlayed={userGamesPlayed} /> : null}
          </div>
        </div>

        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />

        {seekNotice ? (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-[10px] border border-[#229968]/40 bg-[#229968]/15 px-3.5 py-2.5 text-[11.5px] font-semibold text-[#9BE7C4]">
            <span>{seekNotice}</span>
            <button
              type="button"
              onClick={() => setSeekNotice(null)}
              className="cursor-pointer text-[10.5px] font-bold text-[#9BE7C4]/80 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {!ready ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <Panel className="p-4">
              <SkeletonList rows={3} />
            </Panel>
            <Panel className="p-4">
              <SkeletonList rows={4} />
            </Panel>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
              <Panel className="flex flex-col justify-between gap-4 p-4 sm:p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-bold tracking-tight text-white">
                        Play online
                      </h2>
                    </div>
                    <Link
                      href="/watch"
                      onClick={() => playTactileCue("tick")}
                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[8px] border border-[#E03E52]/35 bg-[#E03E52]/12 px-2 py-1 text-[10.5px] font-bold whitespace-nowrap text-[#FF8A98] transition hover:bg-[#E03E52]/20"
                    >
                      <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-[#E03E52]" />
                      {liveWatchGames.length} live
                      <EyeTileIcon size={11} />
                    </Link>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-1.5 tabular-nums">
                    {[
                      { m: 10, label: "10 min" },
                      { m: 5, label: "5 min" },
                      { m: 3, label: "3 min" },
                    ].map((item) => {
                      const active = setup.minutes === item.m;
                      return (
                        <button
                          key={item.m}
                          type="button"
                          onClick={() => {
                            playTactileCue("tile");
                            setup.setMinutes(item.m);
                          }}
                          className={`min-h-[42px] cursor-pointer rounded-[10px] border px-1 py-2 text-xs font-bold transition duration-150 ${
                            active
                              ? "border-[#F5B800] bg-[#3D3A35] text-white"
                              : "border-white/[0.08] bg-[#21201D] text-[#A8A39A] hover:bg-[#33312D] hover:text-white"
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
                    className="koala-btn-amber mt-2.5 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-3.5 text-[17px] font-extrabold tracking-tight transition duration-100 disabled:opacity-60"
                    style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
                  >
                    <span>Start Game</span>
                  </button>
                  <p className="mt-2 text-[10.5px] leading-snug text-[#8C877D]">
                    Pairs you with a matching open table, otherwise a calibrated Koala.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => openSeekSetup("anyone")}
                    className="koala-btn-slate flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[10px] px-2 py-2 text-xs font-bold transition duration-100"
                  >
                    <PlusTileIcon size={14} className="shrink-0 text-[#87B3D1]" />
                    <span>Open Table</span>
                  </button>

                  <Link
                    href="/bots"
                    onClick={() => playTactileCue("tick")}
                    className="koala-btn-slate flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] px-2 py-2 text-xs font-bold transition duration-100"
                  >
                    <KoalaIcon size={14} className="shrink-0 text-[#229968]" />
                    <span>Play a Koala</span>
                  </Link>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => openSeekSetup("direct")}
                    className="koala-btn-slate flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[10px] px-2 py-2 text-xs font-bold transition duration-100 disabled:opacity-60"
                  >
                    <PairArrowsIcon size={14} className="shrink-0 text-[#D99B93]" />
                    <span>Play a Friend</span>
                  </button>

                  <Link
                    href="/watch"
                    onClick={() => playTactileCue("tick")}
                    className="koala-btn-slate flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] px-2 py-2 text-xs font-bold transition duration-100"
                  >
                    <EyeTileIcon size={14} className="shrink-0 text-[#E03E52]" />
                    <span>Watch Live</span>
                  </Link>
                </div>
              </Panel>

              <Panel className="flex min-w-0 flex-col">
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                  <h2 className="text-sm font-bold text-white">Your games</h2>
                  <span className="rounded-[6px] bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[#9E998E]">
                    {userActiveGames.length}
                  </span>
                </div>

                {!user ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-8 text-center">
                    <p className="max-w-xs text-xs leading-relaxed text-[#9E998E]">
                      Sign in to keep your games, ratings and rematches in one place.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openAuthModal("signin")}
                        className="koala-btn-slate min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-bold"
                      >
                        Sign in
                      </button>
                      <button
                        type="button"
                        onClick={() => openAuthModal("signup")}
                        className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
                      >
                        Create account
                      </button>
                    </div>
                  </div>
                ) : userActiveGames.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-8 text-center">
                    <p className="text-xs font-medium text-[#9E998E]">
                      No active games yet. Start a quick match or pick a Koala.
                    </p>
                    <div className="mt-1 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleQuickStart}
                        className="koala-btn-emerald min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
                      >
                        Start Game
                      </button>
                      <Link
                        href="/bots"
                        className="koala-btn-slate inline-flex min-h-[38px] items-center rounded-[9px] px-3.5 py-1.5 text-xs font-bold"
                      >
                        Play a Koala
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="max-h-[360px] divide-y divide-white/[0.05] overflow-y-auto">
                    {userActiveGames.map((ug) => (
                      <Link
                        key={ug.id}
                        href={`/game/${ug.id}`}
                        onClick={() => playTactileCue("tick")}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PlayerAvatar
                            src={ug.playerTwo.avatarUrl}
                            name={ug.playerTwo.name}
                            size={32}
                          />
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-white">
                              <span className="min-w-0 break-words">vs {ug.playerTwo.name}</span>
                              <CountryFlag code={ug.playerTwo.countryCode} size={12} />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] tabular-nums text-[#B6B1A6]">
                              <LexiconBadge dictionary={ug.dictionary} />
                              <span>
                                {ug.playerOne.score}–{ug.playerTwo.score}
                              </span>
                              <span>{ug.minutesPerSide}m</span>
                            </div>
                          </div>
                        </div>
                        <span className="koala-btn-amber min-h-[34px] shrink-0 rounded-[9px] px-3 py-1.5 text-xs font-extrabold">
                          Resume
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </Panel>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Panel className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-white">Open tables</h2>
                    <span className="rounded-[6px] bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[#9E998E]">
                      {openSeeks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openSeekSetup("anyone")}
                    className="koala-btn-slate min-h-[34px] cursor-pointer rounded-[8px] px-3 py-1 text-[11px] font-bold"
                  >
                    + Open Table
                  </button>
                </div>

                <div className="divide-y divide-white/[0.05]">
                  {openSeeks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 px-5 py-8 text-center">
                      <p className="max-w-sm text-xs leading-relaxed text-[#9E998E]">
                        No open human tables right now. Publish one, or challenge a Koala while
                        you wait.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => openSeekSetup("anyone")}
                          className="koala-btn-emerald min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
                        >
                          + Open Table
                        </button>
                        <Link
                          href="/bots"
                          className="koala-btn-slate inline-flex min-h-[38px] items-center rounded-[9px] px-3.5 py-1.5 text-xs font-bold"
                        >
                          Play a Koala
                        </Link>
                      </div>
                    </div>
                  ) : (
                    openSeeks.map((seek) => {
                      const delta = getEloDelta(myRating, seek.rating);
                      const isMine = user?.id === seek.creatorUserId;
                      return (
                        <div
                          key={seek.id}
                          className="group flex items-start justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <PlayerAvatar src={seek.avatarUrl} name={seek.hostName} size={34} />
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="min-w-0 break-words text-sm font-bold text-white">
                                  @{seek.hostHandle}
                                </span>
                                <CountryFlag code={seek.countryCode} size={12} />
                                <span className="text-[11px] font-bold tabular-nums text-[#C8C3B8]">
                                  {seek.rating}
                                </span>
                                {!isMine ? (
                                  <span className="hidden rounded-[5px] bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F5B800] sm:inline-block">
                                    +{delta.win} / -{delta.loss}
                                  </span>
                                ) : null}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <LexiconBadge dictionary={seek.dictionary} />
                                <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#D8D3C8]">
                                  {seek.minutesPerSide}m
                                </span>
                                <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#9E998E]">
                                  +{seek.overtimeMinutes ?? 5}m OT
                                </span>
                                <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-[#9E998E]">
                                  {seek.challengeRule === "void"
                                    ? "Void"
                                    : seek.challengeRule === "single"
                                      ? "Single"
                                      : seek.challengeRule === "double"
                                        ? "Double"
                                        : seek.challengeRule === "five"
                                          ? "+5pt"
                                          : seek.challengeRule === "ten"
                                            ? "+10pt"
                                            : "Triple"}
                                </span>
                                {seek.targetHandle ? (
                                  <span className="rounded-[5px] bg-[#E03E52]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FF8A98]">
                                    Direct
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          {isMine ? (
                            <button
                              type="button"
                              onClick={() => handleCancelSeek(seek.id)}
                              className="koala-btn-slate min-h-[34px] shrink-0 cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-bold"
                            >
                              Cancel
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleJoinSeek(seek.id)}
                              className="koala-btn-emerald min-h-[34px] shrink-0 cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-extrabold"
                            >
                              Join
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </Panel>

              <LobbySocialCard
                user={user}
                onlinePlayers={onlinePlayers}
                lobbyChat={lobbyChat}
                chatInput={chatInput}
                onChatInputChange={setChatInput}
                onSendChat={handleSendChat}
                onInvite={() => openSeekSetup("anyone")}
                onPlayBot={handleSocialBot}
                onSignIn={() => openAuthModal("signin")}
                onSignUp={() => openAuthModal("signup")}
              />
            </div>
          </>
        )}
      </div>

      <BotPickerModal
        open={botModalOpen}
        bots={KOALA_BOTS}
        selectedBot={selectedBot}
        onSelectBot={setSelectedBot}
        setup={setup}
        busy={busyAction}
        error={actionError}
        onClose={() => setBotModalOpen(false)}
        onStart={() => void handleStartBot(selectedBot)}
      />

      <SeekModal
        open={seekModalOpen}
        initialAudience={seekAudience}
        initialTargetHandle={challengeParam}
        setup={setup}
        busy={busyAction}
        user={user}
        error={actionError}
        onClose={() => {
          setSeekModalOpen(false);
          setActionError(null);
        }}
        onCreate={(targetHandle) => void handleCreateSeek(targetHandle)}
        onCreateInviteLink={() => void handleCreateInviteLink()}
      />
    </AppShell>
  );
}
