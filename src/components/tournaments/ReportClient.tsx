"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  computeStandings,
  formatEventStateWord,
  formatSpread,
  formatStandingRank,
  formatTournamentSummaryLine,
} from "@/lib/tournaments";
import type { ExportPreflight, TshDivisionFile } from "@/lib/tournamentExport";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { AppShell } from "../AppShell";
import { ErrorBanner, PageHeader, Panel } from "../lobby/LobbyBits";

interface ExportResponse {
  preflight: ExportPreflight;
  tsh: string;
  tshFiles?: TshDivisionFile[];
  tshArchive?: string;
  tou: string;
  csv: string;
}

function triggerDownload(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ReportClient({ slug }: { slug: string }) {
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendOpen, setSendOpen] = useState(false);
  const [exportData, setExportData] = useState<ExportResponse | null>(null);
  const [realNames, setRealNames] = useState<Record<string, string>>({});
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRoom = useCallback(async () => {
    try {
      const res = await fetch(`/api/tournaments/${slug}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as TournamentRoomSnapshot;
        setRoom(data);
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  const loadExport = useCallback(async () => {
    setError(null);
    const res = await fetch(`/api/tournaments/${slug}/export`, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as ExportResponse;
    setExportData(data);
    setRealNames((prev) => {
      const next = { ...prev };
      for (const m of data.preflight.missingRealNames) {
        if (next[m.userId] === undefined) next[m.userId] = m.name;
      }
      return next;
    });
  }, [slug]);

  useEffect(() => {
    void loadRoom();
  }, [loadRoom]);

  // Mark the export on the server BEFORE downloading, so the revision
  // bookkeeping is recorded even if the browser download itself fails.
  const markExportedAndRefetch = async (format: string): Promise<ExportResponse | null> => {
    const res = await fetch(`/api/tournaments/${slug}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ realNames, format }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setError(d.error ?? "Export failed.");
      return null;
    }
    await loadExport();
    const fresh = await fetch(`/api/tournaments/${slug}/export`, { cache: "no-store" });
    return fresh.ok ? ((await fresh.json()) as ExportResponse) : exportData;
  };

  const sendDestination = async (format: "tsh" | "tou" | "csv" | "summary") => {
    if (!room) return;
    setBusy(true);
    setError(null);
    try {
      const bundle = await markExportedAndRefetch(format);
      if (!bundle) return;

      const baseName = room.tournament.slug;
      if (format === "tsh") {
        if ((bundle.tshFiles?.length ?? 0) > 1) {
          triggerDownload(`${baseName}.tsh`, bundle.tshArchive ?? bundle.tsh);
        } else {
          triggerDownload(`${baseName}.t`, bundle.tsh);
        }
      } else if (format === "tou") {
        triggerDownload(`${baseName}.tou`, bundle.tou);
      } else if (format === "csv") {
        triggerDownload(`${baseName}-standings.csv`, bundle.csv, "text/csv;charset=utf-8");
      } else {
        const lines = room.standings
          .map(
            (r) =>
              `${formatStandingRank(r.rank, r.tied)}. ${r.entry.name} (@${r.entry.handle}) ${r.entry.wins}-${r.entry.losses} ${formatSpread(r.entry.spread)}`,
          )
          .join("\n");
        await navigator.clipboard.writeText(`${room.tournament.name}\n${lines}`);
        setCopiedSummary(true);
        window.setTimeout(() => setCopiedSummary(false), 2000);
      }
      await loadRoom();
    } catch {
      setError("Could not generate export.");
    } finally {
      setBusy(false);
    }
  };

  const sendTshDivision = async (file: TshDivisionFile) => {
    if (!room) return;
    setBusy(true);
    setError(null);
    try {
      const bundle = await markExportedAndRefetch("tsh");
      if (!bundle) return;
      const freshFile = bundle.tshFiles?.find((f) => f.divisionId === file.divisionId) ?? file;
      triggerDownload(freshFile.filename, freshFile.content);
      await loadRoom();
    } catch {
      setError("Could not generate export.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !room) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[920px] px-5 pt-8 sm:px-8">
          <Panel className="p-6 text-[13.5px] text-muted">Loading report…</Panel>
        </div>
      </AppShell>
    );
  }

  if (!room) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[920px] px-5 pt-8 sm:px-8">
          <Panel className="p-6">
            <h1 className="text-[18px] font-bold text-ink">Report not found</h1>
            <Link
              href="/tournaments"
              className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
            >
              Back to noticeboard
            </Link>
          </Panel>
        </div>
      </AppShell>
    );
  }

  const t = room.tournament;
  const recordedTables = room.tables.filter((tbl) => tbl.scoreSlip);
  const canSendResults = room.isCrew && room.myRole !== "steward";
  const divisions = t.divisions.length > 0 ? t.divisions : [{ id: "div_1", name: "Division 1 · Open" }];

  return (
    <AppShell active="tournaments">
      <div className="mx-auto w-full max-w-[920px] px-5 pt-6 pb-14 sm:px-8 sm:pt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
          <Link href={`/tournaments/${slug}`} className="font-semibold hover:text-ink">
            &larr; Back to room
          </Link>
          <Link
            href={`/directors/${encodeURIComponent(t.hostHandle)}`}
            className="font-semibold hover:text-ink"
          >
            Director record: @{t.hostHandle}
          </Link>
        </div>

        <PageHeader
          title={t.name}
          description={`Report \u00b7 ${formatEventStateWord(t.status)} \u00b7 ${formatTournamentSummaryLine(t)}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {canSendResults && (
                <button
                  type="button"
                  aria-expanded={sendOpen}
                  onClick={() => {
                    const next = !sendOpen;
                    setSendOpen(next);
                    if (next) void loadExport();
                  }}
                  className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-4 text-[13px] font-extrabold"
                >
                  {sendOpen ? "Close send results" : "Send results"}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-surface px-4 text-[13px] font-bold text-ink hover:bg-surface-2"
              >
                Print report
              </button>
            </div>
          }
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {/* Send Results Preflight Sheet (Flow G5 — named destinations, no format dropdown) */}
        {sendOpen && exportData && (
          <Panel className="mb-6 space-y-4 p-5 sm:p-6">
            <div>
              <h2 className="text-[16px] font-bold text-ink">Send results</h2>
              <p className="mt-1 text-[13px] text-muted">
                {exportData.preflight.playerCount} players · {exportData.preflight.roundCount}{" "}
                rounds
                {exportData.preflight.forfeitCount > 0
                  ? ` · ${exportData.preflight.forfeitCount} forfeit`
                  : ""}
                {exportData.preflight.voidCount > 0
                  ? ` · ${exportData.preflight.voidCount} void`
                  : ""}
                {exportData.preflight.missingRealNames.length > 0
                  ? ` · ${exportData.preflight.missingRealNames.length} players have no real name`
                  : ""}
              </p>
              {exportData.preflight.changedSinceLastExport && (
                <p className="mt-1 text-[12.5px] font-bold text-gold-ink">
                  Results changed since your last export. Send again?
                </p>
              )}
              {exportData.preflight.unrecordedTables > 0 && (
                <p className="mt-1 text-[12.5px] font-bold text-crimson-ink">
                  {exportData.preflight.unrecordedTables} table
                  {exportData.preflight.unrecordedTables === 1 ? "" : "s"} have no result yet. The
                  file will show 0/0 for them.
                </p>
              )}
            </div>

            {exportData.preflight.missingRealNames.length > 0 && (
              <div className="space-y-2 rounded-[12px] border border-line bg-rail p-4">
                <div className="text-[12.5px] font-bold text-ink-2">
                  Real names for official rating files
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {exportData.preflight.missingRealNames.map((m) => (
                    <div key={m.userId} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 truncate text-[12px] text-muted">
                        @{m.handle}
                      </span>
                      <input
                        type="text"
                        value={realNames[m.userId] ?? ""}
                        onChange={(e) =>
                          setRealNames((prev) => ({ ...prev, [m.userId]: e.target.value }))
                        }
                        placeholder="Last, First"
                        className="min-h-[38px] flex-1 rounded-[8px] border border-line-strong bg-app px-2.5 text-[16px] text-ink sm:text-[12.5px]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {exportData.preflight.flaggedGames.length > 0 && (
              <div className="rounded-[12px] border border-gold/30 bg-gold/10 p-3.5 text-[12.5px] text-ink-2">
                <div className="font-bold text-ink">Flagged forfeits and voids</div>
                <ul className="mt-1 space-y-0.5">
                  {exportData.preflight.flaggedGames.map((fg, i) => (
                    <li key={i}>{fg.summary}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendDestination("tsh")}
                className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-left text-[13px] font-bold text-ink hover:bg-surface-3 disabled:opacity-50"
              >
                {(exportData.tshFiles?.length ?? 0) > 1
                  ? `Download TSH archive (${exportData.tshFiles!.length} divisions)`
                  : "Download TSH file"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendDestination("tou")}
                className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-left text-[13px] font-bold text-ink hover:bg-surface-3 disabled:opacity-50"
              >
                Download TOU file
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendDestination("csv")}
                className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-left text-[13px] font-bold text-ink hover:bg-surface-3 disabled:opacity-50"
              >
                Download CSV
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendDestination("summary")}
                className="min-h-[44px] cursor-pointer rounded-[10px] border border-line bg-rail px-4 text-left text-[13px] font-bold text-ink hover:bg-surface-3 disabled:opacity-50"
              >
                {copiedSummary ? "Summary copied!" : "Copy club summary"}
              </button>
            </div>

            {(exportData.tshFiles?.length ?? 0) > 1 && (
              <div className="rounded-[12px] border border-line bg-rail p-3.5">
                <div className="text-[12px] font-bold text-ink-2">
                  Or one division at a time (.t files)
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {exportData.tshFiles!.map((file) => (
                    <button
                      key={file.divisionId}
                      type="button"
                      disabled={busy}
                      onClick={() => void sendTshDivision(file)}
                      className="min-h-[36px] cursor-pointer rounded-[8px] border border-line bg-surface px-3 text-[12px] font-bold text-ink-2 hover:bg-surface-2 disabled:opacity-50"
                    >
                      {file.divisionName} · {file.filename}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Panel>
        )}

        {t.status === "final" && t.provisionalUntil && (
          <Panel className="mb-5 border-gold/30 p-4 text-[13px] text-ink-2">
            Provisional results — 24-hour correction window closes{" "}
            {new Date(t.provisionalUntil).toLocaleString()}.
          </Panel>
        )}

        <section className="mb-6 space-y-5">
          <h2 className="text-[13px] font-bold text-ink-2">Final standings</h2>
          {divisions.map((div) => {
            const divRows = computeStandings(room.entries, div.id);
            return (
              <div key={div.id}>
                {divisions.length > 1 && (
                  <div className="mb-2 text-[12.5px] font-bold text-ink">{div.name}</div>
                )}
                {divRows.length === 0 ? (
                  <Panel className="p-5 text-[13px] text-muted">
                    No standings recorded yet.
                  </Panel>
                ) : (
                  <Panel className="divide-y divide-line">
                    <div className="flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-semibold text-muted-2 sm:px-5">
                      <span>Player</span>
                      <span className="flex items-center gap-4">
                        <span>W–L</span>
                        <span className="w-16 text-right">Spread</span>
                      </span>
                    </div>
                    {divRows.map((row) => (
                      <div
                        key={row.entry.userId}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13.5px] sm:px-5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-20 shrink-0 font-bold tabular-nums text-ink-2">
                            {formatStandingRank(row.rank, row.tied)}
                          </span>
                          <span className="font-bold text-ink">
                            {row.entry.name}{" "}
                            <span className="font-normal text-muted">
                              @{row.entry.handle}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center gap-4 tabular-nums">
                          <span className="font-extrabold text-ink">
                            {row.entry.wins}–{row.entry.losses}
                            {row.entry.draws > 0 ? `–${row.entry.draws}` : ""}
                          </span>
                          <span className="w-16 text-right font-bold text-ink-2">
                            {formatSpread(row.entry.spread)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </Panel>
                )}
              </div>
            );
          })}
        </section>

        <section>
          <h2 className="mb-2.5 text-[13px] font-bold text-ink-2">Score slips</h2>
          {recordedTables.length === 0 ? (
            <Panel className="p-5 text-[13px] text-muted">No games recorded yet.</Panel>
          ) : (
            <Panel className="divide-y divide-line">
              {recordedTables.map((tbl) => {
                const slip = tbl.scoreSlip!;
                const s1 = tbl.seats[0];
                const s2 = tbl.seats[1];
                return (
                  <div
                    key={tbl.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] sm:px-5"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-ink">
                        R{tbl.roundNumber} · Table {tbl.tableNumber}
                      </span>{" "}
                      <span className="text-ink-2">
                        {tbl.isBye
                          ? `@${s1?.handle ?? "player"} (bye)`
                          : `@${s1?.handle ?? "p1"} ${slip.p1Score}–${slip.p2Score} @${
                              s2?.handle ?? "p2"
                            }`}
                      </span>
                    </div>
                    <span className="text-[12px] text-muted">{slip.endReason}</span>
                  </div>
                );
              })}
            </Panel>
          )}
        </section>
      </div>
    </AppShell>
  );
}
