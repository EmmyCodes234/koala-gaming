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
  deepMode = false,
  simIterations,
  endgameSolved,
  onToggleDeep,
  onHover,
  onSelect,
  fill = false,
}: {
  candidates: AnalysisCandidate[];
  loading: boolean;
  hoveredIdx: number | null;
  pinnedIdx: number | null;
  playedMove?: AnalyzedTurnMove | null;
  deepMode?: boolean;
  simIterations?: number;
  endgameSolved?: boolean;
  onToggleDeep?: () => void;
  onHover: (idx: number | null) => void;
  onSelect: (idx: number) => void;
  fill?: boolean;
}) {
  const matchedIdx = playedMove ? candidates.findIndex((c) => sameCandidatePlay(c, playedMove)) : -1;
  // Drop exact duplicate rows (same coord, word, score) the engine sometimes
  // emits, keeping each row's original index for hover/pin ghost mapping.
  const entries = candidates
    .map((cand, origIdx) => ({ cand, origIdx }))
    .filter(
      (e, i, arr) =>
        arr.findIndex(
          (x) =>
            x.cand.coord === e.cand.coord &&
            x.cand.word.toUpperCase() === e.cand.word.toUpperCase() &&
            x.cand.score === e.cand.score,
        ) === i,
    );
  const isEmpty = !loading && entries.length === 0;

  return (
    <div
      className={`flex flex-col rounded-[16px] border border-line bg-surface ${
        fill ? "min-h-0 flex-1" : isEmpty ? "shrink-0 min-h-[112px]" : "h-[216px] shrink-0 lg:h-[244px]"
      }`}
    >
      {/* Simple Clean Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold text-ink">Analyzer</span>
          {endgameSolved && (
            <span className="rounded-[5px] bg-emerald/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-ink">
              Endgame PV
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onToggleDeep && (
            <button
              type="button"
              onClick={onToggleDeep}
              disabled={loading}
              className={`cursor-pointer rounded-[6px] border px-2 py-0.5 text-[10px] font-bold transition disabled:opacity-45 ${
                deepMode
                  ? "border-sky/40 bg-sky/30 text-sky-ink"
                  : "border-line bg-rail text-muted hover:text-ink"
              }`}
            >
              {deepMode
                ? simIterations
                  ? `Sim ${simIterations}×`
                  : "Deep Sim"
                : "5-Ply Sim"}
            </button>
          )}
          <span className="text-[10.5px] font-medium tabular-nums text-muted-2">
            {loading ? "Analyzing…" : entries.length > 0 ? `Top ${entries.length}` : "Ackee"}
          </span>
        </div>
      </div>

      {playedMove && matchedIdx === -1 && (
        <div className="relative flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-gold/25 bg-gold/12 py-1.5 pl-4 pr-3 font-mono text-[11px] tabular-nums">
          {/* Amber left-edge bar — matches the in-list indicator */}
          <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-gold" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 font-bold text-gold-ink">{playedMove.coord}</span>
            <span className="min-w-0 truncate font-bold text-ink" title={playedMove.hookedWord}>
              {playedMove.hookedWord}
            </span>
            <span className="shrink-0 font-sans text-[10px] font-semibold text-muted">played</span>
          </div>
          <span className="shrink-0 font-bold text-gold-ink">
            {playedMove.points >= 0 ? `+${playedMove.points}` : playedMove.points}
          </span>
        </div>
      )}

      {/* Clean 5-Column Monospace Table: Coord | Word | Pts | Leave | Equity */}
      <div
        className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5 font-mono text-[11.5px] tabular-nums"
        style={{ scrollbarGutter: "stable" }}
      >
        {loading && entries.length === 0 ? (
          <div className="py-8 text-center font-sans text-xs text-muted-2">
            Finding best plays…
          </div>
        ) : entries.length === 0 ? (
          <div className="py-8 text-center font-sans text-[11px] text-muted-2">
            No legal moves on this turn.
          </div>
        ) : (
          <div className="space-y-0.5">
            {entries.map(({ cand, origIdx: idx }) => {
              const active = pinnedIdx === idx || hoveredIdx === idx;
              const isPlayed = idx === matchedIdx;
              const hasSim = cand.winPct !== undefined || cand.endgameWdl !== undefined;
              const showDetail = hasSim && (pinnedIdx === idx || cand.endgameLine?.length);
              return (
                <div key={`${cand.coord}-${cand.word}-${idx}`}>
                  <button
                    type="button"
                    onMouseEnter={() => onHover(idx)}
                    onMouseLeave={() => onHover(null)}
                    onClick={() => onSelect(idx)}
                    title={isPlayed ? "Your played move" : undefined}
                    className={`relative grid w-full cursor-pointer items-center gap-1 rounded-[7px] py-1 pl-3.5 pr-1.5 text-left text-[11px] sm:text-[11.5px] ${
                      hasSim
                        ? "grid-cols-[28px_minmax(0,1fr)_24px_40px_42px_34px] sm:grid-cols-[32px_minmax(0,1fr)_26px_46px_44px_38px]"
                        : "grid-cols-[28px_minmax(0,1fr)_26px_46px_42px] sm:grid-cols-[32px_minmax(0,1fr)_28px_54px_46px]"
                    } ${
                      active
                        ? "bg-sky/40 text-ink ring-1 ring-sky/50"
                        : isPlayed
                          ? "bg-gold/16 text-ink ring-1 ring-gold/65"
                          : "text-ink-2 hover:bg-surface-3"
                    }`}
                  >
                    {isPlayed && (
                      <span
                        aria-label="Played move"
                        className="absolute left-0 top-1 bottom-1 w-[3px] rounded-full bg-gold"
                      />
                    )}
                    <span className={isPlayed ? "font-bold text-gold-ink" : "text-muted"}>
                      {cand.coord}
                    </span>
                    <span className="min-w-0 truncate font-bold leading-snug text-ink" title={cand.hookedWord}>
                      {cand.hookedWord}
                    </span>
                    <span className="text-right font-bold text-ink-3">{cand.score}</span>
                    <span
                      className="whitespace-nowrap text-right text-muted"
                      title={cand.leave || undefined}
                    >
                      {cand.leave || ""}
                    </span>
                    <span className="text-right font-bold text-sky-ink">
                      {cand.totalEquity.toFixed(1)}
                    </span>
                    {hasSim && (
                      <span
                        className={`text-right text-[10.5px] font-bold ${
                          cand.endgameWdl === "W" || (cand.winPct ?? 0) >= 55
                            ? "text-emerald-ink"
                            : cand.endgameWdl === "L" || (cand.winPct ?? 50) <= 40
                              ? "text-crimson-ink"
                              : "text-ink-2"
                        }`}
                      >
                        {cand.endgameWdl
                          ? `${cand.endgameWdl}${cand.endgameSpread !== undefined ? `${cand.endgameSpread >= 0 ? "+" : ""}${cand.endgameSpread}` : ""}`
                          : `${cand.winPct}%`}
                      </span>
                    )}
                  </button>
                  {showDetail && (
                    <div className="mx-1 mt-0.5 mb-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-[6px] border border-line bg-rail px-2.5 py-1 font-sans text-[10px] text-muted">
                      {cand.winPct !== undefined && (
                        <span>
                          Win <strong className="text-ink">{cand.winPct}%</strong>
                        </span>
                      )}
                      {cand.simSpread !== undefined && (
                        <span>
                          Spread{" "}
                          <strong className="text-ink">
                            {cand.simSpread >= 0 ? `+${cand.simSpread}` : cand.simSpread}
                          </strong>
                        </span>
                      )}
                      {cand.spreadStdev !== undefined && (
                        <span>
                          σ <strong className="text-ink-2">{cand.spreadStdev}</strong>
                        </span>
                      )}
                      {cand.bingoPct !== undefined && (
                        <span>
                          Bingo <strong className="text-gold-ink">{cand.bingoPct}%</strong>
                        </span>
                      )}
                      {cand.endgameLine && cand.endgameLine.length > 0 && (
                        <span className="font-mono text-[10px] text-emerald-ink">
                          PV: {cand.endgameLine.join(" → ")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});
