"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEAL_COUNTDOWN_MS,
  formatCountdownClock,
  formatRelativeAge,
  isSeatOnline,
  type TableSeat,
} from "@/lib/tournaments";
import {
  enqueueOfflineAction,
  flushOfflineQueue,
  readOfflineQueue,
} from "@/lib/offlineQueue";
import { playTactileCue } from "@/lib/soundEffects";
import type { WaitingRoomSnapshot } from "@/server/tournamentStore";
import { AppShell, openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { CountryFlag } from "../CountryFlag";
import { TournamentTableWatcher } from "../ConvexRealtime";
import { ErrorBanner, LexiconBadge, Panel } from "../lobby/LobbyBits";
import { PlayerAvatar } from "../PlayerAvatar";
import { TournamentChat } from "./TournamentChat";

function SeatSlot({
  seat,
  isYou,
  now,
  onTakeSeat,
}: {
  seat: TableSeat | undefined;
  isYou: boolean;
  now: number;
  onTakeSeat?: () => void;
}) {
  const seated = Boolean(seat?.seatedAt);
  const online = isSeatOnline(seat, now);

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[14px] border p-5 text-center transition ${
        seated
          ? "border-[#f5b800]/55 bg-white/[0.08]"
          : "border-dashed border-white/20 bg-black/15"
      }`}
    >
      {seat ? (
        <>
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-[12px] transition duration-150 ${
              seated ? "koala-tile-ivory shadow-card" : "bg-white/10"
            }`}
          >
            <PlayerAvatar src={seat.avatarUrl} name={seat.handle} size={38} />
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5 text-[14.5px] font-semibold text-[#f8f4e8]">
            <span title={seat.name} className="max-w-full truncate">
              @{seat.handle} {isYou ? "(you)" : ""}
            </span>
            {seat.countryCode && (
              <CountryFlag code={seat.countryCode} className="h-3 w-4 shrink-0" />
            )}
          </div>
          <div className="mt-0.5 text-[12px] tabular-nums text-[#d8cfba]">
            {seat.rating}
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#d8cfba]">
            {seated && <span className="h-1.5 w-1.5 rounded-full bg-[#4ee2a4]" />}
            <span>
              {seated
                ? "Seated"
                : online
                  ? "In the room"
                  : seat.lastSeenAt
                    ? `Last seen ${formatRelativeAge(seat.lastSeenAt, now)}`
                    : "Not seated yet"}
            </span>
          </div>
          {isYou && !seated && onTakeSeat && (
            <span className="mt-2 text-[12px] font-semibold text-[#f5d77a]">
              You can take this seat below.
            </span>
          )}
        </>
      ) : (
        <>
          <div className="text-[13px] font-semibold text-[#f8f4e8]">Open seat</div>
          <div className="mt-0.5 text-[12px] text-[#cdbf9b]">Waiting for a player</div>
        </>
      )}
    </div>
  );
}

