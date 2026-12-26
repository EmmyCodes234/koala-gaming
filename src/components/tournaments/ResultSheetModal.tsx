"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TournamentTable } from "@/lib/tournaments";
import {
  enqueueOfflineAction,
  flushOfflineQueue,
  readOfflineQueue,
} from "@/lib/offlineQueue";
import { ErrorBanner, Panel } from "../lobby/LobbyBits";
import { PlayerAvatar } from "../PlayerAvatar";
import { openAuthModal } from "../AppShell";
import { useDialogFocus } from "../useDialogFocus";

export function ResultSheetModal({
  slug,
  table,
  viewerUserId,
  viewerRole,
  onClose,
  onSaved,
}: {
  slug: string;
  table: TournamentTable;
  viewerUserId: string;
  viewerRole: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const isEdit = Boolean(table.scoreSlip);
  const selfLocked =
    (table.playerOneUserId === viewerUserId || table.playerTwoUserId === viewerUserId) &&
    viewerRole !== "host";
  const canForfeitOrVoid = viewerRole === "host" || viewerRole === "director";

  const [p1Score, setP1Score] = useState(
    table.scoreSlip ? String(table.scoreSlip.p1Score) : "",
  );
  const [p2Score, setP2Score] = useState(
    table.scoreSlip ? String(table.scoreSlip.p2Score) : "",
  );
  const [firstSeat, setFirstSeat] = useState<0 | 1>(table.scoreSlip?.firstSeat ?? 0);
  const [reason, setReason] = useState(
    table.status === "disputed" ? "Dispute resolved" : "Score correction",
  );
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherReason, setOtherReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, { onEscape: onClose });

  const syncOfflineCount = useCallback(() => {
    setPendingOfflineCount(readOfflineQueue().length);
  }, []);

  useEffect(() => {
    syncOfflineCount();
    const drain = async () => {
      const { sentIds, conflictError } = await flushOfflineQueue();
      syncOfflineCount();
      if (conflictError) {
        setError(conflictError);
        return;
      }
      // Only close the sheet when this table's own result was sent.
      if (sentIds.includes(`res_${table.id}`)) onSaved();
    };
    window.addEventListener("online", drain);
    if (readOfflineQueue().length > 0) void drain();
    const timer = window.setInterval(() => {
      if (readOfflineQueue().length > 0) void drain();
    }, 15_000);
    return () => {
      window.removeEventListener("online", drain);
      window.clearInterval(timer);
    };
  }, [onSaved, syncOfflineCount, table.id]);

  const submit = async (
    payload: Record<string, unknown>,
  ) => {
    setBusy(true);
    setError(null);
    const url = `/api/tournaments/${slug}/tables/${table.tableNumber}/result`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setError("Your session expired. Sign in again, then reopen this sheet.");
          openAuthModal("signin");
          return;
        }
        setError(data.error ?? "Could not save result.");
        return;
      }
      onSaved();
    } catch {
      if (payload.action === "post_result" || payload.action === "amend_result") {
        enqueueOfflineAction({
          id: `res_${table.id}`,
          url,
          body: payload,
          label: `Table ${table.tableNumber} result`,
        });
        syncOfflineCount();
      } else {
        setError("Network error saving result.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-[1px] sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Table ${table.tableNumber} score sheet`}
        className="w-full max-w-[460px]"
        onClick={(e) => e.stopPropagation()}
      >
        <Panel className="max-h-[calc(100dvh-1rem)] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[17px] font-bold text-ink">
                {isEdit ? "Editing a posted result" : `Table ${table.tableNumber} · Score sheet`}
              </h3>
              <p className="mt-0.5 text-[12.5px] text-muted">
                @{s1?.handle ?? "player 1"} vs @{s2?.handle ?? "player 2"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] cursor-pointer rounded-[8px] px-3 text-[12.5px] font-semibold text-muted hover:bg-surface-3 hover:text-ink"
            >
              Close
            </button>
          </div>

          <ErrorBanner message={error} onDismiss={() => setError(null)} />

          {pendingOfflineCount > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="mt-3 rounded-[10px] border border-gold/40 bg-gold/10 px-3.5 py-2 text-[12.5px] font-semibold text-gold-ink"
            >
              Pending · will send when you&apos;re back
            </div>
          )}

          {selfLocked ? (
            <div className="mt-4 rounded-[12px] border border-gold/40 bg-gold/10 p-4 text-[13px] text-ink-2">
              You are playing at this table. Ask another crew member or an official to adjust or
              record a manual result here.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {table.dispute && (
                <div className="rounded-[10px] border border-crimson/35 bg-crimson/10 p-3 text-[12.5px] text-crimson-ink">
                  Flagged by @{table.dispute.byHandle}:{" "}
                  {table.dispute.category.replace("_", " ")}
                  {table.dispute.note ? ` — "${table.dispute.note}"` : ""}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (p1Score.trim() === "" || p2Score.trim() === "") {
                    setError("Enter both scores before posting the result.");
                    return;
                  }
                  const n1 = Number(p1Score);
                  const n2 = Number(p2Score);
                  if (!Number.isFinite(n1) || !Number.isFinite(n2) || n1 < 0 || n2 < 0) {
                    setError("Scores must be zero or a positive number.");
                    return;
                  }
                  void submit({
                    action:
                      table.status === "disputed"
                        ? "resolve_dispute"
                        : isEdit
                          ? "amend_result"
                          : "post_result",
                    p1Score: n1,
                    p2Score: n2,
                    firstSeat,
                    reason,
                  });
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-2 text-[12px] font-semibold text-ink-2">
                      {s1 && <PlayerAvatar src={s1.avatarUrl} name={s1.name} size={22} />}
                      <span className="truncate">@{s1?.handle ?? "Player 1"}</span>
                      {isEdit && table.scoreSlip ? (
                        <span className="font-normal text-muted">
                          (was {table.scoreSlip.p1Score})
                        </span>
                      ) : null}
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={p1Score}
                      onChange={(e) => setP1Score(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[16px] font-bold tabular-nums text-ink focus:border-gold focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 text-[12px] font-semibold text-ink-2">
                      {s2 && <PlayerAvatar src={s2.avatarUrl} name={s2.name} size={22} />}
                      <span className="truncate">@{s2?.handle ?? "Player 2"}</span>
                      {isEdit && table.scoreSlip ? (
                        <span className="font-normal text-muted">
                          (was {table.scoreSlip.p2Score})
                        </span>
                      ) : null}
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={p2Score}
                      onChange={(e) => setP2Score(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[16px] font-bold tabular-nums text-ink focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="text-[12px] font-bold text-ink-2">Who went first</div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {[
                      { seat: 0 as const, label: `@${s1?.handle ?? "P1"}` },
                      { seat: 1 as const, label: `@${s2?.handle ?? "P2"}` },
                    ].map((opt) => (
                      <button
                        key={opt.seat}
                        type="button"
                        aria-pressed={firstSeat === opt.seat}
                        onClick={() => setFirstSeat(opt.seat)}
                        className={`min-h-[42px] cursor-pointer rounded-[10px] border text-[12.5px] font-bold ${
                          firstSeat === opt.seat
                            ? "border-gold bg-surface-3 text-ink"
                            : "border-line bg-rail text-muted"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isEdit && (
                  <div>
                    <div className="text-[12px] font-bold text-ink-2">Reason</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[
                        "Score correction",
                        "Wrong table",
                        "Mis-entered first",
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          aria-pressed={reason === preset}
                          onClick={() => setReason(preset)}
                          className={`min-h-[36px] cursor-pointer rounded-[8px] border px-2.5 text-[12px] font-semibold ${
                            reason === preset
                              ? "border-gold bg-surface-3 text-ink"
                              : "border-line bg-rail text-muted"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="One-line reason..."
                      className="mt-2 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[16px] text-ink focus:border-gold focus:outline-none sm:text-[13px]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="koala-btn-amber min-h-[44px] w-full cursor-pointer rounded-[10px] text-[13.5px] font-extrabold disabled:opacity-50"
                >
                  {busy
                    ? "Saving…"
                    : table.status === "disputed"
                      ? "Resolve & save"
                      : isEdit
                        ? "Save edit"
                        : "Post result"}
                </button>
              </form>

              {canForfeitOrVoid && (
                <div className="border-t border-line pt-3">
                  <button
                    type="button"
                    aria-expanded={otherOpen}
                    onClick={() => setOtherOpen((v) => !v)}
                    className="cursor-pointer text-[12.5px] font-bold text-muted hover:text-ink"
                  >
                    {otherOpen ? "Hide other outcomes" : "Something else (forfeit or void)"}
                  </button>

                  {otherOpen && (
                    <div className="mt-3 space-y-2.5 rounded-[12px] border border-line bg-rail p-3.5">
                      <input
                        type="text"
                        value={otherReason}
                        onChange={(e) => setOtherReason(e.target.value)}
                        placeholder="Reason (required for void)..."
                        className="min-h-[40px] w-full rounded-[8px] border border-line-strong bg-app px-3 text-[12.5px] text-ink focus:border-gold focus:outline-none"
                      />
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void submit({
                              action: "forfeit",
                              winnerSeat: 0,
                              reason: otherReason || "No-show forfeit",
                            })
                          }
                          className="min-h-[40px] cursor-pointer rounded-[8px] border border-line bg-surface px-2 text-[12px] font-bold text-ink hover:bg-surface-3"
                        >
                          @{s1?.handle ?? "P1"} wins by forfeit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void submit({
                              action: "forfeit",
                              winnerSeat: 1,
                              reason: otherReason || "No-show forfeit",
                            })
                          }
                          className="min-h-[40px] cursor-pointer rounded-[8px] border border-line bg-surface px-2 text-[12px] font-bold text-ink hover:bg-surface-3"
                        >
                          @{s2?.handle ?? "P2"} wins by forfeit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void submit({
                              action: "void",
                              reason: otherReason,
                            })
                          }
                          className="min-h-[40px] cursor-pointer rounded-[8px] border border-crimson/40 bg-crimson/10 px-2 text-[12px] font-bold text-crimson-ink hover:bg-crimson/20"
                        >
                          Void game
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
