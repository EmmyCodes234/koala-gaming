import {
  CANOPY_FINALIZE_GRACE_MS,
  CANOPY_GAME_MINUTES,
  CANOPY_MIN_GAMES_FOR_AWARDS,
  CANOPY_QUEUE_STALE_MS,
  CanopyEvent,
  canopyEventWindow,
  getCanopyEvent,
} from "@/lib/canopy";
import {
  aggregateCanopyGames,
  isScoredCanopyGame,
  placementFor,
  type CanopyScoreEntry,
} from "@/lib/canopyScoring";
import { awardAchievements } from "./achievements";
import type { PublicUser } from "./authStore";
import { listCanopyGames, listUserActiveGames, pickRating } from "./gameStore";
import type { StoredGameRecord } from "./gameStore";
import {
  acceptOpenSeek,
  cancelOpenSeek,
  createOpenSeek,
  findMatchedSeekForUser,
  listActiveSeeks,
  type OpenSeekRecord,
} from "./seekStore";

export interface CanopyStanding extends CanopyScoreEntry {
  /** True for a player waiting in the lobby, not yet ranked. */
  queued?: boolean;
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

export interface CanopyLastEvent {
  id: string;
  startsAt: number;
  endsAt: number;
  standings: CanopyStanding[];
  gameCount: number;
}

export interface CanopyStatus {
  event: CanopyEvent;
  standings: CanopyStanding[];
  profile: CanopyProfile;
  playerCount: number;
  queuedCount: number;
  queued: boolean;
  activeGameId: string | null;
  gameCount: number;
  liveGameCount: number;
  lastEvent: CanopyLastEvent | null;
}

export type CanopyQueueResult =
  | { status: "closed"; event: CanopyEvent }
  | { status: "matched"; gameId: string }
  | {
      status: "waiting";
      event: CanopyEvent;
      profile: CanopyProfile;
      playerCount: number;
      queuedCount: number;
    }
  | { status: "error"; error: string };

const QUEUE_REFRESH_MS = 12_000;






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
    rank: current && current.games > 0 ? current.rank : null,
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
    const standings = aggregateCanopyGames(eventGames);
    const mine = standings.find((entry) => entry.userId === userId);
    if (!mine) continue;
    base.eventsPlayed += 1;
    if (base.bestFinish === null || mine.rank < base.bestFinish) {
      base.bestFinish = mine.rank;
    }
    const placement = placementFor(standings, mine);
    if (placement === "first") base.firstPlace += 1;
    else if (placement === "second") base.secondPlace += 1;
    else if (placement === "third") base.thirdPlace += 1;
  }

  return base;
}

function isFreshQueueSeek(seek: OpenSeekRecord, now = Date.now()): boolean {
  return Boolean(seek.canopyEventId) && now - seek.createdAt <= CANOPY_QUEUE_STALE_MS;
}

function uniqueQueueCount(seeks: OpenSeekRecord[], eventId: string): number {
  return new Set(
    seeks
      .filter((seek) => seek.canopyEventId === eventId)
      .map((seek) => seek.creatorUserId),
  ).size;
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
      queued: true,
    }))
    .sort((a, b) => a.handle.localeCompare(b.handle));
  return [...standings, ...waiting];
}

function lastCompletedEvent(
  allGames: StoredGameRecord[],
  currentEventId: string,
  now: number,
): CanopyLastEvent | null {
  const candidates = new Map<string, { start: number; end: number }>();
  for (const game of allGames) {
    if (!game.canopyEventId || game.canopyEventId === currentEventId) continue;
    const window = canopyEventWindow(game.canopyEventId);
    if (!window || window.end > now) continue;
    const current = candidates.get(game.canopyEventId);
    if (!current || window.start > current.start) {
      candidates.set(game.canopyEventId, window);
    }
  }
  const ordered = [...candidates.entries()].sort((a, b) => b[1].start - a[1].start);
  for (const [id, window] of ordered) {
    const games = allGames.filter((game) => game.canopyEventId === id);
    const standings = aggregateCanopyGames(games);
    if (standings.length === 0) continue;
    return {
      id,
      startsAt: window.start,
      endsAt: window.end,
      standings,
      gameCount: games.filter(isScoredCanopyGame).length,
    };
  }
  return null;
}

let lastAchievementFinalizeAt = 0;
const finalizedCanopyEvents = new Set<string>();

/**
 * Awards Canopy trophies once an event has ended and every game started in
 * that hour has finished. Runs lazily from page/profile reads and the lobby
 * promo, so the pilot needs no cron.
 */
