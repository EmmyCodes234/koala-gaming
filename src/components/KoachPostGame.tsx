"use client";

import Link from "next/link";
import { KoachProse } from "./KoachProse";
import type { KoachAnalysis, KoachKeyMoment, KoachMovePreview } from "@/lib/koach";

/**
 * The post-game Koach moment.
 *
 * One turn, one fact, one thing to do next. Every sentence here comes from the
 * match analysis (Koach's headline, the chosen moment, and the practice focus);
 * this component only decides layout, never the coaching copy.
 */
export function KoachPostGame({
  gameId,
  analysis,
  loading,
  error,
  eligible = true,
  seats,
  activeSeat,
  onSelectSeat,
  onShowMoment,
  savedLeaksCount = 0,
  canDrill = true,
  onRetry,
}: {
  gameId: string;
  analysis: KoachAnalysis | null;
  loading: boolean;
  error?: string | null;
  eligible?: boolean;
  seats?: Array<{ index: 0 | 1; name: string }>;
  activeSeat?: 0 | 1;
  onSelectSeat?: (seat: 0 | 1) => void;
  onShowMoment: (moment: KoachKeyMoment) => void;
  savedLeaksCount?: number;
  canDrill?: boolean;
  onRetry?: () => void;
}) {
  if (!eligible) return null;

  if (loading && !analysis) {
    return (
      <div className="mt-3 w-full max-w-[540px] overflow-hidden rounded-[18px] border border-line bg-surface lg:w-[min(100%,calc(100dvh-180px))]">
        <div className="h-[3px] w-full bg-gradient-to-r from-gold via-gold/40 to-transparent" />
        <div className="px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2">
            <KoachMark />
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-gold-ink">
              Koach
            </span>
            <span className="text-[10.5px] font-semibold text-muted-2">
              reading the game
            </span>
          </div>
          <div className="mt-3 h-4 w-3/4 animate-pulse rounded-[5px] bg-rail" />
          <div className="mt-2 h-3 w-1/2 animate-pulse rounded-[5px] bg-rail" />
          <div className="mt-3 flex gap-2">
            <div className="h-9 flex-1 animate-pulse rounded-[9px] bg-rail" />
            <div className="h-9 flex-1 animate-pulse rounded-[9px] bg-rail" />
          </div>
        </div>
      </div>
    );
  }

  if (error && !analysis) {
    return (
      <div className="mt-3 flex w-full max-w-[540px] items-start gap-2.5 rounded-[16px] border border-line bg-surface px-4 py-3.5 lg:w-[min(100%,calc(100dvh-180px))]">
        <KoachMark />
        <div className="min-w-0 flex-1">
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-gold-ink">
            Koach
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{error}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="koala-btn-slate mt-2 cursor-pointer rounded-[8px] px-3 py-1 text-[11px] font-bold"
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (!analysis) return null;

  const moment = pickMoment(analysis);
  if (!moment) return null;

  const gain =
    moment.bestMove && moment.playedMove
      ? Math.max(0, moment.bestMove.score - moment.playedMove.score)
      : 0;

  return (
    <div className="mt-3 w-full max-w-[540px] overflow-hidden rounded-[18px] border border-gold/30 bg-surface shadow-card lg:w-[min(100%,calc(100dvh-180px))]">
      <div className="h-[3px] w-full bg-gradient-to-r from-gold via-gold/50 to-emerald/40" />

      <div className="px-4 py-4 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <KoachMark />
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-gold-ink">
              Koach
            </span>
            <span className="text-[10.5px] font-semibold text-muted-2">
              turn {moment.turnNumber}
            </span>
          </div>

          {seats && seats.length > 1 && onSelectSeat ? (
            <div className="inline-flex shrink-0 rounded-[8px] border border-line bg-rail p-0.5 text-[10.5px] font-bold">
              {seats.map((s) => (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => onSelectSeat(s.index)}
                  className={`max-w-[92px] cursor-pointer truncate rounded-[6px] px-2 py-0.5 transition ${
                    activeSeat === s.index ? "bg-wash text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <h3
          className="mt-2.5 text-[19px] font-bold leading-tight tracking-tight text-ink"
          style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
        >
          {moment.title}
        </h3>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <MoveTile
            label="You played"
            move={moment.playedMove}
            summary={moment.playedSummary}
            tone="played"
          />
          <MoveTile
            label={gain > 0 ? "The board had" : "Top play"}
            move={moment.bestMove ?? undefined}
            summary={moment.bestSummary}
            tone="best"
          />
        </div>

        <KoachProse
          text={moment.explanation}
          className="mt-2.5 text-[12px] leading-relaxed text-ink-2"
        />

        {analysis.nextPracticeFocus ? (
          <div className="mt-3 rounded-[11px] border-l-[3px] border-gold bg-gold/[0.07] px-3 py-2">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-gold-ink">
              Next game
            </div>
            <div className="mt-0.5 text-[12px] font-semibold leading-snug text-ink">
              <KoachProse text={analysis.nextPracticeFocus} />
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onShowMoment(moment)}
            className="koala-btn-amber flex min-h-[36px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-[9px] px-4 text-[11.5px] font-extrabold"
          >
            Show me the board
          </button>
          {canDrill && (
            <Link
              href={`/train?mode=leaks&game=${encodeURIComponent(gameId)}`}
              className="flex min-h-[36px] flex-1 items-center justify-center whitespace-nowrap rounded-[9px] border border-line bg-rail px-4 text-[11.5px] font-bold text-ink-2 transition hover:bg-surface-2 hover:text-ink"
            >
              {savedLeaksCount > 0
                ? `Practice ${savedLeaksCount} spot${savedLeaksCount === 1 ? "" : "s"}`
                : "Practice this"}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function pickMoment(analysis: KoachAnalysis): KoachKeyMoment | null {
  const moments = analysis.keyMoments;
  if (moments.length === 0) return null;

  const find = (tag: KoachKeyMoment["tag"]) => moments.find((m) => m.tag === tag);

  if (analysis.outcome === "won") {
    return find("brilliant") ?? find("turning_point") ?? find("better_line") ?? moments[0];
  }
  return (
    find("turning_point") ??
    find("missed_bingo") ??
    find("endgame") ??
    find("better_line") ??
    find("brilliant") ??
    moments[0]
  );
}

function MoveTile({
  label,
  move,
  summary,
  tone,
}: {
  label: string;
  move?: KoachMovePreview | null;
  summary: string;
  tone: "played" | "best";
}) {
  const best = tone === "best";
  return (
    <div
      className={`min-w-0 rounded-[10px] border px-2.5 py-2 ${
        best ? "border-emerald/35 bg-emerald/[0.07]" : "border-line bg-rail"
      }`}
    >
      <div
        className={`text-[9px] font-extrabold uppercase tracking-[0.12em] ${
          best ? "text-emerald-ink" : "text-muted-2"
        }`}
      >
        {label}
      </div>
      {move ? (
        <div className="mt-1 flex min-w-0 items-baseline justify-between gap-1.5">
          <span className="min-w-0 truncate font-mono text-[14px] font-bold tracking-wide text-ink">
            {move.coord && move.coord !== "-" ? `${move.coord} ` : ""}
            {move.word}
          </span>
          <span
            className={`shrink-0 text-[13px] font-extrabold tabular-nums ${
              best ? "text-emerald-ink" : "text-ink-3"
            }`}
          >
            {move.score}
          </span>
        </div>
      ) : (
        <div className="mt-1 truncate font-mono text-[12px] font-bold text-ink">
          {summary}
        </div>
      )}
    </div>
  );
}

function KoachMark() {
  return (
    <span
      aria-hidden="true"
      className="flex h-5 w-5 items-center justify-center rounded-[6px] bg-gold text-[11px] font-black text-ink"
      style={{ fontVariationSettings: '"wght" 900' }}
    >
      K
    </span>
  );
}
