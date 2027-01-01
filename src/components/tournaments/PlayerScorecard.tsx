"use client";

import { useEffect, useRef, useState } from "react";
import {
  buildPlayerScorecard,
  formatSpread,
  formatStandingRank,
  type DivisionConfig,
  type PlayerScorecardRound,
  type StandingRow,
  type TournamentTable,
} from "@/lib/tournaments";
import { PlayerAvatar } from "../PlayerAvatar";
import { CountryFlag } from "../CountryFlag";
import { BadgeMedal } from "../badges/BadgeMedal";
import { FoundingBadge } from "../badges/FoundingBadge";
import { useDialogFocus } from "../useDialogFocus";

function fmtPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function ResultCell({ round }: { round: PlayerScorecardRound }) {
  if (round.kind === "bye") {
    return <span className="text-[11.5px] font-semibold text-muted">Bye</span>;
  }
  if (!round.result) {
    return <span className="text-[11px] leading-tight text-muted">{round.label}</span>;
  }
  const qualifier =
    round.kind === "forfeit-win" || round.kind === "forfeit-loss"
      ? round.label.toLowerCase().replace(/\s+(win|loss)$/, "")
      : round.kind === "suspended-bye" || round.kind === "suspended-loss"
        ? "suspended"
        : null;
  const pill =
    round.result === "W"
      ? { text: "Win", cls: "bg-emerald/20 text-emerald-ink" }
      : round.result === "L"
        ? { text: "Loss", cls: "bg-crimson/15 text-crimson-ink" }
        : { text: "Draw", cls: "bg-wash text-muted" };
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span
        className={`inline-flex items-center justify-center rounded-[6px] px-2 py-[3px] text-[10.5px] leading-none font-extrabold ${pill.cls}`}
      >
        {pill.text}
      </span>
      {qualifier && (
        <span className="text-[9.5px] leading-none text-muted-2">{qualifier}</span>
      )}
    </span>
  );
}

