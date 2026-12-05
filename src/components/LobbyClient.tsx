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
import { SkeletonList } from "./skeleton/Skeleton";
import {
  AccountStrip,
  ErrorBanner,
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
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-10 sm:px-7 sm:pt-8 lg:pb-14">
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
            {user ? (
              <div className="hidden sm:block">
                <RatingPill rating={myRating} gamesPlayed={userGamesPlayed} />
              </div>
            ) : null}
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
              <Panel className="flex flex-col p-4 sm:p-5 lg:self-start">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-[#8C877D]">Quick match</div>
                      <h2 className="mt-1 text-[19px] font-bold tracking-tight text-white">
                        Play online
                      </h2>
                    </div>
                    <Link
                      href="/watch"
                      onClick={() => playTactileCue("tick")}
                      className="mt-0.5 text-[11px] font-semibold text-[#9E998E] transition hover:text-white"
                    >
                      {liveWatchGames.length} live
                    </Link>
                  </div>
                  <p className="mt-2 text-[12px] leading-relaxed text-[#9E998E]">
                    Paired with an open table when one fits, otherwise a calibrated Koala.
                  </p>

                  <div className="mt-5 grid grid-cols-3 gap-1.5 tabular-nums">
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
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] font-semibold text-[#9E998E]">
                  <button
                    type="button"
                    onClick={() => openSeekSetup("anyone")}
                    className="cursor-pointer transition hover:text-white"
                  >
                    Open a table
                  </button>
                  <span className="text-white/20">·</span>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => openSeekSetup("direct")}
                    className="cursor-pointer transition hover:text-white disabled:opacity-50"
                  >
                    Play a friend
                  </button>
                  <span className="text-white/20">·</span>
                  <Link
                    href="/bots"
                    onClick={() => playTactileCue("tick")}
                    className="transition hover:text-white"
                  >
                    Play a Koala
                  </Link>
                </div>
              </Panel>

              <Panel className="flex min-w-0 flex-col">
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.05] px-5 py-4">
                  <h2 className="text-[15px] font-bold text-white">Your games</h2>
                  <span className="text-[11.5px] font-bold tabular-nums text-[#8C877D]">
                    {userActiveGames.length}
                  </span>
                </div>

                {!user ? (
                  <div className="flex flex-1 items-center justify-between gap-3 px-5 py-6">
                    <p className="text-[12.5px] leading-relaxed text-[#9E998E]">
                      Sign in to keep your games and ratings.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAuthModal("signin")}
                      className="shrink-0 text-[11.5px] font-bold text-[#F5B800] transition hover:text-white"
                    >
                      Sign in
                    </button>
                  </div>
                ) : userActiveGames.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center px-5 py-8 text-center">
                    <p className="text-[12.5px] text-[#9E998E]">No active games yet.</p>
                  </div>
                ) : (
                  <div className="max-h-[360px] divide-y divide-white/[0.05] overflow-y-auto">
                    {userActiveGames.map((ug) => (
                      <Link
                        key={ug.id}
                        href={`/game/${ug.id}`}
                        onClick={() => playTactileCue("tick")}
                        className="flex items-center justify-between gap-3 px-5 py-4 transition duration-150 hover:bg-[#33312D]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <PlayerAvatar
                            src={ug.playerTwo.avatarUrl}
                            name={ug.playerTwo.name}
                            size={34}
                          />
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-1.5 text-[14px] font-bold text-white">
                              <span className="min-w-0 break-words">vs {ug.playerTwo.name}</span>
                              <CountryFlag code={ug.playerTwo.countryCode} size={12} />
                            </div>
                            <div className="mt-1 text-[11.5px] tabular-nums text-[#9E998E]">
                              {ug.dictionary} · {ug.playerOne.score}–{ug.playerTwo.score} ·{" "}
                              {ug.minutesPerSide}m
                            </div>
                          </div>
                        </div>
                        <span className="koala-btn-slate min-h-[34px] shrink-0 rounded-[9px] px-3 py-1.5 text-xs font-bold">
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
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] px-5 py-4">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-bold text-white">Open tables</h2>
                    <span className="text-[11.5px] font-bold tabular-nums text-[#8C877D]">
                      {openSeeks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openSeekSetup("anyone")}
                    className="min-h-[34px] cursor-pointer rounded-[9px] px-2.5 text-[11.5px] font-bold text-[#9E998E] transition hover:bg-white/[0.05] hover:text-white"
                  >
                    Open a table
                  </button>
                </div>

                <div className="divide-y divide-white/[0.05]">
                  {openSeeks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-4 px-6 py-10 text-center">
                      <p className="max-w-sm text-[13px] leading-relaxed text-[#9E998E]">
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
                          className="group flex items-start justify-between gap-3 px-5 py-4 transition duration-150 hover:bg-[#33312D]"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <PlayerAvatar src={seek.avatarUrl} name={seek.hostName} size={34} />
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                                <span className="min-w-0 break-words text-[14px] font-bold text-white">
                                  @{seek.hostHandle}
                                </span>
                                <CountryFlag code={seek.countryCode} size={12} />
                                <span className="text-[11.5px] font-bold tabular-nums text-[#8C877D]">
                                  · {seek.rating}
                                </span>
                              </div>
                              <div className="mt-1 text-[11.5px] leading-relaxed tabular-nums text-[#9E998E]">
                                {seek.dictionary} · {seek.minutesPerSide}
                                {seek.incrementSec ? `+${seek.incrementSec}` : "m"} · +
                                {seek.overtimeMinutes ?? 5}m OT ·{" "}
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
                                          : "Triple"}{" "}
                                · {seek.rated ? "Rated" : "Casual"}
                                {seek.targetHandle ? ` · Direct → @${seek.targetHandle}` : ""}
                                {!isMine ? ` · +${delta.win}/-${delta.loss}` : ""}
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
