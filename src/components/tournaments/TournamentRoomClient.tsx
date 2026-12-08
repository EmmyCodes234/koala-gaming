"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  computeStandings,
  formatCrewCreditLine,
  formatEventStateWord,
  formatRelativeAge,
  formatSpread,
  formatStandingRank,
  formatTournamentSummaryLine,
  type StandingRow,
  type TableDispute,
  type TournamentRecord,
  type TournamentTable,
} from "@/lib/tournaments";
import { playTactileCue } from "@/lib/soundEffects";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { AppShell, openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { TournamentRoomWatcher } from "../ConvexRealtime";
import { ErrorBanner, PageHeader, Panel } from "../lobby/LobbyBits";
import { LeafIcon } from "../canopy/CanopyBits";
import { PlayerAvatar } from "../PlayerAvatar";
import { TrophyTileIcon } from "../ScrabbleIcons";
import { DirectorPanel } from "./DirectorPanel";
import { ResultSheetModal } from "./ResultSheetModal";

function ScoreSlipCard({
  table,
  slug,
  isMine,
  viewerUserId,
  showDirectorEdit,
  onOpenScoreSheet,
  onOpenDispute,
}: {
  table: TournamentTable;
  slug: string;
  isMine?: boolean;
  viewerUserId?: string;
  showDirectorEdit?: boolean;
  onOpenScoreSheet?: (table: TournamentTable) => void;
  onOpenDispute?: (table: TournamentTable) => void;
}) {
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const slip = table.scoreSlip;

  if (table.isBye && s1) {
    return (
      <div className="px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 text-[14px] font-bold text-ink">
            Table {table.tableNumber} · @{s1.handle}
          </div>
          <span className="text-[12.5px] font-semibold text-muted">
            Sitting out · +1 pt
          </span>
        </div>
      </div>
    );
  }

  const href =
    table.status === "live" && table.gameId
      ? `/watch/${table.gameId}`
      : `/tournaments/${slug}/table/${table.tableNumber}`;

  const stateLabel =
    table.status === "disputed"
      ? "Disputed"
      : table.status === "recorded" && slip
        ? slip.status === "voided"
          ? "Cancelled game"
          : `${slip.status === "amended" ? "Edited" : "Final"} · ${formatRelativeAge(slip.recordedAt)}`
        : table.status === "live"
          ? "Playing"
          : table.status === "set"
            ? "Set · dealing"
            : table.status === "held"
              ? "On hold"
              : table.status === "half_seated"
                ? "1 seated"
                : "Waiting";

  const isPlayerOnTable = Boolean(
    viewerUserId &&
      (table.playerOneUserId === viewerUserId || table.playerTwoUserId === viewerUserId),
  );

  return (
    <div
      className={`px-4 py-3.5 sm:px-5 ${
        table.status === "disputed"
          ? "border-l-[3px] border-l-crimson bg-crimson/5"
          : isMine
            ? "border-l-[3px] border-l-gold bg-gold/5"
            : ""
      }`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {slip && slip.status !== "voided" ? (
            <div className="break-words text-[14px] font-bold text-ink tabular-nums">
              Table {table.tableNumber} · @{s1?.handle ?? "p1"} {slip.p1Score}–
              {slip.p2Score} @{s2?.handle ?? "p2"}
            </div>
          ) : (
            <div className="break-words text-[14px] font-bold text-ink">
              Table {table.tableNumber} · @{s1?.handle ?? "open"} vs @{s2?.handle ?? "open"}
            </div>
          )}
          <div className="mt-0.5 text-[12px] text-muted">
            {stateLabel}
            {slip ? ` · ${slip.endReason}` : ""}
            {table.isRepeat ? ` · Repeat (R${table.repeatRound})` : ""}
            {table.lookers.length > 0
              ? ` · ${table.lookers.length} looking on`
              : ""}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {showDirectorEdit && onOpenScoreSheet && (
            <button
              type="button"
              onClick={() => onOpenScoreSheet(table)}
              className="inline-flex min-h-[36px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail px-3 text-[12px] font-bold text-ink hover:bg-surface-3"
            >
              {slip ? "Edit result" : "Post result"}
            </button>
          )}
          {isPlayerOnTable &&
            slip &&
            table.status === "recorded" &&
            onOpenDispute && (
              <button
                type="button"
                aria-label={`Something's wrong on Table ${table.tableNumber}`}
                onClick={() => onOpenDispute(table)}
                className="min-h-[36px] cursor-pointer px-1 text-[12px] font-semibold text-muted hover:text-crimson-ink"
              >
                Something&apos;s wrong
              </button>
            )}
          {slip?.gameId ? (
            <Link
              href={`/watch/${slip.gameId}`}
              onClick={() => playTactileCue("tick")}
              className="inline-flex min-h-[36px] items-center text-[12.5px] font-bold text-ink-3 hover:text-ink"
            >
              See board &rsaquo;
            </Link>
          ) : (
            <Link
              href={href}
              onClick={() => playTactileCue("tick")}
              className="inline-flex min-h-[36px] items-center text-[12.5px] font-bold text-ink-3 hover:text-ink"
            >
              Look on &rsaquo;
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function StandingsList({
  rows,
  viewerUserId,
}: {
  rows: StandingRow[];
  viewerUserId?: string;
}) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  if (rows.length === 0) {
    return (
      <Panel className="p-6 text-center text-[13.5px] text-muted">
        Standings appear after round 1.
      </Panel>
    );
  }

  return (
    <Panel className="divide-y divide-line overflow-hidden">
      <div className="grid grid-cols-[minmax(44px,auto)_minmax(0,1fr)_48px_58px] items-center gap-2.5 px-4 py-2.5 text-[11px] font-bold text-muted sm:px-5">
        <span>Place</span>
        <span>Player</span>
        <span className="text-right">W–L</span>
        <span className="text-right">Spread</span>
      </div>
      {rows.map((row) => {
        const isMe = Boolean(viewerUserId && row.entry.userId === viewerUserId);
        const isOpen = expandedUserId === row.entry.userId;
        return (
          <div key={row.entry.userId} className={isMe ? "bg-gold/8" : ""}>
            <button
              type="button"
              onClick={() =>
                setExpandedUserId((cur) =>
                  cur === row.entry.userId ? null : row.entry.userId,
                )
              }
              className="grid w-full min-h-[52px] cursor-pointer grid-cols-[minmax(44px,auto)_minmax(0,1fr)_48px_58px] items-center gap-2.5 px-4 py-3 text-left transition hover:bg-surface-2 sm:px-5"
            >
              <span
                className={`text-[12.5px] font-bold tabular-nums ${
                  isMe ? "text-gold-ink" : "text-ink-2"
                }`}
              >
                {formatStandingRank(row.rank, row.tied)}
              </span>

              <div className="flex min-w-0 items-center gap-2.5">
                <PlayerAvatar
                  src={row.entry.avatarUrl}
                  name={row.entry.name}
                  size={28}
                />
                <div className="min-w-0">
                  <div className="break-words text-[13.5px] font-bold text-ink">
                    {row.entry.name}
                  </div>
                  <div className="text-[11.5px] text-muted">@{row.entry.handle}</div>
                </div>
              </div>

              <span className="text-right text-[13px] font-extrabold tabular-nums text-ink">
                {row.entry.wins}–{row.entry.losses}
                {row.entry.draws > 0 ? `–${row.entry.draws}` : ""}
              </span>

              <span
                className={`text-right text-[13px] font-bold tabular-nums ${
                  row.entry.spread > 0
                    ? "text-emerald-ink"
                    : row.entry.spread < 0
                      ? "text-crimson-ink"
                      : "text-muted"
                }`}
              >
                {formatSpread(row.entry.spread)}
              </span>
            </button>

            {isOpen && (
              <div className="border-t border-line bg-rail px-4 py-3 text-[12.5px] text-ink-3 sm:px-5">
                <div>{row.tiebreakNote}</div>
                <div className="mt-1 text-muted">
                  Firsts: {row.entry.firsts} · High game: {row.entry.highGame || "—"}
                  {row.entry.bestWord
                    ? ` · Best word: ${row.entry.bestWord.word} (+${row.entry.bestWord.points})`
                    : ""}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </Panel>
  );
}

export function TournamentRoomClient({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requeue = searchParams.get("requeue") === "1";
  const initialDirectorMode = searchParams.get("mode") === "director";
  const { user } = useAuth();

  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewOverride, setViewOverride] = useState<"tables" | "standings" | null>(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [directorMode, setDirectorMode] = useState(initialDirectorMode);
  const [scoreSheetTable, setScoreSheetTable] = useState<TournamentTable | null>(null);
  const [disputeTable, setDisputeTable] = useState<TournamentTable | null>(null);
  const [disputeCategory, setDisputeCategory] = useState<TableDispute["category"]>("score");
  const [disputeNote, setDisputeNote] = useState("");
  const [canopyQueued, setCanopyQueued] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [feedExpanded, setFeedExpanded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/tournaments/${slug}`, { cache: "no-store" });
      if (!res.ok) {
        if (res.status === 404) setError("Tournament not found.");
        return;
      }
      const data = (await res.json()) as TournamentRoomSnapshot;
      setRoom(data);
      if (data.tournament.status === "draft" && data.isCrew) {
        setDirectorMode(true);
      }
    } catch {
      // Keep last known snapshot.
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Canopy queue polling bridge when user is queued inside `/tournaments/canopy`.
  const handleCanopyQueue = useCallback(async () => {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/canopy", { method: "POST" });
      const data = (await res.json()) as {
        status?: string;
        gameId?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not join Canopy.");
        return;
      }
      if (data.status === "matched" && data.gameId) {
        setCanopyQueued(false);
        router.push(`/game/${data.gameId}`);
        return;
      }
      if (data.status === "waiting") {
        setCanopyQueued(true);
      } else if (data.status === "closed") {
        setError("Canopy lobby opens 1 hour before each even UTC hour.");
      }
    } catch {
      setError("Network error joining Canopy.");
    } finally {
      setBusy(false);
    }
  }, [router, user]);

  useEffect(() => {
    if (!requeue || !room?.tournament.canopyEventId || !user || user.isGuest) return;
    void handleCanopyQueue();
  }, [requeue, room?.tournament.canopyEventId, user, handleCanopyQueue]);

  useEffect(() => {
    if (!canopyQueued) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch("/api/canopy", { method: "POST" });
        const data = (await res.json()) as { status?: string; gameId?: string };
        if (data.status === "matched" && data.gameId) {
          setCanopyQueued(false);
          router.push(`/game/${data.gameId}`);
        } else if (data.status === "closed") {
          setCanopyQueued(false);
        }
      } catch {
        // Keep waiting.
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [canopyQueued, router]);

  const leaveCanopyQueue = useCallback(async () => {
    setCanopyQueued(false);
    await fetch("/api/canopy", { method: "DELETE" }).catch(() => null);
    void refresh();
  }, [refresh]);

  const runAction = useCallback(
    async (action: "join" | "withdraw" | "check_in" | "publish" | "pair_next" | "finish") => {
      if (!user || (action === "join" && room?.tournament.rated && user.isGuest)) {
        openAuthModal("signup");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/tournaments/${slug}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          if (res.status === 401) {
            openAuthModal("signup");
            return;
          }
          setError(data.error ?? "Action failed.");
          return;
        }
        playTactileCue("tile");
        await refresh();
      } catch {
        setError("Network error.");
      } finally {
        setBusy(false);
      }
    },
    [refresh, room?.tournament.rated, slug, user],
  );

  const t = room?.tournament;
  const activeRoundTables = useMemo(() => {
    if (!room || !t) return [];
    if (t.canopyEventId) return [...room.tables].reverse();
    return room.tables.filter((tbl) => tbl.roundNumber === t.currentRound);
  }, [room, t]);

  const currentRoundComplete = useMemo(() => {
    if (!t || activeRoundTables.length === 0) return false;
    return activeRoundTables.every((tbl) => tbl.status === "recorded");
  }, [activeRoundTables, t]);

  // Law 1: The room picks Tables or Standings from state when not explicitly toggled.
  const defaultSurface: "tables" | "standings" = useMemo(() => {
    if (!t) return "tables";
    if (t.status === "final" || t.status === "archived") return "standings";
    if (t.kind === "arena") return "tables";
    if (currentRoundComplete) return "standings";
    return "tables";
  }, [currentRoundComplete, t]);

  const activeSurface = viewOverride ?? defaultSurface;

  // Compute the single baton (Law 2: exactly one filled button per surface).
  type BatonAction =
    | { label: string; href: string; tone: "amber" | "emerald" }
    | { label: string; onClick: () => void; tone: "amber" | "emerald" | "slate" };

  const baton = useMemo<BatonAction | null>(() => {
    if (!room || !t) return null;
    if (t.canopyEventId) {
      if (canopyQueued) {
        return {
          label: "Looking for match… (Leave)",
          onClick: () => {
            void leaveCanopyQueue();
          },
          tone: "slate",
        };
      }
      if (t.status === "live" || t.status === "registration") {
        return {
          label: t.status === "live" ? "Play Canopy match" : "Join Canopy lobby",
          onClick: () => {
            void handleCanopyQueue();
          },
          tone: "emerald",
        };
      }
      return null;
    }

    if (t.status === "draft" && (room.myRole === "host" || room.myRole === "director")) {
      return {
        label: "Publish event",
        onClick: () => {
          void runAction("publish");
        },
        tone: "amber",
      };
    }

    // When the player already has an active pinned "Your table" strip below,
    // keep the primary CTA solely on that card instead of rendering two identical buttons.
    if (room.myTable && t.status === "live" && room.myTable.status !== "recorded") {
      return null;
    }

    if (
      (room.myRole === "host" || room.myRole === "director") &&
      (t.status === "registration" ||
        (t.status === "live" && currentRoundComplete && t.currentRound < t.totalRounds))
    ) {
      const nextR = t.currentRound + 1;
      return {
        label: nextR === 1 ? "Pair round 1" : `Pair round ${nextR}`,
        onClick: () => {
          void runAction("pair_next");
        },
        tone: "amber",
      };
    }

    if (
      (room.myRole === "host" || room.myRole === "director") &&
      t.status === "live" &&
      currentRoundComplete &&
      t.currentRound >= t.totalRounds
    ) {
      return {
        label: "Finish event",
        onClick: () => {
          void runAction("finish");
        },
        tone: "amber",
      };
    }

    if (
      (!room.myEntry ||
        room.myEntry.status === "withdrawn" ||
        room.myEntry.status === "removed") &&
      (t.status === "registration" || (t.status === "live" && t.kind === "arena"))
    ) {
      const full = room.entries.filter((e) => e.status !== "withdrawn").length >= t.capacity;
      return {
        label: full ? "Join waitlist" : "Join event",
        onClick: () => {
          void runAction("join");
        },
        tone: "amber",
      };
    }

    return null;
  }, [canopyQueued, currentRoundComplete, handleCanopyQueue, leaveCanopyQueue, room, runAction, t]);

  const handleShareCeremony = async (row: StandingRow | null, trn: TournamentRecord) => {
    const line = row
      ? `${trn.name} — finished ${formatStandingRank(row.rank, row.tied)} (${row.entry.wins}W–${row.entry.losses}L, ${formatSpread(row.entry.spread)}) on Koala`
      : `${trn.name} final results on Koala`;
    try {
      await navigator.clipboard.writeText(`${line}\n${window.location.href}`);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading && !room) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[920px] px-5 pt-8 sm:px-8">
          <Panel className="p-6 text-[13.5px] text-muted">Opening the room…</Panel>
        </div>
      </AppShell>
    );
  }

  if (!room || !t) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[920px] px-5 pt-8 sm:px-8">
          <Panel className="p-6">
            <h1 className="text-[18px] font-bold text-ink">Tournament not found</h1>
            <p className="mt-1 text-[13px] text-muted">
              This event link may have expired or been removed.
            </p>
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

  const finishedCount = activeRoundTables.filter((tbl) => tbl.status === "recorded").length;
  const activePlayersCount = room.entries.filter(
    (e) => e.status !== "withdrawn" && e.status !== "removed" && e.status !== "waitlisted",
  ).length;

  const stateLine =
    t.status === "final"
      ? `Finished · ${room.standings.length} players · Provisional until ${new Date(
          t.provisionalUntil ?? t.updatedAt,
        ).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
      : t.status === "archived"
        ? `Final · ${room.standings.length} players`
        : t.currentRound > 0 && t.kind !== "arena"
          ? `Round ${t.currentRound} of ${t.totalRounds} · ${finishedCount} of ${activeRoundTables.length} tables finished`
          : `${formatEventStateWord(t.status)} · ${activePlayersCount} of ${t.capacity} players · ${formatTournamentSummaryLine(t)}`;

  const myStanding = room.standings.find((r) => r.entry.userId === user?.id) ?? null;

  return (
    <AppShell active="tournaments">
      <TournamentRoomWatcher slug={t.slug} onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[920px] px-5 pt-6 pb-14 sm:px-8 sm:pt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
          <Link href="/tournaments" className="font-semibold hover:text-ink">
            &larr; Noticeboard
          </Link>
          <Link
            href={`/directors/${encodeURIComponent(t.hostHandle)}`}
            className="font-semibold hover:text-ink"
          >
            {formatCrewCreditLine(t)}
          </Link>
        </div>

        <PageHeader
          title={t.name}
          description={stateLine}
          action={
            baton ? (
              "href" in baton ? (
                <Link
                  href={baton.href}
                  onClick={() => playTactileCue("tile")}
                  className={`inline-flex min-h-[44px] items-center justify-center rounded-[10px] px-5 text-[13.5px] font-extrabold whitespace-nowrap ${
                    baton.tone === "emerald" ? "koala-btn-emerald" : "koala-btn-amber"
                  }`}
                >
                  {baton.label}
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={baton.onClick}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[10px] px-5 text-[13.5px] font-extrabold whitespace-nowrap disabled:opacity-50 ${
                    baton.tone === "emerald"
                      ? "koala-btn-emerald"
                      : baton.tone === "slate"
                        ? "koala-btn-slate"
                        : "koala-btn-amber"
                  }`}
                >
                  {baton.label}
                </button>
              )
            ) : undefined
          }
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {/* Quiet mode switch & participant links — never a tab bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setViewOverride(activeSurface === "tables" ? "standings" : "tables")
              }
              className="min-h-[38px] cursor-pointer font-bold text-ink underline decoration-line-strong underline-offset-4 hover:text-gold-ink"
            >
              {activeSurface === "tables" ? "See standings" : "Back to tables"}
            </button>
            <Link
              href={`/tournaments/${t.canopyEventId ? "canopy" : t.slug}/report`}
              className="font-semibold text-muted hover:text-ink"
            >
              Report
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {t.where !== "online" &&
              room.myEntry &&
              room.myEntry.status === "registered" &&
              t.currentRound === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction("check_in")}
                  className="koala-btn-emerald min-h-[36px] cursor-pointer rounded-[8px] px-3 text-[12px] font-extrabold"
                >
                  I&apos;m here
                </button>
              )}
            {room.isCrew &&
              !t.canopyEventId &&
              (!room.myEntry ||
                room.myEntry.status === "withdrawn" ||
                room.myEntry.status === "removed") &&
              (t.status === "registration" ||
                (t.status === "live" && t.kind === "arena")) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction("join")}
                  className="min-h-[36px] cursor-pointer rounded-[8px] border border-gold/40 bg-surface px-3 text-[12px] font-bold text-gold-ink hover:bg-surface-3 disabled:opacity-50"
                >
                  Join event
                </button>
              )}
            {room.isCrew && !t.canopyEventId && (
              <button
                type="button"
                onClick={() => setDirectorMode((v) => !v)}
                className={`min-h-[36px] cursor-pointer rounded-[8px] border px-3 text-[12px] font-bold transition ${
                  directorMode
                    ? "border-gold bg-surface-3 text-ink"
                    : "border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                {directorMode ? "Hide clipboard" : "Director clipboard"}
              </button>
            )}
            {room.myEntry &&
              room.myEntry.status !== "withdrawn" &&
              (t.status === "registration" || t.status === "live") &&
              !t.canopyEventId && (
                <button
                  type="button"
                  onClick={() => void runAction("withdraw")}
                  className="cursor-pointer text-[12px] font-semibold text-muted hover:text-crimson-ink"
                >
                  Withdraw
                </button>
              )}
          </div>
        </div>

        {/* Quiet Pause Banner (Flow F4) */}
        {t.status === "paused" && (
          <Panel className="mb-5 border-gold/40 bg-gold/10 p-4 text-[13px] font-semibold text-ink">
            Event paused by @{t.hostHandle}. Live boards continue; new pairings resume shortly.
          </Panel>
        )}

        {/* Director Run Sheet & Pairing Chooser (?mode=director) */}
        {directorMode && room.isCrew && room.myRole && (
          <DirectorPanel
            room={room}
            myRole={room.myRole}
            onRefresh={refresh}
            onOpenScoreSheet={(tbl) => setScoreSheetTable(tbl)}
            onFinish={() => void runAction("finish")}
            onPublish={() => void runAction("publish")}
          />
        )}

        {/* Ceremony (Flow G2) when final or archived */}
        {(t.status === "final" || t.status === "archived") && (
          <Panel className="mb-6 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-gold/15 text-gold-ink">
                  {t.canopyEventId ? <LeafIcon size={22} /> : <TrophyTileIcon size={22} />}
                </span>
                <div>
                  <div className="text-[11.5px] font-bold text-gold-ink">
                    {t.status === "final" ? "Provisional champion" : "Champion"}
                  </div>
                  <div className="mt-0.5 text-[18px] font-bold text-ink">
                    {room.champion
                      ? `${room.champion.entry.name} (@${room.champion.entry.handle})`
                      : "Event complete"}
                  </div>
                  {room.champion && (
                    <div className="mt-0.5 text-[13px] text-muted">
                      {room.champion.entry.wins}W–{room.champion.entry.losses}L ·{" "}
                      {formatSpread(room.champion.entry.spread)} · Division 1 · Open
                    </div>
                  )}
                  {t.status === "final" && t.provisionalUntil && (
                    <div className="mt-1 text-[12px] text-muted">
                      Provisional until{" "}
                      {new Date(t.provisionalUntil).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                      .
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleShareCeremony(myStanding ?? room.champion, t)}
                  className="koala-btn-amber min-h-[42px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold"
                >
                  {copiedShare ? "Copied!" : "Share your result"}
                </button>
                <Link
                  href={`/tournaments/${t.canopyEventId ? "canopy" : t.slug}/report`}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] border border-line bg-rail px-4 text-[12.5px] font-bold text-ink-2 hover:bg-surface-3"
                >
                  View report
                </Link>
              </div>
            </div>

            {myStanding && (
              <div className="mt-4 border-t border-line pt-3 text-[13px] text-ink-2">
                Your finish: <strong>{formatStandingRank(myStanding.rank, myStanding.tied)}</strong>{" "}
                · {myStanding.entry.wins}W–{myStanding.entry.losses}L ·{" "}
                {formatSpread(myStanding.entry.spread)}
                {myStanding.entry.highGame > 0
                  ? ` · Best game ${myStanding.entry.highGame}`
                  : ""}
              </div>
            )}
          </Panel>
        )}

        {/* Pinned player table card — single calm baton when seated/waiting/live */}
        {room.myTable && t.status === "live" && (
          <section className="mb-7">
            <h2 className="mb-2 text-[12.5px] font-bold text-ink-2">Your table</h2>
            {room.myTable.isBye ? (
              <Panel className="overflow-hidden">
                <ScoreSlipCard table={room.myTable} slug={t.slug} isMine />
              </Panel>
            ) : (
              <Panel className="border-gold/35 p-4 sm:px-5 sm:py-4.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-ink">
                      Table {room.myTable.tableNumber} · Round {room.myTable.roundNumber}
                    </div>
                    <div className="mt-0.5 break-words text-[13px] text-muted">
                      @{room.myTable.seats[0]?.handle} vs @{room.myTable.seats[1]?.handle}
                      {room.myTable.scoreSlip
                        ? ` · Final ${room.myTable.scoreSlip.p1Score}–${room.myTable.scoreSlip.p2Score}`
                        : room.myTable.status === "live"
                          ? " · Game live"
                          : room.myTable.status === "set"
                            ? " · Table set"
                            : " · Waiting room open"}
                    </div>
                  </div>
                  <Link
                    href={
                      room.myTable.status === "live" && room.myTable.gameId
                        ? `/game/${room.myTable.gameId}`
                        : `/tournaments/${t.slug}/table/${room.myTable.tableNumber}`
                    }
                    onClick={() => playTactileCue("tile")}
                    className={`inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] px-5 text-[13px] font-extrabold whitespace-nowrap ${
                      room.myTable.status === "live" ? "koala-btn-emerald" : "koala-btn-amber"
                    }`}
                  >
                    {room.myTable.status === "live"
                      ? "Return to table"
                      : room.myTable.status === "recorded"
                        ? "See table"
                        : "Take your seat"}
                  </Link>
                </div>
              </Panel>
            )}
          </section>
        )}

        {/* Main Room Surface: Tables OR Standings */}
        {activeSurface === "standings" ? (
          <section className="mb-7">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[12.5px] font-bold text-ink-2">Standings</h2>
              {t.divisions.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {t.divisions.map((div) => {
                    const active = (selectedDivisionId ?? t.divisions[0].id) === div.id;
                    return (
                      <button
                        key={div.id}
                        type="button"
                        onClick={() => setSelectedDivisionId(div.id)}
                        className={`min-h-[34px] cursor-pointer rounded-[8px] border px-2.5 text-[12px] font-bold ${
                          active
                            ? "border-gold bg-surface-3 text-ink"
                            : "border-line bg-surface text-muted"
                        }`}
                      >
                        {div.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <StandingsList
              rows={
                t.divisions.length > 1
                  ? computeStandings(
                      room.entries,
                      selectedDivisionId ?? t.divisions[0].id,
                    )
                  : room.standings
              }
              viewerUserId={user?.id}
            />
          </section>
        ) : (
          <section className="mb-7">
            <h2 className="mb-2.5 text-[12.5px] font-bold text-ink-2">
              {t.currentRound > 0 && !t.canopyEventId
                ? `Tables · Round ${t.currentRound}`
                : "Tables"}
            </h2>
            {activeRoundTables.length === 0 ? (
              <Panel className="p-5">
                <p className="text-[13.5px] font-semibold text-ink">
                  {t.status === "registration" || t.status === "draft"
                    ? `Round 1 isn't paired yet. ${activePlayersCount} player${activePlayersCount === 1 ? "" : "s"} in the room.`
                    : "No active tables yet."}
                </p>
                {room.entries.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {room.entries
                      .filter((e) => e.status !== "withdrawn" && e.status !== "removed")
                      .map((e) => (
                        <span
                          key={e.id}
                          className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-rail px-2.5 py-1 text-[12px] font-semibold text-ink-2"
                        >
                          <PlayerAvatar src={e.avatarUrl} name={e.name} size={18} />
                          @{e.handle}
                        </span>
                      ))}
                  </div>
                )}
              </Panel>
            ) : (
              <Panel className="divide-y divide-line overflow-hidden">
                {activeRoundTables.map((tbl) => (
                  <ScoreSlipCard
                    key={tbl.id}
                    table={tbl}
                    slug={t.canopyEventId ? "canopy" : t.slug}
                    isMine={room.myTable?.id === tbl.id}
                    viewerUserId={user?.id}
                    showDirectorEdit={
                      directorMode &&
                      room.isCrew &&
                      room.myRole !== "steward" &&
                      !t.canopyEventId &&
                      !tbl.isBye
                    }
                    onOpenScoreSheet={(target) => setScoreSheetTable(target)}
                    onOpenDispute={(target) => {
                      setDisputeTable(target);
                      setDisputeCategory("score");
                      setDisputeNote("");
                    }}
                  />
                ))}
              </Panel>
            )}
          </section>
        )}

        {/* The Room Feed (below tables/standings, never a side rail) */}
        <section>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="text-[12.5px] font-bold text-ink-2">The room</h2>
            {room.feed.length > 8 && (
              <button
                type="button"
                onClick={() => setFeedExpanded((v) => !v)}
                className="cursor-pointer text-[12px] font-semibold text-muted hover:text-ink"
              >
                {feedExpanded ? "Show recent" : `Show all (${room.feed.length})`}
              </button>
            )}
          </div>
          <Panel className="divide-y divide-line overflow-hidden">
            {room.feed.length === 0 ? (
              <div className="p-4 text-[12.5px] text-muted sm:px-5">
                Room opened. Score slips and round announcements appear here.
              </div>
            ) : (
              [...room.feed]
                .slice(feedExpanded ? -30 : -8)
                .reverse()
                .map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-[13px] sm:px-5"
                  >
                    <span className="break-words text-ink-2">{item.text}</span>
                    <span className="shrink-0 text-[11.5px] text-muted">
                      {formatRelativeAge(item.createdAt)}
                    </span>
                  </div>
                ))
            )}
          </Panel>
        </section>
      </div>

      {scoreSheetTable && user && room.myRole && (
        <ResultSheetModal
          slug={t.canopyEventId ? "canopy" : t.slug}
          table={scoreSheetTable}
          viewerUserId={user.id}
          viewerRole={room.myRole}
          onClose={() => setScoreSheetTable(null)}
          onSaved={() => {
            setScoreSheetTable(null);
            void refresh();
          }}
        />
      )}

      {disputeTable && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          onClick={() => setDisputeTable(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-[440px]"
            onClick={(e) => e.stopPropagation()}
          >
            <Panel className="p-5 sm:p-6">
              <h3 className="text-[16px] font-bold text-ink">
                Something&apos;s wrong · Table {disputeTable.tableNumber}
              </h3>
              <p className="mt-1 text-[12.5px] text-muted">
                Flag this result for a director. Scores are only changed by crew after review.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "score", label: "Score" },
                    { id: "first_player", label: "First player" },
                    { id: "wrong_opponent", label: "Wrong opponent" },
                    { id: "other", label: "Other" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setDisputeCategory(c.id)}
                    className={`min-h-[38px] cursor-pointer rounded-[8px] border px-3 text-[12px] font-bold ${
                      disputeCategory === c.id
                        ? "border-gold bg-surface-3 text-ink"
                        : "border-line bg-rail text-muted"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Optional note for the director..."
                className="mt-3 w-full rounded-[10px] border border-line-strong bg-rail p-3 text-[13px] text-ink"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeTable(null)}
                  className="min-h-[42px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-semibold text-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await fetch(
                        `/api/tournaments/${t.slug}/tables/${disputeTable.tableNumber}/result`,
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "dispute",
                            category: disputeCategory,
                            note: disputeNote,
                          }),
                        },
                      );
                      if (!res.ok) {
                        const d = (await res.json()) as { error?: string };
                        setError(d.error ?? "Could not flag table.");
                      } else {
                        setDisputeTable(null);
                        await refresh();
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="koala-btn-amber min-h-[42px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold"
                >
                  Flag for director
                </button>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </AppShell>
  );
}