export async function finalizeCanopyAchievements(now = Date.now()): Promise<void> {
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
    if (finalizedCanopyEvents.has(eventId)) continue;
    const window = canopyEventWindow(eventId);
    if (!window || now < window.end + CANOPY_FINALIZE_GRACE_MS) continue;
    const stillPlaying = eventGames.some(
      (game) =>
        game.status !== "done" &&
        game.createdAt >= window.start &&
        game.createdAt < window.end,
    );
    // Normally wait for overtime to finish. After two hours, stop letting a
    // single stuck board block the event's trophies forever.
    if (stillPlaying && now < window.end + 2 * 60 * 60_000) continue;

    const standings = aggregateCanopyGames(eventGames);
    let failed = false;
    for (const entry of standings) {
      if (entry.games < CANOPY_MIN_GAMES_FOR_AWARDS) continue;
      const awards = [{ badgeId: "canopy_player", eventId }];
      const placement = placementFor(standings, entry);
      if (placement === "first") awards.push({ badgeId: "canopy_champion", eventId });
      else if (placement === "second") awards.push({ badgeId: "canopy_runner_up", eventId });
      else if (placement === "third") awards.push({ badgeId: "canopy_third", eventId });
      if (entry.rank <= 10) awards.push({ badgeId: "canopy_finalist", eventId });
      const ok = await awardAchievements(entry.userId, awards)
        .then(() => true)
        .catch(() => false);
      if (!ok) failed = true;
    }
    if (!failed) finalizedCanopyEvents.add(eventId);
  }
}

export async function getCanopyProfileForUser(userId: string): Promise<CanopyProfile> {
  await finalizeCanopyAchievements().catch(() => null);
  const event = getCanopyEvent();
  const allGames = await listCanopyGames();
  const eventGames = allGames.filter((game) => game.canopyEventId === event.id);
  const standings = aggregateCanopyGames(eventGames);
  const current = standings.find((entry) => entry.userId === userId);
  return profileFor(allGames, userId, current);
}

export async function getCanopyStatus(userId?: string): Promise<CanopyStatus> {
  await finalizeCanopyAchievements().catch(() => null);
  const event = getCanopyEvent();
  const allGames = await listCanopyGames();
  const eventGames = allGames.filter((game) => game.canopyEventId === event.id);
  const scored = aggregateCanopyGames(eventGames);
  const seeks = await listActiveSeeks(userId, { canopyOnly: true });
  const now = Date.now();
  const freshQueue = seeks.filter(
    (seek) => seek.canopyEventId === event.id && isFreshQueueSeek(seek, now),
  );
  const standings = addWaitingPlayers(scored, freshQueue, event.id);
  const current = userId ? scored.find((entry) => entry.userId === userId) : undefined;
  const activeGame = userId
    ? allGames.find(
        (game) =>
          game.canopyEventId &&
          game.status !== "done" &&
          (game.playerOne.userId === userId || game.playerTwo.userId === userId),
      )
    : undefined;
  const eventWindow = canopyEventWindow(event.id);
  const liveGames = eventWindow
    ? eventGames.filter(
        (game) =>
          game.status === "live" &&
          game.createdAt >= eventWindow.start &&
          game.createdAt < eventWindow.end &&
          game.playerOne.userId &&
          game.playerTwo.userId &&
          !game.playerOne.botId &&
          !game.playerTwo.botId,
      )
    : [];
  const queued =
    !activeGame &&
    Boolean(userId) &&
    freshQueue.some((seek) => seek.creatorUserId === userId);
  const playerCount = new Set([
    ...scored.map((entry) => entry.userId),
    ...liveGames.flatMap((game) => [game.playerOne.userId, game.playerTwo.userId]),
    ...freshQueue.map((seek) => seek.creatorUserId),
  ]).size;

  return {
    event,
    standings,
    profile: profileFor(allGames, userId, current),
    playerCount,
    queuedCount: uniqueQueueCount(freshQueue, event.id),
    queued,
    activeGameId: activeGame?.id ?? null,
    gameCount: eventGames.filter(isScoredCanopyGame).length,
    liveGameCount: liveGames.length,
    lastEvent: lastCompletedEvent(allGames, event.id, now),
  };
}

