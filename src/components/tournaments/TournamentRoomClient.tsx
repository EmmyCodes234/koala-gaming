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
  type TableSeat,
  type TournamentFeedItem,
  type TournamentRecord,
  type TournamentTable,
} from "@/lib/tournaments";
import { playTactileCue } from "@/lib/soundEffects";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { AppShell, openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { TournamentRoomWatcher } from "../ConvexRealtime";
import { ErrorBanner, Panel } from "../lobby/LobbyBits";
import { LeafIcon } from "../canopy/CanopyBits";
import { PlayerAvatar } from "../PlayerAvatar";
import { TrophyTileIcon } from "../ScrabbleIcons";
import { DirectorPanel } from "./DirectorPanel";
import { ResultSheetModal } from "./ResultSheetModal";

type BatonAction =
  | { label: string; href: string; tone: "amber" | "emerald" }
  | { label: string; onClick: () => void; tone: "amber" | "emerald" | "slate" };

function BatonButton({
  baton,
  busy,
}: {
  baton: BatonAction | null;
  busy: boolean;
}) {
  if (!baton) return null;
  const className = `inline-flex min-h-[46px] items-center justify-center rounded-[12px] px-5 text-[13.5px] font-extrabold whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.16)] transition active:scale-[0.99] ${
    baton.tone === "emerald"
      ? "koala-btn-emerald"
      : baton.tone === "slate"
        ? "koala-btn-slate"
        : "koala-btn-amber"
  }`;

  if ("href" in baton) {
    return (
      <Link
        href={baton.href}
        onClick={() => playTactileCue("tile")}
        className={className}
      >
        {baton.label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={baton.onClick}
      className={`cursor-pointer disabled:opacity-50 ${className}`}
    >
      {baton.label}
    </button>
  );
}

function RoundProgress({ t }: { t: TournamentRecord }) {
  if (t.kind === "arena") return null;
  const total = Math.max(1, t.totalRounds);
  const current = Math.min(total, Math.max(0, t.currentRound));

  if (total > 12) {
    return (
      <div className="mt-5">
        <div className="h-1.5 rounded-full bg-white/15">
          <div
            className="h-1.5 rounded-full bg-[#f5b800]"
            style={{ width: `${(current / total) * 100}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-[#cdbf9b]">
          <span>Round {current} of {total}</span>
          <span>{Math.round((current / total) * 100)}%</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5 flex items-end gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const complete =
          t.status === "final" ||
          t.status === "archived" ||
          n < current;
        const now =
          !complete &&
          n === current &&
          (t.status === "live" ||
            t.status === "checkin" ||
            t.status === "registration");
        return (
          <div key={n} className="flex-1">
            <div
              className={`h-1.5 rounded-full ${
                complete ? "bg-[#f5b800]" : now ? "bg-[#4ee2a4]" : "bg-white/15"
              }`}
            />
            <div
              className={`mt-1.5 text-[10px] font-bold ${
                complete
                  ? "text-[#f5d77a]"
                  : now
                    ? "text-[#9df0c8]"
                    : "text-[#cdbf9b]/60"
              }`}
            >
              R{n}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function eventStatusDot(status: TournamentRecord["status"]) {
  switch (status) {
    case "live":
      return "bg-[#4ee2a4]";
    case "registration":
    case "checkin":
    case "scheduled":
    case "paused":
      return "bg-[#f5b800]";
    case "final":
    case "archived":
      return "bg-[#87b3d1]";
    case "cancelled":
    case "voided":
      return "bg-[#ff8a98]";
    default:
      return "bg-[#cdbf9b]";
  }
}

function feedTone(kind: TournamentFeedItem["kind"]) {
  switch (kind) {
    case "score_slip":
    case "table_set":
      return "border-emerald/30 bg-emerald/10 text-emerald-ink";
    case "round_paired":
      return "border-sky/30 bg-sky/10 text-sky-ink";
    case "director_note":
    case "amendment":
      return "border-gold/30 bg-gold/10 text-gold-ink";
    case "nudge":
    case "hold":
      return "border-crimson/30 bg-crimson/10 text-crimson-ink";
    default:
      return "border-line bg-rail text-muted";
  }
}

function feedGlyph(kind: TournamentFeedItem["kind"]) {
  switch (kind) {
    case "score_slip":
      return "✓";
    case "round_paired":
      return "R";
    case "director_note":
    case "nudge":
    case "hold":
      return "!";
    case "amendment":
      return "✎";
    case "table_set":
      return "◆";
    default:
      return "•";
  }
}

function tableStatusMeta(
  status: TournamentTable["status"],
  slip?: TournamentTable["scoreSlip"],
) {
  switch (status) {
    case "live":
      return {
        label: "Playing",
        dot: "bg-emerald",
        pill: "bg-emerald/10 text-emerald-ink",
        bar: "bg-emerald",
      };
    case "set":
      return {
        label: "Dealing",
        dot: "bg-gold",
        pill: "bg-gold/12 text-gold-ink",
        bar: "bg-gold",
      };
    case "held":
      return {
        label: "On hold",
        dot: "bg-gold",
        pill: "bg-gold/12 text-gold-ink",
        bar: "bg-gold",
      };
    case "half_seated":
      return {
        label: "1 seated",
        dot: "bg-gold",
        pill: "bg-gold/12 text-gold-ink",
        bar: "bg-gold",
      };
    case "recorded":
      return {
        label: slip?.status === "amended" ? "Edited" : "Final",
        dot: "bg-sky",
        pill: "bg-sky/10 text-sky-ink",
        bar: "bg-sky",
      };
    case "disputed":
      return {
        label: "Disputed",
        dot: "bg-crimson",
        pill: "bg-crimson/10 text-crimson-ink",
        bar: "bg-crimson",
      };
    case "abandoned":
      return {
        label: "Abandoned",
        dot: "bg-crimson",
        pill: "bg-crimson/10 text-crimson-ink",
        bar: "bg-crimson",
      };
    default:
      return {
        label: "Waiting",
        dot: "bg-muted",
        pill: "bg-wash text-muted",
        bar: "bg-line-strong",
      };
  }
}

function SeatLine({
  seat,
  score,
  winner,
  align,
}: {
  seat?: TableSeat;
  score?: number;
  winner?: boolean;
  align: "left" | "right";
}) {
  return (
    <div
      className={`flex items-center gap-2.5 ${
        align === "right" ? "flex-row-reverse text-right" : ""
      }`}
    >
      {seat ? (
        <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={34} />
      ) : (
        <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong text-[12px] font-bold text-muted">
          ?
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div
          className={`break-words text-[13px] font-bold leading-tight ${
            winner ? "text-ink" : "text-ink-2"
          }`}
        >
          {seat ? seat.name : "Open seat"}
        </div>
        <div className="mt-0.5 text-[10.5px] text-muted">
          {seat ? `@${seat.handle} · ${seat.rating}` : "Waiting for a player"}
        </div>
      </div>
      {typeof score === "number" && (
        <div
          className={`shrink-0 text-[20px] font-extrabold tabular-nums ${
            winner ? "text-gold-ink" : "text-ink-2"
          }`}
        >
          {score}
        </div>
      )}
    </div>
  );
}

function TableCard({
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
  const meta = tableStatusMeta(table.status, slip);

  if (table.isBye && s1) {
    return (
      <article className="relative overflow-hidden rounded-[18px] border border-line bg-surface p-4">
        <span className="absolute inset-x-0 top-0 h-[3px] bg-line-strong" />
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
          Table {table.tableNumber}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <PlayerAvatar src={s1.avatarUrl} name={s1.name} size={34} />
          <div className="min-w-0">
            <div className="break-words text-[13px] font-bold text-ink">
              {s1.name}
            </div>
            <div className="text-[10.5px] text-muted">
              @{s1.handle} · Sitting out · +1 pt
            </div>
          </div>
        </div>
      </article>
    );
  }

  const href =
    table.status === "live" && table.gameId
      ? `/watch/${table.gameId}`
      : `/tournaments/${slug}/table/${table.tableNumber}`;

  const isPlayerOnTable = Boolean(
    viewerUserId &&
      (table.playerOneUserId === viewerUserId ||
        table.playerTwoUserId === viewerUserId),
  );

  const winnerSeat = slip?.winnerSeat;

  return (
    <article
      className={`group relative overflow-hidden rounded-[18px] border bg-surface p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-card ${
        isMine
          ? "border-gold/45 ring-1 ring-gold/20"
          : table.status === "disputed"
            ? "border-crimson/40"
            : "border-line"
      }`}
    >
      <span className={`absolute inset-x-0 top-0 h-[3px] ${meta.bar}`} />
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
          Table {table.tableNumber}
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.pill}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
          {meta.label}
        </span>
      </div>

      <div className="mt-3 space-y-2.5">
        <SeatLine
          seat={s1}
          score={slip?.p1Score}
          winner={winnerSeat === 0}
          align="left"
        />
        <div className="flex items-center gap-2">
          <span className="h-px flex-1 bg-line" />
          <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-faint">
            vs
          </span>
          <span className="h-px flex-1 bg-line" />
        </div>
        <SeatLine
          seat={s2}
          score={slip?.p2Score}
          winner={winnerSeat === 1}
          align="right"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
        <div className="min-w-0 text-[10.5px] text-muted">
          {slip
            ? `${slip.endReason} · ${formatRelativeAge(slip.recordedAt)}`
            : table.lookers.length > 0
              ? `${table.lookers.length} looking on`
              : table.isRepeat
                ? `Repeat · R${table.repeatRound}`
                : " "}
        </div>
        <div className="flex items-center gap-2">
          {showDirectorEdit && onOpenScoreSheet && (
            <button
              type="button"
              onClick={() => onOpenScoreSheet(table)}
              className="inline-flex min-h-[32px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail px-2.5 text-[11px] font-bold text-ink hover:bg-surface-3"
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
                className="min-h-[32px] cursor-pointer px-1 text-[11px] font-semibold text-muted hover:text-crimson-ink"
              >
                Something&apos;s wrong
              </button>
            )}
          <Link
            href={href}
            onClick={() => playTactileCue("tick")}
            className="inline-flex min-h-[32px] items-center text-[11.5px] font-bold text-ink-3 transition group-hover:text-ink"
          >
            {isMine ? "Open table" : "Look on"} &rsaquo;
          </Link>
        </div>
      </div>
    </article>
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
      <div className="rounded-[20px] border border-line bg-surface p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-gold/12 text-gold-ink">
          <TrophyTileIcon size={24} />
        </div>
        <div className="mt-3 text-[15px] font-bold text-ink">
          The table is waiting
        </div>
        <p className="mt-1 text-[12.5px] text-muted">
          Standings appear after round 1.
        </p>
      </div>
    );
  }

  const medalClass = [
    "bg-gold text-[#1b1608]",
    "bg-[#d8d3c8] text-[#1b1608]",
    "bg-[#c98b5a] text-white",
  ];

  return (
    <div className="space-y-3">
      <div className="hidden gap-2 sm:grid sm:grid-cols-3">
        {rows.slice(0, 3).map((row, idx) => (
          <div
            key={row.entry.userId}
            className={`rounded-[16px] border p-3 ${
              idx === 0
                ? "border-gold/35 bg-gold/[0.06]"
                : "border-line bg-surface"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${medalClass[idx]}`}
              >
                {idx + 1}
              </span>
              <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted">
                {idx === 0 ? "Leader" : idx === 1 ? "Second" : "Third"}
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <PlayerAvatar
                src={row.entry.avatarUrl}
                name={row.entry.name}
                size={30}
              />
              <div className="min-w-0">
                <div className="break-words text-[12px] font-bold leading-tight text-ink">
                  {row.entry.name}
                </div>
                <div className="break-words text-[10px] text-muted">
                  @{row.entry.handle}
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-baseline justify-between text-[11px]">
              <span className="font-bold text-ink-2">
                {row.entry.wins}W–{row.entry.losses}L
              </span>
              <span
                className={`font-bold tabular-nums ${
                  row.entry.spread > 0
                    ? "text-emerald-ink"
                    : row.entry.spread < 0
                      ? "text-crimson-ink"
                      : "text-muted"
                }`}
              >
                {formatSpread(row.entry.spread)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-[20px] border border-line bg-surface">
        <div className="grid grid-cols-[minmax(40px,auto)_minmax(0,1fr)_52px_62px] items-center gap-2.5 border-b border-line px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted sm:px-5">
          <span>Place</span>
          <span>Player</span>
          <span className="text-right">W–L</span>
          <span className="text-right">Spread</span>
        </div>
        {rows.map((row) => {
          const isMe = Boolean(viewerUserId && row.entry.userId === viewerUserId);
          const isOpen = expandedUserId === row.entry.userId;
          const rankClass =
            row.rank === 1
              ? medalClass[0]
              : row.rank === 2
                ? medalClass[1]
                : row.rank === 3
                  ? medalClass[2]
                  : "bg-surface-3 text-muted";
          return (
            <div key={row.entry.userId} className={isMe ? "bg-gold/[0.06]" : ""}>
              <button
                type="button"
                onClick={() =>
                  setExpandedUserId((cur) =>
                    cur === row.entry.userId ? null : row.entry.userId,
                  )
                }
                className="grid w-full min-h-[58px] cursor-pointer grid-cols-[minmax(40px,auto)_minmax(0,1fr)_52px_62px] items-center gap-2.5 px-4 py-3 text-left transition hover:bg-surface-2 sm:px-5"
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-[10px] text-[11.5px] font-extrabold tabular-nums ${rankClass}`}
                >
                  {row.rank}
                </span>

                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    src={row.entry.avatarUrl}
                    name={row.entry.name}
                    size={30}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-1.5">
                      <span className="break-words text-[13.5px] font-bold text-ink">
                        {row.entry.name}
                      </span>
                      {row.tied && (
                        <span className="rounded-full bg-wash px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-muted">
                          Tied
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted">@{row.entry.handle}</div>
                  </div>
                </div>

                <span className="text-right text-[14px] font-extrabold tabular-nums text-ink">
                  {row.entry.wins}–{row.entry.losses}
                  {row.entry.draws > 0 ? `–${row.entry.draws}` : ""}
                </span>

                <span
                  className={`text-right text-[12.5px] font-bold tabular-nums ${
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
                    Firsts: {row.entry.firsts} · High game:{" "}
                    {row.entry.highGame || "—"}
                    {row.entry.bestWord
                      ? ` · Best word: ${row.entry.bestWord.word} (+${row.entry.bestWord.points})`
                      : ""}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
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

  const heroNote =
    t.status === "final"
      ? `Provisional until ${new Date(
          t.provisionalUntil ?? t.updatedAt,
        ).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })}`
      : t.status === "archived"
        ? `Final · ${room.standings.length} players`
        : t.status === "live" && activeRoundTables.length > 0
          ? `${finishedCount} of ${activeRoundTables.length} tables finished`
          : t.status === "registration"
            ? "Pairings open when the room is ready"
            : t.status === "checkin"
              ? "Check-in is open"
              : "";

  const myStanding = room.standings.find((r) => r.entry.userId === user?.id) ?? null;

  return (
    <AppShell active="tournaments">
      <TournamentRoomWatcher slug={t.slug} onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1000px] px-4 pt-5 pb-14 sm:px-7 sm:pt-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
          <Link href="/tournaments" className="font-semibold hover:text-ink">
            &larr; Noticeboard
          </Link>
          <span>
            {room.isCrew
              ? "You're on the crew"
              : t.where === "online"
                ? "Online event"
                : "In-person event"}
          </span>
        </div>

        <section className="tournament-hero relative overflow-hidden rounded-[28px] border border-white/10 shadow-card">
          <div className="tournament-hero-grid absolute inset-0" />
          <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gold/20 blur-3xl" />
          <div className="relative p-5 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#d8cfba]">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[#f6f1e4]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${eventStatusDot(t.status)}`}
                    />
                    {formatEventStateWord(t.status)}
                  </span>
                  <span>
                    {t.where === "online"
                      ? "Online"
                      : t.where === "in_person"
                        ? "In person"
                        : "Hybrid"}
                  </span>
                  {t.rated && (
                    <span className="rounded-full bg-[#f5b800] px-2 py-1 text-[#1b1608]">
                      Rated
                    </span>
                  )}
                  {room.isCrew && (
                    <span className="rounded-full border border-white/15 px-2 py-1">
                      Crew
                    </span>
                  )}
                </div>

                <h1 className="mt-3 max-w-[17ch] text-[clamp(2rem,5.4vw,3.3rem)] font-extrabold leading-[0.98] tracking-[-0.04em] text-[#f8f4e8]">
                  {t.name}
                </h1>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#d8cfba]">
                  <span>{formatTournamentSummaryLine(t)}</span>
                  <span className="text-white/25">·</span>
                  <span>
                    {activePlayersCount} of {t.capacity} players
                  </span>
                  <span className="text-white/25">·</span>
                  <Link
                    href={`/directors/${encodeURIComponent(t.hostHandle)}`}
                    className="font-semibold text-[#f6f1e4] underline decoration-[#f5b800]/60 underline-offset-4"
                  >
                    {formatCrewCreditLine(t)}
                  </Link>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                <BatonButton baton={baton} busy={busy} />
                {heroNote && (
                  <div className="max-w-[30ch] text-[11.5px] leading-snug text-[#cdbf9b] sm:text-right">
                    {heroNote}
                  </div>
                )}
              </div>
            </div>

            <RoundProgress t={t} />
          </div>
        </section>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {/* Quiet view switch & participant links — a mode toggle, not a tab bar */}
        <div className="mb-6 mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-line bg-surface p-1 shadow-card/40">
            <button
              type="button"
              onClick={() => setViewOverride("tables")}
              className={`min-h-[34px] cursor-pointer rounded-full px-3.5 text-[11.5px] font-bold transition ${
                activeSurface === "tables"
                  ? "bg-ink text-app"
                  : "text-muted hover:text-ink"
              }`}
            >
              Tables
            </button>
            <button
              type="button"
              onClick={() => setViewOverride("standings")}
              className={`min-h-[34px] cursor-pointer rounded-full px-3.5 text-[11.5px] font-bold transition ${
                activeSurface === "standings"
                  ? "bg-ink text-app"
                  : "text-muted hover:text-ink"
              }`}
            >
              Standings
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/tournaments/${t.canopyEventId ? "canopy" : t.slug}/report`}
              className="inline-flex min-h-[34px] items-center rounded-full border border-line bg-surface px-3 text-[11.5px] font-bold text-muted transition hover:text-ink"
            >
              Report
            </Link>
            {t.where !== "online" &&
              room.myEntry &&
              room.myEntry.status === "registered" &&
              t.currentRound === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction("check_in")}
                  className="koala-btn-emerald min-h-[34px] cursor-pointer rounded-full px-3.5 text-[11.5px] font-extrabold disabled:opacity-50"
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
                  className="min-h-[34px] cursor-pointer rounded-full border border-gold/40 bg-surface px-3.5 text-[11.5px] font-bold text-gold-ink transition hover:bg-surface-3 disabled:opacity-50"
                >
                  Join event
                </button>
              )}
            {room.isCrew && !t.canopyEventId && (
              <button
                type="button"
                onClick={() => setDirectorMode((v) => !v)}
                className={`min-h-[34px] cursor-pointer rounded-full border px-3.5 text-[11.5px] font-bold transition ${
                  directorMode
                    ? "border-gold bg-gold text-[#1b1608]"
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
                  className="cursor-pointer px-1 text-[11.5px] font-semibold text-muted hover:text-crimson-ink"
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
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">
                Your table
              </h2>
              <span className="text-[10.5px] font-semibold text-muted">
                Round {room.myTable.roundNumber} · Table {room.myTable.tableNumber}
              </span>
            </div>
            {room.myTable.isBye ? (
              <TableCard table={room.myTable} slug={t.slug} isMine />
            ) : (
              <div className="relative overflow-hidden rounded-[22px] border border-gold/35 bg-gradient-to-br from-gold/[0.14] via-surface to-surface p-4 shadow-card sm:p-5">
                <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-gold/20 blur-3xl" />
                <div className="relative flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-ink">
                    {room.myTable.status === "live"
                      ? "Board live"
                      : room.myTable.status === "recorded"
                        ? "Result filed"
                        : "Waiting room"}
                  </span>
                  <span className="text-[10.5px] font-semibold text-muted">
                    {room.myTable.lookers.length > 0
                      ? `${room.myTable.lookers.length} looking on`
                      : ""}
                  </span>
                </div>

                <div className="relative mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <SeatLine seat={room.myTable.seats[0]} align="left" />
                  <div className="px-1 text-center">
                    <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-faint">
                      Board
                    </div>
                    <div className="text-[24px] font-extrabold leading-none tabular-nums text-ink">
                      {room.myTable.tableNumber}
                    </div>
                    {room.myTable.scoreSlip && (
                      <div className="mt-1 text-[13px] font-extrabold tabular-nums text-gold-ink">
                        {room.myTable.scoreSlip.p1Score}–{room.myTable.scoreSlip.p2Score}
                      </div>
                    )}
                  </div>
                  <SeatLine seat={room.myTable.seats[1]} align="right" />
                </div>

                <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gold/20 pt-3">
                  <div className="text-[11.5px] text-ink-2">
                    {room.myTable.scoreSlip
                      ? `Final · ${formatRelativeAge(room.myTable.scoreSlip.recordedAt)}`
                      : room.myTable.status === "live"
                        ? "The board is open. Your clock is running."
                        : room.myTable.status === "set"
                          ? "Both tiles are down. Dealing now."
                          : room.myTable.status === "held"
                            ? "Someone asked for a minute."
                            : "Take your seat when you're ready."}
                  </div>
                  <Link
                    href={
                      room.myTable.status === "live" && room.myTable.gameId
                        ? `/game/${room.myTable.gameId}`
                        : `/tournaments/${t.slug}/table/${room.myTable.tableNumber}`
                    }
                    onClick={() => playTactileCue("tile")}
                    className={`inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[11px] px-5 text-[13px] font-extrabold whitespace-nowrap ${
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
              </div>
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
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">
                {t.currentRound > 0 && !t.canopyEventId
                  ? `Round ${t.currentRound} tables`
                  : "Tables"}
              </h2>
              <span className="text-[10.5px] text-muted">
                {activeRoundTables.length} tables · {finishedCount} final
              </span>
            </div>
            {activeRoundTables.length === 0 ? (
              <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-5 sm:p-6">
                <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-emerald/10 blur-3xl" />
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#12352b] text-[#f5b800] shadow-card">
                      <TrophyTileIcon size={30} />
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-surface bg-emerald text-[10px] font-extrabold text-white">
                        1
                      </span>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-ink">
                        The room is filling
                      </div>
                      <div className="mt-1 text-[24px] font-extrabold leading-none tracking-tight text-ink">
                        {activePlayersCount} of {t.capacity} players
                      </div>
                      <p className="mt-1.5 max-w-[46ch] text-[12.5px] leading-relaxed text-muted">
                        {t.status === "registration" || t.status === "draft"
                          ? "Round 1 isn't paired yet. The director will pair when the room is ready."
                          : "No active tables yet."}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald" />
                    Live room
                  </div>
                </div>
                {room.entries.length > 0 && (
                  <div className="relative mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                    {room.entries
                      .filter((e) => e.status !== "withdrawn" && e.status !== "removed")
                      .map((e) => (
                        <span
                          key={e.id}
                          className="inline-flex items-center gap-2 rounded-full border border-line bg-rail py-1 pl-1 pr-2.5 text-[11.5px] font-semibold text-ink-2"
                        >
                          <PlayerAvatar src={e.avatarUrl} name={e.name} size={24} />
                          @{e.handle}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeRoundTables.map((tbl) => (
                  <TableCard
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
              </div>
            )}
          </section>
        )}

        {/* The Room Feed (below tables/standings, never a side rail) */}
        <section>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">
              The room
            </h2>
            {room.feed.length > 8 && (
              <button
                type="button"
                onClick={() => setFeedExpanded((v) => !v)}
                className="cursor-pointer text-[11px] font-semibold text-muted hover:text-ink"
              >
                {feedExpanded ? "Show recent" : `Show all (${room.feed.length})`}
              </button>
            )}
          </div>
          <div className="rounded-[20px] border border-line bg-surface p-4 sm:p-5">
            {room.feed.length === 0 ? (
              <div className="text-[12.5px] text-muted">
                Room opened. Score slips and round announcements appear here.
              </div>
            ) : (
              <div className="relative">
                <div className="absolute bottom-2 left-[13px] top-2 w-px bg-line" />
                {[...room.feed]
                  .slice(feedExpanded ? -30 : -8)
                  .reverse()
                  .map((item) => (
                    <div key={item.id} className="relative flex gap-3 py-2">
                      <span
                        className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-extrabold ${feedTone(item.kind)}`}
                      >
                        {feedGlyph(item.kind)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-[12.5px] leading-relaxed text-ink-2">
                          {item.text}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-muted">
                          {formatRelativeAge(item.createdAt)}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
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
