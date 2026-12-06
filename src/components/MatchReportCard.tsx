"use client";

import type { MatchReportResult } from "@/lib/ackee/analyzer";

export function MatchReportCard({
  report,
  loading,
  onJumpToPly,
}: {
  report: MatchReportResult | null;
  loading: boolean;
  onJumpToPly: (ply: number) => void;
}) {
  if (loading && !report) {
    return (
      <div className="rounded-[12px] border border-line bg-surface px-3.5 py-3 text-xs text-muted">
        Computing Ackee match accuracy report…
      </div>
    );
  }
  if (!report || report.totalPliesAnalyzed === 0) return null;

  const [p1, p2] = report.players;
  const tp = report.turningPoint;

  return (
    <div className="rounded-[16px] border border-line bg-surface p-4 tabular-nums">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
        <span className="text-[13px] font-bold text-ink">Match Report</span>
        <span className="text-[10.5px] text-muted-2">
          {report.totalPliesAnalyzed} turns · {report.lexicon}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {[p1, p2].map((p, idx) => (
          <div
            key={p.name + idx}
            className="rounded-[9px] border border-line bg-rail px-2.5 py-2"
          >
            <div className="break-words text-[11px] font-bold leading-snug text-ink">{p.name}</div>
            <div className="mt-1 flex items-baseline justify-between gap-1">
              <span className="text-sm font-extrabold text-gold-ink">{p.accuracyPct}%</span>
              <span className="text-[10.5px] font-semibold text-ink-2">
                Est. {p.estimatedElo}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-[10px] text-muted-2">
              <span>-{p.avgEquityLoss.toFixed(1)} eq/t</span>
              {p.bestPlay && (
                <button
                  type="button"
                  onClick={() => onJumpToPly(p.bestPlay!.ply)}
                  className="cursor-pointer font-semibold text-sky-ink hover:underline"
                >
                  {p.bestPlay.word} (+{p.bestPlay.points})
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {tp && tp.equityLoss >= 1 && (
        <button
          type="button"
          onClick={() => onJumpToPly(tp.ply)}
          className="mt-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] border border-line bg-rail px-2.5 py-1.5 text-left text-[11px] transition hover:bg-surface-2"
        >
          <span className="min-w-0 flex-1 break-words text-left leading-snug text-ink-3">
            <span className="font-bold text-ink">Turning point (T{tp.turnNumber}):</span>{" "}
            {tp.playerName} played {tp.playedWord} ({tp.playedPoints}), best was{" "}
            <span className="font-bold text-emerald-ink">
              {tp.bestCoord} {tp.bestWord} (+{tp.bestPoints})
            </span>
          </span>
          <span className="shrink-0 font-bold text-crimson-ink">-{tp.equityLoss.toFixed(1)}</span>
        </button>
      )}
    </div>
  );
}
