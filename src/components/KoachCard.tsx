"use client";

import Link from "next/link";
import { KoachProse } from "./KoachProse";
import type { KoachAnalysis, KoachKeyMoment, KoachMomentTag } from "@/lib/koach";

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
  onShowMoment,
  activePly = null,
  activeMomentPly = null,
  comparing = false,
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
  onShowMoment?: (moment: KoachKeyMoment) => void;
  activePly?: number | null;
  activeMomentPly?: number | null;
  comparing?: boolean;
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
      <div className="rounded-[16px] border border-line bg-surface px-4 py-3 text-xs text-ink-2">
        <span className="font-bold text-ink">Koach:</span> {error}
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

  const outcomePill =
    analysis.outcome === "won"
      ? "bg-emerald/12 text-emerald-ink"
      : analysis.outcome === "lost"
        ? "bg-crimson/10 text-crimson-ink"
        : "bg-gold/12 text-gold-ink";

  return (
    <div className="rounded-[16px] border border-line bg-surface p-4">
      <div className="border-b border-line pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="text-[13px] font-bold text-ink">Match Report</span>
            <span className="rounded-full bg-gold/12 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-gold-ink">
              Koach
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${outcomePill}`}
          >
            {outcomeLabel}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[10.5px] text-muted-2">
            For {analysis.playerName}
          </span>
          {seats && seats.length > 1 && onSelectSeat ? (
            <div className="inline-flex max-w-[60%] shrink-0 rounded-[8px] border border-line bg-rail p-0.5 text-[10.5px] font-bold">
              {seats.map((s) => (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => onSelectSeat(s.index)}
                  className={`min-w-0 cursor-pointer truncate rounded-[6px] px-2 py-0.5 transition ${
                    activeSeat === s.index
                      ? "bg-wash text-ink"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <h3 className="mt-3 text-[13.5px] font-extrabold leading-snug text-ink">
        {analysis.headline}
      </h3>

      <div className="mt-3">
        <div className="text-[10.5px] font-bold uppercase tracking-wide text-muted-2">
          The story
        </div>
        <KoachProse
          text={analysis.verdict}
          lead
          className="mt-1.5 text-[12px] leading-relaxed text-ink-2"
        />
      </div>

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
                <KoachProse text={tip} className="min-w-0" />
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysis.keyMoments.length > 0 && (
        <div className="mt-3 border-t border-line pt-2.5">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted-2">
              Coach&apos;s board notes
            </span>
            <span className="shrink-0 text-[9.5px] font-medium text-muted-2">
              Tap to review
            </span>
          </div>
          <div className="space-y-1.5">
            {analysis.keyMoments.map((m) => {
              const meta = TAG_META[m.tag] ?? TAG_META.turning_point;
              const momentViewPly = m.ply + 1;
              const active =
                activeMomentPly !== null && activeMomentPly !== undefined
                  ? activeMomentPly === m.ply
                  : activePly === momentViewPly;
              return (
                <button
                  key={`${m.ply}-${m.tag}`}
                  type="button"
                  onClick={() => {
                    if (onShowMoment) {
                      onShowMoment(m);
                    } else {
                      onJumpToPly(momentViewPly);
                    }
                  }}
                  aria-pressed={active}
                  className={`block w-full cursor-pointer rounded-[10px] border px-3 py-2 text-left transition ${
                    active
                      ? "border-emerald/45 bg-emerald/10"
                      : "border-line bg-rail hover:border-line-strong hover:bg-surface-2"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-[11px] font-bold leading-snug text-ink">
                      T{m.turnNumber} · {m.title}
                    </span>
                    <span className={`shrink-0 pt-px text-[9.5px] font-bold ${meta.tone}`}>
                      {meta.label}
                    </span>
                  </div>
                  <KoachProse
                    text={m.explanation}
                    className="mt-0.5 text-[11px] leading-snug text-ink-3"
                  />
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] tabular-nums text-muted-2">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
                      <span>Played {m.playedSummary}</span>
                    </span>
                    <span className="text-muted" aria-hidden>
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden="true" />
                      <span>Best {m.bestSummary}</span>
                    </span>
                  </div>
                  <div
                    className={`mt-1 text-right text-[10px] font-extrabold ${
                      active ? "text-emerald-ink" : "text-sky-ink"
                    }`}
                  >
                    {active
                      ? comparing
                        ? "Comparing on board"
                        : "Showing on board"
                      : "View on board →"}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-2.5 text-[11px]">
        {analysis.nextPracticeFocus ? (
          <span className="text-muted">{analysis.nextPracticeFocus}</span>
        ) : null}
        {canDrillLeaks && (
          <Link
            href={`/train?mode=leaks&game=${encodeURIComponent(gameId)}`}
            className="self-start font-extrabold text-gold-ink hover:underline"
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
