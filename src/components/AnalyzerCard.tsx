import { memo } from "react";
import type { AnalysisCandidate } from "@/lib/ackee/analyzer";

export interface AnalyzedTurnMove {
  coord: string;
  word: string;
  hookedWord: string;
  points: number;
  kind: "play" | "swap" | "pass" | "challenge" | "overtime";
  tilesPlaced?: { r: number; c: number; letter: string; isBlank?: boolean }[];
}

/** Minimal shape of a logged game move that can be surfaced as the "played" move. */
export interface PlayedTurnSource {
  coord: string;
  word: string;
  hookedWord: string;
  points: number;
  kind: "play" | "swap" | "pass" | "challenge" | "overtime";
  tilesPlaced?: { r: number; c: number; letter: string; isBlank?: boolean }[];
}

/** Convert a logged game move into the shape used for "played move" highlighting. */
export function toAnalyzedTurnMove(mv: PlayedTurnSource): AnalyzedTurnMove {
  return {
    coord: mv.coord,
    word: mv.word,
    hookedWord: mv.hookedWord,
    points: mv.points,
    kind: mv.kind,
    tilesPlaced: mv.tilesPlaced?.map((t) => ({
      r: t.r,
      c: t.c,
      letter: t.letter,
      isBlank: t.isBlank,
    })),
  };
}

function sameCandidatePlay(cand: AnalysisCandidate, played: AnalyzedTurnMove | null | undefined): boolean {
  if (!played || played.kind !== "play") return false;
  if (
    cand.coord === played.coord &&
    cand.word.toUpperCase() === played.word.toUpperCase() &&
    cand.score === played.points
  ) {
    return true;
  }
  if (
    played.tilesPlaced &&
    played.tilesPlaced.length === cand.tilesPlaced.length &&
    played.tilesPlaced.length > 0
  ) {
    const a = new Set(
      cand.tilesPlaced.map((t) => `${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`),
    );
    return played.tilesPlaced.every((t) =>
      a.has(`${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`),
    );
  }
  return false;
}

export const AnalyzerCard = memo(function AnalyzerCard({
  candidates,
  loading,
  hoveredIdx,
  pinnedIdx,
  playedMove,
  onHover,
  onSelect,
}: {
  candidates: AnalysisCandidate[];
  loading: boolean;
  hoveredIdx: number | null;
  pinnedIdx: number | null;
  playedMove?: AnalyzedTurnMove | null;
  onHover: (idx: number | null) => void;
  onSelect: (idx: number) => void;
}) {
  const matchedIdx = playedMove ? candidates.findIndex((c) => sameCandidatePlay(c, playedMove)) : -1;

  return (
    <div className="flex h-[200px] shrink-0 flex-col rounded-[14px] border border-white/[0.08] bg-[#262421] lg:h-[228px]">
      {/* Simple Clean Header — Always Automatic */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2">
        <span className="text-xs font-bold text-white">Analyzer</span>
        <span className="text-[10.5px] font-medium tabular-nums text-[#8C877D]">
          {loading ? "Analyzing…" : candidates.length > 0 ? `Top ${candidates.length}` : "Ackee"}
        </span>
      </div>

      {playedMove && matchedIdx === -1 && (
        <div className="relative flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-[#F5B800]/25 bg-[#F5B800]/12 py-1.5 pl-4 pr-3 font-mono text-[11px] tabular-nums">
          {/* Amber left-edge bar — matches the in-list indicator */}
          <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#F5B800]" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 font-bold text-[#F5B800]">{playedMove.coord}</span>
            <span className="break-words font-bold text-white">{playedMove.hookedWord}</span>
            <span className="shrink-0 text-[#9E998E] font-sans text-[9.5px] uppercase tracking-wide">played</span>
          </div>
          <span className="shrink-0 font-bold text-[#F5B800]">
            {playedMove.points >= 0 ? `+${playedMove.points}` : playedMove.points}
          </span>
        </div>
      )}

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
              const isPlayed = idx === matchedIdx;
              return (
                <button
                  key={`${cand.coord}-${cand.word}-${idx}`}
                  type="button"
                  onMouseEnter={() => onHover(idx)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => onSelect(idx)}
                  title={isPlayed ? "Your played move" : undefined}
                  className={`relative grid w-full cursor-pointer grid-cols-[28px_minmax(0,1fr)_26px_46px_42px] items-center gap-1 rounded-[7px] py-1 pl-3.5 pr-1.5 text-left text-[11px] sm:grid-cols-[32px_minmax(0,1fr)_28px_54px_46px] sm:text-[11.5px] ${
                    active
                      ? "bg-[#326F9E]/40 text-white ring-1 ring-[#87B3D1]/50"
                      : isPlayed
                        ? "bg-[#F5B800]/16 text-white ring-1 ring-[#F5B800]/65"
                        : "text-[#E6E2D8] hover:bg-[#33312D]"
                  }`}
                >
                  {/* Played indicator: amber left-edge bar */}
                  {isPlayed && (
                    <span
                      aria-label="Played move"
                      className="absolute left-0 top-1 bottom-1 w-[3px] rounded-full bg-[#F5B800]"
                    />
                  )}
                  <span className={isPlayed ? "font-bold text-[#F5B800]" : "text-[#9E998E]"}>
                    {cand.coord}
                  </span>
                  <span className="break-words font-bold leading-snug text-white">
                    {cand.hookedWord}
                  </span>
                  <span className="text-right font-bold text-[#D4CFC5]">{cand.score}</span>
                  <span className="text-right text-[#9E998E]">{cand.leave || ""}</span>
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
