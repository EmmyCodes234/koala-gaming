import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getStoredGameById, listStoredGamesByUser, type StoredGameRecord } from "@/server/gameStore";
import { resolveBiggies, resolveLiveBiggies, type BiggiesGameLike } from "@/lib/vegasBiggies";
import { BIGGIE_META } from "@/lib/vegasScorecard";

type MappedAward = {
  category: string;
  seriesPlayerIndex: number;
  resolutionType: string;
  sourceTurn?: number;
};

/**
 * Live/final Vegas scoring for a single game (and its rematch series when it
 * has one), computed on read from the stored games via the Biggies engine.
 * Used by the in-game scoring panel, the post-game card, and scorecard export
 * for plain Vegas-scoring games (bout games keep their centre endpoint).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getCurrentUser().catch(() => null);
  const ip = getClientIp(req);
  const limited = rateLimit(`vegas_game::${user?.id ?? ip}::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Slow down." }, { status: 429 });
  }

  const game = await getStoredGameById(id).catch(() => null);
  if (!game) return NextResponse.json({ error: "Game not found." }, { status: 404 });
  if (!game.vegasScoring && !game.boutMeta) {
    return NextResponse.json({ error: "Vegas scoring is not enabled for this game." }, { status: 404 });
  }

  // Series scope: this game plus its rematch-series siblings, oldest first.
  const seriesId = game.seriesId ?? game.id;
  let scope: StoredGameRecord[] = [game];
  const anchorId = game.playerOne.userId ?? game.playerTwo.userId;
  if (anchorId) {
    const all = await listStoredGamesByUser(anchorId).catch(() => [] as StoredGameRecord[]);
    const filtered = all.filter((g) => g.id === seriesId || g.seriesId === seriesId);
    if (filtered.length > 0) scope = filtered;
  }
  scope = [...scope].sort((a, b) => a.createdAt - b.createdAt);

  // Series player identity/order comes from the earliest game in scope;
  // seats swap on rematches, so awards map back by userId.
  const first = scope[0];
  const seriesUsers = [first.playerOne.userId, first.playerTwo.userId];
  const seriesPlayers = [first.playerOne, first.playerTwo].map((pl) => ({
    userId: pl.userId ?? null,
    handle: pl.handle,
    fullName: pl.name,
  }));
  const seriesIndexForSeat = (g: StoredGameRecord, seatIndex: number): number => {
    const seat = seatIndex === 0 ? g.playerOne : g.playerTwo;
    const byUser = seriesUsers.indexOf(seat.userId);
    if (byUser >= 0) return byUser;
    const other = seatIndex === 0 ? g.playerTwo : g.playerOne;
    return seriesUsers.indexOf(other.userId) === 0 ? 1 : 0;
  };

  const gamesWon: [number, number] = [0, 0];
  const totals: [number, number] = [0, 0];
  const categoryCounts = new Map<string, [number, number]>();
  const games = scope.map((g, i) => {
    const derivation =
      g.status === "done"
        ? resolveBiggies(g as unknown as BiggiesGameLike)
        : g.id === game.id && g.status === "live"
          ? resolveLiveBiggies(g as unknown as BiggiesGameLike)
          : { awards: [] as { category: string; playerIndex: number; resolutionType: string; turn?: number }[] };
    const awards: MappedAward[] = derivation.awards.map((a) => {
      const seriesPlayerIndex = seriesIndexForSeat(g, a.playerIndex);
      totals[seriesPlayerIndex] += 1;
      const counts = categoryCounts.get(a.category) ?? ([0, 0] as [number, number]);
      counts[seriesPlayerIndex] += 1;
      categoryCounts.set(a.category, counts);
      return {
        category: a.category,
        seriesPlayerIndex,
        resolutionType: a.resolutionType,
        sourceTurn: a.turn,
      };
    });
    let winnerSeriesIndex: number | null = null;
    if (g.status === "done" && (g.winnerIndex === 0 || g.winnerIndex === 1)) {
      winnerSeriesIndex = seriesIndexForSeat(g, g.winnerIndex);
      gamesWon[winnerSeriesIndex] += 1;
    }
    const scoreFor = (seriesIdx: number) => {
      const seatIdx = seriesIndexForSeat(g, seriesIdx === 0 ? 0 : 1) === seriesIdx ? (seriesIdx === 0 ? 0 : 1) : seriesIdx === 0 ? 1 : 0;
      const seat = seatIdx === 0 ? g.playerOne : g.playerTwo;
      return typeof seat.score === "number" ? seat.score : 0;
    };
    return {
      gameId: g.id,
      gameNumber: g.seriesGameNumber ?? i + 1,
      status: g.status,
      scoreLabel: g.status === "waiting" ? "Not started" : `${scoreFor(0)}–${scoreFor(1)}`,
      winnerSeriesIndex,
      awards,
    };
  });

  const current = games.find((entry) => entry.gameId === game.id) ?? games[games.length - 1];
  const terms = game.vegasTerms ?? scope.find((g) => g.vegasTerms)?.vegasTerms ?? null;
  const seriesDecided = terms
    ? gamesWon[0] >= terms.gamesRequiredToWin || gamesWon[1] >= terms.gamesRequiredToWin
    : false;

  return NextResponse.json(
    {
      scoring: true,
      gameId: game.id,
      gameStatus: game.status,
      finished: game.status === "done",
      seriesDecided,
      terms,
      players: seriesPlayers,
      gamesWon,
      totals,
      currentGame: current,
      games,
      categoryBreakdown: BIGGIE_META.map((m) => ({
        key: m.key,
        label: m.label,
        counts: categoryCounts.get(m.key) ?? [0, 0],
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
