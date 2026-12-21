"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  DIVISION_DEFAULT_NAME,
  type PairingIntent,
  type TournamentFieldLocks,
  type VisibilityMode,
  type WhereMode,
} from "@/lib/tournaments";
import type { ChallengeRule } from "@/lib/gameFormat";
import type { DictionaryName } from "@/server/ackeePool";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { AppShell } from "../AppShell";
import { ErrorBanner, PageHeader, Panel } from "../lobby/LobbyBits";

export function PreflightSettingsClient({ slug }: { slug: string }) {
  const router = useRouter();
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [locks, setLocks] = useState<TournamentFieldLocks | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [where, setWhere] = useState<WhereMode>("online");
  const [visibility, setVisibility] = useState<VisibilityMode>("public");
  const [intent, setIntent] = useState<PairingIntent>("similar_records");
  const [totalRounds, setTotalRounds] = useState(4);
  const [capacity, setCapacity] = useState(16);
  const [rated, setRated] = useState(true);
  const [dictionary, setDictionary] = useState<DictionaryName>("CSW24");
  const [minutesPerSide, setMinutesPerSide] = useState(10);
  const [overtimeMinutes, setOvertimeMinutes] = useState(5);
  const [challengeRule, setChallengeRule] = useState<ChallengeRule>("double");
  const [confirmName, setConfirmName] = useState("");
  const [cancelReason, setCancelReason] = useState("");

  const load = useCallback(async () => {
    try {
      const [roomRes, dirRes] = await Promise.all([
        fetch(`/api/tournaments/${slug}`, { cache: "no-store" }),
        fetch(`/api/tournaments/${slug}/director`, { cache: "no-store" }),
      ]);
      if (!roomRes.ok) return;
      const roomData = (await roomRes.json()) as TournamentRoomSnapshot;
      setRoom(roomData);
      const t = roomData.tournament;
      setName(t.name);
      setDescription(t.description ?? "");
      setWhere(t.where);
      setVisibility(t.visibility);
      setIntent(t.intent);
      setTotalRounds(t.totalRounds);
      setCapacity(t.capacity);
      setRated(t.rated);
      setDictionary(t.rules.dictionary);
      setMinutesPerSide(t.rules.minutesPerSide);
      setOvertimeMinutes(Math.round((t.rules.overtimeMaxSec ?? 300) / 60));
      setChallengeRule(t.rules.challengeRule);
      if (dirRes.ok) {
        const dirData = (await dirRes.json()) as { locks?: TournamentFieldLocks };
        if (dirData.locks) setLocks(dirData.locks);
      }
    } catch {
      // Ignore transient error.
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const postDirector = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch(`/api/tournaments/${slug}/director`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string; deleted?: boolean };
      if (!res.ok) {
        setError(data.error ?? "Could not save settings.");
        return;
      }
      if (data.deleted) {
        router.push("/tournaments");
        return;
      }
      setSavedMsg("Settings saved.");
      await load();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !room) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[780px] px-5 pt-8 sm:px-8">
          <Panel className="p-6 text-[13.5px] text-muted">Loading settings…</Panel>
        </div>
      </AppShell>
    );
  }

  if (!room || (room.myRole !== "host" && room.myRole !== "director")) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[780px] px-5 pt-8 sm:px-8">
          <Panel className="p-6">
            <h1 className="text-[18px] font-bold text-ink">Preflight settings</h1>
            <p className="mt-1 text-[13px] text-muted">
              Only the host or a director can change event settings.
            </p>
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

  const t = room.tournament;

  return (
    <AppShell active="tournaments">
      <div className="mx-auto w-full max-w-[780px] px-5 pt-6 pb-14 sm:px-8 sm:pt-8">
        <div className="mb-3 text-[12.5px] text-muted">
          <Link href={`/tournaments/${slug}?mode=director`} className="font-semibold hover:text-ink">
            &larr; Back to run sheet
          </Link>
        </div>

        <PageHeader
          title="Event settings"
          description="Change the schedule, rules and divisions. Rows lock once the event starts."
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />
        {savedMsg && (
          <div className="mb-4 rounded-[10px] border border-emerald/40 bg-emerald/10 px-4 py-2.5 text-[13px] font-semibold text-emerald-ink">
            {savedMsg}
          </div>
        )}

        <Panel className="space-y-5 p-5 sm:p-6">
          <section id="when" className="space-y-3">
            <h2 className="text-[15px] font-bold text-ink">Event details</h2>
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-bold text-ink">Name</label>
              {locks?.name.locked && (
                <span className="text-[11.5px] font-semibold text-muted">{locks.name.reason}</span>
              )}
            </div>
            <input
              type="text"
              disabled={locks?.name.locked}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[44px] w-full rounded-[10px] border border-line-strong bg-rail px-3.5 text-[14px] font-semibold text-ink disabled:opacity-60"
            />
            <div>
              <label className="text-[13px] font-bold text-ink">What to know</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Arrive by 7:00 pm, lexicon notes, house details..."
                className="mt-1.5 w-full rounded-[10px] border border-line-strong bg-rail p-3 text-[13px] text-ink"
              />
            </div>
          </section>

          <section id="where" className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <h2 className="text-[15px] font-bold text-ink sm:col-span-2">Where and who can see it</h2>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-ink">Where</span>
                {locks?.where.locked && (
                  <span className="text-[11px] text-muted">{locks.where.reason}</span>
                )}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                {(
                  [
                    { id: "online", label: "Online" },
                    { id: "in_person", label: "In person" },
                    { id: "hybrid", label: "Hybrid" },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    disabled={locks?.where.locked}
                    onClick={() => setWhere(w.id)}
                    className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12px] font-bold disabled:opacity-50 ${
                      where === w.id
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div id="visibility">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-ink">Visibility</span>
                {locks?.visibility.locked && (
                  <span className="text-[11px] text-muted">{locks.visibility.reason}</span>
                )}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                {(
                  [
                    { id: "public", label: "Anyone" },
                    { id: "link_only", label: "Link only" },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={locks?.visibility.locked}
                    onClick={() => setVisibility(v.id)}
                    className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12px] font-bold disabled:opacity-50 ${
                      visibility === v.id
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section id="format" className="border-t border-line pt-4">
            <h2 className="text-[15px] font-bold text-ink">Format and rounds</h2>
            {locks?.format.locked && (
              <p className="mt-1 text-[11.5px] text-muted">{locks.format.reason}</p>
            )}
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                disabled={locks?.format.locked}
                value={intent}
                onChange={(e) => setIntent(e.target.value as PairingIntent)}
                className="min-h-[42px] rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
              >
                <option value="similar_records">Similar records meet</option>
                <option value="everyone_plays_everyone">Everyone plays everyone</option>
                <option value="top_seeds_late">Top seeds meet late</option>
                <option value="arena">Open floor (Arena)</option>
              </select>
              <div className="flex items-center gap-2">
                <span className="text-[12.5px] text-muted">Rounds</span>
                <input
                  type="number"
                  min={2}
                  max={9}
                  disabled={locks?.format.locked || t.kind === "arena"}
                  value={totalRounds}
                  onChange={(e) => setTotalRounds(Number(e.target.value))}
                  className="min-h-[42px] w-24 rounded-[10px] border border-line-strong bg-rail px-3 text-[13.5px] font-bold tabular-nums text-ink disabled:opacity-60"
                />
                <span className="text-[12.5px] text-muted">Cap</span>
                <input
                  type="number"
                  min={4}
                  max={128}
                  disabled={locks?.capacity.locked}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="min-h-[42px] w-24 rounded-[10px] border border-line-strong bg-rail px-3 text-[13.5px] font-bold tabular-nums text-ink disabled:opacity-60"
                />
              </div>
            </div>
          </section>

          <section id="rules" className="border-t border-line pt-4">
            <h2 className="text-[15px] font-bold text-ink">Rules</h2>
            {locks?.rules.locked && (
              <p className="mt-1 text-[11.5px] text-muted">{locks.rules.reason}</p>
            )}
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-4">
              <select
                disabled={locks?.rules.locked}
                value={dictionary}
                onChange={(e) => setDictionary(e.target.value as DictionaryName)}
                className="min-h-[42px] rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
              >
                <option value="CSW24">CSW24</option>
                <option value="NWL23">NWL23</option>
              </select>
              <select
                disabled={locks?.rules.locked}
                value={minutesPerSide}
                onChange={(e) => setMinutesPerSide(Number(e.target.value))}
                className="min-h-[42px] rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
              >
                <option value={5}>5 min</option>
                <option value={8}>8 min</option>
                <option value={10}>10 min</option>
                <option value={15}>15 min</option>
                <option value={25}>25 min</option>
              </select>
              <select
                aria-label="Overtime"
                disabled={locks?.rules.locked}
                value={overtimeMinutes}
                onChange={(e) => setOvertimeMinutes(Number(e.target.value))}
                className="min-h-[42px] rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
              >
                <option value={1}>1 min overtime</option>
                <option value={3}>3 min overtime</option>
                <option value={5}>5 min overtime</option>
                <option value={10}>10 min overtime</option>
              </select>
              <select
                disabled={locks?.rules.locked}
                value={challengeRule}
                onChange={(e) => setChallengeRule(e.target.value as ChallengeRule)}
                className="min-h-[42px] rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
              >
                <option value="double">Double challenge</option>
                <option value="five">5-point challenge</option>
                <option value="void">Void challenge</option>
              </select>
            </div>
          </section>

          <section id="rated" className="flex items-center justify-between border-t border-line pt-4">
            <div>
              <div className="text-[13px] font-bold text-ink">Rated event</div>
              <div className="text-[12px] text-muted">
                {locks?.rated.locked ? locks.rated.reason : "Toggle rating before start."}
              </div>
            </div>
            <button
              type="button"
              disabled={locks?.rated.locked}
              onClick={() => setRated((v) => !v)}
              className={`min-h-[42px] cursor-pointer rounded-[10px] border px-4 text-[12.5px] font-bold disabled:opacity-60 ${
                rated
                  ? "border-emerald/40 bg-emerald/15 text-emerald-ink"
                  : "border-line bg-rail text-muted"
              }`}
            >
              {rated ? "Rated · On" : "Rated · Off"}
            </button>
          </section>

          <section id="divisions" className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[13px] font-bold text-ink">Divisions</div>
                <div className="text-[12px] text-muted">
                  Suggested flights by rating, or keep {DIVISION_DEFAULT_NAME}.
                </div>
              </div>
              {!locks?.format.locked && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void postDirector({ action: "split_divisions", splitCount: 2 })
                    }
                    className="min-h-[38px] cursor-pointer rounded-[8px] border border-line bg-rail px-3 text-[12px] font-bold text-ink hover:bg-surface-3"
                  >
                    Split into 2 divisions
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void postDirector({ action: "split_divisions", splitCount: 3 })
                    }
                    className="min-h-[38px] cursor-pointer rounded-[8px] border border-line bg-rail px-3 text-[12px] font-bold text-ink hover:bg-surface-3"
                  >
                    Split into 3 divisions
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              {t.divisions.map((div) => {
                const divPlayers = room.entries.filter(
                  (e) =>
                    e.divisionId === div.id &&
                    e.status !== "withdrawn" &&
                    e.status !== "removed",
                );
                return (
                  <div
                    key={div.id}
                    className="rounded-[10px] border border-line bg-rail p-3 text-[12.5px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-ink">{div.name}</span>
                      <span className="text-muted">{divPlayers.length} players</span>
                    </div>
                    {t.divisions.length > 1 && divPlayers.length > 0 && (
                      <div className="mt-2 space-y-1.5 border-t border-line pt-2">
                        {divPlayers.map((p) => (
                          <div
                            key={p.userId}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-ink-2">
                              @{p.handle} ({p.rating})
                            </span>
                            <select
                              aria-label={`Move ${p.handle} to division`}
                              value={p.divisionId}
                              disabled={p.gamesPlayed > 0 || busy}
                              onChange={(e) =>
                                void postDirector({
                                  action: "move_division",
                                  targetUserId: p.userId,
                                  targetDivisionId: e.target.value,
                                })
                              }
                              className="min-h-[34px] rounded-[8px] border border-line bg-surface px-2 text-[12px] font-semibold text-ink disabled:opacity-50"
                            >
                              {t.divisions.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  Move to {opt.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="border-t border-line pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void postDirector({
                  action: "update_settings",
                  settings: {
                    name,
                    description,
                    where,
                    visibility,
                    intent,
                    totalRounds,
                    capacity,
                    rated,
                    dictionary,
                    minutesPerSide,
                    overtimeMaxSec: overtimeMinutes * 60,
                    challengeRule,
                  },
                })
              }
              className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13.5px] font-extrabold disabled:opacity-50"
            >
              Save settings
            </button>
          </div>
        </Panel>

        {/* Danger Zone (Flow B12 / G8 / Audit #38) */}
        {room.myRole === "host" && (
          <div id="danger" className="mt-6">
          <Panel className="space-y-4 border-crimson/25 p-5 sm:p-6">
            <h2 className="text-[15px] font-bold text-ink">Danger zone</h2>
            <div>
              <label className="block text-[12px] font-semibold text-muted">
                Type <strong>{t.name}</strong> to confirm returning to draft or deleting a draft
              </label>
              <input
                type="text"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={t.name}
                className="mt-1.5 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] text-ink"
              />
            </div>

            <div className="flex flex-wrap gap-2.5">
              {t.status !== "draft" && t.currentRound === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postDirector({
                      action: "return_to_draft",
                      confirmName,
                    })
                  }
                  className="min-h-[42px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-[12.5px] font-bold text-ink hover:bg-surface-3"
                >
                  Return to draft
                </button>
              )}

              {t.status === "draft" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postDirector({
                      action: "delete_draft",
                      confirmName,
                    })
                  }
                  className="min-h-[42px] cursor-pointer rounded-[10px] border border-crimson/40 bg-crimson/10 px-4 text-[12.5px] font-bold text-crimson-ink hover:bg-crimson/20"
                >
                  Delete draft
                </button>
              )}
            </div>

            {t.status !== "live" && t.status !== "final" && t.status !== "archived" && t.status !== "cancelled" && (
              <div className="border-t border-line pt-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Cancellation reason..."
                    className="min-h-[42px] flex-1 rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] text-ink"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void postDirector({
                        action: "cancel",
                        reason: cancelReason || "Cancelled by host",
                      })
                    }
                    className="min-h-[42px] cursor-pointer rounded-[10px] border border-crimson/40 bg-crimson/10 px-4 text-[12.5px] font-bold text-crimson-ink hover:bg-crimson/20"
                  >
                    Cancel event
                  </button>
                </div>
              </div>
            )}
          </Panel>
          </div>
        )}
      </div>
    </AppShell>
  );
}
