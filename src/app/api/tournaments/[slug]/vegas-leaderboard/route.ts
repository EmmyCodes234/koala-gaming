import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getTournamentRoom } from "@/server/tournamentStore";
import { getStoredGameById } from "@/server/gameStore";
import { resolveBiggies, resolveLiveBiggies, type BiggiesGameLike } from "@/lib/vegasBiggies";
import {
  buildTournamentVegasLeaderboard,
  type TournamentVegasTableAwards,
} from "@/lib/tournamentVegas";

/**
 * Cross-tournament Biggies leaderboard for a Vegas-scoring tournament,
 * computed on read: canonical round results from score slips merged with
 * engine-derived Biggies per table game. Standings remain score-based;
 * this is the side record.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const user = await getCurrentUser().catch(() => null);
  const ip = getClientIp(req);
  const limited = rateLimit(`trns_vegas_lb::${slug}::${user?.id ?? ip}::${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const room = await getTournamentRoom(slug, user?.id ?? null).catch(() => null);
  if (!room) return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
  if (!room.tournament.rules.vegasScoring) {
    return NextResponse.json({ error: "Vegas scoring is not enabled for this tournament." }, { status: 404 });
  }

  const awardsByTableId = new Map<string, TournamentVegasTableAwards>();
  const tablesWithGames = room.tables.filter((t) => t.gameId ?? t.scoreSlip?.gameId);
  await Promise.all(
    tablesWithGames.map(async (tbl) => {
      const gameId = tbl.gameId ?? tbl.scoreSlip?.gameId;
      if (!gameId) return;
      const game = await getStoredGameById(gameId).catch(() => null);
      if (!game || (!game.vegasScoring && !game.boutMeta)) {
        awardsByTableId.set(tbl.id, null);
        return;
      }
      const derivation =
        game.status === "done"
          ? resolveBiggies(game as unknown as BiggiesGameLike)
          : game.status === "live"
            ? resolveLiveBiggies(game as unknown as BiggiesGameLike)
            : null;
      if (!derivation) {
        awardsByTableId.set(tbl.id, null);
        return;
      }
      const awards = derivation.awards.map((a) => {
        const holderUserId = a.playerIndex === 0 ? game.playerOne.userId : game.playerTwo.userId;
        const tableSeat =
          holderUserId === tbl.playerOneUserId ? 0 : holderUserId === tbl.playerTwoUserId ? 1 : a.playerIndex;
        return { category: a.category as string, playerIndex: tableSeat as 0 | 1 };
      });
      awardsByTableId.set(tbl.id, { awards, live: game.status !== "done" });
    }),
  );

  const { players } = buildTournamentVegasLeaderboard({
    entries: room.entries,
    tables: room.tables,
    totalRounds: room.tournament.totalRounds,
    divisions: room.tournament.divisions,
    awardsByTableId,
  });

  return NextResponse.json(
    {
      scoring: true,
      tournament: {
        slug: room.tournament.slug,
        name: room.tournament.name,
        status: room.tournament.status,
        kind: room.tournament.kind,
        totalRounds: room.tournament.totalRounds,
        currentRound: room.tournament.currentRound,
      },
      rules: {
        dictionary: room.tournament.rules.dictionary,
        minutesPerSide: room.tournament.rules.minutesPerSide,
        challengeRule: room.tournament.rules.challengeRule,
        rated: room.tournament.rated,
      },
      players,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