export function PlayerScorecard({
  row,
  tables,
  totalRounds,
  divisions,
  onClose,
}: {
  row: StandingRow;
  tables: TournamentTable[];
  totalRounds: number;
  divisions?: DivisionConfig[];
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  useDialogFocus(dialogRef, { onEscape: onClose });

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const entry = row.entry;
  const { rounds, played } = buildPlayerScorecard({ entry, tables, totalRounds, divisions });
  const scoredRounds = rounds.filter((r) => r.myScore !== null && r.oppScore !== null);
  const avgMine =
    scoredRounds.length > 0
      ? scoredRounds.reduce((s, r) => s + (r.myScore ?? 0), 0) / scoredRounds.length
      : null;
  const avgOpp =
    scoredRounds.length > 0
      ? scoredRounds.reduce((s, r) => s + (r.oppScore ?? 0), 0) / scoredRounds.length
      : null;
  const record = `${entry.wins}-${entry.losses}${entry.draws > 0 ? `-${entry.draws}` : ""}`;

  const stats = [
    { label: "Rank", value: formatStandingRank(row.rank, row.tied), valueClass: "" },
    { label: "Record", value: record, valueClass: "" },
    { label: "Points", value: fmtPoints(entry.points), valueClass: "" },
    {
      label: "Spread",
      value: formatSpread(entry.spread),
      valueClass:
        entry.spread > 0 ? "text-emerald-ink" : entry.spread < 0 ? "text-crimson-ink" : "",
    },
    { label: "High game", value: entry.highGame ? String(entry.highGame) : ", ", valueClass: "" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close scorecard"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/45"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Scorecard for @${entry.handle}`}
        className={`relative flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[20px] border border-line-strong bg-surface shadow-2xl transition-all duration-200 sm:rounded-[20px] ${
          entered ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <div className="flex items-center gap-3.5 border-b border-line px-5 py-4">
          <PlayerAvatar src={entry.avatarUrl} name={entry.name} size={44} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex items-center gap-1.5">
              <span title={entry.name} className="min-w-0 truncate text-[19px] font-extrabold text-ink">
                @{entry.handle}
              </span>
              {entry.countryCode && (
                <CountryFlag code={entry.countryCode} className="h-3.5 w-5 shrink-0" />
              )}
              {entry.isFoundingPlayer && <FoundingBadge size={18} />}
              {entry.highestBadgeId && <BadgeMedal badgeId={entry.highestBadgeId} size={18} />}
            </div>
            <div className="mt-0.5 truncate text-[12.5px] text-muted">
              {entry.name} · {played} of {totalRounds} rounds played
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rail text-[15px] font-bold text-muted transition hover:text-ink"
          >
            ✕
          </button>
        </div>

        <div className="grid shrink-0 grid-cols-5 border-b border-line bg-rail/60 px-2 py-3">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 px-1 text-center">
              <div className="text-[10px] font-bold tracking-[0.12em] text-muted-2 uppercase">
                {s.label}
              </div>
              <div
                className={`mt-0.5 truncate text-[16px] font-extrabold tabular-nums text-ink ${s.valueClass}`}
              >
                {s.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid shrink-0 grid-cols-[26px_minmax(0,1fr)_54px_auto_46px] items-center gap-x-2 border-b border-line px-4 py-2.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-2 uppercase sm:grid-cols-[34px_minmax(0,1fr)_64px_minmax(96px,auto)_56px_38px] sm:px-5">
          <span>Rnd</span>
          <span>Opponent</span>
          <span className="text-center">Result</span>
          <span className="text-right">Score</span>
          <span className="text-right">Spread</span>
          <span className="hidden text-right sm:block">Pts</span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {rounds.map((r) => {
            const margin =
              r.myScore !== null && r.oppScore !== null ? r.myScore - r.oppScore : null;
            return (
              <div
                key={r.roundNumber}
                className="grid grid-cols-[26px_minmax(0,1fr)_54px_auto_46px] items-center gap-x-2 border-b border-line/70 px-4 py-2 last:border-b-0 sm:grid-cols-[34px_minmax(0,1fr)_64px_minmax(96px,auto)_56px_38px] sm:px-5"
              >
                <span className="text-[13px] font-bold tabular-nums text-muted">
                  {r.roundNumber}
                </span>
                <span
                  title={r.opponentHandle ? `@${r.opponentHandle}` : undefined}
                  className="min-w-0 text-[13.5px] leading-snug font-semibold break-all text-ink sm:text-[14px]"
                >
                  {r.opponentHandle ? (
                    `@${r.opponentHandle}`
                  ) : (
                    <span className="font-medium text-muted-2">, </span>
                  )}
                </span>
                <span className="justify-self-center">
                  <ResultCell round={r} />
                </span>
                <span className="text-right text-[12.5px] whitespace-nowrap tabular-nums text-ink-2 sm:text-[13px]">
                  {margin !== null ? (
                    <>
                      {r.myScore}-{r.oppScore}{" "}
                      <span
                        className={
                          margin > 0
                            ? "font-semibold text-emerald-ink"
                            : margin < 0
                              ? "font-semibold text-crimson-ink"
                              : "text-muted"
                        }
                      >
                        ({formatSpread(margin)})
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-2">, </span>
                  )}
                </span>
                <span
                  className={`text-right text-[13px] font-semibold tabular-nums ${
                    r.result
                      ? r.spreadAfter > 0
                        ? "text-emerald-ink"
                        : r.spreadAfter < 0
                          ? "text-crimson-ink"
                          : "text-muted"
                      : "text-muted-2"
                  }`}
                >
                  {r.result ? formatSpread(r.spreadAfter) : ", "}
                </span>
                <span className="hidden text-right text-[13px] font-bold tabular-nums text-ink sm:block">
                  {fmtPoints(r.pointsAfter)}
                </span>
              </div>
            );
          })}
        </div>

        {(avgMine !== null && avgOpp !== null) || entry.bestWord ? (
          <div
            className={`shrink-0 border-t border-line px-5 py-3 ${entry.bestWord ? "bg-gold/[0.06]" : ""}`}
          >
            {avgMine !== null && avgOpp !== null && (
              <div className="text-[12px] text-muted">
                Average score {avgMine.toFixed(2)}, average opponent score{" "}
                {avgOpp.toFixed(2)}, over {scoredRounds.length} games.
              </div>
            )}
            {entry.bestWord && (
              <div className="mt-1 text-[12.5px] text-ink-2">
                Best word:{" "}
                <span className="font-extrabold tracking-wide text-ink">
                  {entry.bestWord.word}
                </span>{" "}
                <span className="font-bold text-gold-ink tabular-nums">
                  +{entry.bestWord.points}
                </span>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
