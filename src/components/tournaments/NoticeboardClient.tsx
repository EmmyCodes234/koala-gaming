"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DIVISION_DEFAULT_NAME,
  formatEventStateWord,
  formatTournamentSummaryLine,
  intentLabel,
  prizePoolForPlayers,
  type HostHouseRules,
  type PairingIntent,
  type TournamentRecord,
  type VisibilityMode,
  type WhereMode,
} from "@/lib/tournaments";
import type { ChallengeRule } from "@/lib/gameFormat";
import { playTactileCue } from "@/lib/soundEffects";
import type { DictionaryName } from "@/server/ackeePool";
import type { NoticeboardSnapshot } from "@/server/tournamentStore";
import { AppShell, openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { TournamentNoticeboardWatcher } from "../ConvexRealtime";
import { ErrorBanner, LexiconBadge, Panel } from "../lobby/LobbyBits";
import { NextUpStrip } from "./NextUpStrip";

type FilterState = {
  where: "all" | "online" | "in_person";
  rated: "all" | "rated" | "casual";
  openOnly: boolean;
};

function toLocalInputValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatStartsLabel(startsAt: number, status: TournamentRecord["status"]): string {
  if (status === "live") return "Live now";
  const d = new Date(startsAt);
  return d.toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function relativeStartLabel(startsAt: number, status: TournamentRecord["status"]): string {
  if (status === "live") return "Live now";
  const diff = startsAt - Date.now();
  if (diff <= 0) return formatStartsLabel(startsAt, status);
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `Starts in ${mins}m`;
  const hours = Math.round(diff / 3_600_000);
  if (hours < 24) return `Starts in ${hours}h`;
  const days = Math.round(diff / 86_400_000);
  return `Starts in ${days}d`;
}

function fmtNgn(n: number): string {
  return `\u20a6${Math.round(n).toLocaleString("en-US")}`;
}

function EventCard({
  tournament,
  playerCount,
}: {
  tournament: TournamentRecord;
  playerCount: number;
}) {
  const href = `/tournaments/${tournament.slug}`;
  const stateWord = formatEventStateWord(tournament.status);
  const isLive = tournament.status === "live";
  const isOpen = tournament.status === "registration";
  const hasCap = tournament.capacity > 0;
  const full = hasCap && playerCount >= tournament.capacity;
  const pct = hasCap
    ? Math.min(100, Math.round((playerCount / tournament.capacity) * 100))
    : 0;
  const summary = formatTournamentSummaryLine(tournament);
  const pool = tournament.prizes ? prizePoolForPlayers(tournament.prizes, playerCount) : null;

  return (
    <Link
      href={href}
      onClick={() => playTactileCue("tick")}
      className="group block rounded-[16px] border border-line bg-surface p-4 shadow-[0_2px_10px_rgba(6,18,12,0.06)] transition hover:border-gold/60 hover:shadow-[0_10px_28px_rgba(6,18,12,0.12)] sm:p-5"
    >
      <div className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
            isLive
              ? "bg-emerald/15 text-emerald-ink"
              : isOpen
                ? "bg-gold/15 text-gold-ink"
                : "bg-wash text-muted"
          }`}
        >
          {isLive && <span className="h-1.5 w-1.5 animate-live-breath rounded-full bg-emerald" />}
          {stateWord}
        </span>
        <LexiconBadge dictionary={tournament.rules.dictionary === "NWL23" ? "NWL23" : "CSW24"} />
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="ml-auto shrink-0 text-muted-2 transition group-hover:translate-x-0.5 group-hover:text-ink"
        >
          <path
            d="M5 12h13M13 6l6 6-6 6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div className="mt-2.5 line-clamp-2 text-[17px] leading-snug font-extrabold text-ink transition-colors group-hover:text-gold-ink">
        {tournament.name}
      </div>
      <p className="mt-1 truncate text-[12.5px] text-muted" title={summary}>
        {relativeStartLabel(tournament.startsAt, tournament.status)} &middot; {summary}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-[150px] flex-1 items-center gap-2 sm:flex-none">
          {hasCap ? (
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-rail" aria-hidden="true">
              <div
                className={`h-full rounded-full ${full ? "bg-emerald" : "bg-gold"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          ) : null}
          <span className="text-[11.5px] font-semibold whitespace-nowrap tabular-nums text-muted">
            {hasCap ? `${playerCount}/${tournament.capacity}${full ? " ? Full" : " players"}` : `${playerCount} player${playerCount === 1 ? "" : "s"}`}
          </span>
        </div>
        {tournament.rules.vegasScoring ? (
          <span className="inline-flex items-center rounded-full bg-[#F1D100] px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap text-black">
            VEGAS SCORING
          </span>
        ) : null}
        {pool !== null && tournament.prizes && (
          <span
            className="inline-flex items-center rounded-full border border-gold/50 bg-gold/10 px-2.5 py-1 text-[11.5px] font-extrabold whitespace-nowrap tabular-nums text-gold-ink"
            title={`${fmtNgn(tournament.prizes.baseAmountNgn)} + ${fmtNgn(tournament.prizes.perPlayerAmountNgn)} per player`}
          >
            {fmtNgn(pool)}
            {tournament.prizes.perPlayerAmountNgn > 0 && playerCount < tournament.capacity
              ? "+"
              : ""}{" "}
            prize pool
          </span>
        )}
      </div>
    </Link>
  );
}

