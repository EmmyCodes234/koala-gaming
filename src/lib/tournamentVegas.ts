import {
  buildPlayerScorecard,
  type DivisionConfig,
  type TournamentEntry,
  type TournamentTable,
} from "./tournaments";
import { BIGGIE_META } from "./vegasScorecard";

export interface TournamentVegasAwardInput {
  category: string;
  /** Seat index on the tournament table (0 = playerOneUserId). */
  playerIndex: 0 | 1;
}

export type TournamentVegasTableAwards = { awards: TournamentVegasAwardInput[]; live: boolean } | null;

export interface TournamentVegasRound {
  round: number;
  opponentHandle: string | null;
  result: "W" | "L" | "D" | "live" | "pending";
  scoreOwn: number | null;
  scoreOpp: number | null;
  biggiesOwn: number | null;
  biggiesOpp: number | null;
  gameId: string | null;
}

export interface TournamentVegasPlayer {
  userId: string;
  handle: string;
  name: string;
  firstName: string;
  avatarUrl: string;
  countryCode: string;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  rating: number;
  seed: number;
  wins: number;
  losses: number;
  draws: number;
  spread: number;
  biggiesWon: number;
  biggiesConceded: number;
  diff: number;
  rank: number;
  tied: boolean;
  categories: { key: string; label: string; own: number; opp: number }[];
  rounds: TournamentVegasRound[];
}

/**
 * Cross-tournament Biggies leaderboard, computed on read: canonical
 * per-player rounds (results/scores from score slips via
 * buildPlayerScorecard) merged with engine-derived Biggie awards per table
 * game. Ranked by Biggie differential, then Biggies won, then score spread.
 */
export function buildTournamentVegasLeaderboard(input: {
  entries: readonly TournamentEntry[];
  tables: readonly TournamentTable[];
  totalRounds: number;
  divisions?: readonly DivisionConfig[];
  awardsByTableId: ReadonlyMap<string, TournamentVegasTableAwards>;
}): { players: TournamentVegasPlayer[] } {
  const players: TournamentVegasPlayer[] = [];

  for (const entry of input.entries) {
    if (entry.status === "waitlisted") continue;
    const { rounds: baseRounds } = buildPlayerScorecard({
      entry,
      tables: input.tables,
      totalRounds: input.totalRounds,
      divisions: input.divisions,
    });
    const categoryCounts = new Map<string, [number, number]>(BIGGIE_META.map((m) => [m.key, [0, 0]]));
    let biggiesWon = 0;
    let biggiesConceded = 0;

    const rounds: TournamentVegasRound[] = baseRounds.map((r) => {
      const tbl = input.tables.find(
        (t) =>
          t.roundNumber === r.roundNumber &&
          (t.playerOneUserId === entry.userId || t.playerTwoUserId === entry.userId),
      );
      const gameId = tbl?.gameId ?? tbl?.scoreSlip?.gameId ?? null;
      const entryAwards = tbl ? (input.awardsByTableId.get(tbl.id) ?? null) : null;
      let biggiesOwn: number | null = null;
      let biggiesOpp: number | null = null;
      if (entryAwards && tbl) {
        const mySeat = tbl.playerOneUserId === entry.userId ? 0 : 1;
        let own = 0;
        let opp = 0;
        for (const a of entryAwards.awards) {
          const isMine = a.playerIndex === mySeat;
          if (isMine) own += 1;
          else opp += 1;
          const counts = categoryCounts.get(a.category);
          if (counts) {
            if (isMine) counts[0] += 1;
            else counts[1] += 1;
          }
        }
        biggiesOwn = own;
        biggiesOpp = opp;
        biggiesWon += own;
        biggiesConceded += opp;
      }
      return {
        round: r.roundNumber,
        opponentHandle: r.opponentHandle,
        result: r.result ?? (entryAwards?.live ? "live" : "pending"),
        scoreOwn: r.myScore,
        scoreOpp: r.oppScore,
        biggiesOwn,
        biggiesOpp,
        gameId,
      };
    });

    players.push({
      userId: entry.userId,
      handle: entry.handle,
      name: entry.name,
      firstName: entry.name.trim().split(/\s+/)[0] || entry.handle,
      avatarUrl: entry.avatarUrl,
      countryCode: entry.countryCode,
      highestBadgeId: entry.highestBadgeId,
      isFoundingPlayer: entry.isFoundingPlayer,
      rating: entry.rating,
      seed: entry.seed,
      wins: entry.wins,
      losses: entry.losses,
      draws: entry.draws,
      spread: entry.spread,
      biggiesWon,
      biggiesConceded,
      diff: biggiesWon - biggiesConceded,
      rank: 0,
      tied: false,
      categories: BIGGIE_META.map((m) => {
        const c = categoryCounts.get(m.key) ?? [0, 0];
        return { key: m.key, label: m.label, own: c[0], opp: c[1] };
      }),
      rounds,
    });
  }

  players.sort(
    (a, b) => b.diff - a.diff || b.biggiesWon - a.biggiesWon || b.spread - a.spread || a.seed - b.seed,
  );
  players.forEach((p, i) => {
    p.rank = i + 1;
    const prev = players[i - 1];
    p.tied = Boolean(prev && prev.diff === p.diff && prev.biggiesWon === p.biggiesWon && prev.spread === p.spread);
  });

  return { players };
}
