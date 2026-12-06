"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BADGES } from "@/lib/achievements";
import {
  CANOPY_MIN_GAMES_FOR_AWARDS,
  canopySpreadTone,
  formatCanopyCountdown,
  formatCanopySpread,
  formatCanopyWins,
  type CanopyEvent,
} from "@/lib/canopy";
import type { CanopyProfile, CanopyStanding } from "@/server/canopyStore";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { CrownIcon, LeafIcon, StarBadgeIcon } from "./canopy/CanopyBits";
import { PlayerAvatar } from "./PlayerAvatar";
import { ErrorBanner, PageHeader } from "./lobby/LobbyBits";

interface CanopyLastEvent {
  id: string;
  startsAt: number;
  endsAt: number;
  standings: CanopyStanding[];
  gameCount: number;
}

interface CanopyStatus {
  event: CanopyEvent;
  standings: CanopyStanding[];
  profile: CanopyProfile;
  playerCount: number;
  queuedCount: number;
  queued: boolean;
  activeGameId: string | null;
  gameCount: number;
  liveGameCount: number;
  lastEvent: CanopyLastEvent | null;
}

interface QueueResponse {
  status: "waiting" | "matched" | "closed" | "error";
  gameId?: string;
  event?: CanopyEvent;
  profile?: CanopyProfile;
  playerCount?: number;
  queuedCount?: number;
  error?: string;
}

function StandingRow({ entry, isMe }: { entry: CanopyStanding; isMe: boolean }) {
  return (
    <div
      className={`grid grid-cols-[24px_minmax(0,1fr)_36px_46px_50px] items-center gap-2 px-4 py-3 sm:px-5 ${
        isMe ? "bg-gold/8" : ""
      }`}
    >
      <span
        className={`text-right text-[11px] font-bold tabular-nums ${
          isMe ? "text-gold-ink" : "text-muted-2"
        }`}
      >
        {entry.queued ? "—" : entry.rank}
      </span>
      <div className="flex min-w-0 items-center gap-2">
        <PlayerAvatar src={entry.avatarUrl} name={entry.name} size={26} />
        <div className="min-w-0">
          <div className="break-words text-[12.5px] font-bold text-ink">{entry.name}</div>
          <div className="text-[10px] text-muted-2">
            {entry.queued ? "In queue" : `@${entry.handle}`}
          </div>
        </div>
      </div>
      <span className="text-right text-[12.5px] font-extrabold tabular-nums text-ink">
        {formatCanopyWins(entry.wins, entry.draws)}
      </span>
      <span className="text-right text-[12.5px] font-semibold tabular-nums text-muted">
        {entry.losses}
      </span>
      <span
        className={`text-right text-[12.5px] font-bold tabular-nums ${canopySpreadTone(
          entry.spread,
        )}`}
      >
        {formatCanopySpread(entry.spread)}
      </span>
    </div>
  );
}

