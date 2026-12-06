"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CANOPY_GAME_MINUTES,
  CANOPY_MIN_GAMES_FOR_AWARDS,
  type CanopyEvent,
} from "@/lib/canopy";
import { formatCanopyCountdown } from "@/lib/canopy";
import type { CanopyProfile, CanopyStanding } from "@/server/canopyStore";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { PlayerAvatar } from "./PlayerAvatar";
import { PageHeader } from "./lobby/LobbyBits";

interface CanopyStatus {
  event: CanopyEvent;
  standings: CanopyStanding[];
  profile: CanopyProfile;
  playerCount: number;
  gameCount: number;
}

interface QueueResponse {
  status: "waiting" | "matched" | "closed";
  gameId?: string;
  event?: CanopyEvent;
  profile?: CanopyProfile;
  playerCount?: number;
  error?: string;
}

function LeafIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 4.5C12.5 4.5 5.5 8 5.5 15c0 2 1.1 3.7 2.9 4.7 6.6-1.2 11.6-5.2 11.6-15.2Z"
        fill="currentColor"
        opacity="0.9"
      />
      <path
        d="M5 20c3-6.2 7.2-9.4 12-11.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

function CrownIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="m4 8 3.2 2.8L12 5l4.8 5.8L20 8v9.5H4V8Z"
        fill="currentColor"
        opacity="0.9"
      />
      <path d="M5 20h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function formatWins(wins: number, draws: number): string {
  const value = wins + draws * 0.5;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatSpread(spread: number): string {
  return spread > 0 ? `+${spread}` : String(spread);
}