export function WaitingRoomClient({
  slug,
  tableNumber,
}: {
  slug: string;
  tableNumber: number;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [snap, setSnap] = useState<WaitingRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [now, setNow] = useState(Date.now());
  const autoSeatedRef = useRef(false);
  const redirectedGameIdRef = useRef<string | null>(null);
  const fetchInFlightRef = useRef(false);
  const fetchQueuedRef = useRef(false);
  const beatInFlightRef = useRef(false);

  const syncOfflineCount = useCallback(() => {
    setPendingOfflineCount(readOfflineQueue().length);
  }, []);

  useEffect(() => {
    syncOfflineCount();
    const drain = async () => {
      const { sent, conflictError } = await flushOfflineQueue();
      syncOfflineCount();
      if (conflictError) setError(conflictError);
      if (sent > 0) void fetchSnapshotRef.current();
    };
    window.addEventListener("online", drain);
    // Try once on mount and keep retrying while anything is pending: an
    // `online` event may never fire in this tab.
    if (readOfflineQueue().length > 0) void drain();
    const timer = window.setInterval(() => {
      if (readOfflineQueue().length > 0) void drain();
    }, 15_000);
    return () => {
      window.removeEventListener("online", drain);
      window.clearInterval(timer);
    };
  }, [syncOfflineCount]);

  const fetchSnapshotRef = useRef<() => Promise<void>>(async () => {});

  const fetchSnapshot = useCallback(async () => {
    if (fetchInFlightRef.current) {
      // Queue one trailing fetch instead of dropping the update (dropped
      // updates previously waited for the next poll/watcher event).
      fetchQueuedRef.current = true;
      return;
    }
    do {
      fetchQueuedRef.current = false;
      fetchInFlightRef.current = true;
      try {
      const res = await fetch(`/api/tournaments/${slug}/tables/${tableNumber}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 404) setError("Table not found.");
        else if (res.status === 401) {
          setError("Your session expired. Sign in again to keep playing.");
          setLoadFailed(true);
          openAuthModal("signin");
        } else setLoadFailed(true);
        return;
      }
      const data = (await res.json()) as WaitingRoomSnapshot;
      setSnap(data);
      setLoadFailed(false);
      setNow(Date.now());
      } catch {
        // Keep last known snapshot, but don't pretend we're connected.
        setLoadFailed(true);
      } finally {
        fetchInFlightRef.current = false;
        setLoading(false);
      }
    } while (fetchQueuedRef.current);
  }, [slug, tableNumber]);

  fetchSnapshotRef.current = fetchSnapshot;

  const sendAction = useCallback(
    async (
      action:
        | "seat"
        | "leave_seat"
        | "hold"
        | "nudge"
        | "escalate"
        | "look_on"
        | "heartbeat",
    ) => {
      const periodic = action === "heartbeat" || action === "look_on";
      if (periodic) {
        // The 800ms/10s beat must never stack overlapping requests.
        if (beatInFlightRef.current) return;
        beatInFlightRef.current = true;
      } else {
        setBusy(true);
      }
      if (action !== "heartbeat" && action !== "look_on") setError(null);
      try {
        const res = await fetch(`/api/tournaments/${slug}/tables/${tableNumber}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const data = (await res.json()) as WaitingRoomSnapshot & { error?: string };
        if (!res.ok) {
          if (res.status === 401) {
            setError("Your session expired. Sign in again to keep playing.");
            openAuthModal("signin");
          } else if (data.error) setError(data.error);
          return;
        }
        if (action === "seat") playTactileCue("tile");
        setSnap(data);
        setNow(Date.now());
      } catch {
        if (action === "seat" || action === "nudge") {
          enqueueOfflineAction({
            id: `tbl_${slug}_${tableNumber}_${action}`,
            url: `/api/tournaments/${slug}/tables/${tableNumber}`,
            body: { action },
            label: action === "seat" ? `Take seat at Table ${tableNumber}` : `Nudge Table ${tableNumber}`,
          });
          syncOfflineCount();
        } else if (action !== "heartbeat") {
          setError("Network error.");
        }
      } finally {
        if (periodic) beatInFlightRef.current = false;
        else setBusy(false);
      }
    },
    [slug, syncOfflineCount, tableNumber],
  );

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  // While a snapshot is stale, keep retrying instead of freezing the room.
  useEffect(() => {
    if (!loadFailed) return;
    const timer = window.setInterval(() => {
      void fetchSnapshot();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [loadFailed, fetchSnapshot]);

  // Auto-seat when a paired player opens their table, or register looker presence.
  useEffect(() => {
    if (!snap || autoSeatedRef.current) return;
    if (snap.mySeatIndex !== null) {
      const mySeat = snap.table.seats[snap.mySeatIndex];
      autoSeatedRef.current = true;
      if (!mySeat?.seatedAt && snap.table.status !== "live" && snap.table.status !== "recorded") {
        void sendAction("seat");
      }
    } else if (snap.isLooker) {
      autoSeatedRef.current = true;
      void sendAction("look_on");
    }
  }, [sendAction, snap]);

  // Redirect into `/game/[id]` (for players) or `/watch/[id]` (for lookers) as soon as dealt.
  useEffect(() => {
    if (!snap) return;
    const tbl = snap.table;
    if (tbl.status === "live" && tbl.gameId && redirectedGameIdRef.current !== tbl.gameId) {
      redirectedGameIdRef.current = tbl.gameId;
      playTactileCue("start");
      router.replace(
        snap.mySeatIndex !== null ? `/game/${tbl.gameId}` : `/watch/${tbl.gameId}`,
      );
    }
  }, [router, snap]);

  // 1-second local countdown tick + heartbeat when `set` or `held` to trigger deal at 0.
  useEffect(() => {
    if (!snap) return;
    const tbl = snap.table;
    if (tbl.status === "recorded" || tbl.status === "live") return;

    const tick = window.setInterval(() => {
      setNow(Date.now());
    }, 250);

    const autoDeal = snap.tournament.where !== "in_person";
    const beatMs = tbl.status === "set" && autoDeal ? 800 : 10_000;
    const beat = window.setInterval(() => {
      if (snap.mySeatIndex !== null) void sendAction("heartbeat");
      else void sendAction("look_on");
    }, beatMs);

    return () => {
      window.clearInterval(tick);
      window.clearInterval(beat);
    };
  }, [sendAction, snap]);

  if (loading && !snap) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[680px] px-5 pt-8 sm:px-8">
          <Panel className="p-6 text-[13.5px] text-muted">Opening table…</Panel>
        </div>
      </AppShell>
    );
  }

  if (!snap) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[680px] px-5 pt-8 sm:px-8">
          <Panel className="p-6">
            <h1 className="text-[18px] font-bold text-ink">
              {loadFailed ? "Can't reach the table" : "Table not found"}
            </h1>
            <p className="mt-1 text-[13px] text-muted">
              {loadFailed
                ? "The table didn't load. Check your connection and try again."
                : "This table may have moved or the link is wrong."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {loadFailed ? (
                <button
                  type="button"
                  onClick={() => void fetchSnapshot()}
                  className="koala-btn-amber inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] px-5 text-[13px] font-extrabold"
                >
                  Try again
                </button>
              ) : null}
              <Link
                href={`/tournaments/${slug}`}
                className="inline-flex min-h-[44px] items-center rounded-[10px] border border-line bg-surface px-5 text-[13px] font-bold text-ink transition hover:bg-surface-2"
              >
                Back to room
              </Link>
            </div>
          </Panel>
        </div>
      </AppShell>
    );
  }

  const { tournament, table, mySeatIndex, isLooker } = snap;
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const mySeat = mySeatIndex !== null ? table.seats[mySeatIndex] : undefined;
  const oppSeat = mySeatIndex !== null ? table.seats[mySeatIndex === 0 ? 1 : 0] : undefined;

  const dealMsLeft =
    table.status === "set" && table.dealCountdownEndsAt
      ? Math.max(0, table.dealCountdownEndsAt - now)
      : null;
  const countdownDigit = dealMsLeft !== null ? Math.max(1, Math.ceil(dealMsLeft / 1000)) : null;

  const holdMsLeft =
    table.status === "held" && table.hold ? Math.max(0, table.hold.expiresAt - now) : null;

  const lookerCount = table.lookers.length;

  return (
    <AppShell active="tournaments">
      <TournamentTableWatcher
        tournamentId={tournament.id}
        tableNumber={table.tableNumber}
        onChange={() => void fetchSnapshot()}
      />
      <div className="mx-auto w-full max-w-[760px] px-4 pt-6 pb-16 sm:px-7 sm:pt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
          <Link href={`/tournaments/${slug}`} className="font-medium hover:text-ink">
            &larr; Back to {tournament.name}
          </Link>
          <span className="tabular-nums">
            Round {table.roundNumber}
            {lookerCount > 0 ? ` · ${lookerCount} looking on` : ""}
          </span>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {loadFailed && (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-gold/40 bg-gold/10 px-4 py-2.5 text-[13px] font-semibold text-gold-ink"
          >
            <span>Reconnecting &mdash; this table view may be out of date.</span>
            <button
              type="button"
              onClick={() => void fetchSnapshot()}
              className="cursor-pointer font-bold underline underline-offset-2 hover:text-ink"
            >
              Retry now
            </button>
          </div>
        )}

        {snap.announcement && (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-[12px] border border-gold/45 bg-gold/10 px-4 py-2.5 text-[13px] text-gold-ink"
          >
            <span className="font-extrabold tracking-wide uppercase">Director announcement</span>
            <span className="min-w-0 flex-1 font-semibold break-words">{snap.announcement.text}</span>
            <span className="shrink-0 text-[11px] tabular-nums opacity-80">
              {formatRelativeAge(snap.announcement.createdAt, now)}
            </span>
          </div>
        )}

        {pendingOfflineCount > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 rounded-[12px] border border-gold/40 bg-gold/10 px-4 py-2.5 text-[13px] font-semibold text-gold-ink"
          >
            Pending · will send when you&apos;re back
          </div>
        )}

        <section className="tournament-hero relative overflow-hidden rounded-[16px] border border-[#2d624c]/70 shadow-card">
          <div className="tournament-hero-grid absolute inset-0" />
          <div className="relative p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#d8cfba]">
                  <LexiconBadge dictionary={tournament.rules.dictionary} />
                  <span>{tournament.rules.minutesPerSide} min</span>
                  <span className="text-white/25">·</span>
                  <span>{tournament.rated ? "Rated" : "Casual"}</span>
                </div>
                <h1 className="mt-2 break-words text-[clamp(1.45rem,3vw,1.95rem)] font-semibold tracking-[-0.025em] text-[#f8f4e8]">
                  Table {table.tableNumber}
                  {oppSeat ? ` · vs @${oppSeat.handle}` : ""}
                </h1>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[12px] font-semibold text-[#f8f4e8]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    table.status === "live" || table.status === "set"
                      ? "bg-[#4ee2a4]"
                      : table.status === "held"
                        ? "bg-[#f5b800]"
                        : "bg-[#cdbf9b]"
                  }`}
                />
                {table.status === "set"
                  ? "Table set"
                  : table.status === "held"
                    ? "On hold"
                    : table.status === "live"
                      ? "Game live"
                      : table.status === "recorded"
                        ? "Recorded"
                        : "Waiting room"}
              </span>
            </div>

                <div className="text-[14px] font-semibold text-[#f8f4e8]">
                  {table.status === "recorded"
                    ? "Result recorded."
                    : table.status === "live"
                      ? "Game is live. Opening board…"
                      : table.status === "held"
                        ? `Hold active${table.hold ? ` (@${table.hold.byHandle})` : ""}.`
                        : table.status === "set"
                          ? "Both seats ready. Starting now."
                          : mySeat?.seatedAt && oppSeat
                            ? `You are seated. Waiting for @${oppSeat.handle}${isSeatOnline(oppSeat, now) ? " (at the table)" : ""}.`
                            : mySeat?.seatedAt
                              ? "You are seated. Waiting for an opponent."
                              : "Take your seat when ready."}
                </div>

                {snap.walkoverForMe && snap.walkoverDueAt && mySeatIndex !== null && (
                  <p className="mt-1.5 text-[12.5px] tabular-nums text-[#d8cfba]">
                    If your opponent doesn&apos;t arrive, this table is yours in{" "}
                    {formatCountdownClock(Math.max(0, snap.walkoverDueAt - now))}.
                  </p>
                )}

                {snap.walkoverAgainstMe && snap.walkoverDueAt && (
                  <p className="mt-1.5 text-[12.5px] font-semibold text-[#f5d77a]">
                    Take your seat — if you don&apos;t arrive within{" "}
                    <span className="tabular-nums">
                      {formatCountdownClock(Math.max(0, snap.walkoverDueAt - now))}
                    </span>
                    , this table goes to your opponent.
                  </p>
                )}

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SeatSlot
                seat={s1}
                isYou={mySeatIndex === 0}
                now={now}
                onTakeSeat={mySeatIndex === 0 ? () => void sendAction("seat") : undefined}
              />
              <SeatSlot
                seat={s2}
                isYou={mySeatIndex === 1}
                now={now}
                onTakeSeat={mySeatIndex === 1 ? () => void sendAction("seat") : undefined}
              />
            </div>

            {/* Deal countdown — quiet progress, no theatrics */}
            {table.status === "set" && dealMsLeft !== null && (
              <div
                aria-live="polite"
                className="mt-5 rounded-[14px] border border-white/10 bg-black/20 px-5 py-4 text-center"
              >
                <div className="text-[13.5px] font-medium text-[#e8e2d2]">
                  Table set · dealing your tiles in{" "}
                  <span className="tabular-nums">{countdownDigit}</span>
                  {countdownDigit === 1 ? " second" : " seconds"}
                </div>
                <div
                  aria-hidden="true"
                  className="mx-auto mt-3 h-[3px] w-full max-w-[280px] overflow-hidden rounded-full bg-white/10"
                >
                  <div
                    className="h-full rounded-full bg-[#4ee2a4]/70 transition-[width] duration-250 ease-linear"
                    style={{
                      width: `${Math.max(0, Math.min(100, (dealMsLeft / DEAL_COUNTDOWN_MS) * 100))}%`,
                    }}
                  />
                </div>
                {mySeat && !mySeat.holdUsed && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendAction("hold")}
                    className="mt-3.5 min-h-[42px] cursor-pointer rounded-[10px] border border-white/15 bg-white/10 px-4 text-[13px] font-semibold text-[#f8f4e8] transition hover:bg-white/15"
                  >
                    Hold 2 minutes
                  </button>
                )}
              </div>
            )}

            {/* Hold timer (Flow D9) */}
            {table.status === "held" && table.hold && (
              <div className="mt-5 rounded-[14px] border border-[#f5b800]/40 bg-black/25 p-4 text-center">
                <div className="text-[14px] font-semibold text-[#f8f4e8]">
                  @{table.hold.byHandle} needs a minute.
                </div>
                <div className="mt-1 text-[13px] tabular-nums text-[#d8cfba]">
                  Resuming in {formatCountdownClock(holdMsLeft ?? 0)}
                </div>
              </div>
            )}

            {/* Recorded slip fallback if user visits a completed table */}
            {table.status === "recorded" && table.scoreSlip && (
              <div className="mt-5 rounded-[14px] border border-white/15 bg-black/20 p-4 text-center">
                <div className="text-[15px] font-bold tabular-nums text-[#f8f4e8]">
                  @{s1?.handle} {table.scoreSlip.p1Score}–{table.scoreSlip.p2Score} @
                  {s2?.handle}
                </div>
                <div className="mt-1 text-[12.5px] text-[#d8cfba]">
                  {table.scoreSlip.endReason} · recorded{" "}
                  {formatRelativeAge(table.scoreSlip.recordedAt, now)}
                </div>
                {table.scoreSlip.gameId && (
                  <Link
                    href={`/watch/${table.scoreSlip.gameId}`}
                    className="koala-btn-amber mt-3 inline-flex min-h-[42px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
                  >
                    Review board
                  </Link>
                )}
              </div>
            )}

            {/* Waiting-room controls for seated / waiting players */}
            {mySeatIndex !== null &&
              (table.status === "waiting" || table.status === "half_seated") && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 border-t border-white/10 pt-5">
                  {!mySeat?.seatedAt ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sendAction("seat")}
                      className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13.5px] font-extrabold"
                    >
                      Take your seat
                    </button>
                  ) : (
                    <>
                      {oppSeat && (
                        <button
                          type="button"
                          disabled={busy || snap.nudgeCooldownMs > 0}
                          onClick={() => void sendAction("nudge")}
                          className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold disabled:opacity-50"
                        >
                          {snap.nudgeCooldownMs > 0
                            ? `Nudged (${Math.ceil(snap.nudgeCooldownMs / 1000)}s)`
                            : `Nudge @${oppSeat.handle}`}
                        </button>
                      )}
                      {!mySeat.holdUsed && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void sendAction("hold")}
                          className="min-h-[44px] cursor-pointer rounded-[10px] border border-white/15 bg-white/10 px-4 text-[13px] font-semibold text-[#f8f4e8] transition hover:bg-white/15"
                        >
                          Hold 2 minutes
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || Boolean(table.escalatedAt)}
                        onClick={() => void sendAction("escalate")}
                        className="min-h-[44px] cursor-pointer rounded-[10px] border border-white/15 bg-white/10 px-4 text-[13px] font-semibold text-[#f8f4e8] transition hover:bg-white/15 disabled:opacity-60"
                      >
                        {table.escalatedAt ? "Director asked" : "Ask a director"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void sendAction("leave_seat")}
                        className="min-h-[44px] cursor-pointer rounded-[10px] px-3 text-[12.5px] font-medium text-[#cdbf9b] hover:text-[#f8f4e8]"
                      >
                        Step away
                      </button>
                    </>
                  )}
                </div>
              )}

            {isLooker && table.status !== "recorded" && (
              <div className="mt-5 border-t border-white/10 pt-4 text-center text-[13px] text-[#d8cfba]">
                You are looking on. The board opens automatically when both players deal.
              </div>
            )}

            {!user && mySeatIndex === null && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => openAuthModal("signin")}
                  className="text-[12.5px] font-semibold text-[#f5d77a] hover:underline"
                >
                  Sign in if one of these seats is yours
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="mt-4 overflow-hidden rounded-[16px] border border-line bg-surface">
          <div className="border-b border-line px-4 py-2.5 text-[12px] font-bold text-muted-2">
            Room chat
          </div>
          <TournamentChat
            slug={slug}
            messages={snap.chat ?? []}
            isCrew={Boolean(user && tournament.crew.some((c) => c.userId === user.id))}
            onChanged={() => void fetchSnapshot()}
          />
        </section>
      </div>
    </AppShell>
  );
}
