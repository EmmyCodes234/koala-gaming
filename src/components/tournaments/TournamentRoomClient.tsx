"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  computeStandings,
  formatEventStateWord,
  formatRelativeAge,
  formatSpread,
  formatStandingRank,
  formatTournamentSummaryLine,
  type StandingRow,
  type TableDispute,
  type TournamentEntry,
  type TableSeat,
  type TournamentRecord,
  type TournamentRound,
  type TournamentTable,
} from "@/lib/tournaments";
import { formatChallengeRuleShort } from "@/lib/gameFormat";
import { playTactileCue } from "@/lib/soundEffects";
import type { TournamentRoomSnapshot } from "@/server/tournamentStore";
import { AppShell, openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { TournamentRoomWatcher } from "../ConvexRealtime";
import { ErrorBanner, LexiconBadge, Panel } from "../lobby/LobbyBits";
import { CountryFlag } from "../CountryFlag";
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

function tableStatusMeta(
  status: TournamentTable["status"],
  slip?: TournamentTable["scoreSlip"],
) {
  switch (status) {
    case "live":
      return {
        label: "Playing",
        dot: "bg-emerald",
        text: "text-emerald-ink",
      };
    case "set":
      return {
        label: "Dealing",
        dot: "bg-gold",
        text: "text-gold-ink",
      };
    case "held":
      return {
        label: "On hold",
        dot: "bg-gold",
        text: "text-gold-ink",
      };
    case "half_seated":
      return {
        label: "1 seated",
        dot: "bg-gold",
        text: "text-gold-ink",
      };
    case "recorded":
      return {
        label: slip?.status === "amended" ? "Edited" : "Final",
        dot: "bg-sky",
        text: "text-sky-ink",
      };
    case "disputed":
      return {
        label: "Disputed",
        dot: "bg-crimson",
        text: "text-crimson-ink",
      };
    case "abandoned":
      return {
        label: "Abandoned",
        dot: "bg-crimson",
        text: "text-crimson-ink",
      };
    default:
      return {
        label: "Waiting",
        dot: "bg-muted",
        text: "text-muted",
      };
  }
}

function SeatInline({
  seat,
  score,
  winner,
  align = "left",
}: {
  seat?: TableSeat;
  score?: number;
  winner?: boolean;
  align?: "left" | "right";
}) {
  return (
    <div
      className={`flex min-w-0 items-center gap-2.5 ${
        align === "right" ? "sm:flex-row-reverse sm:text-right" : ""
      }`}
    >
      {seat ? (
        <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={32} />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wash text-[11px] font-semibold text-muted">
          —
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div
          className={`flex items-center gap-1.5 ${
            align === "right" ? "sm:justify-end" : ""
          }`}
        >
          <span
            className={`truncate text-[13.5px] font-semibold ${
              winner ? "text-ink" : "text-ink-2"
            }`}
          >
            {seat ? seat.name : "Open seat"}
          </span>
          {seat?.countryCode && (
            <CountryFlag code={seat.countryCode} className="h-3 w-4 shrink-0" />
          )}
        </div>
        <div className="text-[11px] tabular-nums text-muted">
          {seat ? `@${seat.handle} · ${seat.rating}` : "Waiting for a player"}
        </div>
      </div>
      {typeof score === "number" && (
        <span
          className={`shrink-0 text-[18px] font-bold tabular-nums ${
            winner ? "text-gold-ink" : "text-ink-2"
          }`}
        >
          {score}
        </span>
      )}
    </div>
  );
}

function TableLedgerRow({
  table,
  slug,
  isMine,
  viewerUserId,
  showDirectorEdit,
  onOpenScoreSheet,
  onOpenDispute,
  entryByUserId,
}: {
  table: TournamentTable;
  slug: string;
  isMine?: boolean;
  viewerUserId?: string;
  showDirectorEdit?: boolean;
  onOpenScoreSheet?: (table: TournamentTable) => void;
  onOpenDispute?: (table: TournamentTable) => void;
  entryByUserId?: Map<string, TournamentEntry>;
}) {
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const slip = table.scoreSlip;
  const meta = tableStatusMeta(table.status, slip);

  if (table.isBye && s1) {
    return (
      <div className={`px-4 py-3.5 sm:px-5 ${isMine ? "bg-gold/[0.06]" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="w-16 shrink-0 text-[12px] font-semibold tabular-nums text-muted">
              Table {table.tableNumber}
            </span>
            <PlayerAvatar src={s1.avatarUrl} name={s1.name} size={30} />
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-ink">{s1.name}</div>
              <div className="text-[11.5px] text-muted">
                @{s1.handle} · Sitting out (bye) · +1 pt
              </div>
            </div>
          </div>
        </div>
      </div>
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
    <div
      className={`px-4 py-3.5 transition hover:bg-surface-2/60 sm:px-5 ${
        isMine
          ? "bg-gold/[0.06]"
          : table.status === "disputed"
            ? "bg-crimson/[0.05]"
            : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
          <span className="font-semibold tabular-nums text-ink-2">
            Table {table.tableNumber}
          </span>
          <span className={`inline-flex items-center gap-1.5 font-medium ${meta.text}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
          </span>
          {table.isRepeat && (
            <span className="font-semibold text-gold-ink">
              Rematch · round {table.repeatRound}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          {showDirectorEdit && onOpenScoreSheet && (
            <button
              type="button"
              onClick={() => onOpenScoreSheet(table)}
              className="cursor-pointer rounded-[8px] bg-wash px-2.5 py-1 text-[11.5px] font-semibold text-ink transition hover:bg-surface-3"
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
                className="cursor-pointer text-[11.5px] font-medium text-muted hover:text-crimson-ink"
              >
                Something&apos;s wrong
              </button>
            )}

          {slip && table.gameId && (
            <Link
              href={`/watch/${table.gameId}?analyze=1`}
              onClick={() => playTactileCue("tick")}
              className="rounded-[8px] bg-wash px-2.5 py-1 text-[11.5px] font-bold text-ink-2 transition hover:bg-surface-3 hover:text-ink"
            >
              Analyze
            </Link>
          )}

          <Link
            href={href}
            onClick={() => playTactileCue("tick")}
            className="font-semibold text-ink-3 transition hover:text-ink"
          >
            {isMine ? "Open table" : "Look on"} &rsaquo;
          </Link>
        </div>
      </div>

      {(slip || table.lookers.length > 0) && (
        <div className="mt-1 truncate text-[11.5px] text-muted">
          {slip
            ? `${slip.endReason} · ${formatRelativeAge(slip.recordedAt)}`
            : `${table.lookers.length} looking on`}
        </div>
      )}

      <div className="mt-1.5 grid grid-cols-[26px_minmax(0,1fr)_56px_48px] items-center gap-2.5 text-[10px] font-semibold tracking-wide text-muted-2 uppercase">
        <span />
        <span className="min-w-0">Players</span>
        <span className="text-right">Record</span>
        <span className="text-right">Score</span>
      </div>
      <div className="mt-1 space-y-1">
        {[
          { seat: s1, score: slip?.p1Score, won: winnerSeat === 0 },
          { seat: s2, score: slip?.p2Score, won: winnerSeat === 1 },
        ].map(({ seat, score, won }, idx) => {
          const entry = seat ? entryByUserId?.get(seat.userId) : undefined;
          return (
            <div key={idx} className="grid grid-cols-[26px_minmax(0,1fr)_56px_48px] items-center gap-2.5">
              {seat ? (
                <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={26} />
              ) : (
                <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-wash text-[10px] text-muted">
                  —
                </span>
              )}
              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`truncate text-[13.5px] font-semibold ${
                      won ? "text-ink" : "text-ink-2"
                    }`}
                  >
                    {seat ? seat.name : "Open seat"}
                  </span>
                  {seat?.countryCode && (
                    <CountryFlag code={seat.countryCode} className="h-3 w-4 shrink-0" />
                  )}
                  {won && (
                    <span className="shrink-0 text-[10px] font-bold text-gold-ink">Won</span>
                  )}
                </div>
                <div className="truncate text-[11px] tabular-nums text-muted">
                  {seat
                    ? `@${seat.handle} · ${seat.rating}${
                        entry && entry.firsts > 0 ? ` · ${entry.firsts} firsts` : ""
                      }`
                    : "Waiting for a player"}
                </div>
              </div>
              <span className="text-right text-[12px] font-medium tabular-nums text-muted">
                {entry ? `${entry.wins}–${entry.losses}` : ""}
              </span>
              <span
                className={`text-right text-[15px] font-bold tabular-nums ${
                  won ? "text-gold-ink" : "text-ink-2"
                }`}
              >
                {typeof score === "number" ? score : "—"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StandingsList({
  rows,
  viewerUserId,
  isComplete,
}: {
  rows: StandingRow[];
  viewerUserId?: string;
  isComplete?: boolean;
}) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  if (rows.length === 0) {
    return (
      <Panel className="p-6 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[12px] bg-wash text-gold-ink">
          <TrophyTileIcon size={22} />
        </div>
        <div className="mt-3 text-[15px] font-semibold text-ink">
          No standings yet
        </div>
        <p className="mt-1 text-[13px] text-muted">
          Standings update here once round 1 games finish.
        </p>
      </Panel>
    );
  }

  const placeTone = ["text-gold-ink", "text-ink-3", "text-bronze-ink"];

  return (
    <div className="space-y-4">
      {isComplete && rows.length >= 2 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {rows.slice(0, 3).map((row, idx) => (
            <Panel
              key={row.entry.userId}
              className={`p-4 ${idx === 0 ? "border-gold/40 bg-gold/[0.05]" : ""}`}
            >
              <div className="flex items-center justify-between text-[11.5px] font-semibold">
                <span className={placeTone[idx] ?? "text-muted"}>
                  {formatStandingRank(row.rank, row.tied)}
                </span>
                <span className="tabular-nums text-muted">
                  {row.entry.wins}–{row.entry.losses}
                  {row.entry.draws > 0 ? `–${row.entry.draws}` : ""}
                </span>
              </div>
              <div className="mt-3">
                <PlayerAvatar
                  src={row.entry.avatarUrl}
                  name={row.entry.name}
                  size={36}
                />
                <div className="mt-2 min-w-0">
                  <div
                    title={row.entry.name}
                    className="truncate text-[13.5px] font-semibold text-ink"
                  >
                    {row.entry.name}
                  </div>
                  <div className="truncate text-[11.5px] text-muted">
                    @{row.entry.handle}
                  </div>
                </div>
              </div>
              <div
                className={`mt-2 text-[12px] font-semibold tabular-nums ${
                  row.entry.spread > 0
                    ? "text-emerald-ink"
                    : row.entry.spread < 0
                      ? "text-crimson-ink"
                      : "text-muted"
                }`}
              >
                Spread {formatSpread(row.entry.spread)}
              </div>
            </Panel>
          ))}
        </div>
      )}

      <Panel className="divide-y divide-line overflow-hidden shadow-card">
        <div className="grid grid-cols-[minmax(58px,auto)_minmax(0,1fr)_56px_68px] items-center gap-2.5 bg-rail/60 px-4 py-2.5 text-[11.5px] font-medium text-muted sm:px-5">
          <span>Place</span>
          <span>Player</span>
          <span className="text-right">W–L</span>
          <span className="text-right">Spread</span>
        </div>
        {rows.map((row) => {
          const isMe = Boolean(viewerUserId && row.entry.userId === viewerUserId);
          const isOpen = expandedUserId === row.entry.userId;
          return (
            <div key={row.entry.userId} className={isMe ? "bg-gold/[0.06]" : ""}>
              <button
                type="button"
                onClick={() =>
                  setExpandedUserId((cur) =>
                    cur === row.entry.userId ? null : row.entry.userId,
                  )
                }
                className="grid w-full min-h-[56px] cursor-pointer grid-cols-[minmax(58px,auto)_minmax(0,1fr)_56px_68px] items-center gap-2.5 px-4 py-2.5 text-left transition hover:bg-surface-2 sm:px-5"
              >
                <span
                  className={`text-[12.5px] font-semibold tabular-nums ${
                    row.rank <= 3
                      ? placeTone[row.rank - 1] ?? "text-ink"
                      : "text-muted"
                  }`}
                >
                  {formatStandingRank(row.rank, row.tied)}
                </span>

                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    src={row.entry.avatarUrl}
                    name={row.entry.name}
                    size={30}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-ink">
                        {row.entry.name}
                      </span>
                      {row.entry.countryCode && (
                        <CountryFlag
                          code={row.entry.countryCode}
                          className="h-3 w-4 shrink-0"
                        />
                      )}
                    </div>
                    <div className="text-[11px] text-muted">
                      @{row.entry.handle}
                    </div>
                  </div>
                </div>

                <span className="text-right text-[13.5px] font-semibold tabular-nums text-ink">
                  {row.entry.wins}–{row.entry.losses}
                  {row.entry.draws > 0 ? `–${row.entry.draws}` : ""}
                </span>

                <span
                  className={`text-right text-[13px] font-semibold tabular-nums ${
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
                <div className="border-t border-line bg-rail/60 px-4 py-3 text-[12.5px] text-ink-3 sm:px-5">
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
      </Panel>
    </div>
  );
}

function VerticalRoundLedger({
  t,
  rounds,
  tablesCount,
}: {
  t: TournamentRecord;
  rounds: TournamentRound[];
  tablesCount: number;
}) {
  if (t.kind === "arena") {
    return (
      <Panel className="overflow-hidden shadow-card">
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-[13.5px] font-semibold text-ink">Format & pace</h2>
        </div>
        <div className="px-4 py-3.5 text-[13px] text-ink-2 sm:px-5">
          Continuous arena pairing. New matches pair directly from the arena queue.
        </div>
        <div className="border-t border-line px-4 py-2.5 text-[12px] tabular-nums text-muted sm:px-5">
          {tablesCount} {tablesCount === 1 ? "table" : "tables"} on record
        </div>
      </Panel>
    );
  }

  const total = Math.max(1, t.totalRounds);
  const items = Array.from({ length: total }, (_, idx) => {
    const n = idx + 1;
    const rec = rounds.find((r) => r.roundNumber === n);
    const done =
      t.status === "final" ||
      t.status === "archived" ||
      rec?.status === "complete" ||
      (rec && rec.totalTables > 0 && rec.completedTables >= rec.totalTables);
    const current = !done && n === t.currentRound && t.status === "live";

    let stateText = "Up next";
    let tone = "text-muted";
    if (done) {
      stateText = "Complete";
      tone = "font-semibold text-ink-2";
    } else if (current) {
      stateText = rec
        ? `${rec.completedTables}/${rec.totalTables} done`
        : "Playing";
      tone = "text-emerald-ink";
    } else if (rec && rec.totalTables > 0) {
      stateText = `${rec.totalTables} tables`;
      tone = "text-gold-ink";
    }

    return { n, stateText, tone, current };
  });

  return (
    <Panel className="overflow-hidden shadow-card">
      <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[13.5px] font-semibold text-ink">Rounds</h2>
        <span className="text-[12px] tabular-nums text-muted">
          {Math.min(t.currentRound, total)} of {total}
        </span>
      </div>
      <div className="divide-y divide-line">
        {items.map((item) => (
          <div
            key={item.n}
            className={`flex items-center justify-between px-4 py-2.5 text-[13px] sm:px-5 ${
              item.current ? "bg-emerald/[0.06]" : ""
            }`}
          >
            <span className={item.current ? "font-semibold text-ink" : "text-ink-2"}>
              Round {item.n}
            </span>
            <span className={`text-[12px] font-medium tabular-nums ${item.tone}`}>
              {item.stateText}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function TournamentRoomClient({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const initialDirectorMode = searchParams.get("mode") === "director";
  const { user } = useAuth();

  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [directorMode, setDirectorMode] = useState(initialDirectorMode);
  const [scoreSheetTable, setScoreSheetTable] = useState<TournamentTable | null>(null);
  const [disputeTable, setDisputeTable] = useState<TournamentTable | null>(null);
  const [disputeCategory, setDisputeCategory] = useState<TableDispute["category"]>("score");
  const [disputeNote, setDisputeNote] = useState("");
  const [copiedShare, setCopiedShare] = useState(false);
  const [feedExpanded, setFeedExpanded] = useState(false);
  const [tabChoice, setTabChoice] = useState<"tables" | "standings" | "run" | null>(null);
  const [viewRound, setViewRound] = useState<number | null>(null);
  const [leftTab, setLeftTab] = useState<"players" | "room">("players");
  const [copiedLink, setCopiedLink] = useState(false);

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
    return room.tables.filter((tbl) => tbl.roundNumber === t.currentRound);
  }, [room, t]);

  // Tables actually shown: browsable past rounds × selected division.
  const shownRound = viewRound ?? t?.currentRound ?? 1;
  const shownRoundTables = useMemo(() => {
    if (!room || !t) return [];
    const divId = selectedDivisionId ?? t.divisions[0]?.id;
    return room.tables.filter(
      (tbl) =>
        tbl.roundNumber === shownRound &&
        (t.divisions.length <= 1 || !divId || tbl.divisionId === divId),
    );
  }, [room, t, shownRound, selectedDivisionId]);

  const maxPairedRound = useMemo(() => {
    if (!room || !t) return 1;
    return Math.max(
      1,
      t.currentRound,
      ...room.tables.map((tbl) => tbl.roundNumber),
    );
  }, [room, t]);

  const entryByUserId = useMemo(
    () => new Map<string, TournamentEntry>((room?.entries ?? []).map((e) => [e.userId, e])),
    [room],
  );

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

  const activeTab: "tables" | "standings" | "run" =
    tabChoice ?? (directorMode && room?.isCrew ? "run" : defaultSurface);

  // Compute the single baton (Law 2: exactly one filled button per surface).
  const baton = useMemo<BatonAction | null>(() => {
    if (!room || !t) return null;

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
  }, [currentRoundComplete, room, runAction, t]);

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
        ? `${room.standings.length} players finished`
        : t.status === "live" && activeRoundTables.length > 0
          ? t.kind === "arena"
            ? `${activeRoundTables.length} ${activeRoundTables.length === 1 ? "table" : "tables"} played`
            : `Round ${t.currentRound} of ${t.totalRounds} · ${finishedCount}/${activeRoundTables.length} done`
          : t.status === "checkin"
            ? "Check-in is open"
            : "";

  const myStanding = room.standings.find((r) => r.entry.userId === user?.id) ?? null;

  return (
    <AppShell active="tournaments">
      <TournamentRoomWatcher slug={t.slug} onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-5 pb-16 sm:px-7 sm:pt-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
          <Link href="/tournaments" className="font-medium hover:text-ink">
            &larr; Noticeboard
          </Link>
          <span>
            {room.isCrew
              ? "You're on the crew"
              : t.where === "online"
                ? "Online event"
                : t.where === "in_person"
                  ? "In-person event"
                  : "Hybrid event"}
          </span>
        </div>

        <section className="rounded-[16px] border border-line bg-surface px-5 py-4 shadow-card">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${eventStatusDot(t.status)}`}
                  aria-hidden="true"
                />
                <h1 className="text-[20px] font-bold leading-tight tracking-[-0.01em] text-ink">
                  {t.name}
                </h1>
                <span className="text-[12px] font-medium text-muted">
                  {formatEventStateWord(t.status)}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
                <span>{formatTournamentSummaryLine(t)}</span>
                <span className="tabular-nums">
                  {activePlayersCount} of {t.capacity} players
                </span>
                <span>
                  Hosted by{" "}
                  <Link
                    href={`/directors/${encodeURIComponent(t.hostHandle)}`}
                    className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                  >
                    @{t.hostHandle}
                  </Link>
                </span>
                {heroNote && <span className="tabular-nums">{heroNote}</span>}
              </div>
            </div>

            {baton && (
              <div className="shrink-0">
                <BatonButton baton={baton} busy={busy} />
              </div>
            )}
          </div>
        </section>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {/* Room tabs (Woogles-familiar skeleton, Koala names) + participant utilities */}
        <div className="mb-5 mt-4 flex flex-wrap items-end justify-between gap-3 border-b border-line">
          <div className="flex items-center gap-5" role="tablist" aria-label="Tournament room">
            {(
              [
                { id: "tables", label: "Tables" },
                { id: "standings", label: "Standings" },
                ...(room.isCrew ? [{ id: "run", label: "Run sheet" }] : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setTabChoice(tab.id as "tables" | "standings" | "run")}
                className={`min-h-[40px] cursor-pointer border-b-2 px-1 text-[13px] transition ${
                  activeTab === tab.id
                    ? "border-gold-ink font-bold text-ink"
                    : "border-transparent font-semibold text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-2">
            <Link
              href={`/tournaments/${t.slug}/report`}
              className="inline-flex min-h-[36px] items-center rounded-[10px] bg-wash px-3 text-[12.5px] font-semibold text-ink-2 transition hover:bg-surface-3 hover:text-ink"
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
                  className="koala-btn-emerald min-h-[36px] cursor-pointer rounded-[10px] px-3.5 text-[12.5px] font-extrabold disabled:opacity-50"
                >
                  I&apos;m here
                </button>
              )}
            {room.isCrew &&
              (!room.myEntry ||
                room.myEntry.status === "withdrawn" ||
                room.myEntry.status === "removed") &&
              (t.status === "registration" ||
                (t.status === "live" && t.kind === "arena")) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction("join")}
                  className="min-h-[36px] cursor-pointer rounded-[10px] bg-wash px-3.5 text-[12.5px] font-semibold text-gold-ink transition hover:bg-surface-3 disabled:opacity-50"
                >
                  Join event
                </button>
              )}
            {room.myEntry &&
              room.myEntry.status !== "withdrawn" &&
              (t.status === "registration" || t.status === "live") && (
                <button
                  type="button"
                  onClick={() => void runAction("withdraw")}
                  className="min-h-[36px] cursor-pointer px-2 text-[12.5px] font-medium text-muted hover:text-crimson-ink"
                >
                  Withdraw
                </button>
              )}
          </div>
        </div>

        {/* Quiet Pause Banner (Flow F4) */}
        {t.status === "paused" && (
          <Panel className="mb-5 border-gold/40 bg-gold/10 p-4 text-[13px] font-medium text-ink">
            Event paused by @{t.hostHandle}. Live boards continue; new pairings resume shortly.
          </Panel>
        )}

        {/* Ceremony (Flow G2) when final or archived */}
        {(t.status === "final" || t.status === "archived") && (
          <Panel className="mb-6 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-wash text-gold-ink">
                  <TrophyTileIcon size={22} />
                </span>
                <div>
                  <div className="text-[12px] font-semibold text-gold-ink">
                    {t.status === "final" ? "Provisional champion" : "Champion"}
                  </div>
                  <div className="mt-0.5 text-[18px] font-semibold text-ink">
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
                  href={`/tournaments/${t.slug}/report`}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] bg-wash px-4 text-[12.5px] font-semibold text-ink-2 hover:bg-surface-3"
                >
                  View report
                </Link>
              </div>
            </div>

            {myStanding && (
              <div className="mt-4 border-t border-line pt-3 text-[13px] text-ink-2">
                Your finish:{" "}
                <strong>
                  {formatStandingRank(myStanding.rank, myStanding.tied)}
                </strong>{" "}
                · {myStanding.entry.wins}W–{myStanding.entry.losses}L ·{" "}
                {formatSpread(myStanding.entry.spread)}
                {myStanding.entry.highGame > 0
                  ? ` · Best game ${myStanding.entry.highGame}`
                  : ""}
              </div>
            )}
          </Panel>
        )}

        <div className="grid gap-5 lg:grid-cols-[248px_minmax(0,1fr)_264px] lg:items-start">
          {/* Left rail: Players / Room — Woogles pane, Koala contents (feed lives here now) */}
          <aside className="order-2 min-w-0 lg:order-1 lg:sticky lg:top-4">
            <Panel className="overflow-hidden shadow-card">
              <div className="flex border-b border-line" role="tablist" aria-label="Players and room">
                {(
                  [
                    { id: "players", label: "Players" },
                    { id: "room", label: "Room" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={leftTab === tab.id}
                    onClick={() => setLeftTab(tab.id)}
                    className={`min-h-[40px] flex-1 cursor-pointer border-b-2 text-[12px] transition ${
                      leftTab === tab.id
                        ? "border-gold-ink font-bold text-ink"
                        : "border-transparent font-semibold text-muted hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {leftTab === "players" ? (
                <div className="max-h-[560px] overflow-y-auto">
                  {t.divisions.map((div) => {
                    const members = room.entries.filter(
                      (e) =>
                        e.divisionId === div.id &&
                        e.status !== "withdrawn" &&
                        e.status !== "removed",
                    );
                    return (
                      <div key={div.id}>
                        <div className="border-b border-line bg-rail/60 px-4 py-2 text-[11px] font-bold tracking-wide text-muted-2 uppercase">
                          {div.name} · {members.length}
                        </div>
                        {members.length === 0 ? (
                          <p className="px-4 py-3 text-[12px] text-muted">No players yet.</p>
                        ) : (
                          <div className="divide-y divide-line">
                            {members.map((e) => {
                              const eventDone =
                                t.status === "final" || t.status === "archived";
                              const here =
                                !eventDone &&
                                (e.status === "checked_in" || e.status === "active");
                              const statusLabel =
                                eventDone
                                  ? "Finished"
                                  : e.status === "finished"
                                    ? "Finished"
                                    : e.status === "no_show"
                                    ? "No-show"
                                    : e.status === "waitlisted"
                                      ? "Waitlist"
                                      : e.status === "invited"
                                        ? "Invited"
                                        : here
                                          ? "Here"
                                          : "Entered";
                              return (
                                <div key={e.id} className="flex items-center gap-2.5 px-4 py-2.5">
                                  <PlayerAvatar src={e.avatarUrl} name={e.name} size={28} />
                                  <div className="min-w-0 flex-1 leading-tight">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate text-[13px] font-semibold text-ink">
                                        {e.name}
                                      </span>
                                      {e.countryCode && (
                                        <CountryFlag code={e.countryCode} className="h-3 w-4 shrink-0" />
                                      )}
                                    </div>
                                    <div className="truncate text-[11px] tabular-nums text-muted">
                                      @{e.handle} · {e.rating}
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 text-[10.5px] font-bold ${
                                      here
                                        ? "text-emerald-ink"
                                        : e.status === "no_show"
                                          ? "text-crimson-ink"
                                          : "text-muted-2"
                                    }`}
                                  >
                                    {statusLabel}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-[11px] font-bold tracking-wide text-muted-2 uppercase">
                      Room feed
                    </span>
                    {room.feed.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setFeedExpanded((v) => !v)}
                        className="cursor-pointer text-[11.5px] font-medium text-muted hover:text-ink"
                      >
                        {feedExpanded ? "Show recent" : `Show all (${room.feed.length})`}
                      </button>
                    )}
                  </div>
                  <div className="max-h-[520px] divide-y divide-line overflow-y-auto border-t border-line">
                    {room.feed.length === 0 ? (
                      <div className="px-4 py-4 text-[12.5px] text-muted">
                        Room opened. Score slips and round announcements appear here.
                      </div>
                    ) : (
                      [...room.feed]
                        .slice(feedExpanded ? -30 : -10)
                        .reverse()
                        .map((item) => (
                          <div key={item.id} className="px-4 py-3">
                            <div className="text-[12.5px] leading-relaxed text-ink-2">
                              {item.text}
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted">
                              {formatRelativeAge(item.createdAt)}
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </Panel>
          </aside>

          {/* Primary Column: Your Table + Main Surface */}
          <div className="order-1 min-w-0 space-y-6 lg:order-2">
            {room.myTable && t.status === "live" && (
              <section>
                {room.myTable.isBye ? (
                  <Panel className="overflow-hidden border-gold/35">
                    <TableLedgerRow table={room.myTable} slug={t.slug} isMine />
                  </Panel>
                ) : (
                  <Panel className="border-gold/40 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="font-semibold text-gold-ink">
                        Your table · Round {room.myTable.roundNumber} · Board{" "}
                        {room.myTable.tableNumber}
                      </span>
                      <span className="text-muted">
                        {room.myTable.status === "live"
                          ? "Board live"
                          : room.myTable.status === "recorded"
                            ? "Result filed"
                            : "Waiting room"}
                        {room.myTable.lookers.length > 0
                          ? ` · ${room.myTable.lookers.length} looking on`
                          : ""}
                      </span>
                    </div>

                    <div className="mt-3.5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-4">
                      <SeatInline seat={room.myTable.seats[0]} align="left" />
                      <div className="flex items-center justify-center gap-2 sm:flex-col sm:gap-0.5">
                        <span className="text-[11px] font-medium text-muted">
                          Table {room.myTable.tableNumber}
                        </span>
                        {room.myTable.scoreSlip && (
                          <span className="text-[15px] font-bold tabular-nums text-gold-ink">
                            {room.myTable.scoreSlip.p1Score}–
                            {room.myTable.scoreSlip.p2Score}
                          </span>
                        )}
                      </div>
                      <SeatInline seat={room.myTable.seats[1]} align="right" />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                      <div className="text-[12.5px] text-ink-2">
                        {room.myTable.scoreSlip
                          ? `Final · ${formatRelativeAge(room.myTable.scoreSlip.recordedAt)}`
                          : room.myTable.status === "live"
                            ? "The board is open. Your clock is running."
                            : room.myTable.status === "set"
                              ? "Both players seated. Dealing tiles now."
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
                        className={`inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-[10px] px-5 text-[13px] font-extrabold whitespace-nowrap ${
                          room.myTable.status === "live"
                            ? "koala-btn-emerald"
                            : "koala-btn-amber"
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

            {/* Division switcher — shared by Tables and Standings */}
            {t.divisions.length > 1 && activeTab !== "run" && (
              <div
                className="inline-flex flex-wrap rounded-[11px] border border-line bg-rail p-1"
                role="tablist"
                aria-label="Division"
              >
                {t.divisions.map((div) => {
                  const active =
                    (selectedDivisionId ?? t.divisions[0].id) === div.id;
                  return (
                    <button
                      key={div.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedDivisionId(div.id)}
                      className={`min-h-[34px] cursor-pointer rounded-[8px] px-3 text-[12.5px] font-medium transition ${
                        active
                          ? "bg-wash font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      {div.name}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === "run" && room.isCrew && room.myRole ? (
              <DirectorPanel
                room={room}
                myRole={room.myRole}
                onRefresh={refresh}
                onOpenScoreSheet={(tbl) => setScoreSheetTable(tbl)}
                onFinish={() => void runAction("finish")}
                onPublish={() => void runAction("publish")}
              />
            ) : activeTab === "standings" ? (
              <section>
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
                  isComplete={t.status === "final" || t.status === "archived"}
                />
              </section>
            ) : (
              <section>
                <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="text-[15px] font-semibold text-ink">
                    {t.currentRound > 0 ? `Round ${shownRound} tables` : "Tables"}
                  </h2>
                  {shownRoundTables.length > 0 && (
                    <span className="text-[12px] tabular-nums text-muted">
                      {shownRoundTables.filter((tbl) => tbl.status === "recorded").length} of{" "}
                      {shownRoundTables.length} finished
                    </span>
                  )}
                  {shownRound !== t.currentRound && (
                    <span className="text-[12px] font-medium text-gold-ink">
                      Looking back ·{" "}
                      <button
                        type="button"
                        onClick={() => setViewRound(null)}
                        className="cursor-pointer underline underline-offset-4 hover:text-ink"
                      >
                        back to round {t.currentRound}
                      </button>
                    </span>
                  )}
                </div>
                {shownRoundTables.length === 0 ? (
                  <Panel className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-semibold text-ink">
                          {activePlayersCount} of {t.capacity} players registered
                        </div>
                        <p className="mt-1 text-[13px] text-muted">
                          {shownRound !== t.currentRound
                            ? `No tables were paired in round ${shownRound}.`
                            : t.kind === "arena"
                              ? "Tables appear here as players match in the arena lobby."
                              : t.status === "registration" ||
                                  t.status === "draft" ||
                                  t.status === "checkin"
                                ? "Round 1 isn't paired yet. Pairings appear here once the director opens the round."
                                : "No active tables in this round yet."}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald" />
                        Live room
                      </span>
                    </div>
                    {room.entries.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                        {room.entries
                          .filter(
                            (e) =>
                              e.status !== "withdrawn" &&
                              e.status !== "removed",
                          )
                          .map((e) => (
                            <span
                              key={e.id}
                              className="inline-flex items-center gap-2 rounded-full bg-wash py-1 pl-1 pr-2.5 text-[12px] font-medium text-ink-2"
                            >
                              <PlayerAvatar
                                src={e.avatarUrl}
                                name={e.name}
                                size={22}
                              />
                              @{e.handle}
                            </span>
                          ))}
                      </div>
                    )}
                  </Panel>
                ) : (
                  <Panel className="divide-y divide-line overflow-hidden shadow-card">
                    {shownRoundTables.map((tbl) => (
                      <TableLedgerRow
                        key={tbl.id}
                        table={tbl}
                        slug={t.slug}
                        isMine={room.myTable?.id === tbl.id}
                        viewerUserId={user?.id}
                        entryByUserId={entryByUserId}
                        showDirectorEdit={
                          directorMode &&
                          shownRound === t.currentRound &&
                          room.isCrew &&
                          room.myRole !== "steward" &&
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

                {/* Round browser — pinned while scrolling the tables */}
                {t.totalRounds > 0 && (
                  <div className="mt-4 flex justify-center">
                    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-rail/95 px-1.5 py-1 shadow-card backdrop-blur">
                      <button
                        type="button"
                        aria-label="Previous round"
                        disabled={shownRound <= 1}
                        onClick={() => setViewRound(shownRound - 1)}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[15px] font-bold text-muted transition hover:bg-surface-3 hover:text-ink disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent"
                      >
                        ‹
                      </button>
                      <span className="px-2 text-[12.5px] font-bold whitespace-nowrap tabular-nums text-ink">
                        Round {shownRound} of {t.totalRounds}
                        {shownRound === t.currentRound && t.currentRound > 0 && t.status === "live"
                          ? " · now"
                          : ""}
                      </span>
                      <button
                        type="button"
                        aria-label="Next round"
                        disabled={shownRound >= maxPairedRound}
                        onClick={() => setViewRound(shownRound + 1)}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[15px] font-bold text-muted transition hover:bg-surface-3 hover:text-ink disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent"
                      >
                        ›
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

          </div>

          {/* Right Summary Rail: Vertical Round Ledger & Event Details */}
          <aside className="order-3 space-y-5 lg:sticky lg:top-4">
            <VerticalRoundLedger
              t={t}
              rounds={room.rounds}
              tablesCount={room.tables.length}
            />

            <Panel className="overflow-hidden shadow-card">
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <h2 className="text-[13.5px] font-semibold text-ink">
                  About this night
                </h2>
              </div>
              {t.description && (
                <div className="border-b border-line px-4 py-3 text-[12.5px] leading-relaxed whitespace-pre-line text-ink-2 sm:px-5">
                  {t.description}
                </div>
              )}
              <div className="divide-y divide-line text-[13px]">
                <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                  <span className="text-muted">Lexicon</span>
                  <LexiconBadge dictionary={t.rules.dictionary} />
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                  <span className="text-muted">Clock</span>
                  <span className="font-medium tabular-nums text-ink">
                    {t.rules.minutesPerSide} min
                    {t.rules.incrementSec ? ` + ${t.rules.incrementSec}s` : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                  <span className="text-muted">Challenge</span>
                  <span className="font-medium text-ink">
                    {formatChallengeRuleShort(t.rules.challengeRule)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                  <span className="text-muted">Director</span>
                  <Link
                    href={`/directors/${encodeURIComponent(t.hostHandle)}`}
                    className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                  >
                    @{t.hostHandle}
                  </Link>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                  <span className="text-muted">Share</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(window.location.href);
                        setCopiedLink(true);
                        window.setTimeout(() => setCopiedLink(false), 2000);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    className="cursor-pointer font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                  >
                    {copiedLink ? "Copied!" : "Copy room link"}
                  </button>
                </div>
              </div>
            </Panel>
          </aside>
        </div>
      </div>

      {scoreSheetTable && user && room.myRole && (
        <ResultSheetModal
          slug={t.slug}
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
                className="mt-3 w-full rounded-[10px] border border-line-strong bg-rail p-3 text-[16px] text-ink sm:text-[13px]"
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
