"use client";

import { memo, useEffect, useRef } from "react";
import { formatClock, OVERTIME_MAX_SEC } from "@/lib/clock";
import type { MoveLogItem } from "@/server/gameStore";
import { PlayerAvatar } from "./PlayerAvatar";
import { StarSquareIcon } from "./ScrabbleIcons";

export interface MoveLogListProps {
  moves: MoveLogItem[];
  detailed?: boolean;
  columns?: 1 | 2;
  showPlayerName?: boolean;
  overtimeMaxSec?: number;
  analyzing?: boolean;
  curPly?: number | null;
  interactive?: boolean;
  emptyText?: string;
  onSelectMove?: (ply: number) => void;
  /** Keep the newest move in view (live boards). Ignored while reviewing a past ply. */
  autoScroll?: boolean;
}

/** Woogles-style rack notation: a blank in the pre-move rack becomes `(X)`, the letter it played as. */
function rackNotation(m: MoveLogItem): string {
  if (!m.rackStr) return "";
  const blanks = (m.tilesPlaced ?? []).filter((t) => t.isBlank).map((t) => t.letter.toUpperCase());
  let i = 0;
  return m.rackStr
    .split("")
    .map((ch) => (ch === "?" ? `(${blanks[i++] ?? "?"})` : ch))
    .join("");
}

function ChallengeVerdict({ challenged, result }: { challenged?: boolean; result?: string }) {
  if (!challenged) return null;
  if (result === "upheld") {
    return <span className="shrink-0 text-[10px] font-bold text-crimson-ink">Challenged off</span>;
  }
  if (result === "denied") {
    return <span className="shrink-0 text-[10px] font-bold text-emerald-ink">Challenge failed</span>;
  }
  return null;
}