export async function joinCanopyQueue(user: PublicUser): Promise<CanopyQueueResult> {
  const event = getCanopyEvent();
  if (!event.joinable) return { status: "closed", event };

  const matched = await findMatchedSeekForUser(user.id);
  if (matched?.matchedGameId) {
    await leaveCanopyQueue(user.id).catch(() => null);
    return { status: "matched", gameId: matched.matchedGameId };
  }

  const allGames = await listCanopyGames();
  const activeGame = allGames.find(
    (game) =>
      game.canopyEventId &&
      game.status !== "done" &&
      (game.playerOne.userId === user.id || game.playerTwo.userId === user.id),
  );
  if (activeGame) {
    // Clear any orphaned queue entry before returning to the live board.
    await leaveCanopyQueue(user.id).catch(() => null);
    return { status: "matched", gameId: activeGame.id };
  }

  const otherLiveGame = (await listUserActiveGames(user.id)).find(
    (game) => game.status === "live" && !game.canopyEventId,
  );
  if (otherLiveGame) {
    return {
      status: "error",
      error: "Finish your current game before entering the Canopy.",
    };
  }

  const seeks = await listActiveSeeks(user.id, { includeCanopy: true });
  const normalSeek = seeks.find(
    (seek) => !seek.canopyEventId && seek.creatorUserId === user.id,
  );
  if (normalSeek) {
    return {
      status: "error",
      error: "You have an open table. Cancel it before joining the Canopy.",
    };
  }

  const eventGames = allGames.filter((game) => game.canopyEventId === event.id);
  const standings = aggregateCanopyGames(eventGames);
  const current = standings.find((entry) => entry.userId === user.id);
  const profile = profileFor(allGames, user.id, current);
  const now = Date.now();
  const own = seeks.find(
    (seek) => seek.canopyEventId === event.id && seek.creatorUserId === user.id,
  );
  const currentWins = current ? current.wins + current.draws * 0.5 : 0;
  const myRating = pickRating(user, "CSW24", CANOPY_GAME_MINUTES);

  const ensureSeek = async (): Promise<OpenSeekRecord> => {
    if (own && now - own.createdAt < QUEUE_REFRESH_MS) return own;
    // Replacing a stale open seek is the heartbeat that keeps the queue entry
    // alive without an extra table or mutation.
    return await createOpenSeek(user, {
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

  if (!event.live) {
    const queuedSeek = await ensureSeek();
    const queueSeekList = [
      ...seeks.filter(
        (seek) => seek.canopyEventId === event.id && isFreshQueueSeek(seek, now),
      ),
      queuedSeek,
    ];
    return {
      status: "waiting",
      event,
      profile,
      playerCount: new Set([
        ...standings.map((entry) => entry.userId),
        ...queueSeekList.map((seek) => seek.creatorUserId),
      ]).size,
      queuedCount: uniqueQueueCount(queueSeekList, event.id),
    };
  }

  const fresh = seeks.filter((seek) => isFreshQueueSeek(seek, now));
  const candidates = fresh
    .filter(
      (seek) =>
        seek.canopyEventId === event.id &&
        seek.creatorUserId !== user.id &&
        !seek.targetUserId &&
        // One deterministic initiator per pair, so two clients cannot claim
        // each other's tables and create two games at once.
        user.id < seek.creatorUserId,
    )
    .sort((a, b) => {
      const aGap = Math.abs((a.canopyWins ?? 0) - currentWins);
      const bGap = Math.abs((b.canopyWins ?? 0) - currentWins);
      if (aGap !== bGap) return aGap - bGap;
      return Math.abs(a.rating - myRating) - Math.abs(b.rating - myRating);
    });

  for (const candidate of candidates.slice(0, 3)) {
    const accepted = await acceptOpenSeek(candidate.id, user, { allowCanopy: true });
    if (accepted.ok) {
      // The acceptor may have created a waiting seek before this match.
      await leaveCanopyQueue(user.id).catch(() => null);
      return { status: "matched", gameId: accepted.gameId };
    }
  }

  // A concurrent request may have paired this player while the candidate
  // claims were being attempted. Never leave a second queue entry behind.
  const activeAfter = (await listCanopyGames()).find(
    (game) =>
      game.canopyEventId &&
      game.status !== "done" &&
      (game.playerOne.userId === user.id || game.playerTwo.userId === user.id),
  );
  if (activeAfter) {
    await leaveCanopyQueue(user.id).catch(() => null);
    return { status: "matched", gameId: activeAfter.id };
  }

  const queuedSeek = await ensureSeek();
  const queuedSeeks = [...fresh, queuedSeek];
  return {
    status: "waiting",
    event,
    profile,
    playerCount: new Set([
      ...standings.map((entry) => entry.userId),
      ...queuedSeeks.map((seek) => seek.creatorUserId),
    ]).size,
    queuedCount: uniqueQueueCount(queuedSeeks, event.id),
  };
}

export async function leaveCanopyQueue(userId: string): Promise<void> {
  const seeks = await listActiveSeeks(userId, { canopyOnly: true });
  const mine = seeks.filter(
    (seek) => seek.canopyEventId && seek.creatorUserId === userId,
  );
  await Promise.all(
    mine.map((seek: OpenSeekRecord) => cancelOpenSeek(seek.id, userId).catch(() => false)),
  );
}
