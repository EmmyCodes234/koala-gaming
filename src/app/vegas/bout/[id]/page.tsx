import { notFound } from "next/navigation";
import type { Id } from "@/../convex/_generated/dataModel";
import { getBoutCentre } from "@/server/vegasStore";
import {
  BIGGIE_META,
  buildVegasScorecardHtml,
  type VegasScorecardModel,
} from "@/lib/vegasScorecard";
import type { CentreAward, CentreData, CentreGame } from "@/components/vegas/BoutCentre";

/**
 * Archived bout record. The live Bout Centre was retired when Vegas scoring
 * became a creation-time toggle; shared bout links now render the official
 * cumulative scorecard (the same document as the export).
 */
export default async function ArchivedBoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  const token = typeof t === "string" && t ? t : undefined;

  const data = await getBoutCentre(id as Id<"bouts">, undefined, token).catch(() => null);
  if (!data) notFound();

  const centre = data.centre as CentreData;
  const bout = centre.bout;
  const players = data.players;
  const handle0 = players[0]?.handle ?? "Player 1";
  const handle1 = players[1]?.handle ?? "Player 2";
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
  const winnerHandle = winnerIdx === 0 ? handle0 : winnerIdx === 1 ? handle1 : null;
  const loserHandle = winnerIdx === 0 ? handle1 : handle0;
  const gamesPlayed = centre.games.filter((g) => g.status === "resolved" || g.status === "drawn").length;
  const formatLabel = bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf}`;

  const categoryRows = BIGGIE_META.map((meta) => {
    const counts: [number, number] = [0, 0];
    for (const g of centre.games) {
      const award = awardsForGame(g).get(meta.key);
      if (award && (award.boutPlayerIndex === 0 || award.boutPlayerIndex === 1)) counts[award.boutPlayerIndex] += 1;
    }
    return { label: meta.label, counts };
  });

  const games = centre.games.map((g) => {
    const awards = awardsForGame(g);
    const wonBy = ([0, 1] as const).map((idx) =>
      BIGGIE_META.filter((m) => awards.get(m.key)?.boutPlayerIndex === idx)
        .map((m) => m.label)
        .join(", "),
    ) as [string, string];
    return {
      gameNumber: g.gameNumber,
      scoreLabel:
        typeof g.playerOneScore === "number" && typeof g.playerTwoScore === "number"
          ? `${g.playerOneScore}–${g.playerTwoScore}`
          : g.status === "live"
            ? "Live now"
            : g.status === "pending"
              ? "Setting up"
              : (g.endReason ?? "No score"),
      winnerHandle: g.winnerBoutPlayer === 0 ? handle0 : g.winnerBoutPlayer === 1 ? handle1 : null,
      wonBy,
    };
  });

  const biggieToWinnerKobo =
    winnerIdx === null ? 0 : (winnerIdx === 0 ? diff : -diff) * bout.biggieValueKobo;
  const netToWinner = bout.matchStakeKobo + biggieToWinnerKobo;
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
          leader: diff > 0 ? handle0 : handle1,
          trailer: diff > 0 ? handle1 : handle0,
        }
      : {
          kind: "none",
          message:
            bout.status === "cancelled"
              ? "This bout was cancelled, so no money moves."
              : "Biggie money is counted as each game is played, game by game.",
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
    title: bout.title?.trim() ? bout.title : `@${handle0} vs @${handle1}`,
    stateLine,
    matchupLine: bout.title?.trim() ? `@${handle0} vs @${handle1}` : null,
    description: bout.description ?? null,
    handle0,
    handle1,
    fullName0: players[0]?.fullName ?? null,
    fullName1: players[1]?.fullName ?? null,
    gamesWon: [bout.playerOneWins, bout.playerTwoWins],
    stakeKobo: bout.matchStakeKobo,
    biggieValueKobo: bout.biggieValueKobo,
    totals,
    categoryRows,
    games,
    termsRows: [
      ["Format", bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf} · First to ${bout.gamesRequiredToWin}`],
      ["Stake, each player", fmtNaira(bout.matchStakeKobo)],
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
  const html = buildVegasScorecardHtml(model, "fragment");

  return (
    <main className="min-h-screen bg-[#f3efe6]">
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {lastGame?.gameId ? (
        <p className="pb-10 text-center text-sm font-bold">
          <a className="text-[#8a5a00] underline underline-offset-4" href={`/watch/${lastGame.gameId}`}>
            Watch the games →
          </a>
        </p>
      ) : null}
    </main>
  );
}
