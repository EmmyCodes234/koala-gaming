"use client";

import type { KoachMovePreview } from "@/lib/koach";
import type { KoachPreviewMode } from "@/lib/koachPreview";

function moveLabel(move: KoachMovePreview | null | undefined, fallback: string): string {
  if (!move) return fallback;
  const coord = move.coord && move.coord !== "-" ? `${move.coord} ` : "";
  return `${coord}${move.word}`;
}

/**
 * Small, board-adjacent legend for the Koach played-vs-best comparison.
 * Deliberately compact: the detailed coaching text stays in the report card.
 */
export function KoachBoardCompareBar({
  played,
  best,
  playedSummary,
  bestSummary,
  mode,
  conflicts = 0,
  onToggleMode,
  onClose,
}: {
  played: KoachMovePreview | null | undefined;
  best: KoachMovePreview | null | undefined;
  playedSummary?: string;
  bestSummary?: string;
  mode: KoachPreviewMode;
  conflicts?: number;
  onToggleMode: () => void;
  onClose: () => void;
}) {
  const delta =
    played && best ? Math.max(0, best.score - played.score) : 0;

  return (
    <div
      role="group"
      aria-label={`Comparing played move ${moveLabel(played, playedSummary ?? "")} with best move ${moveLabel(best, bestSummary ?? "")}`}
      className="mt-2 flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-[10px] border border-emerald/30 bg-surface/95 px-2.5 py-1.5 text-[10.5px] shadow-card"
    >
      <span className="sr-only" aria-live="polite">
        Comparing played move {moveLabel(played, playedSummary ?? "")} with best move{" "}
        {moveLabel(best, bestSummary ?? "")}.
      </span>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <span className="h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden="true" />
        <span className="font-semibold text-muted-2">Played</span>
        <span className="min-w-0 truncate font-mono font-bold text-ink">
          {moveLabel(played, playedSummary ?? "")}
        </span>
        {played ? (
          <span className="shrink-0 tabular-nums text-ink-3">{played.score}</span>
        ) : null}
      </span>

      <span className="h-3 w-px bg-line" aria-hidden="true" />

      <span className="inline-flex min-w-0 items-center gap-1.5">
        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald" aria-hidden="true" />
        <span className="font-semibold text-emerald-ink">Best</span>
        <span className="min-w-0 truncate font-mono font-bold text-ink">
          {moveLabel(best, bestSummary ?? "")}
        </span>
        {best ? (
          <span className="shrink-0 tabular-nums text-ink-3">{best.score}</span>
        ) : null}
        {delta > 0 ? (
          <span className="shrink-0 font-bold tabular-nums text-emerald-ink">
            +{delta}
          </span>
        ) : null}
      </span>

      <button
        type="button"
        onClick={onToggleMode}
        aria-pressed={mode === "best"}
        title={
          conflicts > 0 && mode === "both"
            ? "Some best-move tiles overlap your played tiles — best-only shows the full word."
            : undefined
        }
        className={`cursor-pointer rounded-[6px] border px-2 py-0.5 text-[10px] font-bold transition ${
          mode === "best"
            ? "border-emerald/40 bg-emerald/15 text-emerald-ink"
            : "border-line bg-rail text-ink-3 hover:text-ink"
        }`}
      >
        {mode === "best" ? "Both moves" : "Best only"}
      </button>

      <button
        type="button"
        onClick={onClose}
        aria-label="Stop comparing moves"
        title="Stop comparing moves"
        className="cursor-pointer rounded-[6px] px-1.5 py-0.5 text-[13px] font-bold leading-none text-muted-2 transition hover:text-ink"
      >
        ×
      </button>
    </div>
  );
}
