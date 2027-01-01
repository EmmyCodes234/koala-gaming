import { notFound } from "next/navigation";
import type { Id } from "@/../convex/_generated/dataModel";
import { getBoutCentre } from "@/server/vegasStore";
import {
  BIGGIE_META,
  buildVegasScorecardHtml,
  computeVegasSettlement,
  type VegasScorecardModel,
  type VegasScorecardRow,
} from "@/lib/vegasScorecard";
import type { CentreAward, CentreData, CentreGame } from "@/components/vegas/BoutCentre";

/**
 * Archived bout record, rendered as one player's scorecard (the same document
 * as the export). Add ?player=2 to view it from the opponent's side.
 * The live Bout Centre was retired when Vegas scoring became a creation-time
 * toggle; shared bout links keep working here.
 */
export default async function ArchivedBoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[]; player?: string | string[] }>;
}) {
  const { id } = await params;
  const { t, player } = await searchParams;
  const token = typeof t === "string" && t ? t : undefined;
  const subjectIdx = player === "2" ? 1 : 0;
  const oppIdx = subjectIdx === 0 ? 1 : 0;

  const data = await getBoutCentre(id as Id<"bouts">, undefined, token).catch(() => null);
  if (!data) notFound();

  const centre = data.centre as CentreData;
  const bout = centre.bout;
  const players = data.players;
  const handles = [players[0]?.handle ?? "Player 1", players[1]?.handle ?? "Player 2"] as [string, string];
  const subjectHandle = handles[subjectIdx];
  const opponentHandle = handles[oppIdx];
  const subjectPlayer = players[subjectIdx];
  const playerName = subjectPlayer?.fullName?.trim().split(/\s+/)[0] || subjectHandle;
  const fmtNaira = (kobo: number) =>
    `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;

  const awardsForGame = (g: CentreGame): Map<string, CentreAward> => {
    const map = new Map<string, CentreAward>();
    for (const a of g.awards ?? []) map.set(a.category, a);
    if (centre.liveAwards && centre.liveAwards.boutGameId === g.id) {
      for (const a of centre.liveAwards.awards) {
        if (!map.has(a.category)) map.set(a.category, a);
      }
    }
    return map;
  };

  const totals: [number, number] = [centre.biggieTotals[0] ?? 0, centre.biggieTotals[1] ?? 0];
  if (centre.liveAwards) {
    for (const a of centre.liveAwards.awards) {
      if (a.boutPlayerIndex === 0 || a.boutPlayerIndex === 1) totals[a.boutPlayerIndex] += 1;
    }
  }
  const diff = totals[0] - totals[1];
  const completed = bout.status === "completed";
  const winnerIdx = completed ? (bout.playerOneWins > bout.playerTwoWins ? 0 : 1) : null;
  const winnerHandle = winnerIdx === 0 ? handles[0] : winnerIdx === 1 ? handles[1] : null;
  const loserHandle = winnerIdx === 0 ? handles[1] : handles[0];
  const gamesPlayed = centre.games.filter((g) => g.status === "resolved" || g.status === "drawn").length;
  const formatLabel = bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf}`;

  const rows: VegasScorecardRow[] = centre.games.map((g) => {
    const awards = awardsForGame(g);
    const ownBiggies = [...awards.values()].filter((a) => a.boutPlayerIndex === subjectIdx).length;
    const oppBiggies = [...awards.values()].filter((a) => a.boutPlayerIndex === oppIdx).length;
    const ownScore = subjectIdx === 0 ? g.playerOneScore : g.playerTwoScore;
    const oppScore = subjectIdx === 0 ? g.playerTwoScore : g.playerOneScore;
    return {
      round: g.gameNumber,
      opponent: opponentHandle,
      result:
        g.winnerBoutPlayer === 0 || g.winnerBoutPlayer === 1
          ? g.winnerBoutPlayer === subjectIdx
            ? "W"
            : "L"
          : g.status === "live"
            ? "live"
            : g.status === "pending" || g.status === "waiting"
              ? "pending"
              : "D",
      scoreOwn: typeof ownScore === "number" ? ownScore : null,
      scoreOpp: typeof oppScore === "number" ? oppScore : null,
      biggiesOwn: g.status === "pending" || g.status === "waiting" ? null : ownBiggies,
      biggiesOpp: g.status === "pending" || g.status === "waiting" ? null : oppBiggies,
    };
  });
  for (let n = centre.games.length + 1; n <= bout.formatBestOf; n++) {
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

  const categoryRows = BIGGIE_META.map((meta) => {
    const counts: [number, number] = [0, 0];
    for (const g of centre.games) {
      const award = awardsForGame(g).get(meta.key);
      if (award && (award.boutPlayerIndex === 0 || award.boutPlayerIndex === 1)) counts[award.boutPlayerIndex] += 1;
    }
    return { label: meta.label, own: counts[subjectIdx], opp: counts[oppIdx] };
  });

  const settlement = computeVegasSettlement({
    stakePerGameKobo: bout.matchStakeKobo,
    biggieValueKobo: bout.biggieValueKobo,
    gamesWon: [bout.playerOneWins, bout.playerTwoWins],
    biggieTotals: totals,
  });
  const netToWinner = settlement.netToWinnerKobo;
  const net: VegasScorecardModel["net"] = completed && winnerHandle
    ? {
        kind: "final",
        amountKobo: Math.abs(netToWinner),
        receiver: netToWinner >= 0 ? winnerHandle : loserHandle,
        payer: netToWinner >= 0 ? loserHandle : winnerHandle,
        winner: winnerHandle,
        loser: loserHandle,
      }
    : bout.status === "in_progress"
      ? {
          kind: "live",
          amountKobo: Math.abs(diff) * bout.biggieValueKobo,
          leader: diff > 0 ? handles[0] : handles[1],
          trailer: diff > 0 ? handles[1] : handles[0],
        }
      : {
          kind: "none",
          message:
            bout.status === "cancelled"
              ? "Cancelled · No money moves"
              : "Biggies counted game by game",
        };

  const stateLine = completed
    ? winnerHandle
      ? `@${winnerHandle} wins the bout · ${formatLabel} · ${gamesPlayed} ${gamesPlayed === 1 ? "game" : "games"} played`
      : `Bout complete · ${formatLabel}`
    : bout.status === "in_progress"
      ? `Live now · ${formatLabel}`
      : bout.status === "ready"
        ? `Ready to start · ${formatLabel}`
        : bout.status === "cancelled"
          ? `Cancelled · ${formatLabel}`
          : `Waiting for opponent · ${formatLabel}`;

  const termsNote =
    bout.status === "cancelled"
      ? "This bout was cancelled before it started."
      : bout.status === "awaiting_opponent"
        ? "These terms lock once both players accept them."
        : "Both players accepted these terms.";

  const model: VegasScorecardModel = {
    playerName,
    subjectHandle,
    opponentHandle,
    stateLine,
    description: bout.description ?? null,
    gamesWonOwn: subjectIdx === 0 ? bout.playerOneWins : bout.playerTwoWins,
    gamesWonOpp: subjectIdx === 0 ? bout.playerTwoWins : bout.playerOneWins,
    stakeKobo: bout.matchStakeKobo,
    biggieValueKobo: bout.biggieValueKobo,
    totalsOwn: totals[subjectIdx],
    totalsOpp: totals[oppIdx],
    rows,
    categoryRows,
    termsRows: [
      ["Format", bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf} · First to ${bout.gamesRequiredToWin}`],
      ["Stake per game, each player", fmtNaira(bout.matchStakeKobo)],
      ["Each Biggie", fmtNaira(bout.biggieValueKobo)],
      ["Clock", `${bout.minutesPerSide} min`],
      ["Dictionary", bout.dictionary],
      ["Challenge", bout.challengeRule === "double" ? "Double challenge" : bout.challengeRule],
      ["Rated games", bout.rated ? "Yes" : "No"],
      ["Who can watch", bout.visibility === "public" ? "Anyone" : "Invite only"],
    ],
    termsNote,
    termsVersion: bout.conditionsVersion,
    boutUrlPath: `/vegas/bout/${id}`,
    net,
  };

  const lastGame = [...centre.games].reverse().find((g) => g.gameId);
  const otherPlayerIdx = oppIdx + 1;
  const html = buildVegasScorecardHtml(model, "fragment");

  return (
    <main className="min-h-screen bg-[#f3efe6]">
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <p className="pb-10 text-center text-sm font-bold">
        {lastGame?.gameId ? (
          <a className="mr-5 text-[#8a5a00] underline underline-offset-4" href={`/watch/${lastGame.gameId}`}>
            Watch the games →
          </a>
        ) : null}
        <a className="text-[#8a5a00] underline underline-offset-4" href={`?player=${otherPlayerIdx}`}>
          View @${opponentHandle}’s scorecard →
        </a>
      </p>
    </main>
  );
}
