"use client";

import Link from "next/link";
import { useState } from "react";
import { buildPostGameShareText, formatRatingDelta } from "@/lib/gameFormat";
import { downloadGcgFile } from "@/lib/gcg";
import type { ClientGameView } from "@/server/gameStore";

interface RatingSideDisplay {
  name: string;
  ratingBefore: number;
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

  let headline = "";
  if (game.winnerIndex === "draw") {
    headline = `Draw · ${p1.score}–${p2.score}`;
  } else if (typeof viewerSeat === "number") {
    const myPl = viewerSeat === 0 ? p1 : p2;
    const oppPl = viewerSeat === 0 ? p2 : p1;
    headline =
      game.winnerIndex === viewerSeat
        ? `You win! · ${myPl.score}–${oppPl.score}`
        : `${oppPl.name} wins · ${oppPl.score}–${myPl.score}`;
  } else {
    headline =
      game.winnerIndex === 0
        ? `${p1.name} wins · ${p1.score}–${p2.score}`
        : `${p2.name} wins · ${p2.score}–${p1.score}`;
  }

  const p1RatingInfo: RatingSideDisplay = {
    name: p1.name,
    ratingBefore: game.p1RatingBefore ?? p1.rating,
    ratingAfter: game.p1RatingAfter ?? p1.rating,
    ratingDelta: game.p1RatingDelta ?? 0,
    isBot: !!p1.botId,
  };
  const p2RatingInfo: RatingSideDisplay = {
    name: p2.name,
    ratingBefore: game.p2RatingBefore ?? p2.rating,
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

  return (
    <div className="mt-2.5 w-full max-w-[540px] rounded-[14px] border border-[#F5B800]/30 bg-[#262421] px-4 py-3 text-center tabular-nums lg:w-[min(100%,calc(100dvh-180px))]">
      <div className="text-sm font-extrabold text-[#F5B800]">
        {headline}
        {game.endReason ? (
          <span className="ml-1.5 font-semibold text-[#D8D3C8]">({game.endReason})</span>
        ) : null}
      </div>

      {showRatings && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-[#C8C3B8]">
          <span className="font-semibold text-[#9E998E]">New ratings:</span>
          {[p1RatingInfo, p2RatingInfo].map((side, idx) => (
            <span key={side.name + idx} className="inline-flex items-center gap-1">
              {idx > 0 && <span className="mr-1 text-white/25">·</span>}
              <span className="font-bold text-white">{side.name}:</span>
              <span className="font-extrabold text-white">{side.ratingAfter}</span>
              {!side.isBot && side.ratingDelta !== 0 && (
                <span
                  className={`font-bold ${
                    side.ratingDelta > 0 ? "text-[#4EE2A4]" : "text-[#FF8A98]"
                  }`}
                >
                  ({formatRatingDelta(side.ratingDelta)})
                </span>
              )}
            </span>
          ))}
        </div>
      )}

      {analyzing ? (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={onStepFirst}
            disabled={curPly <= 0}
            aria-label="First turn"
            className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold disabled:opacity-35"
          >
            &laquo;
          </button>
          <button
            type="button"
            onClick={onStepPrev}
            disabled={curPly <= 0}
            aria-label="Previous turn"
            className="koala-btn-slate cursor-pointer rounded-[10px] px-4 py-1.5 text-xs font-extrabold disabled:opacity-35"
          >
            &lsaquo;
          </button>
          <button
            type="button"
            onClick={onStepNext}
            disabled={curPly >= totalMoves}
            aria-label="Next turn"
            className="koala-btn-slate cursor-pointer rounded-[10px] px-4 py-1.5 text-xs font-extrabold disabled:opacity-35"
          >
            &rsaquo;
          </button>
          <button
            type="button"
            onClick={onStepLast}
            disabled={curPly >= totalMoves}
            aria-label="Final turn"
            className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold disabled:opacity-35"
          >
            &raquo;
          </button>
          <button
            type="button"
            onClick={onExitAnalyze}
            className="koala-btn-amber ml-1 cursor-pointer rounded-[10px] px-4 py-1.5 text-xs font-extrabold"
          >
            Done
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => downloadGcgFile(game)}
            className="koala-btn-slate cursor-pointer whitespace-nowrap rounded-[10px] px-3.5 py-1.5 text-xs font-bold"
          >
            Export .gcg
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="koala-btn-slate cursor-pointer whitespace-nowrap rounded-[10px] px-3.5 py-1.5 text-xs font-bold"
          >
            {sharedCopied ? "Copied!" : "Share"}
          </button>
          {canAnalyze && (
            <button
              type="button"
              onClick={onStartAnalyze}
              className="koala-btn-amber cursor-pointer whitespace-nowrap rounded-[10px] px-4 py-1.5 text-xs font-extrabold"
            >
              Analyze
            </button>
          )}
          {onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="koala-btn-emerald cursor-pointer whitespace-nowrap rounded-[10px] px-4 py-1.5 text-xs font-extrabold"
            >
              {rematchLabel ?? "Rematch"}
            </button>
          )}
          {extraAction}
          <Link
            href={exitHref}
            className="koala-btn-slate whitespace-nowrap rounded-[10px] px-4 py-1.5 text-xs font-bold"
          >
            Exit
          </Link>
        </div>
      )}
    </div>
  );
}
