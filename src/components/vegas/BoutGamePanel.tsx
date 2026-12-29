"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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
 * balance — so both players never have to leave the board to check the score.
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
    const biggieToWinner = (winnerIs0 ? diff : -diff) * bout.biggieValueKobo;
    const netToWinner = bout.matchStakeKobo + biggieToWinner;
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

  return (
    <section className="rounded-[16px] border border-line bg-surface p-4" aria-label="Vegas bout scorecard">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-extrabold text-ink">Vegas bout</h3>
        <Link href={`/vegas/bout/${boutId}`} className="shrink-0 text-[12.5px] font-extrabold text-gold-ink underline-offset-4 hover:underline">
          Back to bout →
        </Link>
      </div>
      <p className="mt-2 text-[13.5px] leading-relaxed font-semibold text-ink tabular-nums [overflow-wrap:anywhere]">
        @{handle0} {bout.playerOneWins}–{bout.playerTwoWins} @{handle1}
        <span className="ml-1.5 font-medium text-muted">
          {bout.formatBestOf === 1 ? "· One game" : `· Best of ${bout.formatBestOf}`}
        </span>
      </p>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-bold text-muted">Biggies in this game</span>
        <span className="text-[11px] font-semibold text-faint tabular-nums">
          {[...awards.values()].filter((a) => a.boutPlayerIndex === 0).length}–{[...awards.values()].filter((a) => a.boutPlayerIndex === 1).length} here
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        {CATEGORIES.map(({ key, label, face, points, bingo }) => {
          const award = awards.get(key);
          const holder =
            award && (award.boutPlayerIndex === 0 || award.boutPlayerIndex === 1)
              ? award.boutPlayerIndex === 0
                ? handle0
                : handle1
              : null;
          return (
            <div
              key={key}
              className="flex min-h-[76px] flex-col items-center rounded-[10px] border border-line bg-surface-2 px-1.5 py-2 text-center"
            >
              <span className={`${bingo ? "koala-tile-gold" : "koala-tile-ivory"} relative grid h-7 w-7 place-items-center rounded-[7px] text-[13px] leading-none font-black`}>
                {face}
                {points ? <span className="absolute right-0.5 bottom-0 text-[7px] font-bold text-[#7a6d53]">{points}</span> : null}
              </span>
              <span className="mt-1 text-[9.5px] leading-none font-bold text-muted">{label}</span>
              <span className={`mt-1 text-[10.5px] leading-tight font-bold [overflow-wrap:anywhere] ${holder ? "text-ink" : "text-faint"}`}>
                {holder ? `@${holder}` : "—"}
              </span>
            </div>
          );
        })}
      </div>

      <dl className="mt-3 space-y-1.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Biggies, all games</dt>
          <dd className="shrink-0 font-bold tabular-nums text-ink">
            {totals[0]}–{totals[1]}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Stake each · per Biggie</dt>
          <dd className="shrink-0 font-bold tabular-nums text-ink">
            {fmtNaira(bout.matchStakeKobo)} · {fmtNaira(bout.biggieValueKobo)}
          </dd>
        </div>
      </dl>
      {moneyLine ? <p className="mt-2 text-[12.5px] leading-snug font-semibold text-ink-2">{moneyLine}</p> : null}
    </section>
  );
}
