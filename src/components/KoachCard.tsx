"use client";

import Link from "next/link";
import type { KoachAnalysis, KoachMomentTag } from "@/lib/koach";

const TAG_META: Record<KoachMomentTag, { label: string; tone: string }> = {
  turning_point: { label: "Turning point", tone: "text-crimson-ink" },
  missed_bingo: { label: "Missed bingo", tone: "text-gold-ink" },
  brilliant: { label: "Sharp play", tone: "text-emerald-ink" },
  better_line: { label: "Stronger option", tone: "text-sky-ink" },
  endgame: { label: "Endgame", tone: "text-gold-ink" },
};

export function KoachCard({
  gameId,
  analysis,
  loading,
  error,
  eligible = true,
  seats,
  activeSeat,
  onSelectSeat,
  onJumpToPly,
  activePly = null,
  savedLeaksCount = 0,
  canDrillLeaks = true,
}: {
  gameId: string;
  analysis: KoachAnalysis | null;
  loading: boolean;
  error?: string | null;
  eligible?: boolean;
  seats?: Array<{ index: 0 | 1; name: string }>;
  activeSeat?: 0 | 1;
  onSelectSeat?: (seat: 0 | 1) => void;
  onJumpToPly: (ply: number) => void;
  activePly?: number | null;
  savedLeaksCount?: number;
  canDrillLeaks?: boolean;
}) {
  if (!eligible) return null;

  if (loading && !analysis) {
    return (
      <div className="rounded-[16px] border border-line bg-surface px-4 py-3.5 text-xs text-muted">
        <span className="font-bold text-ink">Koach</span> is reading the match board-by-board…
      </div>
    );
  }

  if (error && !analysis) {
    return (
      <div className="rounded-[16px] border border-line bg-surface px-4 py-3 text-xs text-muted-2">
        {error}
      </div>
    );
  }

  if (!analysis) return null;

  const outcomeLabel =
    analysis.outcome === "won"
      ? "Win breakdown"
      : analysis.outcome === "lost"
        ? "Why it slipped"
        : "Draw breakdown";

  const outcomeTone =
    analysis.outcome === "won"
      ? "text-emerald-ink"
      : analysis.outcome === "lost"
        ? "text-crimson-ink"
        : "text-gold-ink";

  return (
    <div className="rounded-[16px] border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-ink">Match Report</span>
          <span className="rounded-full bg-gold/12 px-1.5 py-0.5 text-[9.5px] font-extrabold text-gold-ink">
            Koach
          </span>
          <span className={`text-[11px] font-semibold ${outcomeTone}`}>
            {outcomeLabel}
          </span>
        </div>

        {seats && seats.length > 1 && onSelectSeat ? (
          <div className="inline-flex rounded-[8px] border border-line bg-rail p-0.5 text-[10.5px] font-bold">
            {seats.map((s) => (
              <button
                key={s.index}
                type="button"
                onClick={() => onSelectSeat(s.index)}
                className={`cursor-pointer rounded-[6px] px-2 py-0.5 transition ${
                  activeSeat === s.index
                    ? "bg-wash text-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[10.5px] text-muted-2">
            For {analysis.playerName}
          </span>
        )}
      </div>

      <h3 className="mt-3 text-[13.5px] font-extrabold leading-snug text-ink">
        {analysis.headline}
      </h3>

      <p className="mt-1.5 text-[12px] leading-relaxed text-ink-2">
        {analysis.verdict}
      </p>

      {analysis.howToWinNext.length > 0 && (
        <div className="mt-3 rounded-[11px] border border-line bg-rail px-3 py-2.5">
          <div className="text-[10.5px] font-bold uppercase tracking-wide text-muted-2">
            {analysis.outcome === "won"
              ? "How to make it even cleaner"
              : "How you could have won"}
          </div>
          <ul className="mt-1.5 space-y-1 text-[11.5px] leading-snug text-ink-2">
            {analysis.howToWinNext.map((tip, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-0.5 text-gold-ink">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysis.keyMoments.length > 0 && (
        <div className="mt-3 border-t border-line pt-2.5">
          <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-2">
            Coach&apos;s board notes
          </div>
          <div className="divide-y divide-line rounded-[11px] border border-line bg-rail">
            {analysis.keyMoments.map((m) => {
              const meta = TAG_META[m.tag] ?? TAG_META.turning_point;
              const active = activePly === m.ply;
              return (
                <button
                  key={`${m.ply}-${m.tag}`}
                  type="button"
                  onClick={() => onJumpToPly(m.ply)}
                  aria-pressed={active}
                  className={`block w-full cursor-pointer px-3 py-2.5 text-left transition ${
                    active ? "bg-emerald/10" : "hover:bg-surface-2"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-ink">
                      T{m.turnNumber} · {m.title}
                    </span>
                    <span className={`shrink-0 text-[10px] font-bold ${meta.tone}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-3">
                    {m.explanation}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px]">
                    <span className="text-muted-2">
                      Played {m.playedSummary} · Best {m.bestSummary}
                    </span>
                    <span className="shrink-0 font-extrabold text-sky-ink">
                      {active ? "Showing on board" : "View on board →"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px]">
        <span className="min-w-0 flex-1 text-muted">
          {analysis.nextPracticeFocus}
        </span>
        {canDrillLeaks && (
          <Link
            href={`/train?mode=leaks&game=${encodeURIComponent(gameId)}`}
            className="shrink-0 font-extrabold text-gold-ink hover:underline"
          >
            {savedLeaksCount > 0
              ? `Drill ${savedLeaksCount} leak${savedLeaksCount === 1 ? "" : "s"} in Forge →`
              : "Open My Leaks →"}
          </Link>
        )}
      </div>
    </div>
  );
}
