import {
  CANOPY_MIN_GAMES_FOR_AWARDS,
  CANOPY_MIN_PLAYERS_FOR_PLACEMENTS,
  canopyEventWindow,
} from "./canopy";

export interface CanopyScoreSeat {
  userId?: string;
  botId?: string;
  handle: string;
  name: string;
  avatarUrl: string;
  countryCode: string;
  score?: number;
}

export interface CanopyScoreGame {
  status: string;
  canopyEventId?: string;
  createdAt: number;
  endReason?: string;
  winnerIndex?: 0 | 1 | "draw";
  moves: { kind: string }[];
  playerOne: CanopyScoreSeat;
  playerTwo: CanopyScoreSeat;
}

export interface CanopyScoreEntry {
  userId: string;
  handle: string;
  name: string;
  avatarUrl: string;
  countryCode: string;
  wins: number;
  losses: number;
  draws: number;
  spread: number;
  games: number;
  rank: number;
}

function rankingScore(entry: CanopyScoreEntry): number {
  return entry.wins + entry.draws * 0.5;
}

export function isScoredCanopyGame(game: CanopyScoreGame): boolean {
  if (game.status !== "done" || !game.canopyEventId) return false;
  if (!game.moves.some((move) => move.kind === "play")) return false;
  if ((game.endReason ?? "").toLowerCase().includes("abort")) return false;
  if (!game.playerOne.userId || !game.playerTwo.userId) return false;
  if (game.playerOne.botId || game.playerTwo.botId) return false;
  const window = canopyEventWindow(game.canopyEventId);
  if (!window) return false;
  // Games must have started inside the live hour. A late accepted stale seek
  // therefore cannot change an old event's standings.
  return game.createdAt >= window.start && game.createdAt < window.end;
}

export function aggregateCanopyGames(games: readonly CanopyScoreGame[]): CanopyScoreEntry[] {
  const table = new Map<string, CanopyScoreEntry>();

  for (const game of games) {
    if (!isScoredCanopyGame(game)) continue;
    const seats = [game.playerOne, game.playerTwo];
    for (let idx = 0; idx < 2; idx += 1) {
      const seat = seats[idx];
      if (!seat.userId) continue;
      const opponent = seats[1 - idx];
      const entry = table.get(seat.userId) ?? {
        userId: seat.userId,
        handle: seat.handle,
        name: seat.name,
        avatarUrl: seat.avatarUrl,
        countryCode: seat.countryCode,
        wins: 0,
        losses: 0,
        draws: 0,
        spread: 0,
        games: 0,
        rank: 0,
      };
      const result =
        game.winnerIndex === "draw" ? "draw" : game.winnerIndex === idx ? "win" : "loss";
      entry.games += 1;
      entry.spread += (seat.score ?? 0) - (opponent.score ?? 0);
      if (result === "win") entry.wins += 1;
      else if (result === "draw") entry.draws += 1;
      else entry.losses += 1;
      table.set(seat.userId, entry);
    }
  }

  const sorted = [...table.values()].sort((a, b) => {
    const scoreDiff = rankingScore(b) - rankingScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    if (b.spread !== a.spread) return b.spread - a.spread;
    return a.handle.localeCompare(b.handle);
  });

  // Competition ranking: identical wins and spread share a rank. The required
  // tie-break is wins first, then spread; no hidden stat decides a champion.
  let rank = 0;
  let previousKey = "";
  return sorted.map((entry, idx) => {
    const key = `${rankingScore(entry)}|${entry.spread}`;
    if (key !== previousKey) {
      rank = idx + 1;
      previousKey = key;
    }
    return { ...entry, rank };
  });
}

export function placementFor(
  standings: readonly CanopyScoreEntry[],
  entry: CanopyScoreEntry,
): "first" | "second" | "third" | null {
  if (entry.games < CANOPY_MIN_GAMES_FOR_AWARDS) return null;
  const qualified = standings.filter(
    (standing) => standing.games >= CANOPY_MIN_GAMES_FOR_AWARDS,
  ).length;
  if (qualified < CANOPY_MIN_PLAYERS_FOR_PLACEMENTS) return null;
  if (entry.rank === 1) return "first";
  if (entry.rank === 2) return "second";
  if (entry.rank === 3 && qualified >= 3) return "third";
  return null;
}