export const MoveLogList = memo(function MoveLogList({
  moves,
  detailed = true,
  columns = 1,
  showPlayerName = false,
  overtimeMaxSec = OVERTIME_MAX_SEC,
  analyzing = false,
  curPly = null,
  interactive = false,
  emptyText = "Waiting for first word.",
  onSelectMove,
  autoScroll = false,
}: MoveLogListProps) {
  const lastRowRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!autoScroll || (analyzing && curPly !== null)) return;
    const el = lastRowRef.current;
    if (!el) return;
    let node: HTMLElement | null = el.parentElement;
    while (node && node.scrollHeight <= node.clientHeight + 1) node = node.parentElement;
    if (node) node.scrollTop = node.scrollHeight;
    else el.scrollIntoView({ block: "nearest" });
  }, [moves.length, autoScroll, analyzing, curPly]);

  if (moves.length === 0) {
    return <p className="p-2 text-xs text-muted-2">{emptyText}</p>;
  }

  if (columns === 2) {
    return (
      <div className="grid grid-cols-2 gap-1.5">
        {moves.map((m, idx) => {
          const isActive = analyzing && curPly === idx + 1;
          const isOvertime = m.kind === "overtime";
          const isNegative = m.points < 0;
          return (
            <button
              key={`${m.turn}-${m.kind}-${idx}`}
              ref={idx === moves.length - 1 ? (node) => { lastRowRef.current = node; } : undefined}
              type="button"
              disabled={!interactive}
              onClick={() => {
                if (!interactive || !onSelectMove) return;
                onSelectMove(idx + 1);
              }}
              className={`${
                m.playerIndex === 0 ? "col-start-1" : "col-start-2"
              } flex items-center justify-between gap-1.5 rounded-[9px] border border-line bg-surface-2/70 px-2.5 py-2 text-left text-[11.5px] transition ${
                isActive
                  ? "bg-wash ring-1 ring-line-strong"
                  : interactive
                    ? "cursor-pointer hover:bg-surface-3"
                    : "cursor-default"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-baseline gap-1">
                  {!isOvertime && m.coord && m.coord !== "—" && (
                    <span className="shrink-0 font-mono text-[10px] font-bold text-muted">
                      {m.coord}
                    </span>
                  )}
                  <span
                    title={m.hookedWord}
                    className={`min-w-0 truncate font-extrabold ${
                      isOvertime ? "text-crimson-ink" : "text-ink"
                    }`}
                  >
                    {m.hookedWord}
                  </span>
                  <ChallengeVerdict challenged={m.challenged} result={m.challengeResult} />
                </div>
                {detailed && (
                  <div className="truncate text-[10.5px] text-muted-2">
                    {formatClock(m.clockSecAfter, overtimeMaxSec)}
                    {m.rackStr ? ` · ${rackNotation(m)}` : ""}
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div
                  className={`text-[10px] font-bold ${
                    isNegative ? "text-crimson-ink" : "text-emerald-ink"
                  }`}
                >
                  {isNegative ? `-${Math.abs(m.points)}` : `+${m.points}`}
                </div>
                <div className="text-[11px] font-extrabold text-ink">{m.totalScore}</div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <>
      {moves.map((m, idx) => {
        const isActive = analyzing && curPly === idx + 1;
        const isOvertime = m.kind === "overtime";
        const isNegative = m.points < 0;
        return (
          <button
            key={`${m.turn}-${m.kind}-${idx}`}
            ref={idx === moves.length - 1 ? (node) => { lastRowRef.current = node; } : undefined}
            type="button"
            disabled={!interactive}
            onClick={() => {
              if (!interactive || !onSelectMove) return;
              onSelectMove(idx + 1);
            }}
            className={`flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left text-[12px] transition ${
              isActive
                ? "bg-wash ring-1 ring-line-strong"
                : interactive
                  ? "cursor-pointer hover:bg-surface-3"
                  : "cursor-default hover:bg-surface-3"
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <PlayerAvatar src={m.avatarUrl} name={m.playerName} size={28} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-baseline gap-x-1.5">
                  {isOvertime ? (
                    <span className="shrink-0 font-mono text-[11px] font-bold text-crimson-ink">
                      {formatClock(m.clockSecAfter, overtimeMaxSec)}
                    </span>
                  ) : (
                    <span className="w-8 shrink-0 font-mono text-[11px] font-bold text-muted">
                      {m.coord}
                    </span>
                  )}
                  <span
                    title={m.hookedWord}
                    className={`min-w-0 truncate font-extrabold ${
                      isOvertime ? "text-crimson-ink" : "text-ink"
                    }`}
                  >
                    {m.hookedWord}
                  </span>
                  {m.points >= 50 && (
                    <StarSquareIcon size={11} className="shrink-0 self-center text-gold-ink" />
                  )}
                  <ChallengeVerdict challenged={m.challenged} result={m.challengeResult} />
                </div>
                {detailed && (
                  <div className="mt-0.5 flex min-w-0 items-center gap-x-2 overflow-hidden text-[10px] text-muted-2">
                    {showPlayerName && (
                      <span className="shrink-0 font-semibold text-muted">{m.playerName}</span>
                    )}
                    {!isOvertime && (
                      <span className="shrink-0 whitespace-nowrap tabular-nums">
                        {formatClock(m.clockSecAfter, overtimeMaxSec)}
                      </span>
                    )}
                    {m.rackStr && <span className="min-w-0 truncate font-mono tracking-wide">{rackNotation(m)}</span>}
                  </div>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right tabular-nums">
              <div
                className={`whitespace-nowrap text-[10.5px] font-bold ${
                  isNegative ? "text-crimson-ink" : "text-emerald-ink"
                }`}
              >
                <span className="mr-1 text-muted-2">{m.prevScore}</span>
                {isNegative ? `-${Math.abs(m.points)}` : `+${m.points}`}
              </div>
              <div className="text-xs font-extrabold text-ink">{m.totalScore}</div>
            </div>
          </button>
        );
      })}
    </>
  );
});