/**
 * Flow B2 — "Set the table" single-scroll creation sheet.
 * No stepper, no wizard, no slug field, no review step.
 */
export function CreateEventSheet({
  open,
  onClose,
  onCreated,
  clubPrefill,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (slug: string) => void;
  clubPrefill?: ClubTournamentPrefill | null;
}) {
  const { user } = useAuth();
  const [name, setName] = useState("Club Night · Open");
  const [startsAtLocal, setStartsAtLocal] = useState(() => toLocalInputValue(Date.now() + 15 * 60_000));
  const [startsPresetMins, setStartsPresetMins] = useState<number | null>(15);
  const [where, setWhere] = useState<WhereMode>("online");
  const [visibility, setVisibility] = useState<VisibilityMode>("public");
  const [kind, setKind] = useState<"swiss" | "round_robin" | "arena">("swiss");
  const [intent, setIntent] = useState<PairingIntent>("similar_records");
  const [totalRounds, setTotalRounds] = useState(4);
  const [capacity, setCapacity] = useState(0);
  const [rated, setRated] = useState(true);
  const [vegasScoring, setVegasScoring] = useState(false);
  const [dictionary, setDictionary] = useState<DictionaryName>("CSW24");
  const [minutesPerSide, setMinutesPerSide] = useState(10);
  const [overtimeMinutes, setOvertimeMinutes] = useState(5);
  const [challengeRule, setChallengeRule] = useState<ChallengeRule>("double");
  const [recurrence, setRecurrence] = useState<"none" | "weekly" | "biweekly" | "monthly">("none");
  const [showRulesEdit, setShowRulesEdit] = useState(false);
  const [houseRulesLabel, setHouseRulesLabel] = useState<string>("Koala defaults");
  const [pastEvents, setPastEvents] = useState<TournamentRecord[]>([]);
  const [pastPickerOpen, setPastPickerOpen] = useState(false);
  const [savingHouseRules, setSavingHouseRules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStartsAtLocal(toLocalInputValue(Date.now() + 15 * 60_000));
    setStartsPresetMins(15);
    let active = true;
    fetch("/api/tournaments/house-rules", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rules?: HostHouseRules; pastEvents?: TournamentRecord[] } | null) => {
        if (!active || !data) return;
        if (data.rules) {
          setDictionary(data.rules.dictionary);
          setMinutesPerSide(data.rules.minutesPerSide);
          setOvertimeMinutes(Math.round((data.rules.overtimeMaxSec ?? 300) / 60));
          setChallengeRule(data.rules.challengeRule);
          setIntent(data.rules.defaultIntent);
          setWhere(data.rules.defaultWhere);
          setHouseRulesLabel(data.rules.isDefault ? "Koala defaults" : "Your house rules");
        }
        if (data.pastEvents) setPastEvents(data.pastEvents);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !clubPrefill) return;
    setName(`${clubPrefill.clubName} club night`);
    const d = clubPrefill.defaults ?? {};
    if (d.dictionary === "CSW24" || d.dictionary === "NWL23") setDictionary(d.dictionary);
    if (typeof d.minutesPerSide === "number") setMinutesPerSide(d.minutesPerSide);
    if (typeof d.overtimeMinutes === "number") setOvertimeMinutes(d.overtimeMinutes);
    if (typeof d.challengeRule === "string") setChallengeRule(d.challengeRule as ChallengeRule);
    if (typeof d.rated === "boolean") setRated(d.rated);
    if (typeof d.vegasScoring === "boolean") setVegasScoring(d.vegasScoring);
  }, [open, clubPrefill]);

  if (!open) return null;

  const saveHouseRules = async () => {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setSavingHouseRules(true);
    try {
      const res = await fetch("/api/tournaments/house-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_rules",
          rules: {
            dictionary,
            minutesPerSide,
            overtimeMaxSec: overtimeMinutes * 60,
            challengeRule,
            defaultIntent: intent,
            defaultWhere: where,
          },
        }),
      });
      if (res.ok) {
        setHouseRulesLabel("Saved to your house rules");
        playTactileCue("tile");
      }
    } finally {
      setSavingHouseRules(false);
    }
  };

  const cloneFromPast = async (sourceSlug: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/tournaments/house-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clone_past", sourceSlug }),
      });
      const data = (await res.json()) as { tournament?: TournamentRecord; error?: string };
      if (!res.ok || !data.tournament) {
        setError(data.error ?? "Could not copy event.");
        return;
      }
      playTactileCue("start");
      onCreated(data.tournament.slug);
    } catch {
      setError("Network error copying event.");
    } finally {
      setSubmitting(false);
    }
  };

  const chooseIntent = (nextIntent: PairingIntent) => {
    playTactileCue("tick");
    setIntent(nextIntent);
    if (nextIntent === "arena") setKind("arena");
    else if (nextIntent === "everyone_plays_everyone") setKind("round_robin");
    else setKind("swiss");
  };

  const handleSubmit = async (publishNow: boolean) => {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setSubmitting(true);
    setError(null);
    const startsAtTs = new Date(startsAtLocal).getTime();
    if (!Number.isFinite(startsAtTs) || startsAtTs < Date.now() - 60_000) {
      setError("Pick a start time in the future.");
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          startsAt: startsAtTs,
          where,
          visibility,
          kind,
          intent,
          totalRounds,
          capacity,
          rated,
          vegasScoring,
          dictionary,
          minutesPerSide,
          overtimeMaxSec: overtimeMinutes * 60,
          challengeRule,
          recurrence,
          publishNow,
          ...(clubPrefill?.clubSlug ? { clubSlug: clubPrefill.clubSlug } : {}),
        }),
      });
      const data = (await res.json()) as { tournament?: TournamentRecord; error?: string };
      if (!res.ok || !data.tournament) {
        setError(data.error ?? "Could not create event.");
        return;
      }
      playTactileCue("start");
      onCreated(data.tournament.slug);
    } catch {
      setError("Network error while creating event.");
    } finally {
      setSubmitting(false);
    }
  };

  const intentCards: { id: PairingIntent; title: string; detail: string }[] = [
    {
      id: "similar_records",
      title: "Similar records meet",
      detail: "Swiss rounds · balanced firsts · no rematches",
    },
    {
      id: "everyone_plays_everyone",
      title: "Everyone plays everyone",
      detail: "Best for up to 8 players",
    },
    {
      id: "top_seeds_late",
      title: "Top seeds meet late",
      detail: "Seeded start · leaders clash in late rounds",
    },
    {
      id: "arena",
      title: "Open floor (Arena)",
      detail: "Continuous pairings during the event window",
    },
  ];

  return (
    <Panel className="mb-7 overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 sm:px-6">
        <div>
          <h2 className="text-[17px] font-bold text-ink">Set the table</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Name it, tune the rules, publish when ready.
          </p>
          {clubPrefill ? (
            <p className="mt-2 inline-flex rounded-full bg-gold/10 px-2.5 py-1 text-[11px] font-bold text-gold-ink">
              Hosting for {clubPrefill.clubName}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[38px] cursor-pointer rounded-[8px] px-2.5 text-[12.5px] font-semibold text-muted hover:bg-surface-3 hover:text-ink"
        >
          Close
        </button>
      </div>

      <div className="px-5 sm:px-6">
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      </div>

      <div className="divide-y divide-line border-t border-line">
        <div className="space-y-4 px-5 py-4 sm:px-6">
          <div>
            <label htmlFor="trn-name" className="block text-[12px] font-bold text-ink-2">
              Name
            </label>
            <input
              id="trn-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
              className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-line-strong bg-rail px-3.5 text-[16px] font-semibold text-ink outline-none focus:border-gold sm:text-[15px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <div className="text-[12px] font-bold text-ink-2">When</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { label: "In 15m", mins: 15 },
                  { label: "In 1h", mins: 60 },
                  { label: "Tonight (+2h)", mins: 120 },
                  { label: "Tomorrow", mins: 24 * 60 },
                ].map((opt) => (
                  <button
                    key={opt.mins}
                    type="button"
                    aria-pressed={startsPresetMins === opt.mins}
                    onClick={() => {
                      setStartsPresetMins(opt.mins);
                      setStartsAtLocal(toLocalInputValue(Date.now() + opt.mins * 60_000));
                    }}
                    className={`min-h-[38px] cursor-pointer rounded-[8px] border px-2.5 text-[12px] font-bold transition ${
                      startsPresetMins === opt.mins
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                type="datetime-local"
                aria-label="Start date and time"
                value={startsAtLocal}
                onChange={(e) => {
                  setStartsAtLocal(e.target.value);
                  setStartsPresetMins(null);
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[16px] font-semibold text-ink focus:border-gold focus:outline-none sm:text-[13.5px]"
              />
            </div>

            <div>
              <div className="text-[12px] font-bold text-ink-2">Where</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                    aria-pressed={where === w.id}
                    onClick={() => setWhere(w.id)}
                    className={`min-h-[38px] cursor-pointer rounded-[8px] border px-2.5 text-[12px] font-bold transition ${
                      where === w.id
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted hover:text-ink"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[12px] font-bold text-ink-2">Players</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "public", label: "Anyone" },
                    { id: "link_only", label: "Link only" },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={visibility === v.id}
                    onClick={() => setVisibility(v.id)}
                    className={`min-h-[38px] cursor-pointer rounded-[8px] border px-2.5 text-[12px] font-bold transition ${
                      visibility === v.id
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted hover:text-ink"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 sm:px-6">
          <div className="text-[12px] font-bold text-ink-2">Format</div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {intentCards.map((card) => (
              <button
                key={card.id}
                type="button"
                aria-pressed={intent === card.id}
                onClick={() => chooseIntent(card.id)}
                className={`min-h-[44px] cursor-pointer rounded-[10px] border px-3.5 py-2.5 text-left transition ${
                  intent === card.id
                    ? "border-gold bg-surface-3"
                    : "border-line bg-rail/60 hover:bg-surface-2"
                }`}
              >
                <div className="text-[13px] font-bold text-ink">{card.title}</div>
                <div className="mt-0.5 text-[12px] text-muted">{card.detail}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[12px] font-bold text-ink-2">
                Rules <span className="font-normal text-muted">· {houseRulesLabel}</span>
              </div>
              <div className="mt-0.5 text-[13px] text-ink">
                {minutesPerSide} min · {dictionary} ·{" "}
                {challengeRule === "double"
                  ? "Double challenge"
                  : challengeRule === "five"
                    ? "5-point challenge"
                    : "Void challenge"}{" "}
                · {overtimeMinutes} min overtime{" "}
                {kind !== "arena" ? `· ${totalRounds} rounds` : "· 60 min floor"} · {capacity > 0 ? `up to ${capacity} players` : "no player cap"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowRulesEdit((v) => !v)}
              className="min-h-[38px] cursor-pointer rounded-[8px] border border-line bg-rail px-3 text-[12px] font-bold text-ink hover:bg-surface-3"
            >
              {showRulesEdit ? "Done" : "Change"}
            </button>
          </div>

          {showRulesEdit && (
            <div className="mt-4 grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <div className="text-[12px] font-bold text-muted">Lexicon</div>
                <div className="mt-1 flex gap-1.5">
                  {(["CSW24", "NWL23"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={dictionary === d}
                      onClick={() => setDictionary(d)}
                      className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12.5px] font-bold ${
                        dictionary === d
                          ? "border-gold bg-surface-3 text-ink"
                          : "border-line bg-surface text-muted"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[12px] font-bold text-muted">Clock (min)</div>
                <div className="mt-1 flex gap-1.5">
                  {[5, 8, 10, 15].map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={minutesPerSide === m}
                      onClick={() => setMinutesPerSide(m)}
                      className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12.5px] font-bold ${
                        minutesPerSide === m
                          ? "border-gold bg-surface-3 text-ink"
                          : "border-line bg-surface text-muted"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                  <input
                    aria-label="Minutes per side"
                    type="number"
                    min={1}
                    max={60}
                    value={minutesPerSide}
                    onChange={(e) => setMinutesPerSide(Number(e.target.value))}
                    className="min-h-[40px] w-[64px] shrink-0 rounded-[8px] border border-line-strong bg-rail px-2 text-center text-[12.5px] font-bold tabular-nums text-ink"
                  />
                </div>
              </div>

              <div>
                <div className="text-[12px] font-bold text-muted">Challenge</div>
                <div className="mt-1 flex gap-1.5">
                  {(
                    [
                      { id: "double", label: "Double" },
                      { id: "five", label: "+5" },
                      { id: "void", label: "Void" },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={challengeRule === c.id}
                      onClick={() => setChallengeRule(c.id)}
                      className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12px] font-bold ${
                        challengeRule === c.id
                          ? "border-gold bg-surface-3 text-ink"
                          : "border-line bg-surface text-muted"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[12px] font-bold text-muted">Overtime</div>
                <div className="mt-1 flex gap-1.5">
                  {[1, 3, 5, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={overtimeMinutes === m}
                      onClick={() => setOvertimeMinutes(m)}
                      className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12.5px] font-bold ${
                        overtimeMinutes === m
                          ? "border-gold bg-surface-3 text-ink"
                          : "border-line bg-surface text-muted"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[12px] font-bold text-muted">
                  {kind === "arena" ? "Max players" : "Rounds"}
                </div>
                {kind !== "arena" && (
                  <div className="mt-1 flex gap-1.5">
                    {[2, 3, 4, 5, 6, 7, 8, 9].map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={totalRounds === r}
                        onClick={() => setTotalRounds(r)}
                        className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12.5px] font-bold ${
                          totalRounds === r
                            ? "border-gold bg-surface-3 text-ink"
                            : "border-line bg-surface text-muted"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                    <input
                      aria-label="Number of rounds"
                      type="number"
                      min={2}
                      max={15}
                      value={totalRounds}
                      onChange={(e) => setTotalRounds(Number(e.target.value))}
                      className="min-h-[40px] w-[64px] shrink-0 rounded-[8px] border border-line-strong bg-rail px-2 text-center text-[12.5px] font-bold tabular-nums text-ink"
                    />
                  </div>
                )}

                <div className="mt-3">
                  <div className="text-[12px] font-bold text-muted">Players</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      aria-pressed={capacity === 0}
                      onClick={() => setCapacity(0)}
                      className={`min-h-[40px] cursor-pointer rounded-[8px] border px-3 text-[12.5px] font-bold ${
                        capacity === 0
                          ? "border-gold bg-surface-3 text-ink"
                          : "border-line bg-surface text-muted"
                      }`}
                    >
                      No cap
                    </button>
                    {[8, 16, 24, 32, 48, 64, 96, 128].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        aria-pressed={capacity === cap}
                        onClick={() => setCapacity(cap)}
                        className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12.5px] font-bold ${
                          capacity === cap
                            ? "border-gold bg-surface-3 text-ink"
                            : "border-line bg-surface text-muted"
                        }`}
                      >
                        {cap}
                      </button>
                    ))}
                    <input
                      aria-label="Maximum players"
                      type="number"
                      min={4}
                      max={256}
                      value={capacity > 0 ? capacity : ""}
                      placeholder="Cap"
                      onChange={(e) => {
                        const v = e.target.value;
                        setCapacity(v === "" ? 0 : Number(v));
                      }}
                      className="min-h-[40px] w-[76px] rounded-[8px] border border-line-strong bg-rail px-2 text-center text-[12.5px] font-bold tabular-nums text-ink"
                    />
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-muted">{capacity > 0 ? `Limited to ${capacity} players.` : "Anyone can join until you close registration."}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
                <button
                  type="button"
                  disabled={savingHouseRules}
                  onClick={() => void saveHouseRules()}
                  className="min-h-[38px] cursor-pointer rounded-[8px] border border-line bg-rail px-3.5 text-[12px] font-bold text-ink hover:bg-surface-3 disabled:opacity-50"
                >
                  {savingHouseRules ? "Saving…" : "Save as house rules"}
                </button>
                <select
                  aria-label="Repeat"
                  value={recurrence}
                  onChange={(e) =>
                    setRecurrence(e.target.value as "none" | "weekly" | "biweekly" | "monthly")
                  }
                  className="min-h-[38px] rounded-[8px] border border-line bg-rail px-2.5 text-[12px] font-semibold text-ink-2"
                >
                  <option value="none">Does not repeat</option>
                  <option value="weekly">Repeat weekly</option>
                  <option value="biweekly">Repeat every 2 weeks</option>
                  <option value="monthly">Repeat monthly</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <div className="text-[13.5px] font-bold text-ink">Rated event</div>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {rated
                ? "Requires an account. Results record automatically and lock after 24 hours."
                : "Casual event. Unrated games; automatic score slips stay enabled."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={rated}
            onClick={() => {
              playTactileCue("tick");
              setRated((v) => !v);
            }}
            className={`min-h-[40px] shrink-0 cursor-pointer rounded-full border px-4 text-[12.5px] font-bold transition ${
              rated
                ? "border-emerald/40 bg-emerald/15 text-emerald-ink"
                : "border-line bg-rail text-muted"
            }`}
          >
            {rated ? "Rated · On" : "Rated · Off"}
          </button>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <div className="text-[13.5px] font-bold text-ink">Vegas scoring</div>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {vegasScoring
                ? "Biggies tracked automatically in every table game. Standings stay score-based."
                : "Off — table games score normally with no Biggie tracking."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={vegasScoring}
            onClick={() => {
              playTactileCue("tick");
              setVegasScoring((v) => !v);
            }}
            className={`min-h-[40px] shrink-0 cursor-pointer rounded-full border px-4 text-[12.5px] font-bold transition ${
              vegasScoring
                ? "border-gold/50 bg-gold/15 text-gold-ink"
                : "border-line bg-rail text-muted"
            }`}
          >
            {vegasScoring ? "Vegas · On" : "Vegas · Off"}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit(true)}
              className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13.5px] font-extrabold disabled:opacity-50"
            >
              {submitting ? "Opening room…" : "Publish event"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit(false)}
              className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-[13px] font-bold text-ink-2 hover:bg-surface-3 disabled:opacity-50"
            >
              Save draft
            </button>
            {pastEvents.length > 0 && (
              <button
                type="button"
                onClick={() => setPastPickerOpen((v) => !v)}
                className="min-h-[44px] cursor-pointer px-2 text-[12.5px] font-bold text-muted hover:text-ink"
              >
                Start from last week
              </button>
            )}
          </div>
          <span className="text-[12px] text-muted">
            {DIVISION_DEFAULT_NAME} · {intentLabel(intent)}
          </span>
        </div>

        {pastPickerOpen && pastEvents.length > 0 && (
          <div className="space-y-2 bg-rail/50 px-5 py-4 sm:px-6">
            <div className="text-[12px] font-bold text-ink-2">
              Copy format and rules from a past event
            </div>
            <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
              {pastEvents.slice(0, 6).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => void cloneFromPast(ev.slug)}
                  className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-[12.5px] hover:bg-surface-2"
                >
                  <span className="font-bold text-ink">{ev.name}</span>
                  <span className="text-muted">
                    {ev.rules.minutesPerSide} min · {ev.rules.dictionary}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

export type ClubTournamentPrefill = {
  clubSlug: string;
  clubName: string;
  defaults: {
    dictionary?: string;
    minutesPerSide?: number;
    overtimeMinutes?: number;
    challengeRule?: string;
    rated?: boolean;
    vegasScoring?: boolean;
  };
};

export function NoticeboardClient({ initialCreateOpen = false }: { initialCreateOpen?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [data, setData] = useState<NoticeboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [clubPrefill, setClubPrefill] = useState<ClubTournamentPrefill | null>(null);
  const [filters, setFilters] = useState<FilterState>({
    where: "all",
    rated: "all",
    openOnly: false,
  });

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/tournaments", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as NoticeboardSnapshot;
      setData(json);
    } catch {
      // Keep last known snapshot.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const clubSlug = (searchParams.get("club") ?? "").trim().toLowerCase();
    if (!clubSlug) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/clubs/${encodeURIComponent(clubSlug)}`, { cache: "no-store", credentials: "same-origin" });
        const json = await res.json().catch(() => ({} as any));
        if (!alive || !res.ok || !json?.club) return;
        const c = json.club as any;
        setClubPrefill({
          clubSlug: c.slug || clubSlug,
          clubName: c.name || "Club",
          defaults: c.defaults ?? {},
        });
        setCreateOpen(true);
      } catch {
        // ignore
      }
    })();
    return () => { alive = false; };
  }, [searchParams]);

  const applyFilter = useCallback(
    (list: TournamentRecord[]) =>
      list.filter((t) => {
        if (filters.where === "online" && t.where !== "online") return false;
        if (filters.where === "in_person" && t.where === "online") return false;
        if (filters.rated === "rated" && !t.rated) return false;
        if (filters.rated === "casual" && t.rated) return false;
        if (
          filters.openOnly &&
          t.status !== "registration" &&
          t.status !== "live"
        ) {
          return false;
        }
        return true;
      }),
    [filters],
  );

  const sections = useMemo(() => {
    if (!data) return [];
    return [
      { title: "On now", items: applyFilter(data.onNow) },
      { title: "Tonight", items: applyFilter(data.tonight) },
      { title: "This week", items: applyFilter(data.thisWeek) },
      { title: "Later", items: applyFilter(data.later) },
      { title: "Recent", items: applyFilter(data.recentFinished) },
    ].filter((s) => s.items.length > 0);
  }, [applyFilter, data]);

  const counts = data?.entryCounts ?? {};

  return (
    <AppShell active="tournaments">
      <TournamentNoticeboardWatcher onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-14 sm:px-7 sm:pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center rounded-full bg-gold px-3 py-1 text-[11px] font-extrabold tracking-[0.08em] text-[#201806] uppercase">
              Clubroom tournaments
            </span>
            <h1 className="mt-3 text-[32px] leading-[1.05] font-extrabold tracking-[-0.02em] text-ink sm:text-[40px]">
              Find your next game.
            </h1>
            <p className="mt-2 max-w-[520px] text-[14px] leading-relaxed text-muted">
              Rated Swiss nights, weekend arenas and live rooms. Pick one, check in, take your
              seat.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!user || user.isGuest) openAuthModal("signup");
              else setCreateOpen(true);
            }}
            className="koala-btn-amber inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] px-5 text-[13.5px] font-extrabold"
          >
            Start an event
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_316px]">
          {/* Primary Noticeboard Column */}
          <div className="min-w-0">
            <NextUpStrip initialItem={data?.nextUp} className="mb-5" />

            <CreateEventSheet
              open={createOpen}
              onClose={() => setCreateOpen(false)}
              onCreated={(slug) => {
                setCreateOpen(false);
                router.push(`/tournaments/${slug}`);
              }}
              clubPrefill={clubPrefill}
            />

            {/* Filters: explicit options, never a hidden cycling state. */}
            <div className="sticky top-3 z-20 mb-5 flex flex-wrap items-center gap-2 rounded-[14px] border border-line bg-surface/90 p-2 shadow-[0_8px_24px_rgba(6,18,12,0.10)] backdrop-blur">
              <div className="inline-flex rounded-[11px] border border-line bg-rail p-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "online", label: "Online" },
                    { id: "in_person", label: "In person" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={filters.where === opt.id}
                    onClick={() => {
                      playTactileCue("tick");
                      setFilters((f) => ({ ...f, where: opt.id }));
                    }}
                    className={`min-h-[40px] cursor-pointer rounded-[8px] px-4 text-[12.5px] font-bold transition ${
                      filters.where === opt.id
                        ? "bg-wash text-ink"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-[11px] border border-line bg-rail p-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "rated", label: "Rated" },
                    { id: "casual", label: "Casual" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={filters.rated === opt.id}
                    onClick={() => {
                      playTactileCue("tick");
                      setFilters((f) => ({ ...f, rated: opt.id }));
                    }}
                    className={`min-h-[40px] cursor-pointer rounded-[8px] px-4 text-[12.5px] font-bold transition ${
                      filters.rated === opt.id
                        ? "bg-wash text-ink"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-pressed={filters.openOnly}
                onClick={() => {
                  playTactileCue("tick");
                  setFilters((f) => ({ ...f, openOnly: !f.openOnly }));
                }}
                className={`min-h-[40px] cursor-pointer rounded-[11px] border px-4 text-[12.5px] font-bold transition ${
                  filters.openOnly
                    ? "border-transparent bg-wash text-ink"
                    : "border-line bg-rail text-muted hover:text-ink"
                }`}
              >
                Open now
              </button>
            </div>

            {loading && !data ? (
              <Panel className="p-6 text-[13px] text-muted">Loading noticeboard…</Panel>
            ) : (
              <div className="space-y-6">
                {data && data.yourEvents.length > 0 && (
                  <section>
                    <h2 className="mb-2.5 flex items-baseline gap-2 text-[13px] font-bold text-ink">
                      Your events
                      <span className="text-[11px] font-semibold tabular-nums text-muted-2">
                        {data.yourEvents.length}
                      </span>
                    </h2>
                    <div className="space-y-3">
                      {data.yourEvents.map((t) => (
                        <EventCard key={t.id} tournament={t} playerCount={counts[t.id] ?? 0} />
                      ))}
                    </div>
                  </section>
                )}

                {sections.length === 0 ? (
                  <Panel className="p-8 text-center">
                    <p className="text-[14px] font-semibold text-ink">
                      Nothing matches those filters.
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      Try a wider view, or start your own event.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFilters({ where: "all", rated: "all", openOnly: false })
                        }
                        className="min-h-[44px] cursor-pointer rounded-[10px] border border-line-strong bg-surface px-4 text-[13px] font-bold text-ink transition hover:bg-surface-2"
                      >
                        Clear filters
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!user || user.isGuest) openAuthModal("signup");
                          else setCreateOpen(true);
                        }}
                        className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold"
                      >
                        Start an event
                      </button>
                    </div>
                  </Panel>
                ) : (
                  sections.map((section) => (
                    <section key={section.title}>
                      <h2 className="mb-2.5 flex items-baseline gap-2 text-[13px] font-bold text-ink">
                        {section.title}
                        <span className="text-[11px] font-semibold tabular-nums text-muted-2">
                          {section.items.length}
                        </span>
                      </h2>
                      <div className="space-y-3">
                        {section.items.map((t) => (
                          <EventCard
                            key={t.id}
                            tournament={t}
                            playerCount={counts[t.id] ?? 0}
                          />
                        ))}
                      </div>
                    </section>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Clubhouse Sidebar */}
          <aside className="space-y-4 lg:self-start">
            <div className="tournament-hero relative overflow-hidden rounded-[16px] border border-white/10 p-5 text-[#f5f3ee] shadow-card">
              <div className="tournament-hero-grid pointer-events-none absolute inset-0" />
              <div className="relative">
                <h2
                  className="text-[22px] leading-tight font-bold tracking-[-0.02em]"
                  style={{ fontVariationSettings: '"wght" 760, "ROND" 95' }}
                >
                  Host a club night
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#d8d3c8]/85">
                  Swiss or round-robin, online or in person. Live wait rooms, director tools and
                  TSH/TOU exports come with it.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!user || user.isGuest) {
                      openAuthModal("signup");
                      return;
                    }
                    playTactileCue("tick");
                    setCreateOpen((v) => !v);
                  }}
                  className="koala-btn-amber mt-4 flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[10px] text-[13px] font-extrabold"
                >
                  {createOpen ? "Close create sheet" : "Start an event"}
                </button>
              </div>
            </div>

            {user && !user.isGuest && (
              <Panel className="p-4 text-[12.5px]">
                <div className="font-bold text-ink">Your records</div>
                <p className="mt-1 text-[12px] text-muted">
                  Download your entries, pairings, and game slips in one JSON file.
                </p>
                <a
                  href="/api/tournaments/my-data"
                  className="mt-3 inline-flex min-h-[36px] items-center rounded-[9px] bg-wash px-3 text-[12px] font-bold text-ink transition hover:bg-wash-strong"
                >
                  Export my tournament data
                </a>
              </Panel>
            )}
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
