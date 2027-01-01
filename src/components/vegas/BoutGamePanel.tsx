"use client";

import { useEffect, useState } from "react";
import { computeVegasSettlement } from "@/lib/vegasScorecard";

type PanelAward = { category: string; boutPlayerIndex: number; resolutionType: string; sourceTurn?: number };
type PanelCentre = {
  bout: {
    status: string;
    formatBestOf: number;
    gamesRequiredToWin: number;
    matchStakeKobo: number;
    biggieValueKobo: number;
    playerOneWins: number;
    playerTwoWins: number;
  };
  players: [{ handle: string } | null, { handle: string } | null];
  games: { id: string; gameNumber: number; status: string; awards: PanelAward[] }[];
  biggieTotals: [number, number];
  liveAwards?: { boutGameId: string; awards: PanelAward[] } | null;
};

const CATEGORIES: { key: string; label: string; face: string; points?: number; bingo?: boolean }[] = [
  { key: "J", label: "J", face: "J", points: 10 },
  { key: "K", label: "K", face: "K", points: 5 },
  { key: "Q", label: "Q", face: "Q", points: 10 },
  { key: "X", label: "X", face: "X", points: 8 },
  { key: "Z", label: "Z", face: "Z", points: 10 },
  { key: "FIRST_BLANK", label: "Blank 1", face: "?" },
  { key: "SECOND_BLANK", label: "Blank 2", face: "?" },
  { key: "FIRST_BINGO", label: "Bingo 1", face: "★", bingo: true },
  { key: "SECOND_BINGO", label: "Bingo 2", face: "★", bingo: true },
];

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

/**
 * Compact live scorecard shown inside the game room for a Vegas bout game:
 * bout score, this game's Biggies, all-games Biggie totals, and the money
 * balance, so both players never have to leave the board to check the score.
 */
export function BoutGamePanel({ boutId, gameNumber }: { boutId: string; gameNumber: number }) {
  const [centre, setCentre] = useState<PanelCentre | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const res = await fetch(`/api/vegas/bout/${boutId}/centre`, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok || !alive) return;
        const data = (await res.json().catch(() => null)) as { centre?: PanelCentre } | null;
        if (alive && data?.centre) {
          setCentre(data.centre);
          if (data.centre.bout.status === "completed" || data.centre.bout.status === "cancelled") {
            if (timer) window.clearInterval(timer);
          }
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
  }, [boutId]);

  if (!centre) return null;
  const bout = centre.bout;
  const handle0 = centre.players[0]?.handle ?? "Player 1";
  const handle1 = centre.players[1]?.handle ?? "Player 2";
  const row =
    centre.games.find((g) => g.gameNumber === gameNumber) ??
    [...centre.games].reverse().find((g) => g.status === "live" || g.status === "pending") ??
    centre.games[centre.games.length - 1];
  const awards = new Map<string, PanelAward>();
  for (const a of row?.awards ?? []) awards.set(a.category, a);
  if (row && centre.liveAwards && centre.liveAwards.boutGameId === row.id) {
    for (const a of centre.liveAwards.awards) {
      if (!awards.has(a.category)) awards.set(a.category, a);
    }
  }
  const totals: [number, number] = [centre.biggieTotals[0] ?? 0, centre.biggieTotals[1] ?? 0];
  if (centre.liveAwards && row && centre.liveAwards.boutGameId === row.id) {
    for (const a of centre.liveAwards.awards) {
      if (a.boutPlayerIndex === 0 || a.boutPlayerIndex === 1) totals[a.boutPlayerIndex] += 1;
    }
  }
  const diff = totals[0] - totals[1];
  let moneyLine: string | null = null;
  if (bout.status === "completed") {
    const winnerIs0 = bout.playerOneWins > bout.playerTwoWins;
    const winner = winnerIs0 ? handle0 : handle1;
    const loser = winnerIs0 ? handle1 : handle0;
    const settlement = computeVegasSettlement({
      stakePerGameKobo: bout.matchStakeKobo,
      biggieValueKobo: bout.biggieValueKobo,
      gamesWon: [bout.playerOneWins, bout.playerTwoWins],
      biggieTotals: totals,
    });
    const netToWinner = settlement.netToWinnerKobo;
    moneyLine =
      netToWinner === 0
        ? `@${winner} wins the bout. Net: nothing moves.`
        : netToWinner > 0
          ? `@${winner} wins the bout. Net ${fmtNaira(netToWinner)} from @${loser} to @${winner}.`
          : `@${winner} wins the bout. Net ${fmtNaira(netToWinner)} from @${winner} to @${loser}.`;
  } else if (bout.status === "in_progress") {
    if (diff === 0) {
      moneyLine = "Biggies are level, so no Biggie money has moved yet.";
    } else {
      const leader = diff > 0 ? handle0 : handle1;
      const trailer = diff > 0 ? handle1 : handle0;
      moneyLine = `${fmtNaira(Math.abs(diff) * bout.biggieValueKobo)} on Biggies from @${trailer} to @${leader} so far.`;
    }
  }

  const gameCounts: [number, number] = [0, 0];
  for (const a of awards.values()) {
    if (a.boutPlayerIndex === 0 || a.boutPlayerIndex === 1) gameCounts[a.boutPlayerIndex] += 1;
  }
  const wonLabels = (idx: number) =>
    CATEGORIES.filter((c) => awards.get(c.key)?.boutPlayerIndex === idx).map((c) => c.label);
  const wonForfeit = (idx: number) =>
    CATEGORIES.some((c) => {
      const a = awards.get(c.key);
      return a?.boutPlayerIndex === idx && a.resolutionType === "FORFEIT_RESOLUTION";
    });
  const openLabels = CATEGORIES.filter((c) => !awards.has(c.key)).map((c) => c.label);
  const gameSettled =
    bout.status === "completed" || row?.status === "resolved" || row?.status === "drawn" || row?.status === "void";

  return (
    <section className="rounded-[16px] border border-line bg-surface px-3.5 py-3" aria-label="Vegas bout scorecard">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h3 className="text-[13px] font-extrabold text-ink">Vegas bout</h3>
        <p className="text-[13px] font-semibold text-ink tabular-nums [overflow-wrap:anywhere]">
          @{handle0} {bout.playerOneWins}-{bout.playerTwoWins} @{handle1}
          <span className="ml-1.5 font-medium text-muted">
            {bout.formatBestOf === 1 ? "· One game" : `· Best of ${bout.formatBestOf}`}
          </span>
        </p>
      </div>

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
            {gameSettled ? "Not won: " : "Still open: "}
            {openLabels.join(", ")}
          </p>
        ) : null}
      </div>

      <dl className="mt-2.5 space-y-1.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Biggies, all games</dt>
          <dd className="shrink-0 font-bold tabular-nums text-ink">
            {totals[0]}-{totals[1]}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Stake per game · Biggie</dt>
          <dd className="shrink-0 font-bold tabular-nums text-ink">
            {fmtNaira(bout.matchStakeKobo)} · {fmtNaira(bout.biggieValueKobo)}
          </dd>
        </div>
      </dl>
      {moneyLine ? <p className="mt-2 text-[12.5px] leading-snug font-semibold text-ink-2">{moneyLine}</p> : null}
    </section>
  );
}
