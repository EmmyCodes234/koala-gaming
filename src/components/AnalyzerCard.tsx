import { memo } from "react";
import type { AnalysisCandidate } from "@/lib/ackee/analyzer";

export const AnalyzerCard = memo(function AnalyzerCard({
  candidates,
  loading,
  hoveredIdx,
  pinnedIdx,
  onHover,
  onSelect,
}: {
  candidates: AnalysisCandidate[];
  loading: boolean;
  hoveredIdx: number | null;
  pinnedIdx: number | null;
  onHover: (idx: number | null) => void;
  onSelect: (idx: number) => void;
}) {
  return (
    <div className="flex h-[228px] shrink-0 flex-col rounded-[14px] border border-white/[0.08] bg-[#262421]">
      {/* Simple Clean Header — Always Automatic */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2">
        <span className="text-xs font-bold text-white">Analyzer</span>
        <span className="text-[10.5px] font-medium tabular-nums text-[#8C877D]">
          {loading ? "Analyzing…" : candidates.length > 0 ? `Top ${candidates.length}` : "Ackee"}
        </span>
      </div>

      {/* Clean 5-Column Monospace Table: Coord | Word | Pts | Leave | Equity */}
      <div
        className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5 font-mono text-[11.5px] tabular-nums"
        style={{ scrollbarGutter: "stable" }}
      >
        {loading && candidates.length === 0 ? (
          <div className="py-8 text-center font-sans text-xs text-[#8C877D]">
            Finding best plays…
          </div>
        ) : candidates.length === 0 ? (
          <div className="py-8 text-center font-sans text-[11px] text-[#8C877D]">
            No legal moves on this turn.
          </div>
        ) : (
          <div className="space-y-0.5">
            {candidates.map((cand, idx) => {
              const active = pinnedIdx === idx || hoveredIdx === idx;
              return (
                <button
                  key={`${cand.coord}-${cand.word}-${idx}`}
                  type="button"
                  onMouseEnter={() => onHover(idx)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => onSelect(idx)}
                  className={`grid w-full cursor-pointer grid-cols-[32px_minmax(0,1fr)_28px_54px_46px] items-center gap-1 rounded-[7px] px-1.5 py-1 text-left ${
                    active ? "bg-[#326F9E]/35 text-white" : "text-[#E6E2D8] hover:bg-[#33312D]"
                  }`}
                >
                  <span className="text-[#9E998E]">{cand.coord}</span>
                  <span className="truncate font-bold text-white">{cand.hookedWord}</span>
                  <span className="text-right font-bold text-[#D4CFC5]">{cand.score}</span>
                  <span className="truncate text-right text-[#9E998E]">{cand.leave || ""}</span>
                  <span className="text-right font-bold text-[#87B3D1]">
                    {cand.totalEquity.toFixed(2)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});
