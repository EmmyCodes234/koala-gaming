"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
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
import { TournamentTableWatcher } from "../ConvexRealtime";
import { ErrorBanner, Panel } from "../lobby/LobbyBits";
import { PlayerAvatar } from "../PlayerAvatar";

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
          ? "border-gold/50 bg-surface-2"
          : "border-dashed border-line-strong bg-rail"
      }`}
    >
      {seat ? (
        <>
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-[12px] transition duration-150 ${
              seated ? "koala-tile-ivory shadow-card" : "bg-wash"
            }`}
          >
            <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={38} />
          </div>
          <div className="mt-3 text-[14.5px] font-bold text-ink">
            {seat.name} {isYou ? "(you)" : ""}
          </div>
          <div className="mt-0.5 text-[12px] text-muted">
            @{seat.handle} · {seat.rating}
          </div>
          <div className="mt-2 text-[12px] font-semibold text-ink-2">
            {seated
              ? "Seated"
              : online
                ? "In the room"
                : seat.lastSeenAt
                  ? `Last seen ${formatRelativeAge(seat.lastSeenAt, now)}`
                  : "Not seated yet"}
          </div>
          {isYou && !seated && onTakeSeat && (
            <button
              type="button"
              onClick={onTakeSeat}
              className="koala-btn-amber mt-3 min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold"
            >
              Take your seat
            </button>
          )}
        </>
      ) : (
        <div className="text-[13px] text-muted">Open seat</div>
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
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [now, setNow] = useState(Date.now());
  const autoSeatedRef = useRef(false);
  const redirectedGameIdRef = useRef<string | null>(null);

  const syncOfflineCount = useCallback(() => {
    setPendingOfflineCount(readOfflineQueue().length);
  }, []);

  useEffect(() => {
    syncOfflineCount();
    const onOnline = async () => {
      const { sent, conflictError } = await flushOfflineQueue();
      syncOfflineCount();
      if (conflictError) setError(conflictError);
      if (sent > 0) void fetchSnapshotRef.current();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncOfflineCount]);

  const fetchSnapshotRef = useRef<() => Promise<void>>(async () => {});

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/api/tournaments/${slug}/tables/${tableNumber}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 404) setError("Table not found.");
        return;
      }
      const data = (await res.json()) as WaitingRoomSnapshot;
      setSnap(data);
      setNow(Date.now());
    } catch {
      // Keep last known snapshot.
    } finally {
      setLoading(false);
    }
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
      setBusy(true);
      if (action !== "heartbeat" && action !== "look_on") setError(null);
      try {
        const res = await fetch(`/api/tournaments/${slug}/tables/${tableNumber}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const data = (await res.json()) as WaitingRoomSnapshot & { error?: string };
        if (!res.ok) {
          if (res.status === 401) openAuthModal("signup");
          else if (data.error) setError(data.error);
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
        setBusy(false);
      }
    },
    [slug, syncOfflineCount, tableNumber],
  );

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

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

    const beatMs = tbl.status === "set" ? 800 : 10_000;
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
            <h1 className="text-[18px] font-bold text-ink">Table not found</h1>
            <Link
              href={`/tournaments/${slug}`}
              className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
            >
              Back to room
            </Link>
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
      <div className="mx-auto w-full max-w-[680px] px-5 pt-6 pb-14 sm:px-8 sm:pt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
          <Link href={`/tournaments/${slug}`} className="font-semibold hover:text-ink">
            &larr; Back to {tournament.name}
          </Link>
          <span>
            Round {table.roundNumber} · Table {table.tableNumber}
            {lookerCount > 0 ? ` · ${lookerCount} looking on` : ""}
          </span>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {pendingOfflineCount > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 rounded-[12px] border border-gold/40 bg-gold/10 px-4 py-2.5 text-[13px] font-semibold text-gold-ink"
          >
            Pending · will send when you&apos;re back
          </div>
        )}

        <Panel className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="break-words text-[20px] font-bold text-ink">
                Table {table.tableNumber}
                {oppSeat ? ` · vs @${oppSeat.handle}` : ""}
              </h1>
              <p className="mt-0.5 break-words text-[13px] text-muted">
                {tournament.rules.minutesPerSide} min · {tournament.rules.dictionary} ·{" "}
                {tournament.rated ? "Rated" : "Casual"}
              </p>
            </div>
            <span className="rounded-full bg-wash px-3 py-1 text-[12px] font-bold text-ink-2">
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

          <p aria-live="polite" className="mt-3 text-[13px] text-muted">
            {table.status === "recorded"
              ? `Table ${table.tableNumber}. Result recorded.`
              : table.status === "live"
                ? `Table ${table.tableNumber}. Game is live. Opening board…`
                : table.status === "held"
                  ? `Table ${table.tableNumber}. Hold active${table.hold ? ` (${table.hold.byName})` : ""}.`
                  : table.status === "set"
                    ? `Table ${table.tableNumber}. Both seats ready. Starting now.`
                    : mySeat?.seatedAt && oppSeat
                      ? `Table ${table.tableNumber}. You are seated. Waiting for ${oppSeat.name}${isSeatOnline(oppSeat, now) ? " (at the table)" : ""}.`
                      : `Table ${table.tableNumber}. Take your seat when ready.`}
          </p>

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

          {/* Always-on 3-tile deal countdown (Flow D8) */}
          {table.status === "set" && dealMsLeft !== null && (
            <div
              aria-live="polite"
              className="mt-5 rounded-[14px] border border-emerald/40 bg-emerald/10 p-5 text-center"
            >
              <div className="flex items-center justify-center gap-2.5">
                {[3, 2, 1].map((digit) => {
                  const active = (countdownDigit ?? 0) >= digit;
                  return (
                    <span
                      key={digit}
                      className={`flex h-11 w-11 items-center justify-center rounded-[10px] text-[16px] font-extrabold transition motion-reduce:hidden ${
                        active
                          ? "koala-tile-ivory text-ink"
                          : "border border-line bg-surface text-muted"
                      }`}
                    >
                      {digit}
                    </span>
                  );
                })}
                <span className="hidden text-[14px] font-bold text-emerald-ink motion-reduce:inline">
                  Starting…
                </span>
              </div>
              <div className="mt-3 text-[14px] font-bold text-ink">
                Table set · dealing in {countdownDigit}…
              </div>
              {mySeat && !mySeat.holdUsed && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendAction("hold")}
                  className="mt-3 min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-surface px-4 text-[13px] font-bold text-ink hover:bg-surface-3"
                >
                  Not yet (hold 2m)
                </button>
              )}
            </div>
          )}

          {/* Hold timer (Flow D9) */}
          {table.status === "held" && table.hold && (
            <div className="mt-5 rounded-[14px] border border-gold/40 bg-gold/10 p-4 text-center">
              <div className="text-[14px] font-bold text-ink">
                {table.hold.byName} needs a minute.
              </div>
              <div className="mt-1 text-[13px] text-muted tabular-nums">
                Resuming in {formatCountdownClock(holdMsLeft ?? 0)}
              </div>
            </div>
          )}

          {/* Recorded slip fallback if user visits a completed table */}
          {table.status === "recorded" && table.scoreSlip && (
            <div className="mt-5 rounded-[14px] border border-line bg-rail p-4 text-center">
              <div className="text-[15px] font-bold text-ink tabular-nums">
                @{s1?.handle} {table.scoreSlip.p1Score}–{table.scoreSlip.p2Score} @
                {s2?.handle}
              </div>
              <div className="mt-1 text-[12.5px] text-muted">
                {table.scoreSlip.endReason} · recorded{" "}
                {formatRelativeAge(table.scoreSlip.recordedAt, now)}
              </div>
              {table.scoreSlip.gameId && (
                <Link
                  href={`/watch/${table.scoreSlip.gameId}`}
                  className="koala-btn-amber mt-3 inline-flex min-h-[44px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
                >
                  Review board
                </Link>
              )}
            </div>
          )}

          {/* Waiting-room controls for seated / waiting players */}
          {mySeatIndex !== null &&
            (table.status === "waiting" || table.status === "half_seated") && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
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
                            : `Nudge ${oppSeat.name}`}
                        </button>
                      )}
                      {!mySeat.holdUsed && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void sendAction("hold")}
                          className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-[13px] font-bold text-ink-2 hover:bg-surface-3"
                        >
                          Not yet
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || Boolean(table.escalatedAt)}
                        onClick={() => void sendAction("escalate")}
                        className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-[13px] font-bold text-ink-2 hover:bg-surface-3 disabled:opacity-60"
                      >
                        {table.escalatedAt ? "Director asked" : "Ask a director"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void sendAction("leave_seat")}
                        className="min-h-[44px] cursor-pointer rounded-[10px] px-3 text-[12.5px] font-semibold text-muted hover:text-ink"
                      >
                        Step away
                      </button>
                    </>
                  )}
              </div>
            )}

          {isLooker && table.status !== "recorded" && (
            <div className="mt-5 text-center text-[13px] text-muted">
              You are looking on. The board opens automatically when both players deal.
            </div>
          )}

          {!user && mySeatIndex === null && (
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="text-[12.5px] font-semibold text-gold-ink hover:underline"
              >
                Sign in if one of these seats is yours
              </button>
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
