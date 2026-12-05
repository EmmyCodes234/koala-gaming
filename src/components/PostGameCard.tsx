"use client";

import Link from "next/link";
import { useState } from "react";
import { buildPostGameShareText, formatRatingDelta } from "@/lib/gameFormat";
import { downloadGcgFile } from "@/lib/gcg";
import type { ClientGameView } from "@/server/gameStore";

interface RatingSideDisplay {
  name: string;
  ratingAfter: number;
  ratingDelta: number;
  isBot?: boolean;
}

export function PostGameCard({
  game,
  viewerSeat,
  analyzing,
  curPly,
  totalMoves,
  canAnalyze = true,
  exitHref,
  onStartAnalyze,
  onStepFirst,
  onStepPrev,
  onStepNext,
  onStepLast,
  onExitAnalyze,
  onRematch,
  rematchLabel,
  extraAction,
}: {
  game: ClientGameView;
  viewerSeat: 0 | 1 | "spectator";
  analyzing: boolean;
  curPly: number;
  totalMoves: number;
  canAnalyze?: boolean;
  exitHref: string;
  onStartAnalyze: () => void;
  onStepFirst: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onStepLast: () => void;
  onExitAnalyze: () => void;
  onRematch?: () => void;
  rematchLabel?: string;
  extraAction?: React.ReactNode;
}) {
  const [sharedCopied, setSharedCopied] = useState(false);

  const p1 = game.playerOne;
  const p2 = game.playerTwo;

  let outcomeTitle = "";
  let scoreSummary = "";
  if (game.winnerIndex === "draw") {
    outcomeTitle = "Match drawn";
    scoreSummary = `${p1.score} – ${p2.score}`;
  } else if (typeof viewerSeat === "number") {
    const myPl = viewerSeat === 0 ? p1 : p2;
    const oppPl = viewerSeat === 0 ? p2 : p1;
    outcomeTitle = game.winnerIndex === viewerSeat ? "You won" : `${oppPl.name} won`;
    scoreSummary =
      game.winnerIndex === viewerSeat
        ? `${myPl.score} – ${oppPl.score}`
        : `${oppPl.score} – ${myPl.score}`;
  } else {
    outcomeTitle = game.winnerIndex === 0 ? `${p1.name} won` : `${p2.name} won`;
    scoreSummary =
      game.winnerIndex === 0 ? `${p1.score} – ${p2.score}` : `${p2.score} – ${p1.score}`;
  }

  const p1RatingInfo: RatingSideDisplay = {
    name: p1.name,
    ratingAfter: game.p1RatingAfter ?? p1.rating,
    ratingDelta: game.p1RatingDelta ?? 0,
    isBot: !!p1.botId,
  };
  const p2RatingInfo: RatingSideDisplay = {
    name: p2.name,
    ratingAfter: game.p2RatingAfter ?? p2.rating,
    ratingDelta: game.p2RatingDelta ?? 0,
    isBot: !!p2.botId,
  };
  const showRatings =
    game.rated &&
    game.mode !== "arena" &&
    (typeof game.p1RatingAfter === "number" || typeof game.p2RatingAfter === "number");

  const handleShare = async () => {
    const bestPlay = game.moves
      .filter((m) => m.kind === "play" && !(m.challenged && m.challengeResult === "upheld"))
      .sort((a, b) => b.points - a.points)[0];
    const origin = typeof window !== "undefined" ? window.location.origin : "https://koalas.lol";
    const text = buildPostGameShareText({
      gameId: game.id,
      p1Name: p1.name,
      p2Name: p2.name,
      p1Score: p1.score,
      p2Score: p2.score,
      winnerIndex: game.winnerIndex,
      dictionary: game.dictionary,
      minutesPerSide: game.minutesPerSide,
      overtimeMaxSec: game.overtimeMaxSec,
      bestWord: bestPlay ? { word: bestPlay.word, points: bestPlay.points } : null,
      origin,
    });
    try {
      await navigator.clipboard.writeText(text);
      setSharedCopied(true);
      setTimeout(() => setSharedCopied(false), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  if (analyzing) {
    return (
      <div className="mt-2.5 flex w-full max-w-[540px] items-center justify-between gap-2 rounded-[12px] border border-white/[0.08] bg-[#262421] px-3 py-2 tabular-nums lg:w-[min(100%,calc(100dvh-180px))]">
        <div className="flex flex-1 items-center justify-center gap-1.5 sm:justify-start">
          <button
            type="button"
            onClick={onStepFirst}
            disabled={curPly <= 0}
            aria-label="First turn"
            className="flex h-9 min-w-[38px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2.5 text-xs font-extrabold text-[#D8D3C8] transition hover:bg-[#33312D] hover:text-white disabled:opacity-30"
          >
            &laquo;
          </button>
          <button
            type="button"
            onClick={onStepPrev}
            disabled={curPly <= 0}
            aria-label="Previous turn"
            className="flex h-9 min-w-[42px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] px-3 text-xs font-extrabold text-[#D8D3C8] transition hover:bg-[#33312D] hover:text-white disabled:opacity-30"
          >
            &lsaquo;
          </button>
          <button
            type="button"
            onClick={onStepNext}
            disabled={curPly >= totalMoves}
            aria-label="Next turn"
            className="flex h-9 min-w-[42px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] px-3 text-xs font-extrabold text-[#D8D3C8] transition hover:bg-[#33312D] hover:text-white disabled:opacity-30"
          >
            &rsaquo;
          </button>
          <button
            type="button"
            onClick={onStepLast}
            disabled={curPly >= totalMoves}
            aria-label="Final turn"
            className="flex h-9 min-w-[38px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2.5 text-xs font-extrabold text-[#D8D3C8] transition hover:bg-[#33312D] hover:text-white disabled:opacity-30"
          >
            &raquo;
          </button>
        </div>
        <button
          type="button"
          onClick={onExitAnalyze}
          className="koala-btn-amber h-9 shrink-0 cursor-pointer rounded-[9px] px-4 text-xs font-extrabold"
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="mt-2.5 w-full max-w-[540px] rounded-[14px] border border-white/[0.08] bg-[#262421] p-3.5 tabular-nums sm:px-5 sm:py-4 lg:w-[min(100%,calc(100dvh-180px))]">
      {/* Calm Result Header */}
      <div className="text-center">
        <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5">
          <span
            className="text-[15px] font-bold tracking-tight text-white"
            style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
          >
            {outcomeTitle}
          </span>
          <span className="text-sm font-extrabold text-[#F5B800]">{scoreSummary}</span>
        </div>

        {game.endReason && (
          <p className="mt-0.5 text-xs leading-snug text-[#9E998E]">{game.endReason}</p>
        )}

        {showRatings && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#9E998E]">
            <span>New ratings:</span>
            {[p1RatingInfo, p2RatingInfo].map((side, idx) => (
              <span key={side.name + idx} className="inline-flex items-center gap-1 whitespace-nowrap">
                {idx > 0 && <span className="mr-1 text-white/20">·</span>}
                <span className="max-w-[110px] truncate text-[#D8D3C8] sm:max-w-[160px]">{side.name}</span>
                <span className="font-bold text-white">{side.ratingAfter}</span>
                {!side.isBot && side.ratingDelta !== 0 && (
                  <span
                    className={`font-semibold ${
                      side.ratingDelta > 0 ? "text-[#6AD1A3]" : "text-[#E28A95]"
                    }`}
                  >
                    ({formatRatingDelta(side.ratingDelta)})
                  </span>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Primary Actions: Balanced 2-col on mobile, sleek inline on sm+ */}
      {(canAnalyze || onRematch || extraAction) && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-center">
          {canAnalyze && (
            <button
              type="button"
              onClick={onStartAnalyze}
              className={`koala-btn-amber flex min-h-[38px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[10px] px-5 text-xs font-extrabold ${
                !onRematch && !extraAction ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              Analyze
            </button>
          )}
          {onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className={`koala-btn-slate flex min-h-[38px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[10px] px-5 text-xs font-bold ${
                !canAnalyze ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              {rematchLabel ?? "Rematch"}
            </button>
          )}
          {extraAction && (
            <div
              className={
                (canAnalyze && onRematch) || (!canAnalyze && !onRematch)
                  ? "col-span-2 sm:col-span-1 [&>*]:w-full"
                  : "[&>*]:w-full"
              }
            >
              {extraAction}
            </div>
          )}
        </div>
      )}

      {/* Calm Secondary Utility Row: 3 equal understated buttons on mobile, compact links on sm+ */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-white/[0.06] pt-2.5 sm:flex sm:items-center sm:justify-center sm:gap-2">
        <button
          type="button"
          onClick={() => downloadGcgFile(game)}
          className="flex min-h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border border-white/[0.06] bg-[#21201D] px-3 text-[11.5px] font-semibold text-[#C8C3B8] transition hover:bg-[#2E2C28] hover:text-white"
        >
          Export .gcg
        </button>
        <button
          type="button"
          onClick={() => void handleShare()}
          className="flex min-h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border border-white/[0.06] bg-[#21201D] px-3 text-[11.5px] font-semibold text-[#C8C3B8] transition hover:bg-[#2E2C28] hover:text-white"
        >
          {sharedCopied ? "Copied!" : "Share"}
        </button>
        <Link
          href={exitHref}
          className="flex min-h-[34px] items-center justify-center whitespace-nowrap rounded-[8px] border border-white/[0.06] bg-[#21201D] px-3 text-[11.5px] font-semibold text-[#C8C3B8] transition hover:bg-[#2E2C28] hover:text-white"
        >
          Exit
        </Link>
      </div>
    </div>
  );
}
