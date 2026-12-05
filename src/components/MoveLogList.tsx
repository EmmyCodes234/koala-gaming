"use client";

import { memo } from "react";
import { formatClock, OVERTIME_MAX_SEC } from "@/lib/clock";
import type { MoveLogItem } from "@/server/gameStore";
import { PlayerAvatar } from "./PlayerAvatar";
import { StarSquareIcon } from "./ScrabbleIcons";

export interface MoveLogListProps {
  moves: MoveLogItem[];
  detailed?: boolean;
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
  showPlayerName = false,
  overtimeMaxSec = OVERTIME_MAX_SEC,
  analyzing = false,
  curPly = null,
  interactive = false,
  emptyText = "Waiting for first word.",
  onSelectMove,
}: MoveLogListProps) {
  if (moves.length === 0) {
    return <p className="p-2 text-xs text-[#8C877D]">{emptyText}</p>;
  }

  return (
    <>
      {moves.map((m, idx) => {
        const isActive = analyzing && curPly === idx + 1;
        return (
          <button
            key={m.turn}
            type="button"
            disabled={!interactive}
            onClick={() => {
              if (!interactive || !onSelectMove) return;
              onSelectMove(idx + 1);
            }}
            className={`flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2 py-2 text-left text-xs transition ${
              isActive
                ? "bg-[#383531] ring-1 ring-[#F5B800]/70"
                : interactive
                  ? "cursor-pointer hover:bg-[#33312D]"
                  : "cursor-default hover:bg-[#33312D]"
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <PlayerAvatar src={m.avatarUrl} name={m.playerName} size={28} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[#9E998E]">
                    {m.coord}
                  </span>
                  <span className="break-words font-extrabold text-white">
                    {m.hookedWord}
                  </span>
                  {m.points >= 50 && (
                    <StarSquareIcon size={11} className="shrink-0 self-center text-[#F5B800]" />
                  )}
                </div>
                {detailed && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#8C877D]">
                    {showPlayerName && (
                      <span className="font-semibold text-[#A9A397]">{m.playerName}</span>
                    )}
                    <span className="whitespace-nowrap">
                      {formatClock(m.clockSecAfter, overtimeMaxSec)}
                    </span>
                    {m.rackStr && (
                      <span className="font-mono tracking-wide">{m.rackStr}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right tabular-nums">
              <div className="whitespace-nowrap text-[10.5px] font-bold text-[#4EE2A4]">
                <span className="mr-1 text-[#8C877D]">{m.prevScore}</span>+{m.points}
              </div>
              <div className="text-xs font-extrabold text-white">{m.totalScore}</div>
            </div>
          </button>
        );
      })}
    </>
  );
});
