"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { badgeDefinition, type BadgeDefinition } from "@/lib/achievements";
import { drawBoard } from "@/lib/boardImage";
import { buildBoardAtPly, downloadGcgFile } from "@/lib/gcg";
import { downloadBlob, encodeGif, quantizeFrame } from "@/lib/gif";
import { buildPostGameShareText, formatRatingDelta } from "@/lib/gameFormat";
import {
  BIGGIE_META,
  downloadVegasScorecard,
  type VegasScorecardModel,
  type VegasScorecardRow,
  type VegasTerms,
} from "@/lib/vegasScorecard";
import type { ClientGameView } from "@/server/gameStore";
import { BadgeMedal } from "./badges/BadgeMedal";

interface RatingSideDisplay {
  name: string;
  ratingAfter: number;
  ratingDelta: number;
  isBot?: boolean;
}

interface NewBadgeEntry {
  badgeId: string;
  earnedAt: number;
}

/** How many crossed badges the result card shows before "+N more". */
const BADGE_SHOWCASE_LIMIT = 2;

type VegasAward = { category: string; seriesPlayerIndex: number; resolutionType: string; sourceTurn?: number };
interface VegasGameData {
  gameStatus: string;
  finished: boolean;
  seriesDecided: boolean;
  terms: VegasTerms | null;
  players: [
    { handle: string; fullName?: string | null; userId?: string | null } | null,
    { handle: string; fullName?: string | null; userId?: string | null } | null,
  ];
  gamesWon: [number, number];
  totals: [number, number];
  currentGame: { gameNumber: number; awards: VegasAward[] };
  games: {
    gameId: string;
    gameNumber: number;
    status: string;
    scoreLabel: string;
    winnerSeriesIndex: number | null;
    awards: VegasAward[];
  }[];
  categoryBreakdown: { key: string; label: string; counts: [number, number] }[];
}

