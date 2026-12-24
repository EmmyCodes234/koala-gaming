"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { QrEntryContext } from "@/server/tournamentStore";
import { AppShell } from "../AppShell";
import { ErrorBanner, Panel } from "../lobby/LobbyBits";

export function QrEntryClient({ slug, token }: { slug: string; token: string }) {
  const [ctx, setCtx] = useState<QrEntryContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [p1Score, setP1Score] = useState("");
  const [p2Score, setP2Score] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/tournaments/${slug}/qr?t=${encodeURIComponent(token)}`,
        { cache: "no-store" },
      );
      const data = (await res.json()) as QrEntryContext & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "This scorecard link is not valid.");
        return;
      }
      setCtx(data);
    } catch {
      setError("Could not reach Koala. Check your connection and reload.");
    } finally {
      setLoading(false);
    }
  }, [slug, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (!ctx?.tableId) return;
    const n1 = Number(p1Score);
    const n2 = Number(p2Score);
    if (
      p1Score.trim() === "" || p2Score.trim() === "" ||
      !Number.isFinite(n1) || !Number.isFinite(n2) || n1 < 0 || n2 < 0
    ) {
      setError("Enter both scores as whole numbers.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/tournaments/${slug}/qr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, tableId: ctx.tableId, p1Score: n1, p2Score: n2 }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not record the result.");
        await load();
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Your scores were not recorded — try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[560px] px-5 pt-10">
          <Panel className="p-6 text-[13.5px] text-muted">Opening your scorecard…</Panel>
        </div>
      </AppShell>
    );
  }

  const myScoreFirst = ctx?.mySeatIndex === 0;
  const myScore = myScoreFirst ? p1Score : p2Score;
  const oppScore = myScoreFirst ? p2Score : p1Score;

  return (
    <AppShell active="tournaments">
      <div className="mx-auto w-full max-w-[560px] px-4 pt-8 pb-14">
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
        {!ctx ? (
          <Panel className="p-6">
            <h1 className="text-[17px] font-bold text-ink">Scorecard not recognised</h1>
            <p className="mt-1 text-[13px] text-muted">
              This link doesn&apos;t match a player in this event. Ask a director for a fresh
              scorecard.
            </p>
          </Panel>
        ) : done || ctx.alreadyRecorded ? (
          <Panel className="p-6 text-center">
            <div className="text-[15px] font-bold text-ink">Result recorded</div>
            <p className="mt-1 text-[13px] tabular-nums text-muted">
              {ctx.recordedScore
                ? `Table ${ctx.tableNumber} · ${ctx.recordedScore.p1Score}–${ctx.recordedScore.p2Score}`
                : "Thank you — the director has your score."}
            </p>
            <p className="mt-3 text-[12.5px] text-muted">
              Wrong score? Find a director — only crew can change a recorded result.
            </p>
            <Link
              href={`/tournaments/${slug}`}
              className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
            >
              Back to the room
            </Link>
          </Panel>
        ) : !ctx.tableId ? (
          <Panel className="p-6 text-center">
            <div className="text-[15px] font-bold text-ink">Hi @{ctx.myHandle}</div>
            <p className="mt-1 text-[13px] text-muted">{ctx.message}</p>
            <Link
              href={`/tournaments/${slug}`}
              className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
            >
              Back to the room
            </Link>
          </Panel>
        ) : ctx.gameInProgress ? (
          <Panel className="p-6 text-center">
            <div className="text-[15px] font-bold text-ink">This game is still being played</div>
            <p className="mt-1 text-[13px] text-muted">
              Table {ctx.tableNumber} is live online — its result records itself.
            </p>
          </Panel>
        ) : (
          <Panel className="p-6">
            <div className="text-[11.5px] font-bold tracking-[0.12em] text-muted uppercase">
              {ctx.tournamentName}
            </div>
            <h1 className="mt-1 text-[19px] font-bold text-ink">
              Round {ctx.roundNumber} · Table {ctx.tableNumber}
            </h1>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {ctx.divisionName} · You ({ctx.mySeatIndex === 0 ? "Player 1" : "Player 2"}) vs @
              {ctx.opponentHandle ?? "opponent"}
              {ctx.mySeatIndex === 0 ? " · you went first" : " · your opponent went first"}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-2 text-[12px] font-semibold text-ink-2">
                  <span className="truncate">Your score</span>
                </label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  aria-label="Your score"
                  value={myScore}
                  onChange={(e) => {
                    if (myScoreFirst) setP1Score(e.target.value);
                    else setP2Score(e.target.value);
                  }}
                  className="mt-1.5 min-h-[52px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[17px] font-bold tabular-nums text-ink focus:border-gold focus:outline-none"
                />
              </div>
              <div>
                <label className="flex items-center gap-2 text-[12px] font-semibold text-ink-2">
                  <span className="truncate">@{ctx.opponentHandle ?? "Opponent"}</span>
                </label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  aria-label="Opponent score"
                  value={oppScore}
                  onChange={(e) => {
                    if (myScoreFirst) setP2Score(e.target.value);
                    else setP1Score(e.target.value);
                  }}
                  className="mt-1.5 min-h-[52px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[17px] font-bold tabular-nums text-ink focus:border-gold focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void submit()}
              className="koala-btn-amber mt-5 min-h-[48px] w-full cursor-pointer rounded-[10px] text-[14px] font-extrabold disabled:opacity-50"
            >
              {busy ? "Recording…" : "Record result"}
            </button>
            <p className="mt-2 text-center text-[11.5px] text-muted">
              Double-check both scores — once recorded, only a director can change them.
            </p>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
