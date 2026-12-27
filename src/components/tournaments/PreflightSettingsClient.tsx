"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  DIVISION_DEFAULT_NAME,
  PAIRING_METHODS,
  WALKOVER_DEFAULT_SEC,
  AUTO_NO_SHOW_DEFAULT_SEC,
  AUTO_EJECT_DEFAULT_WALKOVERS,
  type DivisionConfig,
  type DivisionRoundControls,
  type PairingIntent,
  type PairingMethod,
  type TournamentFieldLocks,
  type VisibilityMode,
  type WhereMode,
} from "@/lib/tournaments";
import type { ChallengeRule } from "@/lib/gameFormat";
import type { DictionaryName } from "@/server/ackeePool";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { AppShell } from "../AppShell";
import { ErrorBanner, PageHeader, Panel } from "../lobby/LobbyBits";

function toLocalInputValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function PreflightSettingsClient({ slug }: { slug: string }) {
  const router = useRouter();
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [locks, setLocks] = useState<TournamentFieldLocks | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [startsAtLocal, setStartsAtLocal] = useState("");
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
  const [incrementSec, setIncrementSec] = useState(0);
  const [walkoverAfterSec, setWalkoverAfterSec] = useState(WALKOVER_DEFAULT_SEC);
  const [autoNoShowAfterSec, setAutoNoShowAfterSec] = useState(AUTO_NO_SHOW_DEFAULT_SEC);
  const [autoEjectAfterWalkovers, setAutoEjectAfterWalkovers] = useState(AUTO_EJECT_DEFAULT_WALKOVERS);
  const [slowModeSec, setSlowModeSec] = useState(0);
  const [prizesBase, setPrizesBase] = useState(0);
  const [prizesPerPlayer, setPrizesPerPlayer] = useState(0);
  const [prizesRoundTo, setPrizesRoundTo] = useState(500);
  const [prizesPercents, setPrizesPercents] = useState<number[]>([28, 20, 14, 12, 10, 8, 8]);
  const [autoPair, setAutoPair] = useState(false);
  const [pairingLag, setPairingLag] = useState<0 | 1>(0);
  const [divDraft, setDivDraft] = useState<DivisionConfig[]>([]);
  const [roundControlsDraft, setRoundControlsDraft] = useState<DivisionRoundControls[]>([]);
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
      setStartsAtLocal(toLocalInputValue(t.startsAt));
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
      setIncrementSec(t.rules.incrementSec ?? 0);
      setWalkoverAfterSec(t.walkoverAfterSec ?? WALKOVER_DEFAULT_SEC);
      setAutoNoShowAfterSec(t.autoNoShowAfterSec ?? AUTO_NO_SHOW_DEFAULT_SEC);
      setAutoEjectAfterWalkovers(t.autoEjectAfterWalkovers ?? AUTO_EJECT_DEFAULT_WALKOVERS);
      setSlowModeSec(t.slowModeSec ?? 0);
      if (t.prizes) {
        setPrizesBase(t.prizes.baseAmountNgn);
        setPrizesPerPlayer(t.prizes.perPlayerAmountNgn);
        setPrizesRoundTo(t.prizes.roundToNgn);
        setPrizesPercents(t.prizes.places.map((p) => p.percent));
      }
      setAutoPair(Boolean(t.autoPair));
      setPairingLag(t.pairingLag === 1 ? 1 : 0);
      setDivDraft(t.divisions.map((d) => ({ ...d })));
      setRoundControlsDraft(
        t.divisions.map((d) => ({
          divisionId: d.id,
          ranges: (t.roundControls ?? []).find((c) => c.divisionId === d.id)?.ranges.map((r) => ({ ...r })) ?? [],
        })),
      );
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
              <div className="flex items-center justify-between">
                <label className="text-[13px] font-bold text-ink">Starts at</label>
                {locks?.startsAt.locked && (
                  <span className="text-[11.5px] font-semibold text-muted">{locks.startsAt.reason}</span>
                )}
              </div>
              <input
                type="datetime-local"
                aria-label="Start date and time"
                disabled={locks?.startsAt.locked}
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-line-strong bg-rail px-3.5 text-[14px] font-semibold text-ink disabled:opacity-60"
              />
            </div>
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
                  max={15}
                  disabled={locks?.format.locked || t.kind === "arena"}
                  value={totalRounds}
                  onChange={(e) => setTotalRounds(Number(e.target.value))}
                  className="min-h-[42px] w-24 rounded-[10px] border border-line-strong bg-rail px-3 text-[13.5px] font-bold tabular-nums text-ink disabled:opacity-60"
                />
                <span className="text-[12.5px] text-muted">Cap</span>
                <input
                  type="number"
                  min={4}
                  max={256}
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
              <input
                aria-label="Minutes per side"
                type="number"
                min={1}
                max={60}
                disabled={locks?.rules.locked}
                value={minutesPerSide}
                onChange={(e) => setMinutesPerSide(Number(e.target.value))}
                className="min-h-[42px] rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
              />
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
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[12px] font-semibold text-muted">Increment per move</label>
                <select
                  disabled={locks?.rules.locked}
                  value={incrementSec}
                  onChange={(e) => setIncrementSec(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-60"
                >
                  <option value={0}>None</option>
                  <option value={5}>+5 seconds</option>
                  <option value={10}>+10 seconds</option>
                  <option value={15}>+15 seconds</option>
                  <option value={30}>+30 seconds</option>
                </select>
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">Walkover after</label>
                <select
                  value={walkoverAfterSec}
                  onChange={(e) => setWalkoverAfterSec(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                >
                  <option value={0}>Never (director decides)</option>
                  <option value={120}>2 minutes alone</option>
                  <option value={300}>5 minutes alone</option>
                  <option value={600}>10 minutes alone</option>
                  <option value={900}>15 minutes alone</option>
                </select>
                <p className="mt-1 text-[11.5px] text-muted">
                  A seated player whose opponent never arrives wins the table automatically.
                </p>
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">No-show unchecked entrants</label>
                <select
                  value={autoNoShowAfterSec}
                  onChange={(e) => setAutoNoShowAfterSec(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                >
                  <option value={0}>Never (director decides)</option>
                  <option value={300}>5 min after start</option>
                  <option value={900}>15 min after start</option>
                  <option value={1800}>30 min after start</option>
                  <option value={3600}>1 hour after start</option>
                </select>
                <p className="mt-1 text-[11.5px] text-muted">
                  Entrants who never check in are marked no-show once this passes (publishing Round 1 also
                  closes the door on them). Anyone marked by mistake can be restored from the door list.
                </p>
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">Eject after repeated walkovers</label>
                <select
                  value={autoEjectAfterWalkovers}
                  onChange={(e) => setAutoEjectAfterWalkovers(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                >
                  <option value={0}>Never</option>
                  <option value={1}>1 walkover (did not arrive)</option>
                  <option value={2}>2 walkovers</option>
                  <option value={3}>3 walkovers</option>
                </select>
                <p className="mt-1 text-[11.5px] text-muted">
                  A player who fails to arrive this many times is marked no-show and stops being paired.
                </p>
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">Room chat slow mode</label>
                <select
                  value={slowModeSec}
                  onChange={(e) => setSlowModeSec(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                >
                  <option value={0}>Off</option>
                  <option value={5}>5 seconds between messages</option>
                  <option value={15}>15 seconds between messages</option>
                  <option value={30}>30 seconds between messages</option>
                  <option value={60}>1 minute between messages</option>
                </select>
                <p className="mt-1 text-[11.5px] text-muted">
                  Calms a heated room chat without closing it. Polls and director posts are exempt.
                </p>
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">Auto-pair rounds</label>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={autoPair}
                    onClick={() => setAutoPair((v) => !v)}
                    className={`min-h-[42px] cursor-pointer rounded-[10px] border px-4 text-[12.5px] font-bold ${
                      autoPair
                        ? "border-emerald/40 bg-emerald/15 text-emerald-ink"
                        : "border-line bg-rail text-muted"
                    }`}
                  >
                    {autoPair ? "On" : "Off"}
                  </button>
                  <select
                    aria-label="Pairing lag"
                    disabled={!autoPair}
                    value={pairingLag}
                    onChange={(e) => setPairingLag(e.target.value === "1" ? 1 : 0)}
                    className="min-h-[42px] flex-1 rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink disabled:opacity-50"
                  >
                    <option value={0}>Pair from last round</option>
                    <option value={1}>Pair a round early (lag)</option>
                  </select>
                </div>
              </div>
            </div>
          </section>

          <section id="prizes" className="space-y-3 border-t border-line pt-4">
            <div>
              <div className="text-[13px] font-bold text-ink">Prize pool</div>
              <div className="text-[12px] text-muted">
                Optional pool shown in the room with a live breakdown by field size. Locked once
                the event finishes.
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[12px] font-semibold text-muted">Base amount (₦)</label>
                <input
                  type="number"
                  min={0}
                  value={prizesBase}
                  onChange={(e) => setPrizesBase(Number(e.target.value) || 0)}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">Per player (₦)</label>
                <input
                  type="number"
                  min={0}
                  value={prizesPerPlayer}
                  onChange={(e) => setPrizesPerPlayer(Number(e.target.value) || 0)}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-semibold text-muted">Round prizes to</label>
                <select
                  value={prizesRoundTo}
                  onChange={(e) => setPrizesRoundTo(Number(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[13px] font-semibold text-ink"
                >
                  <option value={0}>Exact amounts</option>
                  <option value={100}>₦100</option>
                  <option value={500}>₦500</option>
                  <option value={1000}>₦1,000</option>
                </select>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-muted">Payout by place (%)</span>
                <span
                  className={`text-[12px] font-bold tabular-nums ${
                    prizesPercents.reduce((s, p) => s + p, 0) === 100
                      ? "text-emerald-ink"
                      : "text-crimson-ink"
                  }`}
                >
                  Total {prizesPercents.reduce((s, p) => s + p, 0)}%
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {prizesPercents.map((pct, i) => (
                  <label
                    key={i}
                    className="flex items-center gap-1.5 rounded-[10px] border border-line bg-rail px-2.5 py-1.5 text-[12.5px] font-semibold text-ink"
                  >
                    {i + 1}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={pct}
                      aria-label={`Place ${i + 1} percent`}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 0;
                        setPrizesPercents((cur) => cur.map((p, j) => (j === i ? v : p)));
                      }}
                      className="w-[52px] bg-transparent text-right font-bold tabular-nums outline-none"
                    />
                    <span className="text-muted">%</span>
                    {prizesPercents.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove place ${i + 1}`}
                        onClick={() =>
                          setPrizesPercents((cur) => cur.filter((_, j) => j !== i))
                        }
                        className="cursor-pointer font-bold text-crimson-ink"
                      >
                        ✕
                      </button>
                    )}
                  </label>
                ))}
                <button
                  type="button"
                  disabled={prizesPercents.length >= 20}
                  onClick={() => setPrizesPercents((cur) => [...cur, 0])}
                  className="min-h-[36px] cursor-pointer rounded-[10px] border border-dashed border-line-strong px-3 text-[12.5px] font-bold text-muted transition hover:text-ink disabled:opacity-50"
                >
                  + Add place
                </button>
              </div>
              <p className="mt-2 text-[11.5px] text-muted">
                Tied places split their combined money equally. Leave base and per-player at ₦0 for
                no prize pool.
              </p>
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
                    {(() => {
                      const draft = divDraft.find((d) => d.id === div.id) ?? div;
                      const divLocked = room.tables.length > 0 || locks?.rules.locked;
                      const patchDiv = (patch: Partial<DivisionConfig>) =>
                        setDivDraft((prev) =>
                          prev.map((d) => (d.id === div.id ? { ...d, ...patch } : d)),
                        );
                      const selCls =
                        "min-h-[34px] w-full rounded-[8px] border border-line bg-surface px-2 text-[12px] font-semibold text-ink disabled:opacity-50";
                      return (
                        <div className="mt-2 border-t border-line pt-2">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                            <label className="text-[11px] font-semibold text-muted">
                              Lexicon
                              <select
                                aria-label={`${div.name} lexicon`}
                                disabled={divLocked}
                                value={draft.dictionary ?? ""}
                                onChange={(e) =>
                                  patchDiv({ dictionary: (e.target.value || undefined) as DivisionConfig["dictionary"] })
                                }
                                className={selCls}
                              >
                                <option value="">Event default</option>
                                <option value="CSW24">CSW24</option>
                                <option value="NWL23">NWL23</option>
                              </select>
                            </label>
                            <label className="text-[11px] font-semibold text-muted">
                              Clock
                              <select
                                aria-label={`${div.name} minutes per side`}
                                disabled={divLocked}
                                value={draft.minutesPerSide ?? ""}
                                onChange={(e) =>
                                  patchDiv({
                                    minutesPerSide: e.target.value ? Number(e.target.value) : undefined,
                                  })
                                }
                                className={selCls}
                              >
                                <option value="">Event default</option>
                                <option value={5}>5 min</option>
                                <option value={10}>10 min</option>
                                <option value={15}>15 min</option>
                                <option value={25}>25 min</option>
                              </select>
                            </label>
                            <label className="text-[11px] font-semibold text-muted">
                              Rated
                              <select
                                aria-label={`${div.name} rated`}
                                disabled={divLocked}
                                value={draft.rated === undefined ? "" : String(draft.rated)}
                                onChange={(e) =>
                                  patchDiv({
                                    rated: e.target.value === "" ? undefined : e.target.value === "true",
                                  })
                                }
                                className={selCls}
                              >
                                <option value="">Event default</option>
                                <option value="true">Rated</option>
                                <option value="false">Casual</option>
                              </select>
                            </label>
                            <label className="text-[11px] font-semibold text-muted">
                              Spread cap
                              <input
                                aria-label={`${div.name} spread cap`}
                                disabled={divLocked}
                                type="number"
                                min={0}
                                placeholder="None"
                                value={draft.spreadCap ?? ""}
                                onChange={(e) =>
                                  patchDiv({
                                    spreadCap: e.target.value ? Number(e.target.value) : undefined,
                                  })
                                }
                                className={selCls}
                              />
                            </label>
                            <label className="text-[11px] font-semibold text-muted">
                              Late joiners get
                              <select
                                aria-label={`${div.name} suspended result`}
                                disabled={divLocked}
                                value={draft.suspendedResult ?? "void"}
                                onChange={(e) =>
                                  patchDiv({
                                    suspendedResult: e.target.value as DivisionConfig["suspendedResult"],
                                  })
                                }
                                className={selCls}
                              >
                                <option value="void">Nothing (void)</option>
                                <option value="bye">A bye</option>
                                <option value="forfeit">A forfeit loss</option>
                              </select>
                            </label>
                          </div>
                          {room.tables.length > 0 && (
                            <p className="mt-1.5 text-[11px] text-muted">
                              Division rules lock once games have been paired.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                    {divPlayers.length > 0 && (
                      <div className="mt-2 space-y-1.5 border-t border-line pt-2">
                        {divPlayers.map((p) => (
                          <div
                            key={p.userId}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-ink-2">
                              @{p.handle} ({p.rating})
                            </span>
                            <span className="flex items-center gap-2">
                              <input
                                aria-label={`Team for ${p.handle}`}
                                defaultValue={p.team ?? ""}
                                key={`${p.userId}-${p.team ?? ""}`}
                                placeholder="Team (optional)"
                                disabled={busy}
                                onBlur={(e) => {
                                  const team = e.target.value.trim();
                                  if (team !== (p.team ?? "")) {
                                    void postDirector({
                                      action: "set_entry_team",
                                      targetUserId: p.userId,
                                      team,
                                    });
                                  }
                                }}
                                className="min-h-[34px] w-[130px] rounded-[8px] border border-line bg-surface px-2 text-[12px] font-semibold text-ink disabled:opacity-50"
                              />
                              {t.divisions.length > 1 && (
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
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section id="round-controls" className="space-y-3 border-t border-line pt-4">
            <div>
              <h2 className="text-[15px] font-bold text-ink">Pairing schedule by round</h2>
              <p className="mt-0.5 text-[12px] text-muted">
                Pre-set which pairing method each division uses for a run of rounds. The run-sheet
                chooser can still override a single round.
              </p>
            </div>
            {roundControlsDraft.map((entry) => {
              const divName = t.divisions.find((d) => d.id === entry.divisionId)?.name ?? entry.divisionId;
              const patchRanges = (ranges: DivisionRoundControls["ranges"]) =>
                setRoundControlsDraft((prev) =>
                  prev.map((c) => (c.divisionId === entry.divisionId ? { ...c, ranges } : c)),
                );
              const selCls =
                "min-h-[36px] rounded-[8px] border border-line bg-surface px-2 text-[12px] font-semibold text-ink";
              const numCls =
                "min-h-[36px] w-[64px] rounded-[8px] border border-line bg-surface px-2 text-[12px] font-semibold tabular-nums text-ink";
              return (
                <div key={entry.divisionId} className="rounded-[10px] border border-line bg-rail p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-bold text-ink">{divName}</span>
                    {t.divisions.length > 1 && entry.divisionId !== t.divisions[0].id && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setRoundControlsDraft((prev) => {
                            const first = prev.find((c) => c.divisionId === t.divisions[0].id);
                            return prev.map((c) =>
                              c.divisionId === entry.divisionId
                                ? { ...c, ranges: (first?.ranges ?? []).map((r) => ({ ...r })) }
                                : c,
                            );
                          })
                        }
                        className="cursor-pointer text-[11.5px] font-bold text-gold-ink hover:underline"
                      >
                        Copy from {t.divisions[0].name}
                      </button>
                    )}
                  </div>
                  <div className="mt-2 space-y-2">
                    {entry.ranges.map((range, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2">
                        <input
                          aria-label={`${divName} range ${idx + 1} from round`}
                          type="number"
                          min={1}
                          value={range.fromRound}
                          onChange={(e) =>
                            patchRanges(
                              entry.ranges.map((r, i) =>
                                i === idx ? { ...r, fromRound: Number(e.target.value) } : r,
                              ),
                            )
                          }
                          className={numCls}
                        />
                        <span className="text-[12px] text-muted">to</span>
                        <input
                          aria-label={`${divName} range ${idx + 1} to round`}
                          type="number"
                          min={1}
                          value={range.toRound}
                          onChange={(e) =>
                            patchRanges(
                              entry.ranges.map((r, i) =>
                                i === idx ? { ...r, toRound: Number(e.target.value) } : r,
                              ),
                            )
                          }
                          className={numCls}
                        />
                        <select
                          aria-label={`${divName} range ${idx + 1} method`}
                          value={range.method}
                          onChange={(e) =>
                            patchRanges(
                              entry.ranges.map((r, i) =>
                                i === idx ? { ...r, method: e.target.value as PairingMethod } : r,
                              ),
                            )
                          }
                          className={selCls}
                        >
                          {PAIRING_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m.replace(/_/g, " ")}
                            </option>
                          ))}
                        </select>
                        {range.method === "factor" && (
                          <input
                            aria-label={`${divName} range ${idx + 1} factor`}
                            type="number"
                            min={1}
                            max={8}
                            value={range.factor ?? 2}
                            onChange={(e) =>
                              patchRanges(
                                entry.ranges.map((r, i) =>
                                  i === idx ? { ...r, factor: Number(e.target.value) } : r,
                                ),
                              )
                            }
                            className={numCls}
                          />
                        )}
                        {range.method === "initial_fontes" && (
                          <input
                            aria-label={`${divName} range ${idx + 1} group size`}
                            type="number"
                            min={3}
                            max={16}
                            value={range.fontesSize ?? 6}
                            onChange={(e) =>
                              patchRanges(
                                entry.ranges.map((r, i) =>
                                  i === idx ? { ...r, fontesSize: Number(e.target.value) } : r,
                                ),
                              )
                            }
                            className={numCls}
                          />
                        )}
                        <button
                          type="button"
                          aria-label={`Remove range ${idx + 1}`}
                          disabled={busy}
                          onClick={() => patchRanges(entry.ranges.filter((_, i) => i !== idx))}
                          className="cursor-pointer text-[12px] font-bold text-crimson-ink hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        patchRanges([
                          ...entry.ranges,
                          { fromRound: t.currentRound + 1, toRound: t.totalRounds, method: "swiss" },
                        ])
                      }
                      className="min-h-[36px] cursor-pointer rounded-[8px] border border-line bg-surface px-3 text-[12px] font-bold text-ink hover:bg-surface-2"
                    >
                      Add round range
                    </button>
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void postDirector({
                  action: "update_settings",
                  settings: {
                    roundControls: roundControlsDraft
                      .map((c) => ({
                        divisionId: c.divisionId,
                        ranges: c.ranges.filter(
                          (r) => r.fromRound >= 1 && r.toRound >= r.fromRound,
                        ),
                      }))
                      .filter((c) => c.ranges.length > 0),
                  },
                })
              }
              className="min-h-[40px] cursor-pointer rounded-[8px] border border-gold-ink/40 px-4 text-[12.5px] font-extrabold text-gold-ink hover:bg-gold/10 disabled:opacity-50"
            >
              Save pairing schedule
            </button>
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
                    startsAt: new Date(startsAtLocal).getTime(),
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
                    incrementSec,
                    walkoverAfterSec,
                    autoNoShowAfterSec,
                    autoEjectAfterWalkovers,
                    slowModeSec,
                    ...(prizesBase > 0 || prizesPerPlayer > 0
                      ? {
                          prizes: {
                            baseAmountNgn: prizesBase,
                            perPlayerAmountNgn: prizesPerPlayer,
                            roundToNgn: prizesRoundTo,
                            places: prizesPercents.map((percent, i) => ({
                              place: i + 1,
                              percent,
                            })),
                          },
                        }
                      : {}),
                    autoPair,
                    pairingLag,
                    divisions: divDraft,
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