export function CanopyClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [status, setStatus] = useState<CanopyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [queued, setQueued] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const autoJoinedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/canopy", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as CanopyStatus;
      setStatus(data);
      if (data.queued) setQueued(true);
      else if (data.activeGameId) setQueued(false);
    } catch {
      // Keep the last known state.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onTick = setInterval(() => setNow(Date.now()), 1000);
    const onRefresh = setInterval(() => void refresh(), 10_000);
    return () => {
      clearInterval(onTick);
      clearInterval(onRefresh);
    };
  }, [refresh]);

  const join = useCallback(async () => {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const res = await fetch("/api/canopy", { method: "POST" });
      const data = (await res.json()) as QueueResponse;
      if (data.status === "matched" && data.gameId) {
        router.push(`/game/${data.gameId}`);
        return;
      }
      if (data.status === "waiting") {
        setQueued(true);
        await refresh();
        return;
      }
      if (data.status === "closed") {
        setQueued(false);
        setError("This Canopy has ended. The next one starts soon.");
        await refresh();
        return;
      }
      setQueued(false);
      setError(data.error ?? "Could not enter the Canopy.");
    } catch {
      setError("Could not reach the Canopy. Try again.");
    } finally {
      setJoining(false);
    }
  }, [refresh, router, user]);

  useEffect(() => {
    if (autoJoinedRef.current) return;
    if (searchParams.get("requeue") !== "1") return;
    if (!user || user.isGuest) return;
    if (!status?.event.joinable) return;
    if (status.queued) return;
    if (status.activeGameId) return;
    autoJoinedRef.current = true;
    void join();
  }, [join, searchParams, status?.event.joinable, user]);

  useEffect(() => {
    if (!queued || !user) return;
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/canopy", { method: "POST" });
        const data = (await res.json()) as QueueResponse;
        if (stopped) return;
        if (data.status === "matched" && data.gameId) {
          setQueued(false);
          router.push(`/game/${data.gameId}`);
        } else if (data.status === "closed") {
          setQueued(false);
          setError("This Canopy has ended. The next one starts soon.");
          await refresh();
        } else if (data.status === "error") {
          setQueued(false);
          setError(data.error ?? "Could not enter the Canopy.");
          await refresh();
        }
      } catch {
        // Keep polling.
      }
    };
    const id = setInterval(() => void poll(), 3000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [queued, refresh, router, user]);

  const leave = async () => {
    setQueued(false);
    setError(null);
    try {
      await fetch("/api/canopy", { method: "DELETE" });
      await refresh();
    } catch {
      // Ignore.
    }
  };

  const event = status?.event;
  const profile = user ? status?.profile ?? null : null;
  const standings = status?.standings ?? [];
  const live = event?.live ?? false;
  const activeGameId = status?.activeGameId ?? null;
  const canJoin = Boolean(
    !activeGameId && (live || event?.joinable) && user && !user.isGuest && !queued,
  );
  const myRank = profile?.rank ?? null;
  const topStandings = standings.slice(0, 10);
  const myEntry = user ? standings.find((entry) => entry.userId === user.id) : undefined;
  const myEntryShown =
    !myEntry || topStandings.some((entry) => entry.userId === myEntry.userId);
  const lastEvent = status?.lastEvent ?? null;
  const myLastEntry =
    user && lastEvent
      ? lastEvent.standings.find((entry) => entry.userId === user.id)
      : undefined;
  const startsInMs = event ? Math.max(0, event.startsAt - now) : 0;
  const timeLeftMs = event ? Math.max(0, event.endsAt - now) : 0;
  const joinDisabled =
    !activeGameId &&
    (joining || (status !== null && Boolean(user) && !user?.isGuest && !canJoin));

  return (
    <AppShell active="play">
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-10 sm:px-7 sm:pt-8 lg:pb-14">
        <PageHeader
          title="The Canopy"
          description="Rated 5-minute games every two hours. Most wins takes first."
          action={
            <Link
              href="/play"
              className="text-[11.5px] font-semibold text-muted transition hover:text-ink"
            >
              Back to lobby
            </Link>
          }
        />

        {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <section className="overflow-hidden rounded-[16px] border border-line bg-surface">
              <div className="flex flex-col gap-4 px-5 pt-5 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-bold text-muted-2">
                    <LeafIcon size={14} className="text-emerald-ink" />
                    Canopy Open
                  </div>
                  <h2 className="mt-1 text-[24px] font-bold tracking-[-0.02em] text-ink sm:text-[26px]">
                    {live ? "Live now" : event?.joinable ? "Lobby open" : "Next Canopy"}
                  </h2>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3 sm:block sm:border-0 sm:pt-0 sm:text-right">
                  <div className="text-[11px] font-semibold text-muted-2">
                    {live ? "Time left" : "Starts in"}
                  </div>
                  <div className="text-[22px] font-extrabold tabular-nums text-ink sm:mt-1 sm:text-[24px]">
                    {event ? formatCanopyCountdown(live ? timeLeftMs : startsInMs) : "—"}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-6">
                {queued && !activeGameId ? (
                  <>
                    <div className="flex min-h-[44px] w-full items-center gap-3 rounded-[10px] bg-emerald/10 px-4 text-[12.5px] font-bold text-emerald-ink sm:flex-1">
                      <span className="h-2 w-2 animate-live-breath rounded-full bg-emerald" />
                      {live ? "Finding an opponent…" : "In queue · pairing starts soon"}
                    </div>
                    <button
                      type="button"
                      onClick={() => void leave()}
                      className="min-h-[44px] w-full cursor-pointer rounded-[10px] px-4 text-[12px] font-bold text-muted transition hover:bg-wash hover:text-ink sm:w-auto"
                    >
                      Leave queue
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={joinDisabled}
                      onClick={() => {
                        if (activeGameId) {
                          router.push(`/game/${activeGameId}`);
                          return;
                        }
                        void join();
                      }}
                      className="koala-btn-amber inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] px-5 text-[13px] font-extrabold disabled:cursor-default sm:w-auto"
                    >
                      <LeafIcon size={16} />
                      {activeGameId
                        ? "Return to game"
                        : !user || user.isGuest
                          ? "Sign in to play"
                          : live
                            ? joining
                              ? "Entering…"
                              : "Enter Canopy"
                            : "Join lobby"}
                    </button>
                    <span className="text-center text-[11.5px] text-muted-2 sm:text-left">
                      {live
                        ? `${status?.playerCount ?? 0} ${
                            status?.playerCount === 1 ? "player" : "players"
                          } · ${status?.gameCount ?? 0} finished${
                            status?.liveGameCount
                              ? ` · ${status.liveGameCount} live`
                              : ""
                          }`
                        : `${status?.queuedCount ?? 0} in queue`}
                    </span>
                  </>
                )}
              </div>
            </section>

            <section className="rounded-[16px] border border-line bg-surface">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                <h2 className="text-[15px] font-bold text-ink">Standings</h2>
                {myRank ? (
                  <span className="text-[11.5px] font-bold text-gold-ink">You are #{myRank}</span>
                ) : null}
              </div>

              <div className="grid grid-cols-[24px_minmax(0,1fr)_36px_46px_50px] items-center gap-2 border-b border-line px-4 py-2.5 text-[10px] font-bold tracking-[0.06em] text-muted-2 uppercase sm:px-5">
                <span className="text-right">#</span>
                <span>Player</span>
                <span className="text-right">Wins</span>
                <span className="text-right">Losses</span>
                <span className="text-right">Spread</span>
              </div>

              {loading ? (
                <div className="space-y-2 p-4">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="h-12 animate-pulse rounded-[10px] bg-wash" />
                  ))}
                </div>
              ) : standings.length === 0 ? (
                <p className="px-4 py-10 text-center text-[13px] text-muted sm:px-5">
                  No games yet. Be the first to play.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {topStandings.map((entry) => (
                    <StandingRow
                      key={entry.userId}
                      entry={entry}
                      isMe={entry.userId === user?.id}
                    />
                  ))}
                  {myEntry && !myEntryShown ? (
                    <div className="border-t border-line">
                      <StandingRow entry={myEntry} isMe />
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-5 lg:col-span-5">
            {!live && lastEvent ? (
              <section className="rounded-[16px] border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-bold text-ink">Last Canopy</h2>
                  <span className="text-[10.5px] text-muted-2">
                    {lastEvent.gameCount} {lastEvent.gameCount === 1 ? "game" : "games"}
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  {lastEvent.standings.slice(0, 3).map((entry) => (
                    <div key={entry.userId} className="flex items-center gap-2.5">
                      <span className="w-6 shrink-0 text-right text-[11px] font-bold tabular-nums text-muted-2">
                        #{entry.rank}
                      </span>
                      <PlayerAvatar src={entry.avatarUrl} name={entry.name} size={24} />
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-[12px] font-bold text-ink">
                          {entry.name}
                        </div>
                        <div className="text-[10px] text-muted-2">@{entry.handle}</div>
                      </div>
                      <span className="shrink-0 text-[11.5px] font-extrabold tabular-nums text-ink">
                        {formatCanopyWins(entry.wins, entry.draws)}
                      </span>
                    </div>
                  ))}
                </div>
                {myLastEntry ? (
                  <p className="mt-3 text-[11px] text-muted-2">
                    You finished #{myLastEntry.rank} with{" "}
                    {formatCanopyWins(myLastEntry.wins, myLastEntry.draws)} wins.
                  </p>
                ) : null}
              </section>
            ) : null}

            <section className="rounded-[16px] border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-ink">Trophies</h2>
                {profile ? (
                  <span className="text-[10.5px] text-muted-2">
                    {profile.eventsPlayed} Canop{profile.eventsPlayed === 1 ? "y" : "ies"} · Best #
                    {profile.bestFinish ?? "—"}
                  </span>
                ) : null}
              </div>
              <div className="mt-3 space-y-2.5">
                {[
                  { badgeId: "canopy_champion", rank: "1st place", icon: CrownIcon, tone: "text-gold-ink", count: profile?.firstPlace ?? 0 },
                  { badgeId: "canopy_runner_up", rank: "2nd place", icon: StarBadgeIcon, tone: "text-sky-ink", count: profile?.secondPlace ?? 0 },
                  { badgeId: "canopy_third", rank: "3rd place", icon: StarBadgeIcon, tone: "text-bronze-ink", count: profile?.thirdPlace ?? 0 },
                  { badgeId: "canopy_finalist", rank: "Top 10", icon: StarBadgeIcon, tone: "text-muted-2", count: 0 },
                ].map((item) => {
                  const badge = BADGES[item.badgeId];
                  return (
                    <div key={item.badgeId} className="flex items-center gap-3">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-rail ${item.tone}`}>
                        <item.icon size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] font-bold text-ink">
                          {item.rank} · {badge.name}
                        </div>
                        <div className="text-[10.5px] text-muted-2">
                          {item.badgeId === "canopy_finalist"
                            ? `Minimum ${CANOPY_MIN_GAMES_FOR_AWARDS} games`
                            : badge.description}
                        </div>
                      </div>
                      {item.count > 0 ? (
                        <span className="text-[12px] font-extrabold tabular-nums text-ink">
                          ×{item.count}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-[16px] border border-line bg-surface p-5">
              <h2 className="text-[15px] font-bold text-ink">How it works</h2>
              <ol className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed text-muted">
                <li>
                  <span className="font-bold text-ink">Join.</span> The queue opens an hour before
                  each Canopy and stays open through the hour.
                </li>
                <li>
                  <span className="font-bold text-ink">Play.</span> 5-minute rated games with the
                  Void challenge. You are paired automatically. Games that start before the hour
                  ends count.
                </li>
                <li>
                  <span className="font-bold text-ink">Score.</span> Win 1 · Tie 0.5 · Loss 0.
                </li>
                <li>
                  <span className="font-bold text-ink">Spread.</span> Your points minus your
                  opponents&apos;. Breaks ties.
                </li>
                <li>
                  <span className="font-bold text-ink">Win.</span> Most wins takes first. Play{" "}
                  {CANOPY_MIN_GAMES_FOR_AWARDS} games to qualify for trophies.
                </li>
              </ol>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
