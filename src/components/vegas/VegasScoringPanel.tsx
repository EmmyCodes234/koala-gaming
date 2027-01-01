"use client";

import { useEffect, useState } from "react";
import { BIGGIE_META, computeVegasSettlement } from "@/lib/vegasScorecard";

type ScoringAward = { category: string; seriesPlayerIndex: number; resolutionType: string; sourceTurn?: number };
type ScoringData = {
  gameStatus: string;
  finished: boolean;
  seriesDecided: boolean;
  terms: { stakeKobo: number; biggieValueKobo: number; bestOf: number; gamesRequiredToWin: number } | null;
  players: [{ handle: string; fullName?: string | null } | null, { handle: string; fullName?: string | null } | null];
  gamesWon: [number, number];
  totals: [number, number];
  currentGame: { gameNumber: number; awards: ScoringAward[] };
  games: unknown[];
};

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

const SHORT_LABEL = new Map(BIGGIE_META.map((m) => [m.key, m.short]));

/**
 * Compact live scorecard for a plain Vegas-scoring game (no bout agreement):
 * series score, this game's Biggies, all-games totals, and the money line
 * when series terms were agreed at creation. Data is computed on read by
 * GET /api/games/[id]/vegas.
 */
export function VegasScoringPanel({ gameId }: { gameId: string }) {
  const [data, setData] = useState<ScoringData | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/vegas`, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok || !alive) return;
        const json = (await res.json().catch(() => null)) as ScoringData | null;
        if (alive && json) {
          setData(json);
          if (json.finished && timer) window.clearInterval(timer);
        }
      } catch {
        // next tick retries
      }
    };
    void tick();
    timer = window.setInterval(tick, 8000);
    return () => {
      alive = false;
      if (timer) window.clearInterval(timer);
    };
  }, [gameId]);

  if (!data) return null;
  const handle0 = data.players[0]?.handle ?? "Player 1";
  const handle1 = data.players[1]?.handle ?? "Player 2";
  const awards = data.currentGame.awards;
  const gameCounts: [number, number] = [0, 0];
  for (const a of awards) {
    if (a.seriesPlayerIndex === 0 || a.seriesPlayerIndex === 1) gameCounts[a.seriesPlayerIndex] += 1;
  }
  const wonLabels = (idx: number) =>
    awards.filter((a) => a.seriesPlayerIndex === idx).map((a) => SHORT_LABEL.get(a.category) ?? a.category);
  const wonForfeit = (idx: number) =>
    awards.some((a) => a.seriesPlayerIndex === idx && a.resolutionType === "FORFEIT_RESOLUTION");
  const wonKeys = new Set(awards.map((a) => a.category));
  const openLabels = BIGGIE_META.filter((m) => !wonKeys.has(m.key)).map((m) => m.short);
  const diff = data.totals[0] - data.totals[1];
  const terms = data.terms;

  let moneyLine: string | null = null;
  if (terms) {
    if (data.seriesDecided) {
      const winnerIdx = data.gamesWon[0] > data.gamesWon[1] ? 0 : 1;
      const winner = winnerIdx === 0 ? handle0 : handle1;
      const loser = winnerIdx === 0 ? handle1 : handle0;
      const netToWinner = computeVegasSettlement({
        stakePerGameKobo: terms.stakeKobo,
        biggieValueKobo: terms.biggieValueKobo,
        gamesWon: data.gamesWon,
        biggieTotals: data.totals,
      }).netToWinnerKobo;
      moneyLine =
        netToWinner === 0
          ? `@${winner} wins the series. Net: nothing moves.`
          : netToWinner > 0
            ? `@${winner} wins the series. Net ${fmtNaira(netToWinner)} from @${loser} to @${winner}.`
            : `@${winner} wins the series. Net ${fmtNaira(netToWinner)} from @${winner} to @${loser}.`;
    } else if (diff === 0) {
      moneyLine = "Biggies level, no Biggie money has moved yet.";
    } else {
      const leader = diff > 0 ? handle0 : handle1;
      const trailer = diff > 0 ? handle1 : handle0;
      moneyLine = `${fmtNaira(Math.abs(diff) * terms.biggieValueKobo)} on Biggies from @${trailer} to @${leader} so far.`;
    }
  }

  return (
    <section className="rounded-[16px] border border-line bg-surface p-4" aria-label="Vegas scoring">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-extrabold text-ink">Vegas scoring</h3>
        <span className="text-[11px] font-semibold text-muted">
          {data.finished ? "Finished" : data.gameStatus === "live" ? "Live now" : "Setting up"}
        </span>
      </div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed font-semibold text-ink tabular-nums [overflow-wrap:anywhere]">
        @{handle0} {data.gamesWon[0]}-{data.gamesWon[1]} @{handle1}
        <span className="ml-1.5 font-medium text-muted">
          {terms ? `· Best of ${terms.bestOf}` : data.games.length > 1 ? "· Series" : "· Single game"}
        </span>
      </p>

      <div className="mt-2 space-y-1 text-[12.5px] leading-snug">
        <p className="flex items-baseline justify-between gap-2">
          <span className="font-bold text-muted">Biggies in this game</span>
          <span className="shrink-0 font-bold tabular-nums text-ink">
            {gameCounts[0]}-{gameCounts[1]}
          </span>
        </p>
        {wonLabels(0).length > 0 ? (
          <p className="[overflow-wrap:anywhere]">
            <span className="font-bold text-ink">@{handle0}:</span>{" "}
            <span className="text-ink-2">
              {wonLabels(0).join(", ")}
              {wonForfeit(0) ? " · forfeit" : ""}
            </span>
          </p>
        ) : null}
        {wonLabels(1).length > 0 ? (
          <p className="[overflow-wrap:anywhere]">
            <span className="font-bold text-ink">@{handle1}:</span>{" "}
            <span className="text-ink-2">
              {wonLabels(1).join(", ")}
              {wonForfeit(1) ? " · forfeit" : ""}
            </span>
          </p>
        ) : null}
        {openLabels.length > 0 ? (
          <p className="text-faint [overflow-wrap:anywhere]">
            {data.finished ? "Not won: " : "Still open: "}
            {openLabels.join(", ")}
          </p>
        ) : null}
      </div>

      <dl className="mt-2.5 space-y-1.5 text-[12.5px]">
        {data.games.length > 1 ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Biggies, all games</dt>
            <dd className="shrink-0 font-bold tabular-nums text-ink">
              {data.totals[0]}-{data.totals[1]}
            </dd>
          </div>
        ) : null}
        {terms ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Stake per game · Biggie</dt>
            <dd className="shrink-0 font-bold tabular-nums text-ink">
              {fmtNaira(terms.stakeKobo)} · {fmtNaira(terms.biggieValueKobo)}
            </dd>
          </div>
        ) : null}
      </dl>
      {moneyLine ? <p className="mt-2 text-[12.5px] leading-snug font-semibold text-ink-2">{moneyLine}</p> : null}
    </section>
  );
}
