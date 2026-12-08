"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DIVISION_DEFAULT_NAME,
  formatEventStateWord,
  formatTournamentSummaryLine,
  intentLabel,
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
import { ErrorBanner, PageHeader, Panel } from "../lobby/LobbyBits";
import { LeafIcon } from "../canopy/CanopyBits";
import { TrophyTileIcon } from "../ScrabbleIcons";
import { NextUpStrip } from "./NextUpStrip";

type FilterState = {
  where: "all" | "online" | "in_person";
  rated: "all" | "rated" | "casual";
  openOnly: boolean;
};

function formatStartsLabel(startsAt: number, status: TournamentRecord["status"]): string {
  if (status === "live") return "Live now";
  const d = new Date(startsAt);
  return d.toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function EventRow({
  tournament,
  playerCount,
}: {
  tournament: TournamentRecord;
  playerCount: number;
}) {
  const isCanopy = Boolean(tournament.canopyEventId);
  const href = isCanopy ? "/tournaments/canopy" : `/tournaments/${tournament.slug}`;
  const stateWord = formatEventStateWord(tournament.status);
  const actionLabel =
    tournament.status === "live"
      ? "Enter room"
      : tournament.status === "final" || tournament.status === "archived"
        ? "Report"
        : "Open";

  return (
    <Link
      href={href}
      onClick={() => playTactileCue("tick")}
      className="group flex items-center justify-between gap-3 px-4 py-4 transition hover:bg-surface-2 sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
            isCanopy
              ? "bg-emerald/12 text-emerald-ink"
              : tournament.status === "live"
                ? "bg-gold/12 text-gold-ink"
                : "bg-wash text-ink-3"
          }`}
        >
          {isCanopy ? <LeafIcon size={17} /> : <TrophyTileIcon size={17} />}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="break-words text-[14.5px] font-bold text-ink">
              {tournament.name}
            </span>
            <span
              className={`text-[11.5px] font-semibold ${
                tournament.status === "live"
                  ? "text-emerald-ink"
                  : tournament.status === "registration"
                    ? "text-gold-ink"
                    : "text-muted"
              }`}
            >
              {stateWord}
            </span>
          </div>
          <p className="mt-0.5 break-words text-[12.5px] leading-snug text-muted">
            {formatStartsLabel(tournament.startsAt, tournament.status)} · {playerCount} of{" "}
            {tournament.capacity} players · {formatTournamentSummaryLine(tournament)}
          </p>
        </div>
      </div>
      <span className="shrink-0 text-[12.5px] font-bold text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-ink">
        {actionLabel} &rsaquo;
      </span>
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
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (slug: string) => void;
}) {
  const { user } = useAuth();
  const [name, setName] = useState("Club Night · Open");
  const [startsInMins, setStartsInMins] = useState(15);
  const [where, setWhere] = useState<WhereMode>("online");
  const [visibility, setVisibility] = useState<VisibilityMode>("public");
  const [kind, setKind] = useState<"swiss" | "round_robin" | "arena">("swiss");
  const [intent, setIntent] = useState<PairingIntent>("similar_records");
  const [totalRounds, setTotalRounds] = useState(4);
  const [capacity, setCapacity] = useState(16);
  const [rated, setRated] = useState(true);
  const [dictionary, setDictionary] = useState<DictionaryName>("CSW24");
  const [minutesPerSide, setMinutesPerSide] = useState(10);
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
    let active = true;
    fetch("/api/tournaments/house-rules", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rules?: HostHouseRules; pastEvents?: TournamentRecord[] } | null) => {
        if (!active || !data) return;
        if (data.rules) {
          setDictionary(data.rules.dictionary);
          setMinutesPerSide(data.rules.minutesPerSide);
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
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          startsAt: Date.now() + startsInMins * 60_000,
          where,
          visibility,
          kind,
          intent,
          totalRounds,
          capacity,
          rated,
          dictionary,
          minutesPerSide,
          challengeRule,
          recurrence,
          publishNow,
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
            One sheet. Ready to publish or tune inline.
          </p>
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
                  { label: "Tonight (+2h)", mins: 120 },
                  { label: "Tomorrow", mins: 24 * 60 },
                ].map((opt) => (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => setStartsInMins(opt.mins)}
                    className={`min-h-[38px] cursor-pointer rounded-[8px] border px-2.5 text-[12px] font-bold transition ${
                      startsInMins === opt.mins
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
                {kind !== "arena" ? `· ${totalRounds} rounds` : "· 60 min floor"} · up to {capacity} players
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
            <div className="mt-4 grid grid-cols-1 gap-3 pt-1 sm:grid-cols-4">
              <div>
                <div className="text-[12px] font-bold text-muted">Lexicon</div>
                <div className="mt-1 flex gap-1.5">
                  {(["CSW24", "NWL23"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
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
                <div className="text-[12px] font-bold text-muted">
                  {kind === "arena" ? "Max players" : "Rounds"}
                </div>
                <div className="mt-1 flex gap-1.5">
                  {kind === "arena"
                    ? [16, 32, 64].map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => setCapacity(cap)}
                          className={`min-h-[40px] flex-1 cursor-pointer rounded-[8px] border text-[12.5px] font-bold ${
                            capacity === cap
                              ? "border-gold bg-surface-3 text-ink"
                              : "border-line bg-surface text-muted"
                          }`}
                        >
                          {cap}
                        </button>
                      ))
                    : [2, 3, 4, 5, 6].map((r) => (
                        <button
                          key={r}
                          type="button"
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

export function NoticeboardClient({ initialCreateOpen = false }: { initialCreateOpen?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<NoticeboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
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
      <div className="mx-auto w-full max-w-[920px] px-5 pt-6 pb-14 sm:px-8 sm:pt-8">
        <PageHeader
          title="Tournaments"
          description="Club nights and rated arenas. Take a seat in the room when your round pairs."
          action={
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
              className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold whitespace-nowrap"
            >
              {createOpen ? "Close sheet" : "Start an event"}
            </button>
          }
        />

        <NextUpStrip initialItem={data?.nextUp} className="mb-5" />

        <CreateEventSheet
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={(slug) => {
            setCreateOpen(false);
            router.push(`/tournaments/${slug}`);
          }}
        />

        {/* Quiet filter row */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setFilters((f) => ({
                ...f,
                where:
                  f.where === "all"
                    ? "online"
                    : f.where === "online"
                      ? "in_person"
                      : "all",
              }))
            }
            className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 text-[12px] font-bold transition ${
              filters.where !== "all"
                ? "border-gold bg-surface-3 text-ink"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {filters.where === "all"
              ? "Online / In person"
              : filters.where === "online"
                ? "Online"
                : "In person"}
          </button>

          <button
            type="button"
            onClick={() =>
              setFilters((f) => ({
                ...f,
                rated:
                  f.rated === "all" ? "rated" : f.rated === "rated" ? "casual" : "all",
              }))
            }
            className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 text-[12px] font-bold transition ${
              filters.rated !== "all"
                ? "border-gold bg-surface-3 text-ink"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {filters.rated === "all"
              ? "Rated / Casual"
              : filters.rated === "rated"
                ? "Rated"
                : "Casual"}
          </button>

          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, openOnly: !f.openOnly }))}
            className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 text-[12px] font-bold transition ${
              filters.openOnly
                ? "border-gold bg-surface-3 text-ink"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            Open now
          </button>
        </div>

        {loading && !data ? (
          <Panel className="p-6 text-[13px] text-muted">Loading noticeboard…</Panel>
        ) : (
          <div className="space-y-7">
            {data && data.yourEvents.length > 0 && (
              <section>
                <h2 className="mb-2 text-[12.5px] font-bold text-ink-2">Your events</h2>
                <Panel className="divide-y divide-line overflow-hidden">
                  {data.yourEvents.map((t) => (
                    <EventRow key={t.id} tournament={t} playerCount={counts[t.id] ?? 0} />
                  ))}
                </Panel>
              </section>
            )}

            {sections.length === 0 ? (
              <Panel className="p-7 text-center">
                <p className="text-[14px] font-semibold text-ink">
                  No tournaments tonight. Start one in 30 seconds.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!user || user.isGuest) openAuthModal("signup");
                    else setCreateOpen(true);
                  }}
                  className="koala-btn-amber mt-4 min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold"
                >
                  Start an event
                </button>
              </Panel>
            ) : (
              sections.map((section) => (
                <section key={section.title}>
                  <h2 className="mb-2 text-[12.5px] font-bold text-ink-2">
                    {section.title}
                  </h2>
                  <Panel className="divide-y divide-line overflow-hidden">
                    {section.items.map((t) => (
                      <EventRow
                        key={t.id}
                        tournament={t}
                        playerCount={counts[t.id] ?? 0}
                      />
                    ))}
                  </Panel>
                </section>
              ))
            )}
          </div>
        )}

        {user && !user.isGuest && (
          <div className="mt-8 border-t border-line pt-4 text-right text-[12px] text-muted">
            <a
              href="/api/tournaments/my-data"
              className="font-semibold hover:text-ink"
            >
              Export my tournament data
            </a>
          </div>
        )}
      </div>
    </AppShell>
  );
}