function spreadTone(spread: number): string {
  if (spread > 0) return "text-emerald-ink";
  if (spread < 0) return "text-crimson-ink";
  return "text-muted-2";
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
      setStatus((await res.json()) as CanopyStatus);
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
  const canJoin = Boolean(
    (live || event?.joinable) && user && !user.isGuest && !queued,
  );
  const myRank = profile?.rank ?? null;
  const startsInMs = event ? Math.max(0, event.startsAt - now) : 0;
  const timeLeftMs = event ? Math.max(0, event.endsAt - now) : 0;
  const joinDisabled =
    joining || (status !== null && Boolean(user) && !user?.isGuest && !canJoin);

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
                  <p className="mt-1.5 text-[12.5px] text-muted">
                    Rated {CANOPY_GAME_MINUTES}-minute games · every 2 hours
                  </p>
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
                {queued ? (
                  <>
                    <div className="flex min-h-[44px] w-full items-center gap-3 rounded-[10px] bg-emerald/10 px-4 text-[12.5px] font-bold text-emerald-ink sm:flex-1">
                      <span className="h-2 w-2 animate-live-breath rounded-full bg-emerald" />
                      {live
                        ? "Finding an opponent…"
                        : `Lobby open — games start in ${formatCanopyCountdown(startsInMs)}`}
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
                      onClick={() => void join()}
                      className="koala-btn-amber inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] px-5 text-[13px] font-extrabold disabled:cursor-default sm:w-auto"
                    >
                      <LeafIcon size={16} />
                      {!user || user.isGuest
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
                          } · ${status?.gameCount ?? 0} ${
                            status?.gameCount === 1 ? "game" : "games"
                          }`
                        : event
                          ? `Games start in ${formatCanopyCountdown(startsInMs)}`
                          : "Every 2 hours"}
                    </span>
                  </>
                )}
              </div>
            </section>

            <section className="rounded-[16px] border border-line bg-surface">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                <div>
                  <h2 className="text-[15px] font-bold text-ink">Standings</h2>
                  <p className="mt-0.5 text-[11.5px] text-muted-2">
                    {status?.playerCount ?? 0}{" "}
                    {status?.playerCount === 1 ? "player" : "players"} ·{" "}
                    {status?.gameCount ?? 0} {status?.gameCount === 1 ? "game" : "games"}
                  </p>
                </div>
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
                  {standings.slice(0, 10).map((entry) => {
                    const isMe = entry.userId === user?.id;
                    return (
                      <div
                        key={entry.userId}
                        className={`grid grid-cols-[24px_minmax(0,1fr)_36px_46px_50px] items-center gap-2 px-4 py-3 sm:px-5 ${
                          isMe ? "bg-gold/8" : ""
                        }`}
                      >
                        <span
                          className={`text-right text-[11px] font-bold tabular-nums ${
                            isMe ? "text-gold-ink" : "text-muted-2"
                          }`}
                        >
                          {entry.rank}
                        </span>
                        <div className="flex min-w-0 items-center gap-2">
                          <PlayerAvatar src={entry.avatarUrl} name={entry.name} size={26} />
                          <div className="min-w-0">
                            <div className="break-words text-[12.5px] font-bold text-ink">
                              {entry.name}
                            </div>
                            <div className="text-[10px] text-muted-2">@{entry.handle}</div>
                          </div>
                        </div>
                        <span className="text-right text-[12.5px] font-extrabold tabular-nums text-ink">
                          {formatWins(entry.wins, entry.draws)}
                        </span>
                        <span className="text-right text-[12.5px] font-semibold tabular-nums text-muted">
                          {entry.losses}
                        </span>
                        <span
                          className={`text-right text-[12.5px] font-bold tabular-nums ${spreadTone(
                            entry.spread,
                          )}`}
                        >
                          {formatSpread(entry.spread)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-[16px] border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[15px] font-bold text-ink">Your record</h2>
                <LeafIcon size={18} className="text-emerald-ink" />
              </div>
              {profile ? (
                <>
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-[10px] bg-rail px-3 py-3 text-center">
                    <div>
                      <div className="text-[20px] font-extrabold tabular-nums text-ink">
                        {formatWins(profile.wins, profile.draws)}
                      </div>
                      <div className="text-[10px] font-semibold text-muted-2">Wins</div>
                    </div>
                    <div>
                      <div className="text-[20px] font-extrabold tabular-nums text-ink">
                        {profile.losses}
                      </div>
                      <div className="text-[10px] font-semibold text-muted-2">Losses</div>
                    </div>
                    <div>
                      <div
                        className={`text-[20px] font-extrabold tabular-nums ${spreadTone(
                          profile.spread,
                        )}`}
                      >
                        {formatSpread(profile.spread)}
                      </div>
                      <div className="text-[10px] font-semibold text-muted-2">Spread</div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-bold text-muted">Trophies</span>
                    <span className="text-[10.5px] text-muted-2">
                      {profile.eventsPlayed} Canopy
                      {profile.eventsPlayed === 1 ? "" : "s"} played
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[
                      { label: "1st place", value: profile.firstPlace, icon: CrownIcon, tone: "text-gold-ink" },
                      { label: "2nd place", value: profile.secondPlace, icon: StarBadgeIcon, tone: "text-sky-ink" },
                      { label: "3rd place", value: profile.thirdPlace, icon: StarBadgeIcon, tone: "text-bronze-ink" },
                    ].map((item) => (
                      <div key={item.label} className="rounded-[10px] bg-rail px-2.5 py-2 text-center">
                        <item.icon size={14} className={`mx-auto ${item.tone}`} />
                        <div className="mt-1 text-[15px] font-extrabold tabular-nums text-ink">
                          {item.value}
                        </div>
                        <div className="text-[10px] font-semibold text-muted-2">{item.label}</div>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-[11px] text-muted-2">
                    {profile.bestFinish ? `Best finish #${profile.bestFinish}` : "No finish yet"} ·{" "}
                    {profile.games} {profile.games === 1 ? "game" : "games"} this Canopy
                  </p>
                </>
              ) : (
                <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                  {user
                    ? "Your first Canopy game starts your record."
                    : "Sign in to see your record and trophies."}
                </p>
              )}
            </section>

            <section className="rounded-[16px] border border-line bg-surface p-5">
              <h2 className="text-[15px] font-bold text-ink">Trophies</h2>
              <div className="mt-3 space-y-2.5">
                {[
                  { rank: "1st place", reward: "Canopy Champion", detail: "First-place trophy", icon: CrownIcon, tone: "text-gold-ink" },
                  { rank: "2nd place", reward: "Silver trophy", detail: "Second-place trophy", icon: StarBadgeIcon, tone: "text-sky-ink" },
                  { rank: "3rd place", reward: "Bronze trophy", detail: "Third-place trophy", icon: StarBadgeIcon, tone: "text-bronze-ink" },
                  { rank: "Top 10", reward: "Finalist badge", detail: `Minimum ${CANOPY_MIN_GAMES_FOR_AWARDS} games`, icon: StarBadgeIcon, tone: "text-muted-2" },
                ].map((item) => (
                  <div key={item.rank} className="flex items-center gap-3">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-gold/10 ${item.tone}`}>
                      <item.icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold text-ink">
                        {item.rank} · {item.reward}
                      </div>
                      <div className="text-[10.5px] text-muted-2">{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-[16px] border border-line bg-surface p-5">
              <h2 className="text-[15px] font-bold text-ink">How it works</h2>
              <ol className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed text-muted">
                <li>
                  <span className="font-bold text-ink">Join.</span> Opens every 2 hours for 60
                  minutes.
                </li>
                <li>
                  <span className="font-bold text-ink">Play.</span> 5-minute rated games. You are
                  paired automatically.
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
                  {CANOPY_MIN_GAMES_FOR_AWARDS} games for trophies.
                </li>
              </ol>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function StarBadgeIcon({ size = 15, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="m12 3 2.6 5.4 6 .9-4.3 4.2 1 5.9-5.3-2.8-5.3 2.8 1-5.9L3.4 9.3l6-.9L12 3Z"
        fill="currentColor"
        opacity="0.9"
      />
    </svg>
  );
}