function fmtNairaAbs(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

export function PostGameCard({
  game,
  viewerSeat,
  analyzing,
  curPly,
  totalMoves,
  canAnalyze = true,
  exitHref,
  exitLabel = "Exit",
  onStartAnalyze,
  onStepFirst,
  onStepPrev,
  onStepNext,
  onStepLast,
  onExitAnalyze,
  onRematch,
  rematchLabel,
  extraAction,
  newBadges,
}: {
  game: ClientGameView;
  viewerSeat: 0 | 1 | "spectator";
  analyzing: boolean;
  curPly: number;
  totalMoves: number;
  canAnalyze?: boolean;
  exitHref: string;
  exitLabel?: string;
  onStartAnalyze: () => void;
  onStepFirst: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onStepLast: () => void;
  onExitAnalyze: () => void;
  onRematch?: () => void;
  rematchLabel?: string;
  extraAction?: React.ReactNode;
  /** Badges this game crossed, awarded with a real date by the server. */
  newBadges?: NewBadgeEntry[];
}) {
  const [sharedCopied, setSharedCopied] = useState(false);
  const [exportingGif, setExportingGif] = useState(false);
  const scoringGame = Boolean(game.vegasScoring && !game.boutMeta);
  const [vdata, setVdata] = useState<VegasGameData | null>(null);

  useEffect(() => {
    if (!scoringGame || game.status !== "done" || analyzing) return;
    let alive = true;
    void fetch(`/api/games/${encodeURIComponent(game.id)}/vegas`, { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json().catch(() => null)) as VegasGameData | null) : null))
      .then((data) => {
        if (alive && data) setVdata(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [scoringGame, game.id, game.status, analyzing]);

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

  const badgeEntries = (newBadges ?? [])
    .map((entry) => ({ entry, badge: badgeDefinition(entry.badgeId) }))
    .filter(
      (item): item is { entry: NewBadgeEntry; badge: BadgeDefinition } => Boolean(item.badge),
    )
    .sort((a, b) => b.badge.priority - a.badge.priority);
  const badgeShowcase = badgeEntries.slice(0, BADGE_SHOWCASE_LIMIT);
  const badgeOverflow = badgeEntries.length - badgeShowcase.length;
  const showBadges = typeof viewerSeat === "number" && badgeShowcase.length > 0;

  const scoringHandles: [string, string] = [
    vdata?.players[0]?.handle ?? p1.handle,
    vdata?.players[1]?.handle ?? p2.handle,
  ];
  const scoringDiff = vdata ? vdata.totals[0] - vdata.totals[1] : 0;
  const scoringWonLabels = (idx: number) =>
    vdata
      ? vdata.currentGame.awards
          .filter((a) => a.seriesPlayerIndex === idx)
          .map((a) => BIGGIE_META.find((m) => m.key === a.category)?.short ?? a.category)
      : [];
  const scoringOpenLabels = vdata
    ? BIGGIE_META.filter((m) => !vdata.currentGame.awards.some((a) => a.category === m.key)).map((m) => m.short)
    : [];
  let scoringMoneyLine: string | null = null;
  if (vdata?.terms) {
    const terms = vdata.terms;
    if (vdata.seriesDecided) {
      const winnerIdx = vdata.gamesWon[0] > vdata.gamesWon[1] ? 0 : 1;
      const winner = scoringHandles[winnerIdx];
      const loser = scoringHandles[winnerIdx === 0 ? 1 : 0];
      const netToWinner = terms.stakeKobo + (winnerIdx === 0 ? scoringDiff : -scoringDiff) * terms.biggieValueKobo;
      scoringMoneyLine =
        netToWinner === 0
          ? `@${winner} wins the series. Net: nothing moves.`
          : netToWinner > 0
            ? `@${winner} wins the series. Net ${fmtNairaAbs(netToWinner)} from @${loser} to @${winner}.`
            : `@${winner} wins the series. Net ${fmtNairaAbs(netToWinner)} from @${winner} to @${loser}.`;
    } else if (scoringDiff === 0) {
      scoringMoneyLine = "Biggies level — no Biggie money has moved yet.";
    } else {
      const leader = scoringHandles[scoringDiff > 0 ? 0 : 1];
      const trailer = scoringHandles[scoringDiff > 0 ? 1 : 0];
      scoringMoneyLine = `${fmtNairaAbs(scoringDiff * terms.biggieValueKobo)} on Biggies from @${trailer} to @${leader} so far.`;
    }
  }

  const handleExportScorecard = () => {
    if (!vdata) return;
    const seatUserId = viewerSeat === 0 ? game.playerOne.userId : viewerSeat === 1 ? game.playerTwo.userId : undefined;
    let subjectIdx = 0;
    if (seatUserId) {
      const i = vdata.players.findIndex((p) => p?.userId === seatUserId);
      if (i >= 0) subjectIdx = i;
    } else if (typeof viewerSeat === "number") {
      subjectIdx = viewerSeat;
    }
    const oppIdx = subjectIdx === 0 ? 1 : 0;
    const subjectHandle = scoringHandles[subjectIdx];
    const opponentHandle = scoringHandles[oppIdx];
    const subjectPlayer = vdata.players[subjectIdx];
    const playerName = subjectPlayer?.fullName?.trim().split(/\s+/)[0] || subjectHandle;
    const terms = vdata.terms;
    const formatLabel = terms ? (terms.bestOf === 1 ? "One game" : `Best of ${terms.bestOf}`) : "Single game";
    const winnerIdx = vdata.gamesWon[0] > vdata.gamesWon[1] ? 0 : 1;
    const winnerHandle = scoringHandles[winnerIdx];
    const loserHandle = scoringHandles[winnerIdx === 0 ? 1 : 0];
    let net: VegasScorecardModel["net"];
    if (terms && vdata.seriesDecided) {
      const netToWinner = terms.stakeKobo + (winnerIdx === 0 ? scoringDiff : -scoringDiff) * terms.biggieValueKobo;
      net = {
        kind: "final",
        amountKobo: Math.abs(netToWinner),
        receiver: netToWinner >= 0 ? winnerHandle : loserHandle,
        payer: netToWinner >= 0 ? loserHandle : winnerHandle,
        winner: winnerHandle,
        loser: loserHandle,
      };
    } else if (terms) {
      net = {
        kind: "live",
        amountKobo: Math.abs(scoringDiff) * terms.biggieValueKobo,
        leader: scoringHandles[scoringDiff > 0 ? 0 : 1],
        trailer: scoringHandles[scoringDiff > 0 ? 1 : 0],
      };
    } else {
      net = { kind: "none", message: "Scoring only — no stake was agreed for this game." };
    }
    const rows = vdata.games.map((g) => {
      const pair = g.scoreLabel.split("–").map((s) => parseInt(s.trim(), 10));
      const ownScore = Number.isFinite(pair[subjectIdx]) ? pair[subjectIdx] : null;
      const oppScore = Number.isFinite(pair[oppIdx]) ? pair[oppIdx] : null;
      const ownBiggies = g.awards.filter((a) => a.seriesPlayerIndex === subjectIdx).length;
      const oppBiggies = g.awards.filter((a) => a.seriesPlayerIndex === oppIdx).length;
      return {
        round: g.gameNumber,
        opponent: opponentHandle,
        result: (g.winnerSeriesIndex === null
          ? g.status === "done"
            ? "D"
            : g.status === "live"
              ? "live"
              : "pending"
          : g.winnerSeriesIndex === subjectIdx
            ? "W"
            : "L") as VegasScorecardRow["result"],
        scoreOwn: ownScore,
        scoreOpp: oppScore,
        biggiesOwn: g.status === "waiting" ? null : ownBiggies,
        biggiesOpp: g.status === "waiting" ? null : oppBiggies,
      };
    });
    const totalRounds = terms?.bestOf ?? vdata.games.length;
    for (let n = vdata.games.length + 1; n <= totalRounds; n++) {
      rows.push({
        round: n,
        opponent: opponentHandle,
        result: "pending",
        scoreOwn: null,
        scoreOpp: null,
        biggiesOwn: null,
        biggiesOpp: null,
      });
    }
    const challengeLabels: Record<string, string> = {
      void: "Void",
      single: "Single",
      double: "Double challenge",
      five: "5-point",
      ten: "10-point",
      triple: "Triple",
    };
    downloadVegasScorecard({
      playerName,
      subjectHandle,
      opponentHandle,
      stateLine: vdata.seriesDecided ? `@${winnerHandle} wins the series · ${formatLabel}` : `Final · ${formatLabel}`,
      description: null,
      gamesWonOwn: vdata.gamesWon[subjectIdx],
      gamesWonOpp: vdata.gamesWon[oppIdx],
      stakeKobo: terms?.stakeKobo ?? 0,
      biggieValueKobo: terms?.biggieValueKobo ?? 0,
      totalsOwn: vdata.totals[subjectIdx],
      totalsOpp: vdata.totals[oppIdx],
      rows,
      categoryRows: vdata.categoryBreakdown.map((c) => ({ label: c.label, own: c.counts[subjectIdx], opp: c.counts[oppIdx] })),
      termsRows: [
        ["Format", terms ? (terms.bestOf === 1 ? "One game" : `Best of ${terms.bestOf} · First to ${terms.gamesRequiredToWin}`) : "Single game"],
        ["Stake, each player", terms ? fmtNairaAbs(terms.stakeKobo) : "No stake agreed"],
        ["Each Biggie", terms ? fmtNairaAbs(terms.biggieValueKobo) : "Scoring only"],
        ["Clock", `${game.minutesPerSide} min`],
        ["Dictionary", game.dictionary],
        ["Challenge", challengeLabels[game.challengeRule] ?? game.challengeRule],
        ["Rated games", game.rated ? "Yes" : "No"],
      ],
      termsNote: terms
        ? "Both players accepted these terms when they joined the series."
        : "Vegas scoring was enabled for this game; no stake was agreed.",
      termsVersion: null,
      boutUrlPath: `/game/${game.id}`,
      net,
    });
  };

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

  const handleExportGif = async () => {
    if (exportingGif) return;
    setExportingGif(true);
    try {
      const size = 360;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const total = game.moves.length;
      const step = Math.max(1, Math.ceil(total / 80));
      const frames: { indices: Uint8Array }[] = [];
      const pushFrame = (ply: number) => {
        const view = buildBoardAtPly(game.moves, ply);
        drawBoard(ctx, view.board, size, view.lastWordKeys);
        const img = ctx.getImageData(0, 0, size, size);
        frames.push({ indices: quantizeFrame(img.data, size * size) });
      };

      // Start with the empty board, then replay turn by turn.
      pushFrame(0);
      for (let ply = 1; ply <= total; ply += step) {
        pushFrame(ply);
      }
      if (total % step !== 0) pushFrame(total);
      // Hold the final position a bit longer.
      for (let i = 0; i < 3; i++) pushFrame(total);

      const bytes = encodeGif(frames, size, size, 45);
      downloadBlob(
        new Blob([new Uint8Array(bytes)], { type: "image/gif" }),
        `koala-${p1.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-vs-${p2.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.gif`,
      );
    } finally {
      setExportingGif(false);
    }
  };

  if (analyzing) {
    return (
      <div className="sticky bottom-2 z-20 mt-2.5 flex w-full max-w-[540px] items-center justify-between gap-2 rounded-[12px] border border-line bg-surface px-3 py-2 shadow-float tabular-nums lg:w-[min(100%,510px)] [@media(min-height:830px)_and_(min-width:1440px)]:w-[min(100%,620px)]">
        <div className="flex flex-1 items-center justify-center gap-1.5 sm:justify-start">
          <button
            type="button"
            onClick={onStepFirst}
            disabled={curPly <= 0}
            aria-label="First turn"
            className="flex h-9 min-w-[38px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail px-2.5 text-xs font-extrabold text-ink-2 transition hover:bg-surface-3 hover:text-ink disabled:opacity-30"
          >
            &laquo;
          </button>
          <button
            type="button"
            onClick={onStepPrev}
            disabled={curPly <= 0}
            aria-label="Previous turn"
            className="flex h-9 min-w-[42px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail px-3 text-xs font-extrabold text-ink-2 transition hover:bg-surface-3 hover:text-ink disabled:opacity-30"
          >
            &lsaquo;
          </button>
          <button
            type="button"
            onClick={onStepNext}
            disabled={curPly >= totalMoves}
            aria-label="Next turn"
            className="flex h-9 min-w-[42px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail px-3 text-xs font-extrabold text-ink-2 transition hover:bg-surface-3 hover:text-ink disabled:opacity-30"
          >
            &rsaquo;
          </button>
          <button
            type="button"
            onClick={onStepLast}
            disabled={curPly >= totalMoves}
            aria-label="Final turn"
            className="flex h-9 min-w-[38px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail px-2.5 text-xs font-extrabold text-ink-2 transition hover:bg-surface-3 hover:text-ink disabled:opacity-30"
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
    <div className="mt-3 w-full max-w-[540px] rounded-[16px] border border-line bg-surface p-4 tabular-nums sm:px-5 sm:py-5 lg:w-[min(100%,480px)] [@media(min-height:830px)_and_(min-width:1440px)]:w-[min(100%,560px)]">
      {/* Calm Result Header */}
      <div className="text-center">
        <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5">
          <span
            className="text-[18px] font-bold tracking-tight text-ink"
            style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
          >
            {outcomeTitle}
          </span>
          <span className="text-[15px] font-extrabold text-gold-ink">{scoreSummary}</span>
        </div>

        {game.endReason && (
          <p className="mt-0.5 text-xs leading-snug text-muted">{game.endReason}</p>
        )}

        {showRatings && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11.5px] text-muted">
            <span>New ratings:</span>
            {[p1RatingInfo, p2RatingInfo].map((side, idx) => (
              <span key={side.name + idx} className="inline-flex items-center gap-1">
                {idx > 0 && <span className="mr-1 text-ink/20">·</span>}
                <span className="break-words text-ink-2">{side.name}</span>
                <span className="font-bold text-ink">{side.ratingAfter}</span>
                {!side.isBot && side.ratingDelta !== 0 && (
                  <span
                    className={`font-semibold ${
                      side.ratingDelta > 0 ? "text-emerald-ink" : "text-crimson-ink"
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

      {typeof viewerSeat === "number" && (
        <div aria-live="polite">
          {showBadges && (
            <div className="mt-3 border-t border-line pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap text-[11px] font-semibold text-muted">
                  New in your case
                </span>
                <Link
                  href="/profile"
                  className="whitespace-nowrap text-[11.5px] font-semibold text-ink-3 transition hover:text-ink"
                >
                  Open your case &rarr;
                </Link>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {badgeShowcase.map(({ entry, badge }, index) => (
                  <span
                    key={entry.badgeId}
                    className="animate-badge-stamp inline-flex items-center gap-1.5 rounded-full border border-line bg-rail py-0.5 pl-0.5 pr-2.5"
                    style={{ animationDelay: `${index * 70}ms` }}
                  >
                    <BadgeMedal badgeId={badge.id} size={24} />
                    <span className="text-[11px] font-bold leading-none text-ink">
                      {badge.name}
                    </span>
                  </span>
                ))}
                {badgeOverflow > 0 && (
                  <span className="text-[11px] font-semibold text-muted">
                    +{badgeOverflow} more
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {scoringGame && vdata ? (
        <div className="mt-3 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold tracking-[0.12em] text-muted">VEGAS SCORING</span>
            <button
              type="button"
              onClick={handleExportScorecard}
              className="cursor-pointer text-[11.5px] font-bold text-gold-ink underline-offset-4 hover:underline"
            >
              Export scorecard
            </button>
          </div>
          <div className="mt-1.5 space-y-1 text-[12.5px] leading-snug">
            {scoringWonLabels(0).length > 0 ? (
              <p className="[overflow-wrap:anywhere]">
                <span className="font-bold text-ink">@{scoringHandles[0]}:</span>{" "}
                <span className="text-ink-2">{scoringWonLabels(0).join(", ")}</span>
              </p>
            ) : null}
            {scoringWonLabels(1).length > 0 ? (
              <p className="[overflow-wrap:anywhere]">
                <span className="font-bold text-ink">@{scoringHandles[1]}:</span>{" "}
                <span className="text-ink-2">{scoringWonLabels(1).join(", ")}</span>
              </p>
            ) : null}
            {scoringOpenLabels.length > 0 ? (
              <p className="text-faint [overflow-wrap:anywhere]">Not won: {scoringOpenLabels.join(", ")}</p>
            ) : null}
            {vdata.games.length > 1 ? (
              <p className="text-muted tabular-nums">
                All games: Biggies {vdata.totals[0]}–{vdata.totals[1]} · Series {vdata.gamesWon[0]}–{vdata.gamesWon[1]}
              </p>
            ) : null}
            {scoringMoneyLine ? <p className="font-semibold text-ink">{scoringMoneyLine}</p> : null}
          </div>
        </div>
      ) : null}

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

      {/* Calm Secondary Utility Row: 2x2 on mobile, compact inline on sm+ */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-line pt-2.5 sm:flex sm:items-center sm:justify-center sm:gap-2">
        <button
          type="button"
          onClick={() => downloadGcgFile(game)}
          className="flex min-h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border border-line bg-rail px-3 text-[11.5px] font-semibold text-ink-3 transition hover:bg-surface-2 hover:text-ink"
        >
          Export .gcg
        </button>
        <button
          type="button"
          onClick={() => void handleExportGif()}
          disabled={exportingGif}
          className="flex min-h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border border-line bg-rail px-3 text-[11.5px] font-semibold text-ink-3 transition hover:bg-surface-2 hover:text-ink disabled:cursor-default disabled:opacity-60"
        >
          {exportingGif ? "Building GIF…" : "Export GIF"}
        </button>
        <button
          type="button"
          onClick={() => void handleShare()}
          className="flex min-h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border border-line bg-rail px-3 text-[11.5px] font-semibold text-ink-3 transition hover:bg-surface-2 hover:text-ink"
        >
          {sharedCopied ? "Copied!" : "Share"}
        </button>
        <Link
          href={exitHref}
          className="flex min-h-[34px] items-center justify-center whitespace-nowrap rounded-[8px] border border-line bg-rail px-3 text-[11.5px] font-semibold text-ink-3 transition hover:bg-surface-2 hover:text-ink"
        >
          {exitLabel}
        </Link>
      </div>
    </div>
  );
}
