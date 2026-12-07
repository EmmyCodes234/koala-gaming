"use client";

import { memo } from "react";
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
}: MoveLogListProps) {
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
                    className={`min-w-0 [overflow-wrap:anywhere] font-extrabold ${
                      isOvertime ? "text-crimson-ink" : "text-ink"
                    }`}
                  >
                    {m.hookedWord}
                  </span>
                </div>
                {detailed && (
                  <div className="text-[10.5px] text-muted-2">
                    {formatClock(m.clockSecAfter, overtimeMaxSec)}
                    {m.rackStr ? ` · ${m.rackStr}` : ""}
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
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  {isOvertime ? (
                    <span className="shrink-0 font-mono text-[11px] font-bold text-crimson-ink">
                      {formatClock(m.clockSecAfter, overtimeMaxSec)}
                    </span>
                  ) : (
                    <span className="shrink-0 font-mono text-[11px] font-bold text-muted">
                      {m.coord}
                    </span>
                  )}
                  <span
                    className={`min-w-0 [overflow-wrap:anywhere] font-extrabold ${
                      isOvertime ? "text-crimson-ink" : "text-ink"
                    }`}
                  >
                    {m.hookedWord}
                  </span>
                  {m.points >= 50 && (
                    <StarSquareIcon size={11} className="shrink-0 self-center text-gold-ink" />
                  )}
                </div>
                {detailed && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-2">
                    {showPlayerName && (
                      <span className="font-semibold text-muted">{m.playerName}</span>
                    )}
                    {!isOvertime && (
                      <span className="whitespace-nowrap">
                        {formatClock(m.clockSecAfter, overtimeMaxSec)}
                      </span>
                    )}
                    {m.rackStr && <span className="font-mono tracking-wide">{m.rackStr}</span>}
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
