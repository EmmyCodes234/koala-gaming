"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DEFAULT_RATING } from "@/lib/elo";
import { getEloDelta } from "@/lib/gameFormat";
import { playTactileCue } from "@/lib/soundEffects";
import { AppShell, openAuthModal } from "./AppShell";
import { SantaCard } from "./SantaCard";
import { NextUpStrip } from "./tournaments/NextUpStrip";
import { LobbyRevisionWatcher } from "./ConvexRealtime";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { TrophyTileIcon } from "./ScrabbleIcons";
import { SkeletonList } from "./skeleton/Skeleton";
import {
  AccountStrip,
  ErrorBanner,
  LexiconBadge,
  Panel,
  RatingPill,
  RuleLabel,
} from "./lobby/LobbyBits";
import { SeekModal, type SeekAudience } from "./lobby/LobbyModals";
import { PlayersPanel } from "./lobby/PlayersPanel";
import { SeekFormatLine } from "./lobby/SeekFormatLine";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import {
  cancelOpenTable,
  CHALLENGE_RULES,
  createFriendInviteTable,
  ensureGuestSession,
  joinOpenTable,
  publishOpenTable,
  quickStart,
  sendLobbyChatMessage,
} from "./lobby/lobbyApi";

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

  const [seekModalOpen, setSeekModalOpen] = useState(false);
  const [seekAudience, setSeekAudience] = useState<SeekAudience>("anyone");
  const [seekNotice, setSeekNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");

  useEffect(() => {
    if (!seekModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSeekModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seekModalOpen]);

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

  const myRating = user?.ratings.cswRapid ?? DEFAULT_RATING;

  // Open tables: direct challenges addressed to you pin to the top; direct
  // seeks aimed at somebody else stay out of your list entirely.
  const directToMe = user
    ? openSeeks.filter((s) => s.targetUserId === user.id && s.creatorUserId !== user.id)
    : [];
  const orderedSeeks = [
    ...directToMe,
    ...openSeeks.filter(
      (s) =>
        !directToMe.includes(s) &&
        (!s.targetUserId || s.targetUserId === user?.id || s.creatorUserId === user?.id),
    ),
  ];

  return (
    <AppShell active="play">
      <LobbyRevisionWatcher onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-10 sm:px-7 sm:pt-8 lg:pb-14">
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {ready ? <AccountStrip user={user} /> : <div className="h-10 w-48 rounded-[10px] bg-wash-soft" />}

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/tournaments"
              onClick={() => playTactileCue("tick")}
              className="inline-flex min-h-[38px] items-center gap-1.5 px-1 text-[12px] font-bold whitespace-nowrap text-muted transition hover:text-ink"
            >
              <TrophyTileIcon size={14} className="text-gold-ink" />
              <span>Tournaments</span>
            </Link>
            <Link
              href="/ranks"
              onClick={() => playTactileCue("tick")}
              className="inline-flex min-h-[38px] items-center gap-1 px-1 text-[12px] font-bold whitespace-nowrap text-muted transition hover:text-ink"
            >
              <span>Ranks</span>
            </Link>
            {user ? (
              <div className="hidden sm:block">
                <RatingPill rating={myRating} gamesPlayed={userGamesPlayed} />
              </div>
            ) : null}
          </div>
        </div>

        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />

        {user && <NextUpStrip className="mb-4" />}

        <SantaCard />

        {seekNotice ? (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-[10px] border border-emerald/40 bg-emerald/15 px-3.5 py-2.5 text-[11.5px] font-semibold text-emerald-ink">
            <span>{seekNotice}</span>
            <button
              type="button"
              onClick={() => setSeekNotice(null)}
              className="cursor-pointer text-[10.5px] font-bold text-emerald-ink/80 hover:text-ink"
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
                      <div className="text-[11px] font-bold text-muted-2">Quick match</div>
                      <h2 className="mt-1 text-[19px] font-bold tracking-tight text-ink">
                        Play online
                      </h2>
                    </div>
                    <Link
                      href="/watch"
                      onClick={() => playTactileCue("tick")}
                      className="mt-0.5 text-[11px] font-semibold text-muted transition hover:text-ink"
                    >
                      {liveWatchGames.length} live to watch
                    </Link>
                  </div>
                  <p className="mt-2 text-[12px] leading-relaxed text-muted">
                    Paired with an open table when one fits, otherwise a calibrated Koala.
                  </p>

                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-muted">Dictionary</span>
                      <button
                        type="button"
                        onClick={() => {
                          playTactileCue("tick");
                          setup.setDictionary(setup.dictionary === "CSW24" ? "NWL23" : "CSW24");
                        }}
                        aria-label="Switch dictionary"
                        className="inline-flex min-h-[34px] cursor-pointer items-center rounded-[8px] border border-line bg-rail px-2 py-1 transition hover:bg-surface-3"
                      >
                        <LexiconBadge dictionary={setup.dictionary} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-muted">Challenge</span>
                      <button
                        type="button"
                        onClick={() => {
                          playTactileCue("tick");
                          const idx = CHALLENGE_RULES.indexOf(setup.challengeRule);
                          setup.setChallengeRule(CHALLENGE_RULES[(idx + 1) % CHALLENGE_RULES.length]);
                        }}
                        title="Switch challenge rule"
                        className="inline-flex min-h-[34px] cursor-pointer items-center rounded-[8px] border border-line bg-rail px-2.5 py-1 text-[11px] font-bold text-ink-3 transition hover:bg-surface-3 hover:text-ink"
                      >
                        <RuleLabel rule={setup.challengeRule} />
                      </button>
                    </div>
                  </div>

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
                              ? "border-gold bg-surface-3 text-ink"
                              : "border-line bg-rail text-muted hover:bg-surface-3 hover:text-ink"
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

                <div className="mt-3 grid grid-cols-3 gap-1 rounded-[10px] border border-line bg-rail p-1">
                  <Link
                    href="/bots"
                    onClick={() => playTactileCue("tick")}
                    className="flex min-h-[42px] items-center justify-center rounded-[8px] bg-surface-2 px-1.5 py-1.5 text-center text-[11px] leading-tight font-bold text-ink-3 transition hover:bg-surface-3 hover:text-ink"
                  >
                    Play a koala
                  </Link>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => openSeekSetup("direct")}
                    className="flex min-h-[42px] cursor-pointer items-center justify-center rounded-[8px] bg-surface-2 px-1.5 py-1.5 text-center text-[11px] leading-tight font-bold text-ink-3 transition hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                  >
                    Challenge a friend
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => openSeekSetup("anyone")}
                    className="flex min-h-[42px] cursor-pointer items-center justify-center rounded-[8px] bg-surface-2 px-1.5 py-1.5 text-center text-[11px] leading-tight font-bold text-ink-3 transition hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                  >
                    Open a table
                  </button>
                </div>
              </Panel>

              <Panel
                className={`flex min-w-0 flex-col ${
                  !user || userActiveGames.length === 0 ? "lg:self-start" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
                  <h2 className="text-[15px] font-bold text-ink">Your games</h2>
                  <span className="text-[11.5px] font-bold tabular-nums text-muted-2">
                    {userActiveGames.length}
                  </span>
                </div>

                {!user ? (
                  <div className="flex items-center justify-between gap-3 px-5 py-4">
                    <p className="text-[12.5px] leading-relaxed text-muted">
                      Sign in to keep your games and ratings.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAuthModal("signin")}
                      className="shrink-0 text-[11.5px] font-bold text-gold-ink transition hover:text-ink"
                    >
                      Sign in
                    </button>
                  </div>
                ) : userActiveGames.length === 0 ? (
                  <div className="px-5 py-4">
                    <p className="text-[12.5px] text-muted">
                      No active games yet — your next board is one Start away.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-[360px] divide-y divide-line overflow-y-auto">
                    {userActiveGames.map((ug) => (
                      <Link
                        key={ug.id}
                        href={`/game/${ug.id}`}
                        onClick={() => playTactileCue("tick")}
                        className="flex items-center justify-between gap-3 px-5 py-4 transition duration-150 hover:bg-surface-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <PlayerAvatar
                            src={ug.playerTwo.avatarUrl}
                            name={ug.playerTwo.name}
                            size={34}
                          />
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-1.5 text-[14px] font-bold text-ink">
                              <span className="min-w-0 break-words">vs {ug.playerTwo.name}</span>
                              <CountryFlag code={ug.playerTwo.countryCode} size={12} />
                            </div>
                            <div className="mt-1 text-[11.5px] tabular-nums text-muted">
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
              <Panel id="open-tables" className="min-w-0 scroll-mt-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-bold text-ink">Open tables</h2>
                    <span className="text-[11.5px] font-bold tabular-nums text-muted-2">
                      {orderedSeeks.length}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-line">
                  {orderedSeeks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                      <p className="max-w-sm text-[13px] leading-relaxed text-muted">
                        No open tables right now.
                      </p>
                    </div>
                  ) : (
                    orderedSeeks.map((seek) => {
                      const delta = getEloDelta(myRating, seek.rating);
                      const isMine = user?.id === seek.creatorUserId;
                      return (
                        <div
                          key={seek.id}
                          className="group flex items-start justify-between gap-3 px-5 py-4 transition duration-150 hover:bg-surface-3"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <PlayerAvatar src={seek.avatarUrl} name={seek.hostName} size={34} />
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                                <span className="min-w-0 break-words text-[14px] font-bold text-ink">
                                  @{seek.hostHandle}
                                </span>
                                <CountryFlag code={seek.countryCode} size={12} />
                                <span className="text-[11.5px] font-bold tabular-nums text-muted-2">
                                  · {seek.rating}
                                </span>
                                {seek.vegasScoring ? (
                                  <span className="shrink-0 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold tracking-[0.12em] text-black">
                                    VEGAS
                                  </span>
                                ) : null}
                              </div>
                              <div className="mt-1 text-[11.5px] leading-relaxed tabular-nums text-muted">
                                <SeekFormatLine seek={seek} />
                                {seek.targetUserId && seek.creatorUserId !== user?.id
                                  ? " · Direct to you"
                                  : seek.targetHandle
                                    ? ` · Direct → @${seek.targetHandle}`
                                    : ""}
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

              <PlayersPanel
                user={user}
                lobbyChat={lobbyChat}
                chatInput={chatInput}
                onChatInputChange={setChatInput}
                onSendChat={handleSendChat}
                onSignIn={() => openAuthModal("signin")}
                onSignUp={() => openAuthModal("signup")}
              />
            </div>
          </>
        )}
      </div>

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
