"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  CREW_ROLE_CARDS,
  formatRelativeAge,
  PAIRING_METHODS,
  type CrewRole,
  type PairingIntent,
  type PairingMethod,
  type PairingPreviewResult,
  type PublishChecklistItem,
  type RoundChooserOption,
  type TournamentAuditEntry,
  type TournamentEntry,
  type TournamentTable,
} from "@/lib/tournaments";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { ErrorBanner, Panel } from "../lobby/LobbyBits";
import { HandleAutocompleteInput } from "../HandleAutocompleteInput";

interface DirectorBundle {
  checklist: PublishChecklistItem[];
  pairing: {
    roundNumber: number;
    pendingTablesCount: number;
    chooserOptions: RoundChooserOption[];
    preview: PairingPreviewResult;
    activeEntries: TournamentEntry[];
  } | null;
  audit: TournamentAuditEntry[];
}

export function DirectorPanel({
  room,
  myRole,
  onRefresh,
  onOpenScoreSheet,
  onFinish,
  onPublish,
}: {
  room: TournamentRoomSnapshot;
  myRole: CrewRole;
  onRefresh: () => Promise<void>;
  onOpenScoreSheet: (table: TournamentTable) => void;
  onFinish: () => void;
  onPublish: () => void;
}) {
  const router = useRouter();
  const t = room.tournament;
  const slug = t.slug;
  const canPairOrManage = myRole === "host" || myRole === "director";

  const [bundle, setBundle] = useState<DirectorBundle | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [selectedIntent, setSelectedIntent] = useState<PairingIntent>(t.intent);
  const [allowRepeat, setAllowRepeat] = useState(false);
  const [byePlacement, setByePlacement] = useState<"lowest_no_bye" | "top_down">("lowest_no_bye");
  const [gibsonize, setGibsonize] = useState(true);
  const [methodOverride, setMethodOverride] = useState<"" | PairingMethod>("");
  const [factorValue, setFactorValue] = useState(2);
  const [fontesSize, setFontesSize] = useState(6);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [earlyPair, setEarlyPair] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [manualMode, setManualMode] = useState(false);
  const [manualPairs, setManualPairs] = useState<Array<{ p1UserId: string; p2UserId: string }>>([]);
  const [manualByeUserIds, setManualByeUserIds] = useState<string[]>([]);
  const [pickedUserId, setPickedUserId] = useState<string | null>(null);
  const [finishArmed, setFinishArmed] = useState(false);

  const [activeTool, setActiveTool] = useState<
    "add_player" | "crew" | "door" | "announce" | "audit" | null
  >(null);
  const toggleTool = (tool: "add_player" | "crew" | "door" | "announce" | "audit") =>
    setActiveTool((cur) => (cur === tool ? null : tool));

  const [addHandle, setAddHandle] = useState("");
  const [crewHandle, setCrewHandle] = useState("");
  const [crewRole, setCrewRole] = useState<CrewRole>("steward");
  const [doorSearch, setDoorSearch] = useState("");
  const [walkInInput, setWalkInInput] = useState("");
  const [removeConfirmUserId, setRemoveConfirmUserId] = useState<string | null>(null);
  const [removeReason, setRemoveReason] = useState("");
  const [announceText, setAnnounceText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDirectorData = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        intent: selectedIntent,
        allowRepeat: allowRepeat ? "1" : "0",
        byePlacement,
        gibsonize: gibsonize ? "1" : "0",
        ...(methodOverride ? { method: methodOverride } : {}),
        ...(methodOverride === "factor" ? { factor: String(factorValue) } : {}),
        ...(methodOverride === "initial_fontes" ? { fontesSize: String(fontesSize) } : {}),
      });
      const res = await fetch(`/api/tournaments/${slug}/director?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as DirectorBundle;
      setBundle(data);
    } catch {
      // Ignore transient errors.
    }
  }, [allowRepeat, byePlacement, factorValue, fontesSize, gibsonize, methodOverride, selectedIntent, slug]);

  useEffect(() => {
    void loadDirectorData();
  }, [loadDirectorData, room.tournament.revision]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const callDirector = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/tournaments/${slug}/director`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Director action failed.");
        return false;
      }
      await onRefresh();
      await loadDirectorData();
      return true;
    } catch {
      setError("Network error.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const seatPlayer = async (tableNumber: number, targetUserId?: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/tournaments/${slug}/tables/${tableNumber}/result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seat_player", targetUserId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not seat player.");
        return;
      }
      await onRefresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  };

  const openManualFromPreview = () => {
    const preview = bundle?.pairing?.preview;
    if (preview) {
      setManualPairs(
        preview.tables.map((tbl) => ({
          p1UserId: tbl.p1UserId,
          p2UserId: tbl.p2UserId,
        })),
      );
      setManualByeUserIds(
        preview.byeUsers?.length
          ? preview.byeUsers.map((b) => b.userId)
          : preview.byeUser
            ? [preview.byeUser.userId]
            : [],
      );
    }
    setPickedUserId(null);
    setManualMode(true);
  };

  const currentRoundTables = room.tables.filter((tbl) => tbl.roundNumber === t.currentRound);
  const graceMs = t.where === "online" ? 180_000 : 300_000;
  const currentRoundPublishedAt =
    room.rounds.find((r) => r.roundNumber === t.currentRound)?.publishedAt;
  const attentionTables = currentRoundTables.filter((tbl) => {
    if (tbl.status === "disputed" || Boolean(tbl.escalatedAt)) return true;
    if (tbl.status === "waiting" || tbl.status === "half_seated") {
      const startAt = currentRoundPublishedAt ?? tbl.updatedAt;
      return now - startAt >= graceMs;
    }
    return false;
  });
  const completedInRound = currentRoundTables.filter((tbl) => tbl.status === "recorded").length;
  const activeCount = room.entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  ).length;
  const previousRound =
    t.currentRound > 1
      ? room.rounds.find((r) => r.roundNumber === t.currentRound - 1)
      : null;

  const placedIds = new Set<string>();
  for (const p of manualPairs) {
    placedIds.add(p.p1UserId);
    placedIds.add(p.p2UserId);
  }
  for (const id of manualByeUserIds) placedIds.add(id);
  const unplacedEntries = (bundle?.pairing?.activeEntries ?? []).filter(
    (e) => !placedIds.has(e.userId),
  );
  const entryById = new Map(room.entries.map((e) => [e.userId, e]));

  const handleManualPick = (userId: string) => {
    if (!pickedUserId) {
      setPickedUserId(userId);
      return;
    }
    if (pickedUserId === userId) {
      setPickedUserId(null);
      return;
    }
    setManualPairs((prev) => [...prev, { p1UserId: pickedUserId, p2UserId: userId }]);
    setPickedUserId(null);
  };

  const toolClass = (active: boolean) =>
    active
      ? "inline-flex min-h-[38px] items-center rounded-[6px] border border-transparent bg-gold px-3.5 text-[12.5px] font-bold whitespace-nowrap text-[#201806] transition hover:bg-gold"
      : "inline-flex min-h-[38px] items-center rounded-[6px] border border-gold-ink/40 px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-gold-ink transition hover:bg-gold/10";

  return (
    <div className="space-y-4 px-4 py-4">
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Attention first — problems outrank everything else */}
      {attentionTables.length > 0 && (
        <Panel className="divide-y divide-line overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-3 text-[14px] font-bold text-ink">
            <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
            Needs attention
            <span className="ml-0.5 rounded-full bg-gold/20 px-2 py-0.5 text-[11.5px] tabular-nums text-gold-ink">
              {attentionTables.length}
            </span>
          </div>
          {attentionTables.map((tbl) => (
            <div
              key={tbl.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]"
            >
              <div className="min-w-0">
                <div className="font-bold text-ink">
                  Table {tbl.tableNumber} · @{tbl.seats[0]?.handle} vs @{tbl.seats[1]?.handle}
                </div>
                <div className="text-[12px] text-muted">
                  {(() => {
                    const graceMs = t.where === "online" ? 180_000 : 300_000;
                    const roundStartAt =
                      room.rounds.find((r) => r.roundNumber === tbl.roundNumber)?.publishedAt ??
                      tbl.updatedAt;
                    const graceExpired =
                      (tbl.status === "waiting" || tbl.status === "half_seated") &&
                      now - roundStartAt >= graceMs;
                    if (tbl.status === "disputed") {
                      return `Flagged: ${tbl.dispute?.category.replace("_", " ")}`;
                    }
                    if (tbl.escalatedAt) {
                      return `Director asked ${formatRelativeAge(tbl.escalatedAt)}${graceExpired ? " · Grace expired" : ""}`;
                    }
                    if (graceExpired) {
                      return "Grace expired · ready to assign or forfeit";
                    }
                    return tbl.status === "half_seated" ? "1 seated · waiting" : "Waiting for seats";
                  })()}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {canPairOrManage &&
                  (tbl.status === "waiting" || tbl.status === "half_seated") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void seatPlayer(tbl.tableNumber)}
                      className="min-h-[38px] cursor-pointer rounded-[6px] border border-gold-ink/40 px-3 text-[12px] font-bold whitespace-nowrap text-gold-ink transition hover:bg-gold/10 disabled:opacity-50"
                    >
                      Seat both
                    </button>
                  )}
                {myRole !== "steward" && (
                  <button
                    type="button"
                    onClick={() => onOpenScoreSheet(tbl)}
                    className="min-h-[38px] cursor-pointer rounded-[6px] border border-gold-ink/40 px-3 text-[12px] font-bold whitespace-nowrap text-gold-ink transition hover:bg-gold/10"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))}
        </Panel>
      )}

      {/* Draft readiness checklist — before entrants while setting up */}
      {t.status === "draft" && bundle && (
        <Panel className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-ink">Readiness checklist</h2>
            {canPairOrManage && (
              <button
                type="button"
                onClick={onPublish}
                className="koala-btn-amber min-h-[40px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold"
              >
                Ready to publish
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {bundle.checklist.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center justify-between rounded-[8px] border border-line bg-rail px-3 py-2 text-[12.5px] hover:bg-surface-2"
              >
                <span className="text-ink-2">{item.label}</span>
                <span className={item.ok ? "font-bold text-emerald-ink" : "font-bold text-gold-ink"}>
                  {item.ok ? "Ready" : "Fix"}
                </span>
              </Link>
            ))}
          </div>
        </Panel>
      )}

      {/* Entrants (Woogles Director Tools pattern) */}
      <Panel className="overflow-hidden">
        {t.divisions.map((div) => {
          const members = room.entries.filter(
            (e) =>
              e.divisionId === div.id &&
              e.status !== "withdrawn" &&
              e.status !== "removed",
          );
          return (
            <div key={div.id}>
              <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-2.5 text-[13.5px] font-bold text-ink">
                <span>{div.name}</span>
                <span className="text-[11.5px] font-semibold tabular-nums text-muted-2">
                  {members.length} entrants
                </span>
              </div>
              {members.length === 0 ? (
                <p className="px-4 py-3 text-[12.5px] text-muted">No players yet.</p>
              ) : (
                <div className="py-1.5">
                  {members.map((e) => (
                    <div key={e.id} className="px-4 py-1 text-[14px] text-ink-2">
                      {e.name}{" "}
                      <span className="text-muted">
                        ({e.wins}–{e.losses})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </Panel>

      {/* 5-Row Director Run Sheet (Section 8.4 — no 18-button toolbox) */}
      <Panel className="divide-y divide-line overflow-hidden">
        <div className="flex items-center justify-between border-b border-line bg-surface-2 px-4 py-3">
          <span className="text-[14px] font-bold text-ink">Run sheet</span>
          <span className="rounded-full bg-wash px-2 py-0.5 text-[11px] font-bold text-ink-3 capitalize">
            {myRole}
          </span>
        </div>

        {/* Row 1: Entries */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] sm:px-5">
          <div>
            <span className="font-semibold text-ink">Entries</span>
            <span className="ml-2 text-muted">
              {activeCount} of {t.capacity} entered
            </span>
          </div>
          {canPairOrManage && t.status !== "archived" && (
            <button
              type="button"
              aria-expanded={activeTool === "add_player"}
              onClick={() => toggleTool("add_player")}
              className="min-h-[38px] cursor-pointer rounded-[6px] border border-gold-ink/40 px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-gold-ink transition hover:bg-gold/10"
            >
              {activeTool === "add_player" ? "Close" : "Add player"}
            </button>
          )}
        </div>

        {/* Row 2: Previous round */}
        {previousRound && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] sm:px-5">
            <div>
              <span className="font-semibold text-ink">Round {previousRound.roundNumber}</span>
              <span className="ml-2 text-muted">
                {previousRound.completedTables} of {previousRound.totalTables} complete
              </span>
            </div>
            <span className="text-[12px] font-medium text-muted">
              {previousRound.status === "complete" ? "Complete" : "Pending"}
            </span>
          </div>
        )}

        {/* Row 3: Current round */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gold/[0.07] px-4 py-3 text-[13px] sm:px-5">
          <div>
            <span className="font-semibold text-ink">
              {t.currentRound > 0 ? `Round ${t.currentRound}` : "Round 1"}
            </span>
            <span className="ml-2 text-muted">
              {t.currentRound > 0
                ? `${completedInRound} of ${currentRoundTables.length} tables finished`
                : "Not paired"}
            </span>
            {currentRoundTables.length > 0 && (
              <div className="mt-1.5 h-[5px] w-44 max-w-full overflow-hidden rounded-full bg-wash" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#c9962e] to-[#f2c14e] transition-all duration-500"
                  style={{
                    width: `${Math.round((completedInRound / Math.max(1, currentRoundTables.length)) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>
          {canPairOrManage && (
            t.currentRound === 0 && t.status === "registration" ? (
              <button
                type="button"
                aria-expanded={chooserOpen}
                onClick={() => setChooserOpen((v) => !v)}
                className="koala-btn-amber min-h-[36px] cursor-pointer rounded-[9px] px-3.5 text-[12px] font-extrabold"
              >
                Pair round 1
              </button>
            ) : currentRoundTables.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const target =
                    attentionTables[0] ??
                    currentRoundTables.find((tbl) => !tbl.isBye) ??
                    currentRoundTables[0];
                  if (target) onOpenScoreSheet(target);
                }}
                className="min-h-[38px] cursor-pointer rounded-[6px] border border-gold-ink/40 px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-gold-ink transition hover:bg-gold/10"
              >
                Post result
              </button>
            ) : null
          )}
        </div>

        {/* Row 4: Next round */}
        {t.currentRound > 0 && t.currentRound < t.totalRounds && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] sm:px-5">
            <div>
              <span className="font-semibold text-ink">Round {t.currentRound + 1}</span>
              <span className="ml-2 text-muted">Not paired</span>
            </div>
            {canPairOrManage && t.status === "live" && (
              <button
                type="button"
                aria-expanded={chooserOpen}
                onClick={() => setChooserOpen((v) => !v)}
                className="koala-btn-amber min-h-[36px] cursor-pointer rounded-[9px] px-3.5 text-[12px] font-extrabold"
              >
                Pair
              </button>
            )}
          </div>
        )}

        {/* Row 5: Finish */}
        {(
          <div className="px-4 py-3 text-[13px] sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-ink">Finish</span>
                <span className="ml-2 text-muted">
                  {t.status === "final"
                    ? "Provisional (24h)"
                    : t.status === "archived"
                      ? "Archived"
                      : t.status === "paused"
                        ? "Paused"
                        : `${t.currentRound} of ${t.totalRounds} rounds`}
                </span>
              </div>
              {canPairOrManage && (t.status === "live" || t.status === "paused") && (
                <button
                  type="button"
                  onClick={() => {
                    if (!finishArmed) {
                      setFinishArmed(true);
                      return;
                    }
                    setFinishArmed(false);
                    onFinish();
                  }}
                  className={`min-h-[38px] cursor-pointer rounded-[6px] border px-3.5 text-[12.5px] font-semibold whitespace-nowrap transition ${
                    finishArmed
                      ? "border-crimson/50 bg-crimson/10 text-crimson-ink hover:bg-crimson/20"
                      : "border-gold-ink/40 text-gold-ink hover:bg-gold/10"
                  }`}
                >
                  {finishArmed ? "Confirm finish" : "Finish event"}
                </button>
              )}
              {canPairOrManage && t.status === "final" && (
                <button
                  type="button"
                  onClick={() => setReopenOpen((v) => !v)}
                  className="min-h-[38px] cursor-pointer rounded-[6px] border border-gold-ink/40 px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-gold-ink transition hover:bg-gold/10"
                >
                  {reopenOpen ? "Close" : "Reopen event"}
                </button>
              )}
            </div>
            {reopenOpen && canPairOrManage && t.status === "final" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!reopenReason.trim()) return;
                  const ok = await callDirector({
                    action: "reopen",
                    reason: reopenReason.trim(),
                  });
                  if (ok) {
                    setReopenReason("");
                    setReopenOpen(false);
                  }
                }}
                className="mt-2.5 flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Reason for reopening..."
                  className="min-h-[40px] min-w-[200px] flex-1 rounded-[8px] border border-line-strong bg-rail px-3 text-[16px] text-ink focus:border-gold focus:outline-none sm:text-[13px]"
                />
                <button
                  type="submit"
                  disabled={busy || !reopenReason.trim()}
                  className="min-h-[40px] cursor-pointer rounded-[8px] border border-gold/40 bg-gold/10 px-3.5 text-[12px] font-bold text-gold-ink disabled:opacity-50"
                >
                  Confirm reopen
                </button>
              </form>
            )}
          </div>
        )}
      </Panel>

      {/* Inline Add Player (Flow F6) */}
      {activeTool === "add_player" && (
        <Panel className="p-4">
          <div className="text-[13px] font-bold text-ink">Add player by handle</div>
          <div className="mt-2 flex gap-2">
            <HandleAutocompleteInput
              value={addHandle}
              onChange={setAddHandle}
              placeholder="@handle"
              disabled={busy}
              wrapperClassName="flex-1"
              className="min-h-[42px] w-full rounded-[10px] border border-line-strong bg-rail px-3 text-[16px] text-ink focus:border-gold focus:outline-none sm:text-[13px]"
              ariaLabel="Player handle"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const ok = await callDirector({ action: "add_player", handle: addHandle });
                if (ok) {
                  setAddHandle("");
                  setActiveTool(null);
                }
              }}
              className="koala-btn-amber min-h-[42px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold"
            >
              Add
            </button>
          </div>
        </Panel>
      )}

      {/* Pairing Chooser + Draw Preview + Manual Pairing (Flows D2–D5, F2) */}
      {chooserOpen && bundle?.pairing && (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-3">
            <div>
              <h3 className="text-[14px] font-bold text-ink">
                Pair round {bundle.pairing.roundNumber}
              </h3>
              {bundle.pairing.pendingTablesCount > 0 && (
                <p className="mt-0.5 text-[12px] text-muted">
                  {bundle.pairing.pendingTablesCount} table
                  {bundle.pairing.pendingTablesCount === 1 ? "" : "s"} still playing. Their
                  results will count when posted.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setChooserOpen(false)}
              className="min-h-[36px] cursor-pointer rounded-[6px] border border-line bg-surface px-3 text-[12px] font-bold whitespace-nowrap text-ink transition hover:bg-surface-3"
            >
              Close
            </button>
          </div>
          <div className="p-4">

          {!manualMode ? (
            <>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {bundle.pairing.chooserOptions.map((opt) => (
                  <button
                    key={opt.intent}
                    type="button"
                    aria-pressed={selectedIntent === opt.intent}
                    disabled={opt.disabled}
                    onClick={() => {
                      setSelectedIntent(opt.intent);
                      setAllowRepeat(false);
                    }}
                    className={`cursor-pointer rounded-[12px] border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      selectedIntent === opt.intent
                        ? "border-gold bg-surface-3"
                        : "border-line bg-rail hover:bg-surface-2"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-ink">{opt.title}</span>
                      {opt.recommended && (
                        <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10.5px] font-bold text-gold-ink">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[12px] text-muted">
                      {opt.disabledReason ?? opt.tradeoff}
                    </p>
                    {opt.twoRoundLines.map((line, idx) => (
                      <div key={idx} className="mt-1 text-[11.5px] text-ink-3">
                        {line}
                      </div>
                    ))}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={openManualFromPreview}
                  className="cursor-pointer rounded-[12px] border border-line bg-rail p-3.5 text-left transition hover:bg-surface-2"
                >
                  <div className="text-[13.5px] font-bold text-ink">
                    I&apos;ll set the pairings
                  </div>
                  <p className="mt-1 text-[12px] text-muted">
                    Tap players to pair tables manually or assign the bye.
                  </p>
                </button>
              </div>

              {/* Preview the draw */}
              <div className="mt-4 rounded-[12px] border border-line bg-rail p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13px] font-bold text-ink">
                    Preview: {bundle.pairing.preview.tables.length} tables
                    {(bundle.pairing.preview.byeUsers?.length ?? 0) > 0
                      ? ` · ${bundle.pairing.preview.byeUsers.length} ${
                          bundle.pairing.preview.byeUsers.length === 1 ? "bye" : "byes"
                        }`
                      : bundle.pairing.preview.byeUser
                        ? " · 1 bye"
                        : ""}
                    {bundle.pairing.preview.repeats.length > 0
                      ? ` · ${bundle.pairing.preview.repeats.length} repeat`
                      : ""}
                  </div>
                  <button
                    type="button"
                    onClick={openManualFromPreview}
                    className="inline-flex min-h-[32px] items-center rounded-[6px] border border-gold-ink/40 px-2.5 text-[12px] font-semibold whitespace-nowrap text-gold-ink transition hover:bg-gold/10"
                  >
                    Edit tables
                  </button>
                </div>

                <div className="mt-2.5 space-y-1.5 text-[12.5px]">
                  {bundle.pairing.preview.tables.map((tbl) => (
                    <div
                      key={tbl.tableNumber}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-surface px-3 py-2"
                    >
                      <span>
                        Table {tbl.tableNumber}
                        {t.divisions.length > 1 && tbl.divisionId
                          ? ` · ${t.divisions.find((d) => d.id === tbl.divisionId)?.name ?? ""}`
                          : ""}{" "}
                        · @{tbl.p1Handle} ({tbl.p1Firsts} 1st) vs @{tbl.p2Handle} ({tbl.p2Firsts}{" "}
                        1st)
                      </span>
                      {tbl.isRepeat && (
                        <span className="font-bold text-gold-ink">
                          Rematch · round {tbl.repeatRound}
                        </span>
                      )}
                    </div>
                  ))}
                  {(bundle.pairing.preview.byeUsers?.length
                    ? bundle.pairing.preview.byeUsers
                    : bundle.pairing.preview.byeUser
                      ? [bundle.pairing.preview.byeUser]
                      : []
                  ).map((bye) => (
                    <div
                      key={bye.userId}
                      className="rounded-[8px] bg-surface px-3 py-2 text-muted"
                    >
                      Sitting out: @{bye.handle} (+1 pt)
                    </div>
                  ))}
                </div>

                {bundle.pairing.preview.scheduleRounds.length > 1 &&
                  bundle.pairing.preview.scheduleMatrix.length > 0 && (
                    <div className="mt-4">
                      <div className="text-[13px] font-bold text-ink">Round-by-round schedule</div>
                      <p className="mt-0.5 text-[12px] leading-snug text-muted">
                        Simulated with the higher-rated player winning each game — a planning
                        view, not a promise.
                      </p>
                      <div className="mt-2 overflow-x-auto rounded-[10px] border border-line bg-surface">
                        <table className="w-full min-w-[560px] text-[12px]">
                          <thead>
                            <tr className="bg-rail/70 text-left text-[10.5px] font-semibold tracking-[0.1em] text-muted-2 uppercase">
                              <th className="px-3 py-2 font-semibold">#</th>
                              <th className="px-2 py-2 font-semibold">Player</th>
                              {bundle.pairing.preview.scheduleRounds.map((rn) => (
                                <th key={rn} className="px-2 py-2 text-center font-semibold">
                                  R{rn}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {bundle.pairing.preview.scheduleMatrix.map((row) => (
                              <tr key={row.userId} className="hover:bg-surface-2/60">
                                <td className="px-3 py-1.5 tabular-nums text-muted">{row.seed}</td>
                                <td className="max-w-[170px] px-2 py-1.5">
                                  <span
                                    title={row.name}
                                    className="block truncate font-medium text-ink-2"
                                  >
                                    @{row.handle}
                                  </span>
                                </td>
                                {row.cells.map((cell) => (
                                  <td
                                    key={cell.roundNumber}
                                    className="px-2 py-1.5 text-center whitespace-nowrap"
                                  >
                                    {cell.isBye ? (
                                      <span className="rounded-full bg-wash px-1.5 py-px text-[10px] font-bold text-muted">
                                        Bye
                                      </span>
                                    ) : cell.opponentHandle ? (
                                      <span
                                        title={cell.opponentName ?? undefined}
                                        className={
                                          cell.isRepeat
                                            ? "font-bold text-gold-ink"
                                            : "text-ink-2"
                                        }
                                      >
                                        {cell.isFirst && (
                                          <span className="mr-0.5 font-bold text-emerald-ink">
                                            1st
                                          </span>
                                        )}
                                        {cell.opponentSeed}. @{cell.opponentHandle}
                                      </span>
                                    ) : (
                                      <span className="text-faint">—</span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                {bundle.pairing.preview.hasBlocker && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-gold/40 bg-gold/10 px-3 py-2 text-[12.5px] text-ink">
                    <span>{bundle.pairing.preview.blockerMessage}</span>
                    <button
                      type="button"
                      onClick={() => setAllowRepeat(true)}
                      className="cursor-pointer font-bold text-gold-ink underline"
                    >
                      Allow repeat
                    </button>
                  </div>
                )}

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    className="cursor-pointer text-[12px] font-semibold text-muted hover:text-ink"
                  >
                    {advancedOpen ? "Hide Advanced" : "Advanced"}
                  </button>
                  {advancedOpen && (
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-[12.5px] text-ink-2">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={allowRepeat}
                          onChange={(e) => setAllowRepeat(e.target.checked)}
                        />
                        Allow repeat pairings
                      </label>
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={gibsonize}
                          onChange={(e) => setGibsonize(e.target.checked)}
                        />
                        Gibsonize final-round lock
                      </label>
                      <label className="flex items-center gap-2">
                        <span>Bye:</span>
                        <select
                          value={byePlacement}
                          onChange={(e) =>
                            setByePlacement(
                              e.target.value === "top_down" ? "top_down" : "lowest_no_bye",
                            )
                          }
                          className="min-h-[32px] rounded-[6px] border border-line bg-rail px-2 text-[12px] text-ink"
                        >
                          <option value="lowest_no_bye">Lowest without bye</option>
                          <option value="top_down">Highest without bye</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-2">
                        <span>Method:</span>
                        <select
                          value={methodOverride}
                          onChange={(e) => setMethodOverride(e.target.value as "" | PairingMethod)}
                          className="min-h-[32px] rounded-[6px] border border-line bg-rail px-2 text-[12px] text-ink"
                        >
                          <option value="">Schedule / intent default</option>
                          {PAIRING_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m.replace(/_/g, " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      {methodOverride === "factor" && (
                        <label className="flex items-center gap-2">
                          <span>Factor:</span>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={factorValue}
                            onChange={(e) => setFactorValue(Number(e.target.value))}
                            className="min-h-[32px] w-[60px] rounded-[6px] border border-line bg-rail px-2 text-[12px] tabular-nums text-ink"
                          />
                        </label>
                      )}
                      {methodOverride === "initial_fontes" && (
                        <label className="flex items-center gap-2">
                          <span>Group size:</span>
                          <input
                            type="number"
                            min={3}
                            max={16}
                            value={fontesSize}
                            onChange={(e) => setFontesSize(Number(e.target.value))}
                            className="min-h-[32px] w-[60px] rounded-[6px] border border-line bg-rail px-2 text-[12px] tabular-nums text-ink"
                          />
                        </label>
                      )}
                      {bundle.pairing.pendingTablesCount > 0 && (
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={earlyPair}
                            onChange={(e) => setEarlyPair(e.target.checked)}
                          />
                          Confirm early pairing ({bundle.pairing.pendingTablesCount} playing)
                        </label>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || bundle.pairing.preview.hasBlocker}
                    onClick={async () => {
                      const ok = await callDirector({
                        action: "publish_round",
                        intent: selectedIntent,
                        allowRepeat,
                        earlyPair: earlyPair || bundle.pairing!.pendingTablesCount === 0,
                        advanced: {
                          byePlacement,
                          gibsonize,
                          ...(methodOverride ? { method: methodOverride } : {}),
                          ...(methodOverride === "factor" ? { factor: factorValue } : {}),
                          ...(methodOverride === "initial_fontes"
                            ? { fontesSize }
                            : {}),
                        },
                      });
                      if (ok) setChooserOpen(false);
                    }}
                    className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold disabled:opacity-50"
                  >
                    Publish draw
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Manual tap-to-pair editor (Flow D5) */
            <div className="mt-4 space-y-4">
              <p className="text-[12.5px] text-muted">
                Tap two players to make a table, or tap one and choose Bye.
                {pickedUserId ? (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={() => setPickedUserId(null)}
                      className="cursor-pointer font-bold text-gold-ink underline underline-offset-2"
                    >
                      Pairing @{entryById.get(pickedUserId)?.handle} &mdash; cancel
                    </button>
                  </>
                ) : null}
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="text-[12.5px] font-bold text-ink-2">
                    Unplaced players ({unplacedEntries.length})
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {unplacedEntries.map((e) => (
                      <div
                        key={e.userId}
                        className="flex items-center justify-between gap-2 rounded-[8px] border border-line bg-rail px-3 py-2 text-[12.5px]"
                      >
                        <button
                          type="button"
                          aria-pressed={pickedUserId === e.userId}
                          onClick={() => handleManualPick(e.userId)}
                          className={`flex-1 cursor-pointer text-left font-bold ${
                            pickedUserId === e.userId ? "text-gold-ink" : "text-ink"
                          }`}
                        >
                          @{e.handle} ({e.firsts} 1st)
                        </button>
                        <button
                          type="button"
                          aria-pressed={manualByeUserIds.includes(e.userId)}
                          onClick={() => {
                            setManualByeUserIds((prev) =>
                              prev.includes(e.userId) ? prev : [...prev, e.userId],
                            );
                            setPickedUserId(null);
                          }}
                          className="cursor-pointer rounded-[6px] border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted hover:text-ink"
                        >
                          Bye
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[12.5px] font-bold text-ink-2">
                    Tables ({manualPairs.length})
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {manualPairs.map((pair, idx) => {
                      const e1 = entryById.get(pair.p1UserId);
                      const e2 = entryById.get(pair.p2UserId);
                      return (
                        <div
                          key={`${pair.p1UserId}_${pair.p2UserId}`}
                          className="flex items-center justify-between gap-2 rounded-[8px] border border-line bg-rail px-3 py-2 text-[12.5px]"
                        >
                          <span>
                            T{idx + 1} · @{e1?.handle} vs @{e2?.handle}
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setManualPairs((prev) =>
                                  prev.map((p, i) =>
                                    i === idx
                                      ? { p1UserId: p.p2UserId, p2UserId: p.p1UserId }
                                      : p,
                                  ),
                                )
                              }
                              className="cursor-pointer text-[11px] font-semibold text-muted hover:text-ink"
                            >
                              Swap seats
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setManualPairs((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="cursor-pointer text-[11px] font-semibold text-crimson-ink"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {manualByeUserIds.map((byeId) => (
                      <div
                        key={byeId}
                        className="flex items-center justify-between rounded-[8px] border border-line bg-rail px-3 py-2 text-[12.5px]"
                      >
                        <span>Bye · @{entryById.get(byeId)?.handle}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setManualByeUserIds((prev) => prev.filter((id) => id !== byeId))
                          }
                          className="cursor-pointer text-[11px] font-semibold text-crimson-ink"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy || unplacedEntries.length > 0}
                  onClick={async () => {
                    const ok = await callDirector({
                      action: "publish_round",
                      intent: selectedIntent,
                      allowRepeat: true,
                      earlyPair: true,
                      manualPairs,
                      byeUserIds: manualByeUserIds,
                      byeUserId: manualByeUserIds[0] ?? null,
                    });
                    if (ok) {
                      setManualMode(false);
                      setChooserOpen(false);
                    }
                  }}
                  className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold disabled:opacity-50"
                >
                  Publish draw
                </button>
                {unplacedEntries.length > 0 ? (
                  <span className="text-[12px] text-muted">
                    {unplacedEntries.length} player{unplacedEntries.length === 1 ? "" : "s"} still
                    unplaced
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setManualMode(false)}
                  className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-[13px] font-bold text-ink-2"
                >
                  Back to chooser
                </button>
              </div>
            </div>
          )}
          </div>
        </Panel>
      )}

      {/* More tools — Woogles outline-button grid */}
      <section>
        <div className="mb-2 text-[12px] font-bold text-muted-2">
          More tools
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/tournaments/${t.slug}/settings`} className={toolClass(false)}>
            Event settings
          </Link>
          <Link href={`/tournaments/${t.slug}/scorecards`} className={toolClass(false)}>
            Scorecards
          </Link>
          <button type="button" aria-expanded={activeTool === "crew"} onClick={() => toggleTool("crew")} className={toolClass(activeTool === "crew")}>
            Crew ({t.crew.length})
          </button>
          <button type="button" aria-expanded={activeTool === "door"} onClick={() => toggleTool("door")} className={toolClass(activeTool === "door")}>
            Door list
          </button>
          <button type="button" onClick={() => window.print()} className={toolClass(false)}>
            Print cards
          </button>
          <button type="button" aria-expanded={activeTool === "announce"} onClick={() => toggleTool("announce")} className={toolClass(activeTool === "announce")}>
            Announce
          </button>
          {canPairOrManage && (t.status === "live" || t.status === "paused") && (
            <button
              type="button"
              onClick={() =>
                void callDirector({ action: t.status === "paused" ? "resume" : "pause" })
              }
              className={toolClass(false)}
            >
              {t.status === "paused" ? "Resume event" : "Pause event"}
            </button>
          )}
          <button type="button" aria-expanded={activeTool === "audit"} onClick={() => toggleTool("audit")} className={toolClass(activeTool === "audit")}>
            Audit log
          </button>
          {canPairOrManage &&
            t.currentRound > 0 &&
            !currentRoundTables.some((tbl) => tbl.status === "live" || (tbl.status === "recorded" && !tbl.isBye)) && (
              <button
                type="button"
                onClick={() =>
                  void callDirector({
                    action: "repair_round",
                    reason: "Re-pair requested before start",
                  })
                }
                className="inline-flex min-h-[38px] items-center rounded-[6px] border border-crimson/50 px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-crimson-ink transition hover:bg-crimson/10"
              >
                Re-pair round
              </button>
            )}
          {canPairOrManage && t.recurrence && t.recurrence !== "none" && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const res = await fetch(`/api/tournaments/${slug}/director`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "create_next_occurrence" }),
                });
                const d = (await res.json()) as { tournament?: { slug: string } };
                if (res.ok && d.tournament) {
                  router.push(`/tournaments/${d.tournament.slug}`);
                }
              }}
              className={toolClass(false)}
            >
              Next occurrence
            </button>
          )}
        </div>
      </section>


      {/* Crew Sheet (Flow B9) */}
      {activeTool === "crew" && (
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#eecf7d] to-[#dfa92e] px-4 py-3">
            <div className="text-[15px] font-bold text-[#2a1e05]">Crew sheet</div>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="min-h-[34px] cursor-pointer rounded-[6px] border border-[#2a1e05]/30 bg-white/40 px-3 text-[12px] font-bold text-[#2a1e05] transition hover:bg-white/70"
            >
              Close
            </button>
          </div>
          <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CREW_ROLE_CARDS.map((card) => (
              <div key={card.role} className="rounded-[10px] border border-line bg-rail p-3">
                <div className="text-[12.5px] font-bold text-ink">{card.title}</div>
                <div className="mt-0.5 text-[11.5px] text-muted">{card.summary}</div>
              </div>
            ))}
          </div>
          <div className="divide-y divide-line rounded-[10px] border border-line bg-rail">
            {t.crew.map((member) => (
              <div
                key={member.userId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[12.5px]"
              >
                <div>
                  <span className="font-bold text-ink">{member.name}</span>{" "}
                  <span className="text-muted">@{member.handle}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-wash px-2.5 py-0.5 text-[11px] font-bold text-ink-2 capitalize">
                    {member.role}
                  </span>
                  {myRole === "host" && member.userId !== t.hostUserId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void callDirector({ action: "remove_crew", targetUserId: member.userId })
                      }
                      className="cursor-pointer text-[11.5px] font-semibold text-crimson-ink hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {canPairOrManage && (
            <div className="flex flex-wrap gap-2">
              <HandleAutocompleteInput
                value={crewHandle}
                onChange={setCrewHandle}
                placeholder="@handle"
                disabled={busy}
                wrapperClassName="min-w-0 flex-1"
                className="min-h-[40px] w-full rounded-[8px] border border-line-strong bg-rail px-3 text-[12.5px] text-ink"
                ariaLabel="Crew handle"
              />
              <select
                value={crewRole}
                onChange={(e) => setCrewRole(e.target.value as CrewRole)}
                className="min-h-[40px] rounded-[8px] border border-line-strong bg-rail px-2.5 text-[12.5px] font-semibold text-ink"
              >
                <option value="director">Director</option>
                <option value="steward">Steward</option>
                <option value="scorekeeper">Scorekeeper</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const ok = await callDirector({
                    action: "add_crew",
                    handle: crewHandle,
                    role: crewRole,
                  });
                  if (ok) setCrewHandle("");
                }}
                className="koala-btn-amber min-h-[40px] cursor-pointer rounded-[8px] px-4 text-[12.5px] font-extrabold"
              >
                Add crew
              </button>
            </div>
          )}
          </div>
        </Panel>
      )}

      {/* Door List (Flows C5–C8 for In person / Hybrid) */}
      {activeTool === "door" && (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#eecf7d] to-[#dfa92e] px-4 py-3">
            <div>
              <div className="text-[15px] font-bold text-[#2a1e05]">Door list</div>
              <div className="text-[12px] font-medium text-[#5c470e]">
                {
                  room.entries.filter(
                    (e) => e.status === "checked_in" || e.status === "active",
                  ).length
                }{" "}
                here ·{" "}
                {
                  room.entries.filter(
                    (e) => e.status !== "withdrawn" && e.status !== "removed",
                  ).length
                }{" "}
                total
              </div>
            </div>
            {canPairOrManage && t.currentRound === 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void callDirector({ action: "door_close" })}
                className="min-h-[36px] cursor-pointer rounded-[6px] border border-[#2a1e05]/30 bg-white/40 px-3 text-[12px] font-bold whitespace-nowrap text-[#2a1e05] transition hover:bg-white/70"
              >
                Close door (mark no-shows)
              </button>
            )}
          </div>
          <div className="space-y-4 p-4">

          <input
            type="text"
            value={doorSearch}
            onChange={(e) => setDoorSearch(e.target.value)}
            placeholder="Search player on door list..."
            className="min-h-[40px] w-full rounded-[8px] border border-line-strong bg-rail px-3 text-[12.5px] text-ink"
          />

          <div className="divide-y divide-line rounded-[10px] border border-line bg-rail">
            {room.entries
              .filter((e) => e.status !== "withdrawn" && e.status !== "removed")
              .filter(
                (e) =>
                  !doorSearch.trim() ||
                  e.handleLower.includes(doorSearch.trim().toLowerCase()) ||
                  (e.name.toLowerCase().includes(doorSearch.trim().toLowerCase()) ||
                    e.handle.toLowerCase().includes(doorSearch.trim().toLowerCase())),
              )
              .map((entry) => {
                const isHere = entry.status === "checked_in" || entry.status === "active";
                return (
                  <div
                    key={entry.userId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[12.5px]"
                  >
                    <div>
                      <span title={entry.name} className="font-bold text-ink">@{entry.handle}</span>
                      {entry.status === "no_show" && (
                        <span className="ml-2 font-semibold text-crimson-ink">No-show</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canPairOrManage && removeConfirmUserId === entry.userId ? (
                        <>
                          <input
                            type="text"
                            value={removeReason}
                            onChange={(e) => setRemoveReason(e.target.value)}
                            placeholder="Reason (optional, audit-logged)"
                            className="min-h-[34px] w-[190px] max-w-[60vw] rounded-[8px] border border-line-strong bg-surface px-2.5 text-[12px] text-ink"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              const ok = await callDirector({
                                action: "remove_entry",
                                targetUserId: entry.userId,
                                reason: removeReason.trim() || undefined,
                              });
                              if (ok) {
                                setRemoveConfirmUserId(null);
                                setRemoveReason("");
                              }
                            }}
                            className="min-h-[34px] cursor-pointer rounded-[8px] bg-crimson px-3 text-[11.5px] font-bold text-white disabled:opacity-50"
                          >
                            Confirm remove
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRemoveConfirmUserId(null);
                              setRemoveReason("");
                            }}
                            className="min-h-[34px] cursor-pointer rounded-[8px] border border-line bg-surface px-3 text-[11.5px] font-bold text-muted"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void callDirector({
                                action: "door_toggle_here",
                                targetUserId: entry.userId,
                              })
                            }
                            className={`min-h-[34px] cursor-pointer rounded-[8px] border px-3 text-[11.5px] font-bold ${
                              isHere
                                ? "border-emerald/40 bg-emerald/15 text-emerald-ink"
                                : "border-line bg-surface text-muted"
                            }`}
                          >
                            {isHere ? "Here" : "Not here"}
                          </button>
                          {canPairOrManage && entry.userId !== t.hostUserId && entry.status !== "no_show" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void callDirector({
                                  action: "door_no_show",
                                  targetUserId: entry.userId,
                                })
                              }
                              className="min-h-[34px] cursor-pointer rounded-[8px] border border-line bg-surface px-3 text-[11.5px] font-bold text-muted transition hover:text-ink"
                            >
                              No-show
                            </button>
                          )}
                          {canPairOrManage && entry.userId !== t.hostUserId && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRemoveConfirmUserId(entry.userId);
                                setRemoveReason("");
                              }}
                              className="min-h-[34px] cursor-pointer rounded-[8px] px-2 text-[11.5px] font-bold text-crimson-ink transition hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>

          {canPairOrManage && (
            <div className="flex flex-wrap gap-2">
              <HandleAutocompleteInput
                value={walkInInput}
                onChange={setWalkInInput}
                placeholder="Walk-in @handle or guest name"
                disabled={busy}
                wrapperClassName="min-w-0 flex-1"
                className="min-h-[40px] w-full rounded-[8px] border border-line-strong bg-rail px-3 text-[12.5px] text-ink"
                ariaLabel="Walk-in handle or guest name"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const val = walkInInput.trim();
                  if (!val) return;
                  const ok = await callDirector(
                    val.startsWith("@")
                      ? { action: "door_walk_in", handle: val }
                      : { action: "door_walk_in", guestName: val },
                  );
                  if (ok) setWalkInInput("");
                }}
                className="koala-btn-amber min-h-[40px] cursor-pointer rounded-[8px] px-4 text-[12.5px] font-extrabold"
              >
                Add walk-in
              </button>
            </div>
          )}
          </div>
        </Panel>
      )}

      {activeTool === "announce" && (
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#eecf7d] to-[#dfa92e] px-4 py-3">
            <div className="text-[15px] font-bold text-[#2a1e05]">Post to the room feed</div>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="min-h-[34px] cursor-pointer rounded-[6px] border border-[#2a1e05]/30 bg-white/40 px-3 text-[12px] font-bold text-[#2a1e05] transition hover:bg-white/70"
            >
              Close
            </button>
          </div>
          <div className="flex gap-2 p-4">
            <input
              type="text"
              value={announceText}
              onChange={(e) => setAnnounceText(e.target.value)}
              placeholder="Round 3 starts in 5 minutes..."
              className="min-h-[42px] flex-1 rounded-[10px] border border-line-strong bg-rail px-3 text-[16px] text-ink focus:border-gold focus:outline-none sm:text-[13px]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const ok = await callDirector({ action: "announce", message: announceText });
                if (ok) {
                  setAnnounceText("");
                  setActiveTool(null);
                }
              }}
              className="koala-btn-amber min-h-[42px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold"
            >
              Post
            </button>
          </div>
        </Panel>
      )}

      {activeTool === "audit" && bundle && (
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#eecf7d] to-[#dfa92e] px-4 py-3">
            <span className="text-[15px] font-bold text-[#2a1e05]">
              Audit ledger ({bundle.audit.length})
            </span>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="min-h-[34px] cursor-pointer rounded-[6px] border border-[#2a1e05]/30 bg-white/40 px-3 text-[12px] font-bold text-[#2a1e05] transition hover:bg-white/70"
            >
              Close
            </button>
          </div>
          <div className="divide-y divide-line">
          {bundle.audit.length === 0 ? (
            <div className="p-4 text-[12.5px] text-muted">No audit entries yet.</div>
          ) : (
            bundle.audit.slice(0, 30).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-[12px] sm:px-5"
              >
                <span className="text-ink-2">
                  <strong>@{entry.actorHandle}</strong> ({entry.role}) · {entry.action}
                  {entry.reason ? ` · "${entry.reason}"` : ""}
                </span>
                <span className="text-muted">{formatRelativeAge(entry.createdAt)}</span>
              </div>
            ))
          )}
          </div>
        </Panel>
      )}
    </div>
  );
}
