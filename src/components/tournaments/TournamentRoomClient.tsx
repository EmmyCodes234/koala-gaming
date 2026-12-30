"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeStandings,
  formatCountdownClock,
  formatEventStateWord,
  formatRelativeAge,
  formatSpread,
  formatStandingRank,
  formatTournamentSummaryLine,
  latestDirectorAnnouncement,
  walkoverDue,
  recomputeEntriesFromTables,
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
import { PlayerScorecard } from "./PlayerScorecard";
import { PrizePoolCard } from "./PrizeTable";
import { PlayerAvatar } from "../PlayerAvatar";
import { NavKoalaLogo3D, TrophyTileIcon } from "../ScrabbleIcons";
import { BadgeMedal } from "../badges/BadgeMedal";
import { FoundingBadge } from "../badges/FoundingBadge";
import { DirectorPanel } from "./DirectorPanel";
import { VegasLeaderboard } from "./VegasLeaderboard";
import { ResultSheetModal } from "./ResultSheetModal";
import { TournamentChat } from "./TournamentChat";
import { useDialogFocus } from "../useDialogFocus";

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
        dot: "bg-gold",
        text: "text-gold-ink",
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
  liveRating,
}: {
  seat?: TableSeat;
  score?: number;
  winner?: boolean;
  align?: "left" | "right";
  liveRating?: number;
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
            title={seat?.name}
            className={`min-w-0 truncate text-[13.5px] font-semibold ${
              winner ? "text-ink" : "text-ink-2"
            }`}
          >
            {seat ? `@${seat.handle}` : "Open seat"}
          </span>
          {seat?.countryCode && (
            <CountryFlag code={seat.countryCode} className="h-3 w-4 shrink-0" />
          )}
        </div>
        <div className="text-[11px] tabular-nums text-muted">
          {seat
            ? liveRating !== undefined && liveRating !== seat.rating
              ? `${liveRating} (${liveRating > seat.rating ? "+" : ""}${liveRating - seat.rating})`
              : seat.rating
            : "Waiting for a player"}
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
              <div className="text-[13.5px] font-semibold text-ink">@{s1.handle}</div>
              <div className="text-[11.5px] text-muted">
                Sitting out (bye) · +1 pt
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isPlayerOnTable = Boolean(
    viewerUserId &&
      (table.playerOneUserId === viewerUserId ||
        table.playerTwoUserId === viewerUserId),
  );

  const href =
    table.status === "live" && table.gameId
      ? isPlayerOnTable
        ? `/game/${table.gameId}`
        : `/watch/${table.gameId}`
      : `/tournaments/${slug}/table/${table.tableNumber}`;

  const winnerSeat = slip?.winnerSeat;
  const entry1 = s1 ? entryByUserId?.get(s1.userId) : undefined;
  const entry2 = s2 ? entryByUserId?.get(s2.userId) : undefined;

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
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11.5px]">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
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

        <div className="flex flex-wrap items-center gap-2">
          {showDirectorEdit && onOpenScoreSheet && (
            <button
              type="button"
              onClick={() => onOpenScoreSheet(table)}
              className="cursor-pointer rounded-[5px] border border-line-strong px-2.5 py-[5px] text-[11.5px] font-semibold whitespace-nowrap text-ink-2 transition hover:border-gold-ink/50 hover:text-ink"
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
                className="cursor-pointer text-[11.5px] font-medium whitespace-nowrap text-muted hover:text-crimson-ink"
              >
                Something&apos;s wrong
              </button>
            )}

          {slip && table.gameId && (
            <Link
              href={`/watch/${table.gameId}?analyze=1`}
              onClick={() => playTactileCue("tick")}
              className="rounded-[5px] border border-gold-ink/50 px-2.5 py-[5px] text-[11.5px] font-semibold whitespace-nowrap text-gold-ink transition hover:bg-gold/10"
            >
              Analyze
            </Link>
          )}
          <Link
            href={href}
            onClick={() => playTactileCue("tick")}
            className="text-[11.5px] font-semibold whitespace-nowrap text-gold-ink underline-offset-4 hover:underline"
          >
            {isPlayerOnTable ? "Play" : isMine ? "Open table" : "Look on"} &rsaquo;
          </Link>
        </div>
      </div>

      <div className="mt-1.5 space-y-1">
        {[s1, s2].map((seat, idx) => {
          const won = idx === 0 ? winnerSeat === 0 : winnerSeat === 1;
          const entry = idx === 0 ? entry1 : entry2;
          const score = idx === 0 ? slip?.p1Score : slip?.p2Score;
          return (
            <div key={idx} className="flex items-start gap-1.5 leading-[1.35]">
              <span
                title={seat ? seat.name : undefined}
                className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${
                  won ? "text-ink" : "text-ink-2"
                }`}
              >
                {seat ? `@${seat.handle}` : "Open seat"}
              </span>
              {seat?.countryCode && (
                <CountryFlag code={seat.countryCode} className="mt-1 h-3 w-4 shrink-0" />
              )}
              {seat?.isFoundingPlayer && <FoundingBadge size={16} />}
              {seat?.highestBadgeId && <BadgeMedal badgeId={seat.highestBadgeId} size={16} />}
              {won && (
                <span className="shrink-0 rounded-full bg-gold/15 px-1.5 py-px text-[10px] font-bold text-gold-ink">
                  Won
                </span>
              )}
              {slip && slip.firstSeat === idx && (
                <span className="shrink-0 rounded-full bg-emerald/15 px-1.5 py-px text-[10px] font-bold text-emerald-ink">
                  1st
                </span>
              )}
              {entry && (
                <span className="shrink-0 text-[13px] tabular-nums text-muted">
                  ({entry.wins}–{entry.losses})
                </span>
              )}
              {score !== undefined && score !== null && (
                <span
                  className={`w-9 shrink-0 text-right text-[15px] tabular-nums ${
                    won ? "font-extrabold text-gold-ink" : "font-medium text-ink-2"
                  }`}
                >
                  {score}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {!slip && table.lookers.length > 0 && (
        <div className="mt-1 text-[11px] font-medium text-muted">
          {table.lookers.length} looking on
        </div>
      )}
    </div>
  );
}

function StandingsList({
  rows,
  viewerUserId,
  isComplete,
  tables,
  totalRounds,
  divisions,
}: {
  rows: StandingRow[];
  viewerUserId?: string;
  isComplete?: boolean;
  tables?: TournamentTable[];
  totalRounds?: number;
  divisions?: TournamentRecord["divisions"];
}) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [scorecardUserId, setScorecardUserId] = useState<string | null>(null);
  const scorecardRow = scorecardUserId
    ? (rows.find((r) => r.entry.userId === scorecardUserId) ?? null)
    : null;

  if (rows.length === 0) {
    return (
      <Panel className="m-4 p-6 text-center">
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

  return (
    <div>
      {!isComplete && (
        <p className="px-4 pt-3 text-[12px] text-muted">
          Standings are provisional until every result is in.
        </p>
      )}
      <div className="divide-y divide-line">
        <div className="grid grid-cols-[28px_minmax(0,1fr)_30px_30px_52px_20px] items-stretch border-b border-line px-4 py-2.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-2 uppercase sm:grid-cols-[48px_minmax(0,1fr)_52px_52px_108px_28px] sm:px-5">
          <span aria-hidden="true" />
          <span className="flex items-center pr-2">Player</span>
          <span className="flex items-center justify-center border-l border-line">W</span>
          <span className="flex items-center justify-center border-l border-line">L</span>
          <span className="flex items-center justify-end border-l border-line pr-1 pl-2 sm:pr-2">Spread</span>
          <span aria-hidden="true" />
        </div>
        {rows.map((row) => {
          const isMe = Boolean(viewerUserId && row.entry.userId === viewerUserId);
          const isOpen = expandedUserId === row.entry.userId;
          const spreadTextClass =
            row.entry.spread > 0
              ? "text-emerald-ink"
              : row.entry.spread < 0
                ? "text-crimson-ink"
                : "text-muted";
          return (
            <div key={row.entry.userId} className={isMe ? "bg-gold/[0.06]" : ""}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                onClick={() =>
                  setExpandedUserId((cur) =>
                    cur === row.entry.userId ? null : row.entry.userId,
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setExpandedUserId((cur) =>
                      cur === row.entry.userId ? null : row.entry.userId,
                    );
                  }
                }}
                className="grid w-full min-h-[48px] cursor-pointer grid-cols-[28px_minmax(0,1fr)_30px_30px_52px_20px] items-stretch px-4 py-1.5 text-left transition hover:bg-surface-2 sm:grid-cols-[48px_minmax(0,1fr)_52px_52px_108px_28px] sm:px-5 sm:py-0"
              >
                <span className="flex shrink-0 items-center justify-center sm:justify-start sm:pl-1">
                  <span
                    className={
                      row.rank === 1 && !row.tied
                        ? "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-gold px-1 text-[11px] font-extrabold tabular-nums text-[#201806]"
                        : row.rank === 2 && !row.tied
                          ? "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#dcdcdc] px-1 text-[11px] font-extrabold tabular-nums text-[#333333]"
                          : row.rank === 3 && !row.tied
                            ? "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#e3a76f] px-1 text-[11px] font-extrabold tabular-nums text-[#3a2110]"
                            : "min-w-6 shrink-0 px-1 text-center text-[13.5px] font-bold tabular-nums text-ink"
                    }
                  >
                    {formatStandingRank(row.rank, row.tied)}
                  </span>
                </span>
                <div className="flex min-w-0 flex-col justify-center pr-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!tables}
                        onClick={(e) => {
                          e.stopPropagation();
                          setScorecardUserId(row.entry.userId);
                        }}
                        aria-label={`Scorecard for @${row.entry.handle}`}
                        title={`@${row.entry.handle} scorecard`}
                        className="min-w-0 cursor-pointer text-left disabled:cursor-default"
                      >
                        <span title={row.entry.name} className="block min-w-0 text-[15px] font-semibold break-all text-ink">
                          @{row.entry.handle}
                        </span>
                      </button>
                      {row.entry.countryCode && (
                        <span className="hidden shrink-0 min-[480px]:block">
                          <CountryFlag code={row.entry.countryCode} className="h-3 w-4 shrink-0" />
                        </span>
                      )}
                      {row.entry.isFoundingPlayer && (
                        <span className="hidden shrink-0 min-[480px]:block">
                          <FoundingBadge size={15} />
                        </span>
                      )}
                      {row.entry.highestBadgeId && (
                        <span className="hidden shrink-0 min-[480px]:block">
                          <BadgeMedal badgeId={row.entry.highestBadgeId} size={15} />
                        </span>
                      )}
                    </div>
                </div>

                <span className="flex items-center justify-center border-l border-line text-[13px] font-semibold tabular-nums text-ink-2 sm:text-[14px]">
                  {row.entry.wins}
                </span>
                <span className="flex items-center justify-center border-l border-line text-[13px] font-semibold tabular-nums text-ink-2 sm:text-[14px]">
                  {row.entry.losses}
                  {row.entry.draws > 0 && (
                    <span className="ml-1 text-[11px] font-medium text-muted">({row.entry.draws}D)</span>
                  )}
                </span>
                <span className={`flex items-center justify-end border-l border-line pr-1 pl-2 text-[13px] font-bold tabular-nums sm:pr-2 sm:text-[14px] ${spreadTextClass}`}>
                  {formatSpread(row.entry.spread)}
                </span>
                <span
                  aria-hidden="true"
                  className={`flex items-center justify-center text-[13px] text-muted-2 transition-transform ${isOpen ? "rotate-180" : ""}`}
                >
                  ▾
                </span>
              </div>

              {isOpen && (
                <div className="border-t border-line bg-rail/60 px-4 py-3.5 text-[12.5px] text-ink-3 sm:px-5">
                  <div>{row.tiebreakNote}</div>
                  <div className="mt-1 text-muted">
                    Firsts: {row.entry.firsts} · High game:{" "}
                    {row.entry.highGame || "—"}
                    {row.entry.draws > 0 ? ` · Draws: ${row.entry.draws}` : ""}
                    {row.entry.bestWord
                      ? ` · Best word: ${row.entry.bestWord.word} (+${row.entry.bestWord.points})`
                      : ""}
                  </div>
                  {tables && (
                    <button
                      type="button"
                      onClick={() => setScorecardUserId(row.entry.userId)}
                      className="mt-2.5 inline-flex min-h-[36px] cursor-pointer items-center rounded-[8px] bg-gold px-3.5 text-[12.5px] font-extrabold text-[#201806] transition hover:brightness-105"
                    >
                      View full scorecard
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {scorecardRow && tables && totalRounds ? (
        <PlayerScorecard
          row={scorecardRow}
          tables={tables}
          totalRounds={totalRounds}
          divisions={divisions}
          onClose={() => setScorecardUserId(null)}
        />
      ) : null}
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
      <Panel className="overflow-hidden">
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
    <Panel className="overflow-hidden">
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
  const [tabChoice, setTabChoice] = useState<"tables" | "standings" | "biggies" | "run" | null>(null);
  const [viewRound, setViewRound] = useState<number | null>(null);
  const [leftTab, setLeftTab] = useState<"players" | "room" | "chat">("players");
  const [chatMentionCount, setChatMentionCount] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const refreshSeqRef = useRef(0);
  const disputeDialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(disputeDialogRef, {
    enabled: Boolean(disputeTable),
    onEscape: () => setDisputeTable(null),
  });

  const refresh = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const res = await fetch(`/api/tournaments/${slug}`, { cache: "no-store" });
      if (seq !== refreshSeqRef.current) return;
      if (!res.ok) {
        if (res.status === 404) setError("Tournament not found.");
        else setLoadFailed(true);
        return;
      }
      const data = (await res.json()) as TournamentRoomSnapshot;
      if (seq !== refreshSeqRef.current) return;
      setRoom(data);
      setLoadFailed(false);
      if (data.tournament.status === "draft" && data.isCrew) {
        setDirectorMode(true);
      }
    } catch {
      // Keep last known snapshot but say we're out of touch.
      if (seq === refreshSeqRef.current) setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // While the room is out of touch, keep trying instead of leaving a frozen
  // snapshot on screen with no sign anything is wrong.
  useEffect(() => {
    if (!loadFailed) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [loadFailed, refresh]);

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
            setError("Your session expired. Sign in again to keep playing.");
            openAuthModal("signin");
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
  const pinnedAnnouncement = room ? latestDirectorAnnouncement(room.feed) : null;
  const mySeatIdx =
    room?.myTable && user
      ? room.myTable.playerOneUserId === user.id
        ? 0
        : room.myTable.playerTwoUserId === user.id
          ? 1
          : null
      : null;
  const myWalkover =
    room?.myTable && t
      ? walkoverDue({
          tournament: t,
          table: room.myTable,
          roundPublishedAt:
            room.rounds.find((r) => r.roundNumber === room.myTable!.roundNumber)?.publishedAt ?? null,
          now: Date.now(),
        })
      : null;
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

  // Round-scoped standings: browsing back rebuilds entries from the recorded
  // results up to that round, so the same stepper drives pairings and standings.
  const standingsForShownRound = useMemo(() => {
    if (!room) return [];
    const browsingPast = viewRound !== null && t && shownRound < t.currentRound;
    const entries = browsingPast
      ? recomputeEntriesFromTables(
          room.entries,
          room.tables.filter((tbl) => tbl.roundNumber <= shownRound),
          t?.divisions,
        )
      : room.entries;
    return entries;
  }, [room, t, viewRound, shownRound]);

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

  const activeTab: "tables" | "standings" | "biggies" | "run" =
    tabChoice ?? (directorMode && room?.isCrew ? "run" : defaultSurface);
  const contentRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [activeTab, shownRound]);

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
      const full = t.capacity > 0 && room.entries.filter((e) => e.status !== "withdrawn").length >= t.capacity;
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
      <AppShell active="tournaments" focus>
        <div className="mx-auto w-full max-w-[920px] px-5 pt-8 sm:px-8">
          <Panel className="p-6 text-[13.5px] text-muted">Opening the room…</Panel>
        </div>
      </AppShell>
    );
  }

  if (!room || !t) {
    return (
      <AppShell active="tournaments" focus>
        <div className="mx-auto w-full max-w-[920px] px-5 pt-8 sm:px-8">
          <Panel className="p-6">
            <h1 className="text-[18px] font-bold text-ink">
              {loadFailed ? "Can't reach the server" : "Tournament not found"}
            </h1>
            <p className="mt-1 text-[13px] text-muted">
              {loadFailed
                ? "The room didn't load. Check your connection and try again."
                : "This event link may have expired or been removed."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {loadFailed ? (
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="koala-btn-amber inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] px-5 text-[13px] font-extrabold"
                >
                  Try again
                </button>
              ) : null}
              <Link
                href="/tournaments"
                className="inline-flex min-h-[44px] items-center rounded-[10px] border border-line bg-surface px-5 text-[13px] font-bold text-ink transition hover:bg-surface-2"
              >
                Back to noticeboard
              </Link>
            </div>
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

  // Dynamic state banner derivation (one hero, every tournament state)
  const hereCount = room.entries.filter(
    (e) => e.status === "checked_in" || e.status === "active",
  ).length;
  const registeredCount = room.entries.filter(
    (e) =>
      e.status === "registered" ||
      e.status === "checked_in" ||
      e.status === "active" ||
      e.status === "finished",
  ).length;
  const canCheckIn =
    t.where !== "online" && room.myEntry?.status === "registered" && t.currentRound === 0;
  const isChampionState = t.status === "final" || t.status === "archived";
  const isBetweenRounds =
    t.status === "live" && currentRoundComplete && t.currentRound < t.totalRounds;
  const isAllRoundsIn =
    t.status === "live" && currentRoundComplete && t.currentRound >= t.totalRounds;
  const leader = room.standings[0] ?? null;
  const championDivision = room.champion
    ? t.divisions.find((d) => d.id === room.champion!.entry.divisionId)?.name
    : undefined;
  const myOpponentName = room.myTable?.seats.find((s) => s.userId !== user?.id)?.name;
  const myTablePending =
    room.myTable && !room.myTable.isBye && room.myTable.status !== "recorded";
  const bannerKind: "champion" | "paused" | "draft" | "checkin" | "between" | "allIn" | "live" | "registration" =
    isChampionState
      ? "champion"
      : t.status === "paused"
        ? "paused"
        : t.status === "draft"
          ? "draft"
          : t.status === "checkin"
            ? "checkin"
            : isAllRoundsIn
              ? "allIn"
              : isBetweenRounds
                ? "between"
                : t.status === "live"
                  ? "live"
                  : "registration";
  const bannerLabel =
    bannerKind === "champion"
      ? room.champion
        ? t.status === "final"
          ? "Provisional champion"
          : "Champion"
        : "Event complete"
      : bannerKind === "paused"
        ? "Paused"
        : bannerKind === "draft"
          ? "Draft · Not published"
          : bannerKind === "checkin"
            ? "Check-in open"
            : bannerKind === "between"
              ? `Round ${t.currentRound} complete`
              : bannerKind === "allIn"
                ? "All rounds played"
                : bannerKind === "live"
                  ? myTablePending
                    ? "Your table"
                    : `Round ${t.currentRound} live`
                  : t.capacity > 0 && t.capacity - activePlayersCount <= 0
                    ? "Field full"
                    : "Entries open";
  const bannerTitle =
    bannerKind === "champion"
      ? room.champion
        ? `@${room.champion.entry.handle}`
        : "Event complete"
      : bannerKind === "paused"
        ? "Event paused"
        : bannerKind === "draft"
          ? "Finish setup, then publish"
          : bannerKind === "checkin"
            ? `${hereCount} of ${registeredCount} checked in`
            : bannerKind === "between"
              ? `Round ${t.currentRound + 1} pairings are next`
            : bannerKind === "allIn"
              ? "All rounds are in"
              : bannerKind === "live"
                ? myTablePending
                  ? `Table ${room.myTable!.tableNumber}${myOpponentName ? ` · vs ${myOpponentName}` : ""}`
                  : `${finishedCount} of ${Math.max(1, activeRoundTables.length)} tables finished`
                : t.capacity > 0 ? `${activePlayersCount} of ${t.capacity} seats filled` : `${activePlayersCount} player${activePlayersCount === 1 ? "" : "s"} entered`;
  const bannerSub =
    bannerKind === "champion"
      ? [
          room.champion
            ? `${room.champion.entry.wins} wins · ${formatSpread(room.champion.entry.spread)} spread${championDivision ? ` · ${championDivision}` : ""}`
            : "",
          myStanding
            ? `Your finish ${formatStandingRank(myStanding.rank, myStanding.tied)} · ${myStanding.entry.wins}W–${myStanding.entry.losses}L · ${formatSpread(myStanding.entry.spread)}`
            : "",
          t.status === "final" && t.provisionalUntil
            ? `Provisional until ${new Date(t.provisionalUntil).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}`
            : "",
        ]
          .filter(Boolean)
          .join("  ·  ")
      : bannerKind === "paused"
        ? `Paused by @${t.hostHandle} · Live boards continue; new pairings resume shortly.`
        : bannerKind === "draft"
          ? `${formatTournamentSummaryLine(t)} · Only crew can see this room`
          : bannerKind === "checkin"
            ? canCheckIn
              ? "Tap I'm here when you arrive — round 1 follows check-in."
              : "Players check in here before round 1."
            : bannerKind === "between"
              ? `All tables in · Standings updated${leader && leader.entry.wins > 0 ? ` · @${leader.entry.handle} leads` : ""}`
              : bannerKind === "allIn"
                ? leader
                  ? `Provisional leader @${leader.entry.handle} · ${formatSpread(leader.entry.spread)}`
                  : "Finish the event to crown the champion."
                : bannerKind === "live"
                  ? myTablePending
                    ? room.myTable!.status === "live"
                      ? "Your clock is running."
                      : room.myTable!.status === "set"
                        ? "Both players seated — dealing tiles."
                        : room.myTable!.status === "held"
                          ? "Someone asked for a minute."
                          : "Take your seat when you're ready."
                    : formatTournamentSummaryLine(t)
                  : t.startsAt && Date.now() < t.startsAt
                    ? `Starts ${new Date(t.startsAt).toLocaleString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })} · ${formatTournamentSummaryLine(t)}`
                    : "Waiting for the host to open round 1.";
  const bannerProgress =
    bannerKind === "live" && activeRoundTables.length > 0
      ? Math.round((finishedCount / activeRoundTables.length) * 100)
      : bannerKind === "checkin" && registeredCount > 0
        ? Math.round((hereCount / registeredCount) * 100)
        : (bannerKind === "between" || bannerKind === "allIn")
          ? 100
          : bannerKind === "registration" && t.capacity > 0
            ? Math.round((activePlayersCount / t.capacity) * 100)
            : null;
  const bannerPill =
    bannerKind === "champion"
      ? "1st Place"
      : bannerKind === "live" && activeRoundTables.length > 0
        ? `${finishedCount}/${activeRoundTables.length} done`
        : bannerKind === "between"
          ? "Standings updated"
          : bannerKind === "allIn"
            ? "Ready to finish"
            : bannerKind === "checkin"
              ? `${hereCount} here now`
              : bannerKind === "registration"
                ? (t.capacity > 0 ? `${activePlayersCount}/${t.capacity} entered` : `${activePlayersCount} entered`)
                : bannerKind === "paused"
                  ? "Paused"
                  : "Draft";
  const canJoinAsCrew =
    room.isCrew &&
    (!room.myEntry ||
      room.myEntry.status === "withdrawn" ||
      room.myEntry.status === "removed") &&
    (t.status === "registration" || (t.status === "live" && t.kind === "arena"));
  const canWithdraw =
    Boolean(room.myEntry) &&
    room.myEntry!.status !== "withdrawn" &&
    (t.status === "registration" || t.status === "live");

  const bannerIcon =
    bannerKind === "champion" ? (
      <img
        src="/tournaments/trophy.png"
        alt=""
        className="h-[68px] w-[68px] object-contain drop-shadow-[0_4px_10px_rgba(90,64,8,0.35)]"
      />
    ) : bannerKind === "paused" ? (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>
    ) : bannerKind === "draft" ? (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4a3 3 0 0 1 6 0M9 12l2 2 4-4" /></svg>
    ) : bannerKind === "checkin" ? (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" /></svg>
    ) : bannerKind === "registration" ? (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
    ) : (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>
    );

  return (
    <AppShell active="tournaments" focus>
      <TournamentRoomWatcher slug={t.slug} onChange={() => void refresh()} />
      <div className="mx-auto flex w-full flex-col px-4 pt-2 pb-6 sm:px-6 xl:h-[calc(100dvh-1rem)] xl:px-8 xl:pb-3">
        {/* Gum-tree clubroom backdrop (generated art) */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-[#0c2318]" />
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {/* Fullscreen tournament top bar (Woogles geometry, Koala branding) */}
        <div className="mb-1 flex h-12 items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[21px] font-bold tracking-[-0.02em] text-[#f8f4e8]">
            <NavKoalaLogo3D size={34} />
            Koala.
          </Link>
          <nav className="flex items-center gap-5 text-[12.5px] font-semibold">
            <Link href="/play" className="hidden text-[#d8cfba] transition hover:text-white sm:inline">
              Play
            </Link>
            <Link href="/watch" className="hidden text-[#d8cfba] transition hover:text-white sm:inline">
              Watch
            </Link>
            <Link href="/tournaments" className="text-[#f2c14e]">
              Tournaments
            </Link>
          </nav>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {loadFailed && room && (
          <div
            role="status"
            className="mx-auto mb-3 flex w-full flex-wrap items-center justify-between gap-2 rounded-[10px] border border-gold/40 bg-gold/10 px-3.5 py-2 text-[12px] font-semibold text-gold-ink"
          >
            <span>Reconnecting &mdash; this room may be out of date.</span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="cursor-pointer font-bold underline underline-offset-2 hover:text-ink"
            >
              Retry now
            </button>
          </div>
        )}

        {pinnedAnnouncement && (
          <div
            role="status"
            className="mx-auto mb-3 flex w-full flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-[10px] border border-gold/45 bg-gold/10 px-3.5 py-2 text-[12.5px] text-gold-ink"
          >
            <span className="font-extrabold tracking-wide uppercase">Director announcement</span>
            <span className="min-w-0 flex-1 font-semibold break-words">{pinnedAnnouncement.text}</span>
            <span className="shrink-0 text-[11px] tabular-nums opacity-80">
              {formatRelativeAge(pinnedAnnouncement.createdAt)}
            </span>
          </div>
        )}

        {/* Dynamic state banner — one hero that morphs with the tournament state */}
        <section
          className={`relative mx-auto mb-5 hidden w-full overflow-hidden rounded-[14px] border ${
            bannerKind === "champion"
              ? "border-[#e7c65a]/70 bg-gradient-to-r from-[#f7e7b4] via-[#fff3cf] to-[#eac96a] text-[#2a1e05]"
              : bannerKind === "paused"
                ? "border-[#8a5a12]/60 bg-gradient-to-r from-[#3d2708] via-[#54400f] to-[#2e1f08] text-[#f8e8c8]"
                : "border-white/10 bg-gradient-to-r from-[#123524] via-[#1b4a31] to-[#33502a] text-[#f8f4e8]"
          }`}
          aria-label={bannerLabel}
        >
          <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:gap-5 sm:px-7 sm:py-6">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <span
                className={
                  bannerKind === "champion"
                    ? "flex h-[72px] w-[72px] shrink-0 items-center justify-center"
                    : "flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#f2c14e] ring-1 ring-white/20 sm:h-16 sm:w-16"
                }
                aria-hidden="true"
              >
                {bannerIcon}
              </span>
              <div className="min-w-0 leading-tight">
                <div
                  className={`text-[11.5px] font-bold ${
                    bannerKind === "champion" ? "text-[#8a6d1c]" : "text-[#f2c14e]"
                  }`}
                >
                  {bannerLabel}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[21px] leading-[1.15] font-extrabold tracking-[-0.01em] sm:text-[26px]">
                  {bannerTitle}
                </div>
                {bannerSub && (
                  <div
                    className={`mt-1.5 line-clamp-3 text-[13.5px] leading-relaxed ${
                      bannerKind === "champion" ? "text-[#6b5518]" : "text-[#d8cfba]"
                    }`}
                    title={bannerSub}
                  >
                    {bannerSub}
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
              {bannerKind === "champion" ? (
                <>
                  <span className="inline-flex items-center justify-center gap-1.5 self-start rounded-full bg-white/80 px-3.5 py-1.5 text-[12.5px] font-extrabold whitespace-nowrap text-[#2a1e05] shadow-sm sm:self-end">
                    <TrophyTileIcon size={15} />
                    {bannerPill}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleShareCeremony(myStanding ?? room.champion, t)}
                      className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold"
                    >
                      {copiedShare ? "Copied!" : "Share your result"}
                    </button>
                    <Link
                      href={`/tournaments/${t.slug}/report`}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-[10px] bg-white/70 px-4 text-[12.5px] font-semibold text-[#2a1e05] transition hover:bg-white"
                    >
                      View report
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  {canCheckIn ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction("check_in")}
                      className="koala-btn-emerald min-h-[44px] cursor-pointer rounded-[12px] px-5 text-[13.5px] font-extrabold whitespace-nowrap disabled:opacity-50"
                    >
                      I&apos;m here
                    </button>
                  ) : baton ? (
                    <BatonButton baton={baton} busy={busy} />
                  ) : (
                    <span className="inline-flex items-center justify-center rounded-full bg-white/10 px-3.5 py-1.5 text-[12.5px] font-bold whitespace-nowrap text-[#f8f4e8] ring-1 ring-white/20">
                      {bannerPill}
                    </span>
                  )}
                  {canCheckIn && baton && (
                    <div className="flex justify-center sm:justify-end">
                      <BatonButton baton={baton} busy={busy} />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {bannerProgress !== null && (
            <div className="absolute inset-x-0 bottom-0 h-[5px] bg-black/15" aria-hidden="true">
              <div
                className="h-full bg-gradient-to-r from-[#c9962e] to-[#f2c14e] transition-all duration-500"
                style={{ width: `${bannerProgress}%` }}
              />
            </div>
          )}
        </section>

        <div className="grid min-h-0 flex-1 gap-[18px] xl:grid-cols-[320px_minmax(0,1fr)_340px]">
          {/* Left rail: Players / Room — Woogles pane, Koala contents (feed lives here now) */}
          <aside className="order-2 flex min-h-0 min-w-0 flex-col xl:order-1 xl:h-full">
            <section className="flex min-h-0 flex-col overflow-hidden rounded-[10px] border border-line bg-surface xl:h-full">
              <div className="shrink-0 border-b border-line px-4 py-2">
                <Link href="/tournaments" className="text-[12px] font-semibold text-muted transition hover:text-ink">
                  ‹ All tournaments
                </Link>
              </div>
              <div className="flex shrink-0 items-stretch border-b border-line px-2" role="tablist" aria-label="Players and room">
                {(
                  [
                    { id: "players", label: "Players" },
                    { id: "room", label: "Room" },
                    { id: "chat", label: "Chat" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={leftTab === tab.id}
                    onClick={() => setLeftTab(tab.id)}
                    className={`relative flex-1 cursor-pointer py-2.5 text-[12.5px] font-bold whitespace-nowrap transition ${
                      leftTab === tab.id
                        ? "text-ink after:absolute after:inset-x-6 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-gold"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {tab.label}
                    {tab.id === "chat" && chatMentionCount > 0 && (
                      <span className="absolute top-1.5 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-crimson px-1 text-[9px] font-extrabold text-white">
                        {chatMentionCount > 9 ? "9+" : chatMentionCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {leftTab === "players" ? (
                <div className="min-h-0 flex-1 overflow-y-auto max-xl:max-h-[380px]">
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-[13px] font-semibold break-words text-ink">{t.name}</span>
                      {t.rules.vegasScoring ? (
                        <span className="shrink-0 rounded-full bg-[#F1D100] px-2 py-0.5 text-[9px] font-extrabold tracking-[0.12em] text-black">
                          VEGAS
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-[11.5px] font-semibold text-muted-2">
                      {activePlayersCount} players
                    </span>
                  </div>
                  {t.divisions.map((div) => {
                    const members = room.entries.filter(
                      (e) =>
                        e.divisionId === div.id &&
                        e.status !== "withdrawn" &&
                        e.status !== "removed",
                    );
                    return (
                      <div key={div.id}>
                    <div className="border-b border-line bg-surface-2 px-4 py-2.5 text-[13.5px] font-bold text-ink">
                      {div.name}
                      <span className="ml-2 text-[11.5px] font-semibold tabular-nums text-muted-2">
                        {members.length}
                      </span>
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
                                <div key={e.id} className="flex items-center gap-2.5 px-4 py-3">
                                  <PlayerAvatar src={e.avatarUrl} name={e.name} size={32} />
                                  <div className="min-w-0 flex-1 leading-tight">
                                    <div className="flex items-center gap-1.5">
                                      <span title={e.name} className="min-w-0 truncate text-[14px] font-semibold text-ink">
                                        @{e.handle}
                                      </span>
                                      {e.countryCode && (
                                        <CountryFlag code={e.countryCode} className="h-3 w-4 shrink-0" />
                                      )}
                                    </div>
                                    <div className="text-[11px] tabular-nums text-muted">
                                      
                                      {e.currentRating !== undefined && e.currentRating !== e.rating
                                        ? `${e.currentRating} (${e.currentRating > e.rating ? "+" : ""}${e.currentRating - e.rating})`
                                        : e.rating}
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 text-[11px] font-semibold whitespace-nowrap ${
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
              ) : leftTab === "chat" ? (
                <TournamentChat
                  slug={slug}
                  messages={room.chat ?? []}
                  isCrew={room.isCrew}
                  canModerate={room.myRole === "host" || room.myRole === "director"}
                  onChanged={() => void refresh()}
                  onUnreadChange={setChatMentionCount}
                />
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex shrink-0 items-center justify-between px-4 py-2.5">
                    <span className="text-[12px] font-bold text-muted-2">
                      Room feed
                    </span>
                    {room.feed.length > 8 && (
                      <button
                        type="button"
                        aria-expanded={feedExpanded}
                        onClick={() => setFeedExpanded((v) => !v)}
                        className="cursor-pointer text-[11.5px] font-medium text-muted hover:text-ink"
                      >
                        {feedExpanded ? "Show recent" : `Show all (${room.feed.length})`}
                      </button>
                    )}
                  </div>
                  <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto border-t border-line max-xl:max-h-[380px]">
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
              <div className="flex shrink-0 items-center justify-between border-t border-line bg-rail/60 px-4 py-3 text-[11.5px] font-semibold tabular-nums text-muted">
                <span>
                  {isChampionState
                    ? `${room.standings.length} finished`
                    : `${hereCount} here · ${activePlayersCount} entered`}
                </span>
                <span>
                  {isChampionState
                    ? formatEventStateWord(t.status)
                    : `Round ${Math.max(1, t.currentRound)} of ${t.totalRounds}`}
                </span>
              </div>
            </section>
          </aside>

          {/* Center pane: state line, tabs, surface, pinned round bar (Woogles geometry, Koala skin) */}
          <section className="order-1 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[10px] border border-line bg-surface xl:order-2 xl:h-full">
            {/* State line: only when it carries secondary actions */}
            {(canJoinAsCrew || canWithdraw) && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-2">
              <span className="min-w-0 truncate text-[13px] font-semibold tabular-nums text-ink-2">
                {shownRound !== t.currentRound
                  ? `Viewing round ${shownRound} of ${t.totalRounds}`
                  : heroNote ||
                    `${formatEventStateWord(t.status)} · ${formatTournamentSummaryLine(t)}`}
              </span>
              <div className="flex shrink-0 items-center gap-2">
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
            )}

            {/* Mobile action row: the hero strip is gone at every width, so
                the primary action lives here (compact) on small screens */}
            {(bannerKind === "champion" || canCheckIn || baton) && (
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5 xl:hidden">
                {bannerKind === "champion" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleShareCeremony(myStanding ?? room.champion, t)}
                      className="koala-btn-amber inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold whitespace-nowrap"
                    >
                      {copiedShare ? "Copied!" : "Share your result"}
                    </button>
                    <Link
                      href={`/tournaments/${t.slug}/report`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-[10px] bg-rail px-4 text-[12.5px] font-semibold whitespace-nowrap text-ink-2 transition hover:text-ink"
                    >
                      View report
                    </Link>
                  </>
                ) : (
                  <>
                    {canCheckIn && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction("check_in")}
                        className="koala-btn-emerald inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold whitespace-nowrap disabled:opacity-50"
                      >
                        I&apos;m here
                      </button>
                    )}
                    {baton && (
                      <span className="flex flex-1 [&>*]:flex-1">
                        <BatonButton baton={baton} busy={busy} />
                      </span>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tabs */}
            <div className="flex shrink-0 items-stretch gap-3 border-b border-line px-4 sm:px-5">
              <div
                className="flex min-w-0 flex-1 items-stretch"
                role="tablist"
                aria-label="Tournament room"
              >
                {(
                  [
                    { id: "tables", label: "Tables" },
                    { id: "standings", label: "Standings" },
                    ...(t.rules.vegasScoring ? [{ id: "biggies", label: "Biggies" }] : []),
                    ...(room.isCrew ? [{ id: "run", label: "Run sheet" }] : []),
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setTabChoice(tab.id as "tables" | "standings" | "biggies" | "run")}
                    className={`relative min-h-[46px] min-w-0 flex-1 cursor-pointer truncate px-2 text-[12.5px] font-bold transition sm:px-3 sm:text-[13.5px] ${
                      activeTab === tab.id
                        ? "text-ink after:absolute after:inset-x-4 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-gold"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {/* Desktop home for the retired hero banner's actions */}
              <div className="ml-auto hidden shrink-0 items-center gap-2 xl:flex">
                {bannerKind === "champion" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleShareCeremony(myStanding ?? room.champion, t)}
                      className="koala-btn-amber inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold whitespace-nowrap"
                    >
                      {copiedShare ? "Copied!" : "Share your result"}
                    </button>
                    <Link
                      href={`/tournaments/${t.slug}/report`}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-[10px] bg-rail px-4 text-[12.5px] font-semibold whitespace-nowrap text-ink-2 transition hover:text-ink"
                    >
                      View report
                    </Link>
                  </>
                ) : (
                  <>
                    {canCheckIn && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction("check_in")}
                        className="koala-btn-emerald inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold whitespace-nowrap disabled:opacity-50"
                      >
                        I&apos;m here
                      </button>
                    )}
                    {baton && <BatonButton baton={baton} busy={busy} />}
                    {!canCheckIn && !baton && (
                      <span className="inline-flex items-center rounded-full bg-wash px-3 py-1 text-[11.5px] font-bold whitespace-nowrap text-muted">
                        {bannerPill}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Division selector (Woogles-style dropdown, Koala skin) */}
            {t.divisions.length > 1 && activeTab !== "run" && (
              <div className="shrink-0 border-b border-line px-4 py-3">
                <select
                  aria-label="Division"
                  value={selectedDivisionId ?? t.divisions[0].id}
                  onChange={(e) => setSelectedDivisionId(e.target.value)}
                  className="h-[40px] w-full rounded-[6px] border border-line-strong bg-surface px-3 text-[14px] text-ink focus:border-gold focus:outline-none sm:max-w-[240px]"
                >
                  {t.divisions.map((div) => (
                    <option key={div.id} value={div.id}>
                      {div.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div ref={contentRef} className="min-h-0 flex-1 xl:overflow-y-auto">
            {room.myTable && t.status === "live" && (
              <section className="px-4 pt-4">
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
                      <SeatInline
                        seat={room.myTable.seats[0]}
                        align="left"
                        liveRating={entryByUserId.get(room.myTable.seats[0]?.userId ?? "")?.currentRating}
                      />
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
                      <SeatInline
                        seat={room.myTable.seats[1]}
                        align="right"
                        liveRating={entryByUserId.get(room.myTable.seats[1]?.userId ?? "")?.currentRating}
                      />
                    </div>

                    {mySeatIdx !== null &&
                      !room.myTable.seats[mySeatIdx]?.seatedAt &&
                      myWalkover?.winnerSeat !== null &&
                      myWalkover?.winnerSeat !== undefined &&
                      myWalkover.winnerSeat !== mySeatIdx &&
                      myWalkover.dueAt && (
                        <p className="mt-3 rounded-[8px] border border-gold/40 bg-gold/10 px-3 py-2 text-[12px] font-semibold text-gold-ink">
                          Your opponent is seated and waiting. Take your seat within{" "}
                          <span className="tabular-nums">
                            {formatCountdownClock(Math.max(0, myWalkover.dueAt - Date.now()))}
                          </span>{" "}
                          or this table is awarded to them.
                        </p>
                      )}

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

            {activeTab === "run" && room.isCrew && room.myRole ? (
              <DirectorPanel
                room={room}
                myRole={room.myRole}
                onRefresh={refresh}
                onOpenScoreSheet={(tbl) => setScoreSheetTable(tbl)}
                onFinish={() => void runAction("finish")}
                onPublish={() => void runAction("publish")}
              />
            ) : activeTab === "biggies" ? (
              <section>
                <VegasLeaderboard slug={t.slug} viewerUserId={user?.id} />
              </section>
            ) : activeTab === "standings" ? (
              <section>
                {viewRound !== null && shownRound < t.currentRound && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[12px] font-medium text-gold-ink">
                    <span>Standings after round {shownRound}, from recorded results</span>
                    <button
                      type="button"
                      onClick={() => setViewRound(null)}
                      className="cursor-pointer underline underline-offset-4 hover:text-ink"
                    >
                      Back to now
                    </button>
                  </div>
                )}
                <StandingsList
                  rows={
                    t.divisions.length > 1
                      ? computeStandings(
                          standingsForShownRound,
                          selectedDivisionId ?? t.divisions[0].id,
                        )
                      : viewRound !== null && shownRound < t.currentRound
                        ? computeStandings(standingsForShownRound)
                        : room.standings
                  }
                  viewerUserId={user?.id}
                  isComplete={t.status === "final" || t.status === "archived"}
                  tables={room.tables}
                  totalRounds={shownRound}
                  divisions={t.divisions}
                />
              </section>
            ) : (
              <section>
                {shownRound !== t.currentRound && (
                  <div className="flex flex-wrap items-center gap-x-3 px-4 py-2.5 text-[12px] font-medium text-gold-ink">
                    <span>Looking back at round {shownRound}</span>
                    <button
                      type="button"
                      onClick={() => setViewRound(null)}
                      className="cursor-pointer underline underline-offset-4 hover:text-ink"
                    >
                      back to round {t.currentRound}
                    </button>
                  </div>
                )}
                {shownRoundTables.length === 0 ? (
                  <Panel className="m-4 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-semibold text-ink">
                          {t.capacity > 0 ? `${activePlayersCount} of ${t.capacity} players registered` : `${activePlayersCount} player${activePlayersCount === 1 ? "" : "s"} registered`}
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
                  <div>
                    <div className="grid grid-cols-[minmax(0,1fr)_54px_50px_88px] items-center gap-2.5 border-b border-line px-4 py-2.5 text-[11.5px] font-semibold text-muted-2">
                      <span>Players</span>
                      <span className="text-center">W/L</span>
                      <span className="text-right">Score</span>
                      <span />
                    </div>
                    <div className="divide-y divide-line">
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
                    </div>
                  </div>
                )}

              </section>
            )}
            </div>

            {/* Round bar — center card footer (Woogles geometry, Koala sand) */}
            {t.totalRounds > 0 && (
              <div className="flex h-[60px] shrink-0 items-stretch border-t border-line">
                <button
                  type="button"
                  aria-label="Previous round"
                  disabled={shownRound <= 1}
                  onClick={() => setViewRound(shownRound - 1)}
                  className="flex w-[34%] cursor-pointer items-center gap-2 px-3 disabled:cursor-default disabled:opacity-40"
                >
                  <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-line-strong text-[17px] leading-none text-ink">
                    ‹
                  </span>
                  {shownRound > 1 && (
                    <span className="text-[13px] font-semibold whitespace-nowrap text-gold-ink">
                      Round {shownRound - 1}
                    </span>
                  )}
                </button>
                <div className="flex flex-1 flex-col items-center justify-center bg-surface-2 px-2 text-center">
                  <span className="text-[16px] leading-none font-extrabold tabular-nums text-ink">
                    Round {shownRound}
                  </span>
                  <span className="mt-1 text-[10.5px] font-semibold text-muted-2">
                    {shownRoundTables.length} table{shownRoundTables.length === 1 ? "" : "s"}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Next round"
                  disabled={shownRound >= maxPairedRound}
                  onClick={() => setViewRound(shownRound + 1)}
                  className="flex w-[34%] cursor-pointer items-center justify-end gap-2 px-3 disabled:cursor-default disabled:opacity-40"
                >
                  {shownRound < maxPairedRound && (
                    <span className="text-[12px] font-medium whitespace-nowrap text-muted">
                      Round {shownRound + 1}
                    </span>
                  )}
                  <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-line-strong text-[17px] leading-none text-ink">
                    ›
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Right Summary Rail: About this event & round ledger */}
          <aside className="order-3 min-h-0 space-y-5 xl:h-full xl:overflow-y-auto xl:pr-0.5">
            <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
              <div className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${eventStatusDot(t.status)}`}
                    aria-hidden="true"
                  />
                  <h1 className="text-[23px] font-extrabold leading-tight text-ink">{t.name}</h1>
                  {t.rules.vegasScoring ? (
                    <span className="shrink-0 rounded-full bg-[#F1D100] px-2.5 py-1 text-[10px] font-extrabold tracking-[0.14em] text-black">
                      VEGAS SCORING
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-[12.5px] text-muted">
                  {formatEventStateWord(t.status)} · {formatTournamentSummaryLine(t)}
                </div>
                <div className="mt-2 text-[13.5px] text-muted">
                  Hosted by{" "}
                  <Link
                    href={`/directors/${encodeURIComponent(t.hostHandle)}`}
                    className="font-semibold text-gold-ink hover:underline underline-offset-4"
                  >
                    @{t.hostHandle}
                  </Link>
                  {t.clubSlug && t.clubName ? (
                    <>
                      {" "}for{" "}
                      <Link href={`/clubs/${encodeURIComponent(t.clubSlug)}`} className="font-semibold text-gold-ink hover:underline underline-offset-4">
                        {t.clubName}
                      </Link>
                    </>
                  ) : null}
                </div>
                <div className="mt-5 text-[12px] font-semibold text-muted-2">
                  About this event
                </div>
                {t.description ? (
                  <div className="mt-2 text-[13.5px] leading-relaxed whitespace-pre-line text-ink-2">
                    {t.description}
                  </div>
                ) : (
                  <div className="mt-2 text-[13px] text-muted">No notes from the host yet.</div>
                )}
              </div>
              <div className="divide-y divide-line border-t border-line text-[13px]">
                <div className="flex items-center justify-between px-5 py-2.5">
                  <span className="text-muted">Lexicon</span>
                  <LexiconBadge dictionary={t.rules.dictionary} />
                </div>
                <div className="flex items-center justify-between px-5 py-2.5">
                  <span className="text-muted">Clock</span>
                  <span className="font-medium tabular-nums text-ink">
                    {t.rules.minutesPerSide} min
                    {t.rules.incrementSec ? ` + ${t.rules.incrementSec}s` : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-2.5">
                  <span className="text-muted">Challenge</span>
                  <span className="font-medium text-ink">
                    {formatChallengeRuleShort(t.rules.challengeRule)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-2.5">
                  <span className="text-muted">Players</span>
                  <span className="font-medium tabular-nums text-ink">
                    {t.capacity > 0 ? `${activePlayersCount} of ${t.capacity}` : `${activePlayersCount} player${activePlayersCount === 1 ? "" : "s"}`}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-2.5">
                  <span className="text-muted">Report</span>
                  <Link
                    href={`/tournaments/${t.slug}/report`}
                    className="font-semibold text-gold-ink hover:underline underline-offset-4"
                  >
                    View report
                  </Link>
                </div>
                <div className="flex items-center justify-between px-5 py-2.5">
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
            </section>

            {t.prizes && (
              <PrizePoolCard
                prizes={t.prizes}
                playerCount={
                  room.entries.filter(
                    (e) =>
                      e.status !== "withdrawn" &&
                      e.status !== "removed" &&
                      e.status !== "disqualified" &&
                      e.status !== "invited",
                  ).length
                }
                capacity={t.capacity}
                standings={room.standings}
                isFinal={t.status === "final" || t.status === "archived"}
              />
            )}

            <VerticalRoundLedger
              t={t}
              rounds={room.rounds}
              tablesCount={room.tables.length}
            />
          </aside>
        </div>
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
            ref={disputeDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Flag a result at table ${disputeTable.tableNumber}`}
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
                    aria-pressed={disputeCategory === c.id}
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
