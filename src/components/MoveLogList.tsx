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
    // Scroll only a genuinely scrollable ancestor (the log container). Never
    // walk up to the document: while the log is still short, every ancestor
    // up to <html> looks "not scrollable", and setting the document's
    // scrollTop yanks the whole page to the bottom on every move (mobile).
    let node: HTMLElement | null = el.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      const overflowY = getComputedStyle(node).overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight + 1
      ) {
        node.scrollTop = node.scrollHeight;
        return;
      }
      node = node.parentElement;
    }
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
        const isBingoPlay = (m.tilesPlaced?.length ?? 0) === 7;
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
            className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition ${
              isActive
                ? "bg-wash ring-1 ring-line-strong"
                : interactive
                  ? "cursor-pointer hover:bg-surface-3"
                  : "cursor-default hover:bg-surface-3"
            }`}
          >
            <PlayerAvatar src={m.avatarUrl} name={m.playerName} size={40} />
            <div className="w-[54px] shrink-0 leading-tight">
              {isOvertime ? (
                <span className="text-[12.5px] font-bold tabular-nums text-crimson-ink">
                  {formatClock(m.clockSecAfter, overtimeMaxSec)}
                </span>
              ) : (
                <>
                  <div className="text-[13px] font-bold tabular-nums text-ink">{m.coord}</div>
                  <div className="text-[11.5px] tabular-nums text-muted">
                    {formatClock(m.clockSecAfter, overtimeMaxSec)}
                  </div>
                </>
              )}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  title={m.hookedWord}
                  className={`min-w-0 truncate text-[15px] font-bold ${
                    isOvertime
                      ? "text-crimson-ink"
                      : m.kind === "play"
                        ? "text-ink"
                        : "text-ink-2"
                  }`}
                >
                  {m.hookedWord}
                </span>
                {(isBingoPlay || m.points >= 50) && (
                  <StarSquareIcon
                    size={isBingoPlay ? 15 : 13}
                    className="shrink-0 self-center text-gold-ink"
                  />
                )}
                <ChallengeVerdict challenged={m.challenged} result={m.challengeResult} />
              </div>
              {detailed && m.rackStr && (
                <div className="mt-0.5 truncate text-[11.5px] tracking-[0.08em] text-muted">
                  {rackNotation(m)}
                </div>
              )}
            </div>
            <div className="shrink-0 text-right leading-tight tabular-nums">
              <div
                className={`text-[12px] font-medium whitespace-nowrap ${
                  isNegative ? "text-crimson-ink" : "text-muted"
                }`}
              >
                {isNegative ? `-${Math.abs(m.points)}` : `+${m.points}`}
              </div>
              <div className="text-[15px] font-extrabold text-ink">{m.totalScore}</div>
            </div>
          </button>
        );
      })}
    </>
  );
});
