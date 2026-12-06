import {
  CANOPY_GAME_MINUTES,
  CANOPY_MIN_GAMES_FOR_AWARDS,
  CanopyEvent,
  getCanopyEvent,
} from "@/lib/canopy";
import { awardAchievements } from "./achievements";
import type { PublicUser } from "./authStore";
import { listCanopyGames } from "./gameStore";
import type { StoredGameRecord } from "./gameStore";
import {
  acceptOpenSeek,
  cancelOpenSeek,
  createOpenSeek,
  findMatchedSeekForUser,
  listActiveSeeks,
  type OpenSeekRecord,
} from "./seekStore";

export interface CanopyStanding {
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

export interface CanopyProfile {
  wins: number;
  losses: number;
  draws: number;
  spread: number;
  games: number;
  firstPlace: number;
  secondPlace: number;
  thirdPlace: number;
  bestFinish: number | null;
  eventsPlayed: number;
  rank: number | null;
}

interface MutableStanding {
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
}

function emptyStanding(userId: string, seat: StoredGameRecord["playerOne"]): MutableStanding {
  return {
    userId,
    handle: seat.handle,
    name: seat.name,
    avatarUrl: seat.avatarUrl,
    countryCode: seat.countryCode,
    wins: 0,
    losses: 0,
    draws: 0,
    spread: 0,
    games: 0,
  };
}

function rankingScore(entry: MutableStanding): number {
  return entry.wins + entry.draws * 0.5;
}

function aggregateEvent(games: StoredGameRecord[]): CanopyStanding[] {
  const table = new Map<string, MutableStanding>();

  for (const game of games) {
    if (game.status !== "done" || !game.canopyEventId) continue;
    const seats = [game.playerOne, game.playerTwo];
    for (let idx = 0; idx < 2; idx += 1) {
      const seat = seats[idx];
      if (!seat.userId || seat.botId) continue;
      const opponent = seats[1 - idx];
      const entry = table.get(seat.userId) ?? emptyStanding(seat.userId, seat);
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

  return [...table.values()]
    .sort((a, b) => {
      const aScore = rankingScore(a);
      const bScore = rankingScore(b);
      if (bScore !== aScore) return bScore - aScore;
      if (b.spread !== a.spread) return b.spread - a.spread;
      if (a.losses !== b.losses) return a.losses - b.losses;
      return b.games - a.games;
    })
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

function profileFor(
  allGames: StoredGameRecord[],
  userId: string | undefined,
  current: CanopyStanding | undefined,
): CanopyProfile {
  const base: CanopyProfile = {
    wins: current?.wins ?? 0,
    losses: current?.losses ?? 0,
    draws: current?.draws ?? 0,
    spread: current?.spread ?? 0,
    games: current?.games ?? 0,
    firstPlace: 0,
    secondPlace: 0,
    thirdPlace: 0,
    bestFinish: null,
    eventsPlayed: 0,
    rank: current?.rank ?? null,
  };
  if (!userId) return base;

  const events = new Map<string, StoredGameRecord[]>();
  for (const game of allGames) {
    if (!game.canopyEventId) continue;
    const list = events.get(game.canopyEventId) ?? [];
    list.push(game);
    events.set(game.canopyEventId, list);
  }

  for (const [, eventGames] of events) {
    const standings = aggregateEvent(eventGames);
    const mine = standings.find((entry) => entry.userId === userId);
    if (!mine) continue;
    base.eventsPlayed += 1;
    if (base.bestFinish === null || mine.rank < base.bestFinish) {
      base.bestFinish = mine.rank;
    }
    if (mine.games >= CANOPY_MIN_GAMES_FOR_AWARDS) {
      if (mine.rank === 1) base.firstPlace += 1;
      else if (mine.rank === 2) base.secondPlace += 1;
      else if (mine.rank === 3) base.thirdPlace += 1;
    }
  }

  return base;
}

let lastAchievementFinalizeAt = 0;

/**
 * Awards Canopy trophies once an event has ended. Runs lazily when a Canopy
 * page or public profile is opened, so the pilot needs no cron.
 */
export async function finalizeCanopyAchievements(): Promise<void> {
  const now = Date.now();
  if (now - lastAchievementFinalizeAt < 60_000) return;
  lastAchievementFinalizeAt = now;

  const allGames = await listCanopyGames();
  const events = new Map<string, StoredGameRecord[]>();
  for (const game of allGames) {
    if (!game.canopyEventId) continue;
    const list = events.get(game.canopyEventId) ?? [];
    list.push(game);
    events.set(game.canopyEventId, list);
  }

  for (const [eventId, eventGames] of events) {
    const start = Number(eventId.replace("canopy-", ""));
    if (!Number.isFinite(start) || now < start + 60 * 60_000 + 30_000) continue;
    const standings = aggregateEvent(eventGames);
    for (const entry of standings) {
      if (entry.games < CANOPY_MIN_GAMES_FOR_AWARDS) continue;
      const awards = [{ badgeId: "canopy_player", eventId }];
      if (entry.rank === 1) awards.push({ badgeId: "canopy_champion", eventId });
      else if (entry.rank === 2) awards.push({ badgeId: "canopy_runner_up", eventId });
      else if (entry.rank === 3) awards.push({ badgeId: "canopy_third", eventId });
      if (entry.rank <= 10) awards.push({ badgeId: "canopy_finalist", eventId });
      await awardAchievements(entry.userId, awards).catch(() => null);
    }
  }
}

export async function getCanopyProfileForUser(userId: string): Promise<CanopyProfile> {
  await finalizeCanopyAchievements().catch(() => null);
  const event = getCanopyEvent();
  const allGames = await listCanopyGames();
  const eventGames = allGames.filter((game) => game.canopyEventId === event.id);
  const standings = aggregateEvent(eventGames);
  const current = standings.find((entry) => entry.userId === userId);
  return profileFor(allGames, userId, current);
}

function addWaitingPlayers(
  standings: CanopyStanding[],
  seeks: OpenSeekRecord[],
  eventId: string,
): CanopyStanding[] {
  const seen = new Set(standings.map((entry) => entry.userId));
  const waiting = seeks
    .filter(
      (seek) =>
        seek.canopyEventId === eventId &&
        seek.creatorUserId &&
        !seen.has(seek.creatorUserId),
    )
    .map((seek) => ({
      userId: seek.creatorUserId,
      handle: seek.hostHandle,
      name: seek.hostName,
      avatarUrl: seek.avatarUrl,
      countryCode: seek.countryCode,
      wins: 0,
      losses: 0,
      draws: 0,
      spread: 0,
      games: 0,
      rank: 0,
    }));
  return [
    ...standings,
    ...waiting.map((entry, index) => ({
      ...entry,
      rank: standings.length + index + 1,
    })),
  ];
}

export async function getCanopyStatus(userId?: string): Promise<{
  event: CanopyEvent;
  standings: CanopyStanding[];
  profile: CanopyProfile;
  playerCount: number;
  gameCount: number;
}> {
  await finalizeCanopyAchievements().catch(() => null);
  const event = getCanopyEvent();
  const allGames = await listCanopyGames();
  const eventGames = allGames.filter((game) => game.canopyEventId === event.id);
  const scored = aggregateEvent(eventGames);
  const seeks = await listActiveSeeks(userId);
  const standings = addWaitingPlayers(scored, seeks, event.id);
  const current = userId ? standings.find((entry) => entry.userId === userId) : undefined;
  return {
    event,
    standings,
    profile: profileFor(allGames, userId, current),
    playerCount: standings.length,
    gameCount: eventGames.filter((game) => game.status === "done").length,
  };
}

export async function joinCanopyQueue(user: PublicUser): Promise<
  | { status: "closed"; event: CanopyEvent }
  | { status: "matched"; gameId: string }
  | { status: "waiting"; event: CanopyEvent; profile: CanopyProfile; playerCount: number }
> {
  const event = getCanopyEvent();
  if (!event.joinable) return { status: "closed", event };

  const matched = await findMatchedSeekForUser(user.id);
  if (matched?.matchedGameId) return { status: "matched", gameId: matched.matchedGameId };

  const allGames = await listCanopyGames();
  const eventGames = allGames.filter((game) => game.canopyEventId === event.id);
  const standings = aggregateEvent(eventGames);
  const current = standings.find((entry) => entry.userId === user.id);
  const profile = profileFor(allGames, user.id, current);
  const seeks = await listActiveSeeks(user.id);
  const own = seeks.find(
    (seek) => seek.canopyEventId === event.id && seek.creatorUserId === user.id,
  );
  const currentWins = current ? current.wins + current.draws * 0.5 : 0;

  const ensureSeek = async () => {
    if (own) return;
    await createOpenSeek(user, {
      dictionary: "CSW24",
      minutesPerSide: CANOPY_GAME_MINUTES,
      overtimeMinutes: 5,
      incrementSec: 0,
      challengeRule: "void",
      rated: true,
      canopyEventId: event.id,
      canopyWins: currentWins,
    });
  };

  // The lobby opens an hour before the event. Hold players in the queue until
  // the first game can actually start.
  if (!event.live) {
    await ensureSeek();
    return {
      status: "waiting",
      event,
      profile,
      playerCount: standings.length + (own ? 0 : 1),
    };
  }

  const candidates = seeks
    .filter(
      (seek) =>
        seek.canopyEventId === event.id &&
        seek.creatorUserId !== user.id &&
        !seek.targetUserId,
    )
    .sort((a, b) => {
      const aGap = Math.abs((a.canopyWins ?? 0) - currentWins);
      const bGap = Math.abs((b.canopyWins ?? 0) - currentWins);
      if (aGap !== bGap) return aGap - bGap;
      return b.rating - a.rating;
    });

  for (const candidate of candidates.slice(0, 3)) {
    const accepted = await acceptOpenSeek(candidate.id, user);
    if (accepted.ok) {
      // The acceptor may have created a waiting seek before this match.
      await leaveCanopyQueue(user.id).catch(() => null);
      return { status: "matched", gameId: accepted.gameId };
    }
  }

  await ensureSeek();

  return {
    status: "waiting",
    event,
    profile,
    playerCount: standings.length + (own ? 0 : 1),
  };
}

export async function leaveCanopyQueue(userId: string): Promise<void> {
  const seeks = await listActiveSeeks(userId);
  const mine = seeks.filter(
    (seek) => seek.canopyEventId && seek.creatorUserId === userId,
  );
  await Promise.all(
    mine.map((seek: OpenSeekRecord) => cancelOpenSeek(seek.id, userId).catch(() => false)),
  );
}
