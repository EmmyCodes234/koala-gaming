import crypto from "crypto";
import { api } from "../../convex/_generated/api";
import { Board } from "@/lib/ackee/board";
import { ARENA_MATCHUPS, arenaSlotForAlias } from "@/lib/arena";
import {
  appendArenaResult,
  emptyArenaSummary,
  type ArenaGameResult,
  type ArenaSummary,
} from "@/lib/arena";
import { LETTER_SCORES, TilePlacement, TILE_BAG_DISTRIBUTION } from "@/lib/ackee/constants";
import { chooseAckeeBotMove, chooseAckeeBotMoveAsync, estimateBotThinkMs } from "@/lib/ackee/search";
import { validateHumanPlacement } from "@/lib/ackee/validator";
import { getDefaultAvatarUrl } from "@/lib/countries";
import { formatHHMM } from "@/lib/date";
import { DEFAULT_RATING, eloDelta, RATING_K_FACTOR } from "@/lib/elo";
import { computeOvertimeMinutes, OVERTIME_MAX_SEC, OVERTIME_PENALTY_PER_MIN } from "@/lib/clock";
import {
  getRatingBucket,
  isChallengeRule,
  type ChallengeRule,
  type RatingBucketKey,
} from "@/lib/gameFormat";
import { alphagramRack } from "@/lib/rack";
import { findFreshLiveGameForUser, isPlayerActivityFresh } from "@/lib/playerActivity";
import { getBotById, KOALA_BOTS } from "@/lib/scrabbleData";
import { isSantaSeriesId, santaSeriesProgress } from "@/lib/santa";
import { DictionaryName, getAckeeEvaluator, getKwgLexicon } from "./ackeePool";
import type { KoachAnalysis } from "@/lib/koach";
import { adjustUserRatingBy, getPrivateUserByHandle, getUserById, PublicUser } from "./authStore";
import { convexMutation, convexQuery } from "./convex";
import { sendKoalaEmailBackground } from "./email/resend";
import { buildRematchEmail } from "./email/templates";

export interface RackTile {
  id: string;
  letter: string;
  points: number;
}

export interface BoardTile {
  letter: string;
  points: number;
  isBlank?: boolean;
  locked: boolean;
  turnPlayed?: number;
}

export type BoardMap = Record<string, BoardTile>;

export interface MoveLogItem {
  turn: number;
  playerIndex: 0 | 1;
  playerName: string;
  playerHandle: string;
  avatarUrl: string;
  coord: string;
  word: string;
  hookedWord: string;
  rackStr: string;
  prevScore: number;
  points: number;
  totalScore: number;
  clockSecAfter: number;
  kind: "play" | "swap" | "pass" | "challenge" | "overtime";
  tilesPlaced?: TilePlacement[];
  wordsFormed?: string[];
  invalidWords?: string[];
  challenged?: boolean;
  challengeResult?: "upheld" | "denied";
  p1ScoreAfter?: number;
  p2ScoreAfter?: number;
  p1RackAfter?: string;
  p2RackAfter?: string;
  bagCountAfter?: number;
  bagLettersAfter?: string[];
  /** Letters drawn from the bag on this play, for exact challenge undo. */
  drawnLetters?: string[];
  time: string;
}

export interface ChatItem {
  id: string;
  sender: string;
  handle: string;
  avatarUrl: string;
  countryCode: string;
  badge?: string;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  text: string;
  time: string;
  createdAt: number;
}

export interface SeatPlayer {
  userId?: string;
  botId?: string;
  name: string;
  handle: string;
  avatarUrl: string;
  countryCode: string;
  rating: number;
  score: number;
  clockSec: number;
  overtimeMinutesApplied?: number;
  /** Highest earned badge, shown beside the player in the game HUD. */
  highestBadgeId?: string;
  /** Snapshot at seat creation: one of the founding 116. */
  isFoundingPlayer?: boolean;
  rack: RackTile[];
}

export interface TournamentGameMeta {
  tournamentId: string;
  slug: string;
  name: string;
  roundNumber: number;
  tableNumber: number;
  tableId: string;
}

import type { VegasTerms } from "@/lib/vegasScorecard";

export interface BoutGameMeta {
  boutId: string;
  boutGameId: string;
  gameNumber: number;
}

export interface StoredGameRecord {
  id: string;
  mode: "bot" | "friend" | "seek" | "arena" | "tournament";
  dictionary: DictionaryName;
  minutesPerSide: number;
  challengeRule: ChallengeRule;
  rated: boolean;
  status: "waiting" | "live" | "done";
  winnerIndex?: 0 | 1 | "draw";
  endReason?: string;
  turnIndex: 0 | 1;
  turnCount: number;
  consecutivePasses: number;
  playerOne: SeatPlayer;
  playerTwo: SeatPlayer;
  bag: string[];
  board: BoardMap;
  lastWordKeys: string[];
  moves: MoveLogItem[];
  playerChat: ChatItem[];
  crowdComments: ChatItem[];
  viewerCount: number;
  activeViewers?: Record<string, number>;
  arenaSlot?: number;
  /** All-time Santa vs Dropbear ledger, carried forward on the live arena board. */
  arenaSummary?: ArenaSummary;
  /** When set, this game belongs to a Koala tournament table. */
  tournamentMeta?: TournamentGameMeta;
  /** When set, this game is one game of a Koala Vegas bout. */
  boutMeta?: BoutGameMeta;
  /** Vegas scoring on: Biggies tracked, spectator racks hidden. */
  vegasScoring?: boolean;
  vegasTerms?: VegasTerms;
  initialP1Rack?: string;
  initialP2Rack?: string;
  botThinkStartedAt?: number | null;
  botThinkUntil?: number | null;
  createdAt: number;
  updatedAt: number;
  lastAutoTickAt: number;
  /** When the current player's clock started; server-authoritative timing. */
  turnStartedAt?: number;
  /** Max overtime in seconds before losing on time (default 300 = 5 min). */
  overtimeMaxSec?: number;
  /** Per-turn time increment in seconds (0-60). */
  incrementSec?: number;
  /** Ready handshake state for 2-player human matches before Turn 1 clock starts. */
  readySeats?: [boolean, boolean];
  /** Pending mutual abort request from seat 0 or 1. */
  abortRequestedBy?: 0 | 1;
  /** Last casual time-gift timestamp, throttled to avoid clock abuse. */
  lastTimeGiftAt?: number;
  /** Ratings have already been applied for this finished game; prevents double Elo. */
  ratedFinalized?: boolean;
  p1RatingBefore?: number;
  p1RatingAfter?: number;
  p1RatingDelta?: number;
  p2RatingBefore?: number;
  p2RatingAfter?: number;
  p2RatingDelta?: number;
  /** When crew corrections last replaced this game's applied Elo deltas. */
  ratingsCorrectedAt?: number;
  /** High-entropy invite token for friend/waiting games. */
  inviteToken?: string;
  /** Final outplay awaiting the opponent's challenge window. */
  pendingOutplay?: boolean;
  /** Shared series identifier across rematches between two sides. */
  seriesId?: string;
  seriesGameNumber?: number;
  /** Linked rematch game ID created from this finished match. */
  rematchGameId?: string;
  /** Swap creator/joiner seating on friend rematch join to alternate starts. */
  swapSeatsOnJoin?: boolean;
  /** Intended rematch opponent userId (authorizes one-click rematch join). */
  rematchTargetUserId?: string;
  /** Cached Koach plain-English post-game analyses keyed by seat index ("0" | "1"). */
  koachReports?: Partial<Record<"0" | "1", KoachAnalysis>>;
  /** Tiles drawn on a move, for exact challenge undo. */
  // (tracked on individual move entries)
}

export interface ClientGameView {
  id: string;
  mode: StoredGameRecord["mode"];
  dictionary: DictionaryName;
  minutesPerSide: number;
  challengeRule: StoredGameRecord["challengeRule"];
  rated: boolean;
  status: StoredGameRecord["status"];
  winnerIndex?: 0 | 1 | "draw";
  endReason?: string;
  turnIndex: 0 | 1;
  turnCount: number;
  consecutivePasses: number;
  /** Opponent just played out; this seat must pass to finish, or challenge. */
  pendingOutplay: boolean;
  viewerSeat: 0 | 1 | "spectator";
  /** True when the viewer is annotating this tournament table's physical game. */
  isAnnotator?: boolean;
  playerOne: Omit<SeatPlayer, "rack"> & { rack: RackTile[]; rackCount: number };
  playerTwo: Omit<SeatPlayer, "rack"> & { rack: RackTile[]; rackCount: number };
  bagCount: number;
  unseenCount: number;
  unseenLetters: string[];
  initialP1Rack?: string;
  initialP2Rack?: string;
  isBotThinking: boolean;
  botThinkUntil: number | null;
  board: BoardMap;
  lastWordKeys: string[];
  moves: MoveLogItem[];
  playerChat: ChatItem[];
  crowdComments: ChatItem[];
  viewerCount: number;
  /** Named registered viewers currently watching (watch mode only). */
  activeViewers?: { handle: string; name: string; avatarUrl: string; countryCode: string }[];
  nextArenaMatchId?: string | null;
  tournamentMeta?: TournamentGameMeta;
  boutMeta?: BoutGameMeta;
  vegasScoring?: boolean;
  vegasTerms?: VegasTerms;
  inviteToken?: string;
  overtimeMaxSec?: number;
  incrementSec?: number;
  readySeats?: [boolean, boolean];
  abortRequestedBy?: 0 | 1;
  p1RatingBefore?: number;
  p1RatingAfter?: number;
  p1RatingDelta?: number;
  p2RatingBefore?: number;
  p2RatingAfter?: number;
  p2RatingDelta?: number;
  seriesId?: string;
  seriesGameNumber?: number;
  rematchGameId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LobbyWatchCard {
  id: string;
  mode: StoredGameRecord["mode"];
  arenaSlot: number | null;
  dictionary: DictionaryName;
  minutesPerSide: number;
  status: StoredGameRecord["status"];
  playerOne: {
    name: string;
    handle: string;
    avatarUrl: string;
    countryCode: string;
    rating: number;
    score: number;
  };
  playerTwo: {
    name: string;
    handle: string;
    avatarUrl: string;
    countryCode: string;
    rating: number;
    score: number;
  };
  lastMoveWord?: string;
  lastMovePoints?: number;
  viewerCount: number;
  board: BoardMap;
  lastWordKeys: string[];
  updatedAt: number;
}

export interface PlayerActivitySeat {
  name: string;
  handle: string;
  avatarUrl: string;
  countryCode: string;
  rating: number;
  score: number;
  isBot: boolean;
  isFoundingPlayer?: boolean;
}

export interface PlayerActivityGame {
  id: string;
  mode: StoredGameRecord["mode"];
  dictionary: DictionaryName;
  minutesPerSide: number;
  rated: boolean;
  status: "waiting" | "live";
  turnIndex: 0 | 1;
  moveCount: number;
  viewerCount: number;
  updatedAt: number;
  playerOne: PlayerActivitySeat;
  playerTwo: PlayerActivitySeat;
}

export type PlayerActivity =
  | { kind: "playing"; game: PlayerActivityGame }
  | { kind: "watching"; game: PlayerActivityGame }
  | { kind: "idle" };

export interface PlayerActivitySnapshot {
  online: boolean;
  activity: PlayerActivity;
}

function createShuffledBag(): string[] {
  const bag: string[] = [];
  for (const [ch, count] of Object.entries(TILE_BAG_DISTRIBUTION)) {
    for (let i = 0; i < count; i++) bag.push(ch);
  }
  for (let i = bag.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function drawTiles(bag: string[], count: number, prefix: string): { drawn: RackTile[]; remaining: string[] } {
  const take = Math.min(count, bag.length);
  const drawn = bag.slice(0, take).map((ch, idx) => ({
    id: `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${idx}`,
    letter: ch,
    points: LETTER_SCORES[ch] ?? 0,
  }));
  return { drawn: alphagramRack(drawn), remaining: bag.slice(take) };
}

function rackPointSum(rack: RackTile[]): number {
  return rack.reduce((sum, t) => sum + (t.letter === "?" ? 0 : (LETTER_SCORES[t.letter] ?? 0)), 0);
}

const VIEWER_TTL_MS = 25_000;

const VIEWER_PROFILE_TTL_MS = 15_000;
const viewerProfileCache = new Map<
  string,
  {
    at: number;
    profiles: { handle: string; name: string; avatarUrl: string; countryCode: string }[];
  }
>();

/** Resolve registered spectator identities, cached briefly to avoid per-poll lookups. */
async function resolveActiveViewerProfiles(
  game: StoredGameRecord,
): Promise<{ handle: string; name: string; avatarUrl: string; countryCode: string }[]> {
  const cached = viewerProfileCache.get(game.id);
  if (cached && Date.now() - cached.at < VIEWER_PROFILE_TTL_MS) return cached.profiles;
  const { map } = pruneViewersMap(game.activeViewers);
  const userIds = Object.keys(map)
    .filter((k) => k.startsWith("u:"))
    .map((k) => k.slice(2))
    .slice(0, 8);
  const users = await Promise.all(
    userIds.map((uid) => getUserById(uid).catch(() => null)),
  );
  const profiles = users
    .filter((u): u is PublicUser => Boolean(u))
    .map((u) => ({
      handle: u.handle,
      name: u.fullName,
      avatarUrl: u.avatarUrl,
      countryCode: u.countryCode,
    }));
  viewerProfileCache.set(game.id, { at: Date.now(), profiles });
  return profiles;
}

function pruneViewersMap(
  activeViewers: Record<string, number> | undefined,
  now = Date.now(),
): { map: Record<string, number>; count: number } {
  const next: Record<string, number> = {};
  if (activeViewers) {
    for (const [k, ts] of Object.entries(activeViewers)) {
      if (typeof ts === "number" && now - ts < VIEWER_TTL_MS) {
        next[k] = ts;
      }
    }
  }
  return { map: next, count: Object.keys(next).length };
}

export function pickRating(user: PublicUser, dictionary: DictionaryName, minutes: number): number {
  return user.ratings[getRatingBucket(dictionary, minutes)];
}

function makePlayerSeatFromUser(
  user: PublicUser,
  minutes: number,
  dictionary: DictionaryName = "CSW24",
): Omit<SeatPlayer, "rack"> {
  return {
    userId: user.id,
    name: user.fullName,
    handle: user.handle,
    avatarUrl: user.avatarUrl,
    countryCode: user.countryCode,
    rating: pickRating(user, dictionary, minutes),
    score: 0,
    clockSec: minutes * 60,
    ...(user.highestBadgeId ? { highestBadgeId: user.highestBadgeId } : {}),
    ...(user.isFoundingPlayer ? { isFoundingPlayer: true } : {}),
  };
}

function makeOpenSeatPlaceholder(minutes: number): Omit<SeatPlayer, "rack"> {
  return {
    name: "Waiting for opponent...",
    handle: "open-seat",
    avatarUrl: getDefaultAvatarUrl("open-seat"),
    countryCode: "NG",
    rating: DEFAULT_RATING,
    score: 0,
    clockSec: minutes * 60,
  };
}

function makeBotSeat(botId: string, minutes: number): Omit<SeatPlayer, "rack"> {
  const bot = getBotById(botId);
  return {
    botId: bot.id,
    name: bot.name,
    handle: bot.handle,
    avatarUrl: bot.avatarUrl,
    countryCode: bot.countryCode,
    rating: bot.rating,
    score: 0,
    clockSec: minutes * 60,
  };
}

export interface GameMeta {
  id: string;
  status: StoredGameRecord["status"];
  mode: StoredGameRecord["mode"];
  arenaSlot: number | null;
  playerOneUserId: string | null;
  playerTwoUserId: string | null;
  updatedAt: number;
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Convex persistence. Convex is the system of record; the rules engine runs
// here in Node because it needs the KWG/KLV lexicons and CPU-heavy bot search.
// ---------------------------------------------------------------------------

async function listAllGames(): Promise<StoredGameRecord[]> {
  return await convexQuery<StoredGameRecord[]>(api.games.listAll, {});
}

async function getGameById(id: string): Promise<StoredGameRecord | null> {
  return await convexQuery<StoredGameRecord | null>(api.games.getRaw, { id });
}

async function listArenaGames(): Promise<StoredGameRecord[]> {
  if (!ARENA_ENABLED) return [];
  return await convexQuery<StoredGameRecord[]>(api.games.listArena, {});
}

async function listLiveGames(): Promise<StoredGameRecord[]> {
  return await convexQuery<StoredGameRecord[]>(api.games.listLive, {});
}

async function listUserGames(userId: string): Promise<StoredGameRecord[]> {
  return await convexQuery<StoredGameRecord[]>(api.games.listUserGames, { userId });
}

/** Full stored records for a user's recent games (used to compute series scope server-side). */
export async function listStoredGamesByUser(userId: string): Promise<StoredGameRecord[]> {
  return listUserGames(userId);
}

export async function listUserActiveGames(userId: string): Promise<StoredGameRecord[]> {
  return await convexQuery<StoredGameRecord[]>(api.games.listUserActive, { userId });
}

/** Thrown when a creation would seat a player in a second live game. */
export class LiveGameExistsError extends Error {
  readonly gameId: string;
  constructor(gameId: string) {
    super("Player already has a live game.");
    this.name = "LiveGameExistsError";
    this.gameId = gameId;
  }
}

/**
 * Serializes game creation per creator so concurrent double-submits (double
 * clicks, two tabs, retry storms) cannot both pass the single-live check.
 * The server is a single process, so an in-memory chain is authoritative.
 */
const userGameChains = new Map<string, Promise<unknown>>();
export function enqueueUserGameTask<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const prev = userGameChains.get(userId) ?? Promise.resolve();
  const run = prev.then(task, task);
  userGameChains.set(
    userId,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

/** The fresh live game this user is already seated in, if any. */
export async function findLiveGameForUser(userId: string): Promise<StoredGameRecord | null> {
  const games = await listUserActiveGames(userId).catch(() => [] as StoredGameRecord[]);
  return findFreshLiveGameForUser(games, userId);
}

function toActivitySeat(player: SeatPlayer): PlayerActivitySeat {
  return {
    name: player.name,
    handle: player.handle,
    avatarUrl: player.avatarUrl,
    countryCode: player.countryCode,
    rating: player.rating,
    score: player.score,
    isBot: Boolean(player.botId),
    ...(player.isFoundingPlayer ? { isFoundingPlayer: true } : {}),
  };
}

function toActivityGame(game: StoredGameRecord, now: number): PlayerActivityGame {
  return {
    id: game.id,
    mode: game.mode,
    dictionary: game.dictionary,
    minutesPerSide: game.minutesPerSide,
    rated: game.rated,
    status: game.status === "waiting" ? "waiting" : "live",
    turnIndex: game.turnIndex,
    moveCount: game.moves.length,
    viewerCount: pruneViewersMap(game.activeViewers, now).count,
    updatedAt: game.updatedAt,
    playerOne: toActivitySeat(game.playerOne),
    playerTwo: toActivitySeat(game.playerTwo),
  };
}

/**
 * The live board this registered player is currently watching, if any. The
 * spectator heartbeat is keyed `u:<userId>` on each game, so this is one read
 * over the live tables rather than a per-profile write.
 */
export async function findWatchedGameForUser(
  userId: string,
  now = Date.now(),
): Promise<PlayerActivityGame | null> {
  const games = await listLiveGames().catch(() => [] as StoredGameRecord[]);
  let best: StoredGameRecord | null = null;
  for (const game of games) {
    const seen = game.activeViewers?.[`u:${userId}`];
    if (typeof seen !== "number" || now - seen >= VIEWER_TTL_MS) continue;
    if (!best || game.updatedAt > best.updatedAt) best = game;
  }
  return best ? toActivityGame(best, now) : null;
}

/**
 * What a registered player is doing right now: seated at a live/waiting table,
 * watching another live board, or online with nothing open. Used by the player
 * profile page and the board HUD player card.
 */
export async function getPlayerActivitySnapshot(
  userId: string,
  online: boolean,
): Promise<PlayerActivitySnapshot> {
  // Presence is authoritative. A stale non-done game used to make an offline
  // player look like they were playing forever; never infer presence from a
  // table the player may have abandoned hours ago.
  if (!online) {
    return { online: false, activity: { kind: "idle" } };
  }

  const now = Date.now();
  const activeGames = await listUserActiveGames(userId).catch(
    () => [] as StoredGameRecord[],
  );

  const seated = activeGames
    .filter((g) => g.playerOne.userId === userId || g.playerTwo.userId === userId)
    .filter((g) =>
      isPlayerActivityFresh(
        {
          status: g.status === "waiting" ? "waiting" : "live",
          minutesPerSide: g.minutesPerSide,
          updatedAt: Math.max(g.updatedAt, g.turnStartedAt ?? 0),
        },
        now,
      ),
    )
    .sort((a, b) => {
      const aLive = a.status === "live" ? 0 : 1;
      const bLive = b.status === "live" ? 0 : 1;
      return aLive - bLive || b.updatedAt - a.updatedAt;
    })[0];
  if (seated) {
    return { online: true, activity: { kind: "playing", game: toActivityGame(seated, now) } };
  }

  const watched = await findWatchedGameForUser(userId, now).catch(() => null);
  if (watched) {
    return { online: true, activity: { kind: "watching", game: watched } };
  }

  return { online, activity: { kind: "idle" } };
}


async function putGame(game: StoredGameRecord, expectedUpdatedAt?: number): Promise<void> {
  await convexMutation(api.games.put, { game, expectedUpdatedAt });
  if (game.status === "live" || game.status === "done") {
    void import("./push")
      .then(({ notifyGameStateChanged }) => notifyGameStateChanged(game))
      .catch((err) => console.error("[push] game notify failed", err));
  }
  if (game.status === "done" && game.tournamentMeta) {
    // Filing (table slip + standings recompute) must not block the move
    // response: the finishing player's board settles from the game write
    // itself, and filing is idempotent per game (recordTableResult dedupes
    // by gameId; crew slips are never overwritten), so fire-and-forget here
    // keeps the final move instant while standings catch up ~1s later.
    const snapshot = game;
    void (async () => {
      const { recordTournamentGameResult } = await import("./tournamentStore");
      await recordTournamentGameResult(snapshot);
    })().catch((err) => {
      console.error("Failed to file tournament score slip:", err);
    });
  }
}

function isOccConflict(err: unknown): boolean {
  return /OCC_CONFLICT/.test(String((err as Error)?.message ?? err));
}

/**
 * Settle a still-live board game after a director decision (forfeit/void/
 * manual result) on its tournament table: marks the game done with the
 * director's outcome so players' boards close instead of playing on under
 * a superseded table result. No rating deltas are applied here -- the
 * director correction path owns rating reversal, and the crew-slip guard
 * in recordTournamentGameResult keeps the auto-record from overwriting.
 */
export async function settleLiveGameForDirectorDecision(
  gameId: string,
  winnerIndex: 0 | 1 | null,
  endReason: string,
): Promise<void> {
  if (!gameId) return;
  const game = await getStoredGameById(gameId).catch(() => null);
  if (!game || game.status !== "live") return;
  await putGame(
    {
      ...game,
      status: "done",
      winnerIndex: winnerIndex === null ? undefined : winnerIndex,
      endReason,
      updatedAt: Date.now(),
    },
    game.updatedAt,
  ).catch(() => null);
}

async function putGames(games: StoredGameRecord[]): Promise<void> {
  if (games.length === 0) return;
  if (games.length === 1) {
    await putGame(games[0]);
    return;
  }
  await convexMutation(api.games.putMany, { games });
}

async function deleteGames(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await convexMutation(api.games.remove, { ids });
}

const ARENA_SLOTS = ARENA_MATCHUPS.map((s) => s.slot);
const ARENA_LEGACY_IDS = ARENA_MATCHUPS.map((s) => s.aliasId);
// The arena is on by default. Set KOALA_ARENA_ENABLED=0 to pause it.
const ARENA_ENABLED = process.env.KOALA_ARENA_ENABLED !== "0";
const ARENA_LOBBY_MIN_INTERVAL_MS = (() => {
  const raw = Number(process.env.KOALA_ARENA_SYNC_MS);
  return Number.isFinite(raw) && raw >= 5_000 ? raw : 20_000;
})();
let arenaInFlight: Promise<StoredGameRecord[]> | null = null;

function arenaSeatKey(game: StoredGameRecord): string {
  return [game.playerOne.botId, game.playerTwo.botId].sort().join("|");
}
let lastArenaSyncAt = 0;

async function listLiveArenaGames(
  slots: number[] = ARENA_SLOTS,
  legacyIds: string[] = ARENA_LEGACY_IDS,
): Promise<StoredGameRecord[]> {
  return await convexQuery<StoredGameRecord[]>(api.games.listLiveArena, { slots, legacyIds });
}

function buildSnapshotMeta(g: StoredGameRecord) {
  return {
    p1ScoreAfter: g.playerOne.score,
    p2ScoreAfter: g.playerTwo.score,
    p1RackAfter: g.playerOne.rack.map((t) => t.letter).join(""),
    p2RackAfter: g.playerTwo.rack.map((t) => t.letter).join(""),
    bagCountAfter: g.bag.length,
    bagLettersAfter: [...g.bag].sort(),
  };
}

function scheduleBotThink(g: StoredGameRecord): StoredGameRecord {
  if (g.status !== "live") {
    return { ...g, botThinkStartedAt: null, botThinkUntil: null };
  }
  const active = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
  if (!active.botId) {
    return { ...g, botThinkStartedAt: null, botThinkUntil: null };
  }
  const now = Date.now();
  const thinkMs = estimateBotThinkMs({
    botId: active.botId,
    mode: g.mode === "tournament" ? "seek" : g.mode,
    bagCount: g.bag.length,
    moveCount: g.moves.length,
    clockSec: active.clockSec,
  });
  return {
    ...g,
    botThinkStartedAt: now,
    botThinkUntil: now + thinkMs,
  };
}

function createFreshArenaGame(
  spec: (typeof ARENA_MATCHUPS)[number],
  arenaSummary?: ArenaSummary,
): StoredGameRecord {
  const full = createShuffledBag();
  const d1 = drawTiles(full, 7, "a1");
  const d2 = drawTiles(d1.remaining, 7, "a2");
  const now = Date.now();
  const uid = Math.random().toString(36).slice(2, 6);

  return {
    id: `arena${spec.slot}_${now}_${uid}`,
    arenaSlot: spec.slot,
    ...(arenaSummary ? { arenaSummary } : {}),
    mode: "arena",
    dictionary: spec.dict,
    minutesPerSide: spec.minutes,
    challengeRule: "void",
    rated: false,
    status: "live",
    turnIndex: 0,
    turnCount: 1,
    consecutivePasses: 0,
    playerOne: { ...makeBotSeat(spec.bot1, spec.minutes), rack: d1.drawn },
    playerTwo: { ...makeBotSeat(spec.bot2, spec.minutes), rack: d2.drawn },
    bag: d2.remaining,
    initialP1Rack: d1.drawn.map((t) => t.letter).join(""),
    initialP2Rack: d2.drawn.map((t) => t.letter).join(""),
    board: {},
    lastWordKeys: [],
    moves: [],
    playerChat: [],
    crowdComments: [],
    viewerCount: 0,
    activeViewers: {},
    botThinkStartedAt: null,
    botThinkUntil: null,
    createdAt: now,
    updatedAt: now,
    lastAutoTickAt: now - 3500,
  };
}

async function applyBotMoveInternal(game: StoredGameRecord): Promise<StoredGameRecord> {
  if (game.status !== "live") return game;
  const activeSeatIdx = game.turnIndex;
  const mover = activeSeatIdx === 0 ? game.playerOne : game.playerTwo;
  const opp = activeSeatIdx === 0 ? game.playerTwo : game.playerOne;
  if (!mover.botId) return game;

  // Handle pending outplay challenge window when opponent played out under double/five rules.
  if (game.pendingOutplay) {
    const nextOutplay: StoredGameRecord = {
      ...game,
      board: { ...game.board },
      playerOne: { ...game.playerOne, rack: [...game.playerOne.rack] },
      playerTwo: { ...game.playerTwo, rack: [...game.playerTwo.rack] },
      moves: [...game.moves],
    };
    const last = [...nextOutplay.moves].reverse().find((m) => m.kind === "play");
    const lastMover = last?.playerIndex === 0 ? nextOutplay.playerOne : nextOutplay.playerTwo;
    if (last && !last.challenged && (last.invalidWords?.length ?? 0) > 0) {
      restoreChallengedPlay(nextOutplay, last, lastMover);
      last.challenged = true;
      last.challengeResult = "upheld";
      last.points = 0;
      last.totalScore = lastMover.score;
      last.word = `${last.word} (Challenged!)`;
      nextOutplay.turnIndex = activeSeatIdx;
      nextOutplay.turnCount += 1;
      nextOutplay.turnStartedAt = Date.now();
      nextOutplay.updatedAt = Date.now();
      nextOutplay.lastWordKeys = [];
      nextOutplay.pendingOutplay = false;
      Object.assign(last, buildSnapshotMeta(nextOutplay));
      return nextOutplay.mode === "arena" ? scheduleBotThink(nextOutplay) : nextOutplay;
    }
    return await finalizeOutplay(nextOutplay);
  }

  const kwg = getKwgLexicon(game.dictionary);
  const withKlv = mover.botId !== "dozey" && mover.botId !== "pebble";
  const evaluator = getAckeeEvaluator(game.dictionary, withKlv);
  const ackeeBoard = Board.fromRecord(game.board);

  const botRackChars = mover.rack.map((t) => t.letter);
  const oppRackChars = opp.rack.map((t) => t.letter);
  const prevScore = mover.score;
  const now = Date.now();
  const elapsedSec = game.botThinkStartedAt
    ? Math.max(1, Math.round((now - game.botThinkStartedAt) / 1000))
    : mover.botId === "dozey" || mover.botId === "pebble"
      ? 2
      : 4;
  const clockAfter = Math.max(5, mover.clockSec - elapsedSec);
  const preRackStr = botRackChars.join("");

  const deadlineMs =
    game.mode === "arena"
      ? mover.botId === "santa"
        ? 1800
        : mover.botId === "dropbear"
          ? 900
          : mover.botId === "gumleaf"
            ? 400
            : mover.botId === "bramble"
              ? 160
              : 50
      : mover.botId === "santa"
        ? 2600
        : mover.botId === "dropbear"
          ? 2000
          : mover.botId === "gumleaf"
            ? 800
            : mover.botId === "bramble"
              ? 260
              : 70;

  // Baloney bluff pacing: recount his past phonies from history (a played
  // word outside the dictionary) so bluffs stay capped and state-dependent.
  let bluffContext: Parameters<typeof chooseAckeeBotMove>[0]["bluffContext"];
  if (mover.botId === "baloney") {
    const botPlayMoves = game.moves.filter(
      (m) => m.kind === "play" && m.playerIndex === activeSeatIdx,
    );
    let phoniesPlayed = 0;
    let turnsSincePhony = 99;
    let lastPhonyCaught = false;
    botPlayMoves.forEach((m, i) => {
      const w = (m.word ?? "").toUpperCase().split(" ")[0];
      if (w.length >= 2 && !kwg.contains(w)) {
        phoniesPlayed += 1;
        turnsSincePhony = botPlayMoves.length - 1 - i;
        lastPhonyCaught = m.challenged === true && m.challengeResult === "upheld";
      }
    });
    bluffContext = {
      ply: game.moves.length,
      phoniesPlayed,
      turnsSincePhony,
      lastPhonyCaught,
    };
  }

  const decision = await chooseAckeeBotMoveAsync({
    botId: mover.botId,
    board: ackeeBoard,
    kwg,
    evaluator,
    botRack: botRackChars,
    oppRack: oppRackChars,
    bag: game.bag,
    scoreSpread: mover.score - opp.score,
    deadlineMs,
    arenaDemon: game.mode === "arena" && mover.botId === "santa",
    bluffContext,
  });

  const next = {
    ...game,
    board: { ...game.board },
    playerOne: { ...game.playerOne, rack: [...game.playerOne.rack] },
    playerTwo: { ...game.playerTwo, rack: [...game.playerTwo.rack] },
    moves: [...game.moves],
    botThinkStartedAt: null,
    botThinkUntil: null,
    updatedAt: now,
    lastAutoTickAt: now,
  };

  const nextMover = activeSeatIdx === 0 ? next.playerOne : next.playerTwo;
  const nextOpp = activeSeatIdx === 0 ? next.playerTwo : next.playerOne;
  nextMover.clockSec = clockAfter;

  if (decision.kind === "pass") {
    next.consecutivePasses += 1;
    next.moves.push({
      turn: next.turnCount,
      playerIndex: activeSeatIdx,
      playerName: nextMover.name,
      playerHandle: nextMover.handle,
      avatarUrl: nextMover.avatarUrl,
      coord: ", ",
      word: "Pass",
      hookedWord: "Pass",
      rackStr: preRackStr,
      prevScore,
      points: 0,
      totalScore: prevScore,
      clockSecAfter: clockAfter,
      kind: "pass",
      ...buildSnapshotMeta(next),
      time: formatHHMM(),
    });
  } else if (decision.kind === "swap") {
    const swapLetters = [...decision.tiles];
    const remainingRack: RackTile[] = [];
    const returnedToBag: string[] = [];

    for (const tile of nextMover.rack) {
      const idx = swapLetters.indexOf(tile.letter);
      if (idx !== -1) {
        swapLetters.splice(idx, 1);
        returnedToBag.push(tile.letter);
      } else {
        remainingRack.push(tile);
      }
    }

    const drawn = drawTiles(next.bag, returnedToBag.length, "swp");
    const newBag = [...drawn.remaining, ...returnedToBag];
    for (let i = newBag.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [newBag[i], newBag[j]] = [newBag[j], newBag[i]];
    }
    next.bag = newBag;
    nextMover.rack = alphagramRack([...remainingRack, ...drawn.drawn]);
    next.consecutivePasses += 1;

    next.moves.push({
      turn: next.turnCount,
      playerIndex: activeSeatIdx,
      playerName: nextMover.name,
      playerHandle: nextMover.handle,
      avatarUrl: nextMover.avatarUrl,
      coord: ", ",
      word: `Exch ${returnedToBag.length}`,
      hookedWord: `Exch ${returnedToBag.join("")}`,
      rackStr: preRackStr,
      prevScore,
      points: 0,
      totalScore: prevScore,
      clockSecAfter: clockAfter,
      kind: "swap",
      ...buildSnapshotMeta(next),
      time: formatHHMM(),
    });
  } else {
    const move = decision.move;
    const playedKeys: string[] = [];
    const remainingRack = [...nextMover.rack];

    for (const tp of move.tilesPlaced) {
      const k = `${tp.r},${tp.c}`;
      next.board[k] = {
        letter: tp.letter,
        points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter] ?? 0),
        isBlank: tp.isBlank,
        locked: true,
        turnPlayed: next.turnCount,
      };
      playedKeys.push(k);

      const target = tp.isBlank ? "?" : tp.letter;
      const rIdx = remainingRack.findIndex((rt) => rt.letter === target);
      if (rIdx !== -1) remainingRack.splice(rIdx, 1);
    }

    const refill = drawTiles(next.bag, Math.max(0, 7 - remainingRack.length), "bot");
    next.bag = refill.remaining;
    nextMover.rack = alphagramRack([...remainingRack, ...refill.drawn]);
    nextMover.score = prevScore + move.score;
    next.lastWordKeys = playedKeys;
    next.consecutivePasses = 0;

    next.moves.push({
      turn: next.turnCount,
      playerIndex: activeSeatIdx,
      playerName: nextMover.name,
      playerHandle: nextMover.handle,
      avatarUrl: nextMover.avatarUrl,
      coord: move.coord,
      word: move.word,
      hookedWord: move.hookedWord,
      rackStr: preRackStr,
      prevScore,
      points: move.score,
      totalScore: nextMover.score,
      clockSecAfter: clockAfter,
      kind: "play",
      tilesPlaced: move.tilesPlaced,
      ...buildSnapshotMeta(next),
      time: formatHHMM(),
    });

    if (next.bag.length === 0 && nextMover.rack.length === 0) {
      const oppLeft = rackPointSum(nextOpp.rack);
      nextMover.score += oppLeft * 2;
      next.status = "done";
      next.endReason = `${nextMover.name} played out (+${oppLeft * 2} rack bonus)`;
      next.winnerIndex =
        next.playerOne.score === next.playerTwo.score
          ? "draw"
          : next.playerOne.score > next.playerTwo.score
            ? 0
            : 1;
      return await finalizeRatings(next);
    }
  }

  if (next.consecutivePasses >= 6) {
    return await finishByPasses(next);
  }

  if ((next.incrementSec ?? 0) > 0) {
    nextMover.clockSec = Math.min(180 * 60, nextMover.clockSec + (next.incrementSec ?? 0));
    const lastEntry = next.moves[next.moves.length - 1];
    if (lastEntry && lastEntry.playerIndex === activeSeatIdx) {
      lastEntry.clockSecAfter = nextMover.clockSec;
    }
  }

  next.turnIndex = activeSeatIdx === 0 ? 1 : 0;
  next.turnCount += 1;
  next.turnStartedAt = now;
  return next.mode === "arena" ? scheduleBotThink(next) : next;
}

async function finishByPasses(game: StoredGameRecord): Promise<StoredGameRecord> {
  const p1Ded = rackPointSum(game.playerOne.rack);
  const p2Ded = rackPointSum(game.playerTwo.rack);
  // No clamping at 0; scores may go negative. Removing clamps avoids flipping a winner.
  game.playerOne.score = game.playerOne.score - p1Ded;
  game.playerTwo.score = game.playerTwo.score - p2Ded;
  game.status = "done";
  game.endReason = "Six consecutive scoreless turns";
  game.winnerIndex =
    game.playerOne.score === game.playerTwo.score
      ? "draw"
      : game.playerOne.score > game.playerTwo.score
        ? 0
        : 1;
  game.updatedAt = Date.now();
  return await finalizeRatings(game);
}

async function finalizeRatings(game: StoredGameRecord): Promise<StoredGameRecord> {
  if (!game.rated || game.mode === "arena") return game;
  if (game.ratedFinalized) return game;
  game.p1RatingBefore = game.playerOne.rating;
  game.p2RatingBefore = game.playerTwo.rating;
  // Never adjust Elo if zero tile plays occurred (e.g. instant resign/abort).
  if (!game.moves.some((m) => m.kind === "play")) {
    game.p1RatingAfter = game.playerOne.rating;
    game.p1RatingDelta = 0;
    game.p2RatingAfter = game.playerTwo.rating;
    game.p2RatingDelta = 0;
    game.ratedFinalized = true;
    return game;
  }
  game.ratedFinalized = true;
  if (game.playerOne.userId) {
    const rawDelta = computeEloChange(
      game.playerOne.rating,
      game.playerTwo.rating,
      game.winnerIndex === 0 ? 1 : game.winnerIndex === "draw" ? 0.5 : 0,
    );
    const applied = await adjustUserRatingBy(
      game.playerOne.userId,
      game.dictionary,
      game.minutesPerSide,
      rawDelta,
    );
    const after =
      applied ??
      Math.max(800, Math.min(2800, Math.round(game.playerOne.rating + rawDelta)));
    game.p1RatingAfter = after;
    game.p1RatingDelta = after - game.playerOne.rating;
  } else {
    game.p1RatingAfter = game.playerOne.rating;
    game.p1RatingDelta = 0;
  }
  if (game.playerTwo.userId) {
    const rawDelta = computeEloChange(
      game.playerTwo.rating,
      game.playerOne.rating,
      game.winnerIndex === 1 ? 1 : game.winnerIndex === "draw" ? 0.5 : 0,
    );
    const applied = await adjustUserRatingBy(
      game.playerTwo.userId,
      game.dictionary,
      game.minutesPerSide,
      rawDelta,
    );
    const after =
      applied ??
      Math.max(800, Math.min(2800, Math.round(game.playerTwo.rating + rawDelta)));
    game.p2RatingAfter = after;
    game.p2RatingDelta = after - game.playerTwo.rating;
  } else {
    game.p2RatingAfter = game.playerTwo.rating;
    game.p2RatingDelta = 0;
  }
  return game;
}

/** Returns the per-game overtime cap in seconds, falling back to the global constant. */
function getOvertimeMaxSec(g: StoredGameRecord): number {
  return g.overtimeMaxSec ?? OVERTIME_MAX_SEC;
}

function applyOvertimePenalty(mover: SeatPlayer, nextClockSec: number, overtimeMax: number): number {
  mover.clockSec = Math.max(-overtimeMax, nextClockSec);
  if (mover.clockSec >= 0) return 0;
  const totalOverMinutes = computeOvertimeMinutes(mover.clockSec, overtimeMax);
  const prevApplied = mover.overtimeMinutesApplied ?? 0;
  const newlyCharged = Math.max(0, totalOverMinutes - prevApplied);
  if (newlyCharged <= 0) return 0;
  const penalty = newlyCharged * OVERTIME_PENALTY_PER_MIN;
  mover.score -= penalty;
  mover.overtimeMinutesApplied = totalOverMinutes;
  return penalty;
}

async function endGameOnTimeout(
  g: StoredGameRecord,
  timedOutSeat: 0 | 1,
): Promise<{ ok: true; game: StoredGameRecord; notice: string }> {
  const now = Date.now();
  const ot = getOvertimeMaxSec(g);
  const winnerIndex: 0 | 1 = timedOutSeat === 0 ? 1 : 0;
  const timedOutName = timedOutSeat === 0 ? g.playerOne.name : g.playerTwo.name;
  const playerOne = { ...g.playerOne, rack: [...g.playerOne.rack] };
  const playerTwo = { ...g.playerTwo, rack: [...g.playerTwo.rack] };
  if (timedOutSeat === 0) playerOne.clockSec = -ot;
  else playerTwo.clockSec = -ot;
  const otMin = Math.round(ot / 60);
  const next: StoredGameRecord = {
    ...g,
    playerOne,
    playerTwo,
    status: "done",
    winnerIndex,
    endReason:
      otMin > 0
        ? `${timedOutName} timed out after ${otMin}m overtime.`
        : `${timedOutName} ran out of time.`,
    updatedAt: now,
    turnStartedAt: undefined,
    botThinkUntil: null,
    botThinkStartedAt: null,
    lastAutoTickAt: now,
  };
  const rated = await finalizeRatings(next);
  return { ok: true, game: rated, notice: rated.endReason ?? "Time." };
}

/** Append an overtime-penalty note to a notice without clobbering existing text. */
function appendOvertimeNote(notice: string, penalty: number, moverName: string): string {
  if (penalty <= 0) return notice;
  const note = `${moverName} −${penalty} overtime penalty.`;
  return notice ? `${notice} ${note}` : note;
}

/** Add a structured system line to both the table feed and the spectator feed. */
function appendSystemFeed(g: StoredGameRecord, text: string): void {
  const clean = text.trim().slice(0, 240);
  if (!clean) return;
  const id = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const msg: ChatItem = {
    id,
    sender: "Koala",
    handle: "system",
    avatarUrl: "",
    countryCode: "",
    badge: "System",
    text: clean,
    time: formatHHMM(),
    createdAt: Date.now(),
  };
  g.playerChat = [...g.playerChat, msg].slice(-80);
  g.crowdComments = [...g.crowdComments, { ...msg, id: `${id}_c` }].slice(-80);
}

function isClockWaitingOnReady(g: StoredGameRecord): boolean {
  if (g.status !== "live") return false;
  if (g.mode !== "friend" && g.mode !== "seek") return false;
  if (g.moves.length > 0) return false;
  return Boolean(g.readySeats && (!g.readySeats[0] || !gameSeatsReady(g)));
}

function gameSeatsReady(g: StoredGameRecord): boolean {
  return Boolean(g.readySeats?.[0] && g.readySeats?.[1]);
}

/** True when the player to move has burned their whole overtime allowance. */
export function isTimeoutExpiredGame(g: StoredGameRecord, now: number): boolean {
  if (g.status !== "live" || isClockWaitingOnReady(g)) return false;
  const seat = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
  if (seat.botId) return false; // bot clocks are managed separately
  const started = g.turnStartedAt ?? g.updatedAt ?? now;
  const elapsed = Math.max(0, Math.floor((now - started) / 1000));
  return seat.clockSec - elapsed <= -getOvertimeMaxSec(g);
}

/** Read-time check: a player whose overtime allowance has expired loses on time. */
export async function settleTimeouts(
  games: StoredGameRecord[],
  now: number,
): Promise<{ games: StoredGameRecord[]; mutated: boolean }> {
  let mutated = false;
  const out: StoredGameRecord[] = [];
  for (const g of games) {
    if (!isTimeoutExpiredGame(g, now)) {
      out.push(g);
      continue;
    }
    mutated = true;
    const seat = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
    const ot = getOvertimeMaxSec(g);
    const otMin = Math.round(ot / 60);
    const winnerIndex: 0 | 1 = g.turnIndex === 0 ? 1 : 0;
    const timedOutName = seat.name;
    const playerOne = { ...g.playerOne, rack: [...g.playerOne.rack] };
    const playerTwo = { ...g.playerTwo, rack: [...g.playerTwo.rack] };
    if (g.turnIndex === 0) playerOne.clockSec = -ot;
    else playerTwo.clockSec = -ot;
    out.push(
      await finalizeRatings({
        ...g,
        playerOne,
        playerTwo,
        status: "done" as const,
        winnerIndex,
        endReason:
          otMin > 0
            ? `${timedOutName} timed out after ${otMin}m overtime.`
            : `${timedOutName} ran out of time.`,
        updatedAt: now,
        turnStartedAt: undefined,
        botThinkUntil: null,
        botThinkStartedAt: null,
        lastAutoTickAt: now,
      }),
    );
  }
  return { games: out, mutated };
}

/**
 * Background timeout settlement for games nobody is looking at. Read-time
 * settlement (getStoredGameById / check_timeout) covers watched games; a
 * tournament table where both players walked away would otherwise stay
 * "live" forever and block the round. Each candidate is re-read fresh under
 * a per-game lock and written back with OCC, so a last-second move or a
 * concurrent read-time settle wins instead of double-settling. `putGame`
 * files the tournament slip for settled tournament games.
 */
const gameSettleLocks = new Map<string, Promise<unknown>>();
function withGameSettleLock<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
  const prev = gameSettleLocks.get(gameId) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  gameSettleLocks.set(
    gameId,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

export async function sweepExpiredGameTimeouts(
  now = Date.now(),
): Promise<{ scanned: number; settled: number }> {
  const live = await convexQuery<StoredGameRecord[]>(api.games.listLiveForSweep, {});
  const candidates = live.filter((g) => isTimeoutExpiredGame(g, now));
  let settled = 0;
  for (const candidate of candidates) {
    try {
      const did = await withGameSettleLock(candidate.id, async () => {
        const fresh = await getGameById(candidate.id);
        if (!fresh || !isTimeoutExpiredGame(fresh, Date.now())) return false;
        const expectedUpdatedAt = fresh.updatedAt;
        const res = await settleTimeouts([fresh], Date.now());
        if (!res.mutated) return false;
        await putGame(res.games[0], expectedUpdatedAt);
        return true;
      });
      if (did) settled += 1;
    } catch (err) {
      if (isOccConflict(err)) continue; // a move or read-time settle beat us
      console.error("[koala] timeout sweep could not settle game", candidate.id, err);
    }
  }
  return { scanned: live.length, settled };
}

let timeoutSweepTimer: ReturnType<typeof setInterval> | null = null;
let timeoutSweepInFlight = false;

/** Start the interval sweeper once (called from instrumentation register). */
export function startTimeoutSweeper(intervalMs = 30_000): void {
  if (timeoutSweepTimer) return;
  if (process.env.KOALA_TIMEOUT_SWEEP === "0") return;
  const tick = async () => {
    if (timeoutSweepInFlight) return;
    timeoutSweepInFlight = true;
    try {
      const { settled, scanned } = await sweepExpiredGameTimeouts();
      if (settled > 0) {
        console.log(`[koala] timeout sweep settled ${settled} game(s) (${scanned} live scanned)`);
      }
    } catch (err) {
      console.error("[koala] timeout sweep failed", err);
    } finally {
      timeoutSweepInFlight = false;
    }
  };
  timeoutSweepTimer = setInterval(() => {
    void tick();
  }, intervalMs);
  (timeoutSweepTimer as unknown as { unref?: () => void }).unref?.();
  void tick();
}

export function stopTimeoutSweeper(): void {
  if (timeoutSweepTimer) {
    clearInterval(timeoutSweepTimer);
    timeoutSweepTimer = null;
  }
}

function multisetSubtract(all: string[], remove: string[]): string[] {
  const pool = [...all];
  for (const r of remove) {
    const i = pool.indexOf(r);
    if (i !== -1) pool.splice(i, 1);
  }
  return pool;
}

function sanitizePlacements(raw: unknown): TilePlacement[] | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length === 0) return [];
  if (raw.length > 7) return null;
  const out: TilePlacement[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") return null;
    const o = p as Record<string, unknown>;
    if (!Number.isInteger(o.r) || !Number.isInteger(o.c)) return null;
    if (typeof o.letter !== "string" || o.letter.length !== 1) return null;
    if (typeof o.isBlank !== "boolean" && o.isBlank !== undefined) return null;
    out.push({ r: o.r as number, c: o.c as number, letter: o.letter, isBlank: !!o.isBlank });
  }
  return out;
}

function restoreChallengedPlay(
  g: StoredGameRecord,
  last: MoveLogItem,
  mover: SeatPlayer,
): void {
  const preRackLetters = (last.rackStr || "").split("").filter((c) => c.length === 1);
  const playedLetters = (last.tilesPlaced ?? []).map((t) => (t.isBlank ? "?" : t.letter.toUpperCase()));

  // remove played tiles from the board
  for (const tp of last.tilesPlaced ?? []) {
    delete g.board[`${tp.r},${tp.c}`];
  }

  // compute the drawn tiles to return to the bag
  const remaining = multisetSubtract(preRackLetters, playedLetters);
  const currentRackLetters = mover.rack.map((t) => t.letter);
  let drawn: string[];
  if (Array.isArray(last.drawnLetters)) {
    drawn = last.drawnLetters.map((d) => d.toUpperCase());
  } else {
    drawn = multisetSubtract(currentRackLetters, remaining);
  }

  // restore pre-move rack
  const restoredRack = preRackLetters.map((ch, i) => ({
    id: `rest_${Date.now()}_${i}`,
    letter: ch,
    points: LETTER_SCORES[ch] ?? 0,
  }));

  mover.rack = alphagramRack(restoredRack);
  mover.score = mover.score - (last.points ?? 0);

  // return drawn tiles to the bag (conserve total tile count)
  for (const d of drawn) g.bag.push(d);
}

async function finalizeOutplay(g: StoredGameRecord): Promise<StoredGameRecord> {
  const last = [...g.moves].reverse().find((m) => m.kind === "play") ?? g.moves[g.moves.length - 1];
  const moverIdx: 0 | 1 = last?.playerIndex ?? 0;
  const mover = moverIdx === 0 ? g.playerOne : g.playerTwo;
  const opp = moverIdx === 0 ? g.playerTwo : g.playerOne;
  const oppLeft = rackPointSum(opp.rack);
  mover.score += oppLeft * 2;
  g.status = "done";
  g.pendingOutplay = false;
  g.endReason = `${mover.name} played out (+${oppLeft * 2} rack bonus)`;
  g.winnerIndex =
    g.playerOne.score === g.playerTwo.score
      ? "draw"
      : g.playerOne.score > g.playerTwo.score
        ? 0
        : 1;
  g.updatedAt = Date.now();
  return await finalizeRatings(g);
}

function computeEloChange(myRating: number, oppRating: number, score: 0 | 0.5 | 1): number {
  return eloDelta(myRating, oppRating, score, RATING_K_FACTOR);
}

function arenaResultFromGame(game: StoredGameRecord): ArenaGameResult | null {
  if (game.mode !== "arena" || game.status !== "done") return null;
  const santa = [game.playerOne, game.playerTwo].find((seat) => seat.botId === "santa");
  const dropbear = [game.playerOne, game.playerTwo].find((seat) => seat.botId === "dropbear");
  if (!santa || !dropbear) return null;
  return {
    id: game.id,
    santaScore: santa.score,
    dropbearScore: dropbear.score,
    at: game.updatedAt,
  };
}

/**
 * The carried ledger lives on the live arena board, so it survives the
 * finished-game prune. On a cold start, inherit the newest copy; if none
 * exists yet, seed it from the finished boards still in the database.
 */
async function latestArenaSummary(): Promise<ArenaSummary> {
  const rows = await listArenaGames().catch(() => [] as StoredGameRecord[]);
  let best: ArenaSummary | null = null;
  for (const game of rows) {
    if (game.arenaSummary && (!best || game.arenaSummary.updatedAt > best.updatedAt)) {
      best = game.arenaSummary;
    }
  }
  // Absorb any finished board the carried summary has not seen yet (for
  // example a timeout settlement that finished a game between ticks).
  const alreadyCounted = best?.updatedAt ?? 0;
  const missing = rows
    .map(arenaResultFromGame)
    .filter((result): result is ArenaGameResult => Boolean(result))
    .filter((result) => result.at > alreadyCounted)
    .sort((a, b) => a.at - b.at);
  return missing.reduce<ArenaSummary>(
    (summary, result) => appendArenaResult(summary, result),
    best ?? emptyArenaSummary(),
  );
}

export interface ArenaHeadToHead {
  summary: ArenaSummary;
  live: {
    id: string;
    santaScore: number;
    dropbearScore: number;
    turnCount: number;
    updatedAt: number;
  } | null;
}

/** Public all-time Santa vs Dropbear record for the arena page. */
export async function getArenaHeadToHead(): Promise<ArenaHeadToHead> {
  const live = await getStoredGameById("arena-1").catch(() => null);
  const summary = live?.arenaSummary ?? (await latestArenaSummary());
  if (!live || live.status !== "live") return { summary, live: null };
  const santaSeat = live.playerOne.botId === "santa" ? live.playerOne : live.playerTwo;
  const dropbearSeat = live.playerOne.botId === "dropbear" ? live.playerOne : live.playerTwo;
  return {
    summary,
    live: {
      id: live.id,
      santaScore: santaSeat.score,
      dropbearScore: dropbearSeat.score,
      turnCount: live.turnCount,
      updatedAt: live.updatedAt,
    },
  };
}

export async function ensureAndAdvanceArenaGames(minIntervalMs = 0): Promise<StoredGameRecord[]> {
  if (!ARENA_ENABLED) return [];
  const now = Date.now();
  if (minIntervalMs > 0 && now - lastArenaSyncAt < minIntervalMs) {
    return [];
  }
  if (arenaInFlight) {
    return arenaInFlight;
  }

  arenaInFlight = (async () => {
    // Retire any live arena board that is not the current matchup. Runs on
    // every tick so a stale board cannot sit beside the main event or be the
    // one the scheduler advances.
    try {
      const live = await listLiveGames();
      const stale = live.filter((g) => {
        if (g.mode !== "arena" || g.status !== "live") return false;
        return g.arenaSlot !== 1 || arenaSeatKey(g) !== "dropbear|santa";
      });
      if (stale.length > 0) await deleteGames(stale.map((g) => g.id));
    } catch {
      // A failed cleanup must not stop the main event from ticking.
    }

    const games = await listLiveArenaGames();
    const changed: StoredGameRecord[] = [];
    let mutated = false;
    const tickNow = Date.now();

    for (const spec of ARENA_MATCHUPS) {
      // Migrate legacy static id ("arena-1" etc.) to include arenaSlot if needed
      const legacyIdx = games.findIndex((g) => g.id === spec.aliasId && !g.arenaSlot);
      if (legacyIdx !== -1) {
        games[legacyIdx] = { ...games[legacyIdx], arenaSlot: spec.slot };
        changed.push(games[legacyIdx]);
        mutated = true;
      }

      const liveIdx = games.findIndex(
        (g) =>
          g.mode === "arena" &&
          g.arenaSlot === spec.slot &&
          g.status === "live" &&
          arenaSeatKey(g) === [spec.bot1, spec.bot2].sort().join("|"),
      );

      if (liveIdx === -1) {
        const seeded = createFreshArenaGame(spec, await latestArenaSummary());
        const scheduled = scheduleBotThink(seeded);
        games.unshift(scheduled);
        changed.push(scheduled);
        mutated = true;
      } else {
        const existing = games[liveIdx];
        const due = existing.botThinkUntil
          ? tickNow >= existing.botThinkUntil
          : tickNow - existing.lastAutoTickAt >= 5000;
        if (due) {
          const updated = await applyBotMoveInternal(existing);
          games[liveIdx] = updated;
          changed.push(updated);
          mutated = true;
          if (updated.status === "done") {
            const result = arenaResultFromGame(updated);
            const baseSummary =
              updated.arenaSummary ??
              (result ? await latestArenaSummary() : undefined);
            const nextSummary = result
              ? appendArenaResult(baseSummary, result)
              : baseSummary;
            const nextMatch = createFreshArenaGame(spec, nextSummary);
            const scheduled = scheduleBotThink(nextMatch);
            games.unshift(scheduled);
            changed.push(scheduled);
          }
        } else if (!existing.botThinkUntil) {
          const scheduled = scheduleBotThink(existing);
          games[liveIdx] = scheduled;
          changed.push(scheduled);
          mutated = true;
        }
      }
    }

    if (mutated) {
      await putGames(changed);
    }
    lastArenaSyncAt = Date.now();
    return games;
  })().finally(() => {
    arenaInFlight = null;
  });

  return arenaInFlight;
}

type CreateGameRecordInput = {
  mode: "bot" | "friend" | "seek" | "tournament";
  creator: PublicUser;
  opponentUser?: PublicUser | null;
  botId?: string;
  dictionary?: DictionaryName;
  minutesPerSide?: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
  challengeRule?: ChallengeRule;
  rated?: boolean;
  firstSeatIsBot?: boolean;
  seriesId?: string;
  seriesGameNumber?: number;
  swapSeatsOnJoin?: boolean;
  rematchTargetUserId?: string;
  tournamentMeta?: TournamentGameMeta;
  boutMeta?: BoutGameMeta;
  vegasScoring?: boolean;
  vegasTerms?: VegasTerms;
};

/**
 * All casual game creation is serialized per creator and refused while the
 * creator already has a fresh live game (the watch page must never show one
 * player in two matches at once). Tournament tables are exempt: pairing
 * order owns those seats.
 */
export function createGameRecord(input: CreateGameRecordInput): Promise<StoredGameRecord> {
  return enqueueUserGameTask(input.creator.id, () => createGameRecordInner(input));
}

async function createGameRecordInner(input: CreateGameRecordInput): Promise<StoredGameRecord> {
  const dict: DictionaryName = input.dictionary ?? "CSW24";
  const minsRaw = input.minutesPerSide ?? 10;
  const mins = Number.isFinite(minsRaw) ? Math.max(1, Math.min(180, Math.round(minsRaw))) : 10;
  // Overtime cap: 1-30 minutes, default 5. Stored in seconds.
  const rawOtMin = input.overtimeMaxSec !== undefined ? Math.round(input.overtimeMaxSec / 60) : 5;
  const overtimeMaxSec = Math.max(60, Math.min(1800, Math.round(Math.max(1, rawOtMin) * 60)));
  const incRaw = input.incrementSec ?? 0;
  const incrementSec = Number.isFinite(incRaw) ? Math.max(0, Math.min(60, Math.round(incRaw))) : 0;
  const rule = isChallengeRule(input.challengeRule) ? input.challengeRule : "void";
  // Human-vs-bot games are always rated for registered players so the Koala
  // ladder is a real test. Guests stay unrated (they have no persistent
  // rating). Friend games default unrated unless explicitly rated, e.g. a
  // rated rematch; seeks default rated.
  const rated =
    input.mode === "bot"
      ? input.botId === "santa"
        ? false
        : input.rated === false
          ? false
          : !input.creator.isGuest
      : input.mode === "friend"
        ? (input.rated ?? false)
        : (input.rated ?? true);

  if (input.mode !== "tournament") {
    const live = await findLiveGameForUser(input.creator.id);
    if (live) throw new LiveGameExistsError(live.id);
  }

  const fullBag = createShuffledBag();
  const d1 = drawTiles(fullBag, 7, "p1");
  const d2 = drawTiles(d1.remaining, 7, "p2");
  const now = Date.now();
  const firstTurnAt = now;

  let p1Seat: SeatPlayer;
  let p2Seat: SeatPlayer;
  let status: StoredGameRecord["status"] = "live";

  if (input.mode === "bot") {
    const botSeatBase = makeBotSeat(input.botId ?? "bramble", mins);
    const humanSeatBase = makePlayerSeatFromUser(input.creator, mins, dict);
    if (input.firstSeatIsBot) {
      p1Seat = { ...botSeatBase, rack: d1.drawn };
      p2Seat = { ...humanSeatBase, rack: d2.drawn };
    } else {
      p1Seat = { ...humanSeatBase, rack: d1.drawn };
      p2Seat = { ...botSeatBase, rack: d2.drawn };
    }
  } else if (input.opponentUser) {
    const creatorSeat: SeatPlayer = { ...makePlayerSeatFromUser(input.creator, mins, dict), rack: d1.drawn };
    const opponentSeat: SeatPlayer = { ...makePlayerSeatFromUser(input.opponentUser, mins, dict), rack: d2.drawn };
    // Seek/friend first games: coin flip who moves first (seat 0) so the
    // creator/seeker does not get the first-move edge in every game.
    // Excluded: Vegas bouts (starter alternates by bout design), tournaments
    // (balanced-firsts pairing owns seat 0), series/rematch games
    // (alternation is decided at join time), and swapSeatsOnJoin rematches.
    const flipFirstMove =
      !input.boutMeta &&
      !input.seriesId &&
      !input.rematchTargetUserId &&
      !input.swapSeatsOnJoin &&
      (input.mode === "seek" || input.mode === "friend") &&
      crypto.randomInt(2) === 1;
    p1Seat = flipFirstMove ? opponentSeat : creatorSeat;
    p2Seat = flipFirstMove ? creatorSeat : opponentSeat;
  } else {
    status = "waiting";
    p1Seat = { ...makePlayerSeatFromUser(input.creator, mins, dict), rack: d1.drawn };
    p2Seat = { ...makeOpenSeatPlaceholder(mins), rack: d2.drawn };
  }

  let record: StoredGameRecord = {
    id: `${input.mode}_${now}_${Math.random().toString(36).slice(2, 6)}`,
    mode: input.mode,
    dictionary: dict,
    minutesPerSide: mins,
    overtimeMaxSec,
    incrementSec,
    readySeats: input.tournamentMeta
      ? [true, true]
      : input.mode === "friend" || input.mode === "seek"
        ? [false, false]
        : [true, true],
    challengeRule: rule,
    rated,
    status,
    turnIndex: 0,
    turnCount: 1,
    consecutivePasses: 0,
    playerOne: p1Seat,
    playerTwo: p2Seat,
    bag: d2.remaining,
    initialP1Rack: p1Seat.rack.map((t) => t.letter).join(""),
    initialP2Rack: p2Seat.rack.map((t) => t.letter).join(""),
    board: {},
    lastWordKeys: [],
    moves: [],
    playerChat: [],
    crowdComments: [],
    viewerCount: 0,
    activeViewers: {},
    botThinkStartedAt: null,
    botThinkUntil: null,
    createdAt: now,
    updatedAt: now,
    lastAutoTickAt: firstTurnAt,
    turnStartedAt: firstTurnAt,
    inviteToken: crypto.randomBytes(16).toString("hex"),
    ...(input.seriesId ? { seriesId: input.seriesId } : {}),
    ...(input.seriesGameNumber ? { seriesGameNumber: input.seriesGameNumber } : {}),
    ...(input.swapSeatsOnJoin ? { swapSeatsOnJoin: true } : {}),
    ...(input.rematchTargetUserId ? { rematchTargetUserId: input.rematchTargetUserId } : {}),
    ...(input.tournamentMeta ? { tournamentMeta: input.tournamentMeta } : {}),
    ...(input.boutMeta ? { boutMeta: input.boutMeta } : {}),
    ...(input.vegasScoring ? { vegasScoring: true } : {}),
    ...(input.vegasTerms ? { vegasTerms: input.vegasTerms } : {}),
  };

  if (input.mode === "bot" && record.playerOne.botId) {
    record = scheduleBotThink(record);
  }

  await putGame(record);

  // Cap active unfinished games per creator; periodic waiting/arena cleanup runs via Convex cron.
  const creatorActive = await listUserActiveGames(input.creator.id);
  const MAX_ACTIVE_PER_USER = 10;
  const WAITING_TTL_MS = 1000 * 60 * 30;
  const drop = new Set<string>();
  const remainingActive: StoredGameRecord[] = [];
  for (const g of creatorActive) {
    if (g.id === record.id) continue;
    if (g.status === "waiting" && g.playerOne.userId === input.creator.id && now - g.createdAt > WAITING_TTL_MS) {
      // Stale unjoined lobby: safe to drop.
      drop.add(g.id);
    } else if (g.status === "waiting" && g.playerOne.userId === input.creator.id) {
      // Only count/evict waiting games, never evict live or done games.
      remainingActive.push(g);
    }
  }
  remainingActive.sort((a, b) => a.createdAt - b.createdAt);
  if (remainingActive.length + 1 > MAX_ACTIVE_PER_USER) {
    for (const g of remainingActive.slice(0, remainingActive.length + 1 - MAX_ACTIVE_PER_USER)) {
      drop.add(g.id);
    }
  }
  await deleteGames([...drop]);
  return record;
}

function resolveArenaGame(games: StoredGameRecord[], id: string): StoredGameRecord | null {
  const slot = arenaSlotForAlias(id);
  if (slot !== null) {
    const spec = ARENA_MATCHUPS.find((item) => item.slot === slot);
    const expected = spec ? [spec.bot1, spec.bot2].sort().join("|") : null;
    const live = games.find(
      (g) =>
        g.mode === "arena" &&
        g.arenaSlot === slot &&
        g.status === "live" &&
        (!expected || arenaSeatKey(g) === expected),
    );
    if (live) return live;
    // Old alias URLs must not resurrect a finished or retired board.
    const exact = games.find((g) => g.id === id);
    return exact && exact.status === "live" && (!expected || arenaSeatKey(exact) === expected)
      ? exact
      : null;
  }
  return games.find((g) => g.id === id) ?? null;
}

export async function recordGameViewer(
  gameId: string,
  viewerKey: string,
): Promise<StoredGameRecord | null> {
  const slot = arenaSlotForAlias(gameId);
  let resolvedId = gameId;
  if (slot !== null) {
    if (!ARENA_ENABLED) return null;
    const slotGames = await listLiveArenaGames([slot], [gameId]);
    const resolved =
      resolveArenaGame(slotGames, gameId) ?? resolveArenaGame(await ensureAndAdvanceArenaGames(0), gameId);
    if (!resolved) return null;
    resolvedId = resolved.id;
  }

  return await convexMutation<StoredGameRecord | null>(api.games.updateViewers, {
    id: resolvedId,
    viewerKey,
    now: Date.now(),
    ttlMs: VIEWER_TTL_MS,
  });
}

/**
 * Flip a stored game's Vegas-scoring flag in place (used when a director
 * enables/disables scoring on an existing tournament). Preserves the game's
 * updatedAt so recency ordering is untouched; OCC-guarded on the prior value.
 */
export async function setStoredGameVegasScoring(gameId: string, enabled: boolean): Promise<boolean> {
  const game = await getStoredGameById(gameId).catch(() => null);
  if (!game) return false;
  if (Boolean(game.vegasScoring) === enabled) return false;
  await convexMutation(api.games.put, {
    game: { ...game, vegasScoring: enabled ? true : undefined },
    expectedUpdatedAt: game.updatedAt,
  });
  return true;
}

export async function getStoredGameById(id: string): Promise<StoredGameRecord | null> {
  const slot = arenaSlotForAlias(id);
  let g: StoredGameRecord | null = null;
  if (slot !== null) {
    if (!ARENA_ENABLED) return null;
    const slotGames = await listLiveArenaGames([slot], [id]);
    g = resolveArenaGame(slotGames, id);
    if (!g) {
      const seeded = await ensureAndAdvanceArenaGames(0);
      g = resolveArenaGame(seeded, id);
    }
  } else {
    g = await getGameById(id);
  }
  if (!g) return null;

  // Read-time timeout settlement (no background job required in a single process).
  const expectedUpdatedAt = g.updatedAt;
  const settled = await settleTimeouts([g], Date.now());
  if (settled.mutated) {
    g = settled.games[0];
    try {
      await putGame(g, expectedUpdatedAt);
    } catch (err) {
      if (isOccConflict(err)) return (await getGameById(g.id)) ?? g;
      throw err;
    }
  }

  const now = Date.now();
  const activeSeatForBot = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
  const isDueBot =
    g.status === "live" &&
    ((g.mode === "bot" && Boolean(activeSeatForBot.botId) && g.botThinkUntil && now >= g.botThinkUntil) ||
      (g.mode === "arena" && (g.botThinkUntil ? now >= g.botThinkUntil : now - g.lastAutoTickAt >= 5000)));
  if (isDueBot) {
    const prevUpdated = g.updatedAt;
    const prevSlot = g.arenaSlot;
    g = await applyBotMoveInternal(g);
    try {
      await putGame(g, prevUpdated);
    } catch (err) {
      if (isOccConflict(err)) return (await getGameById(g.id)) ?? g;
      throw err;
    }
    if (g.mode === "arena" && g.status === "done" && prevSlot) {
      const spec = ARENA_MATCHUPS.find((s) => s.slot === prevSlot);
      if (spec) {
        let nextMatch = createFreshArenaGame(spec);
        for (let t = 0; t < 2; t++) {
          nextMatch = await applyBotMoveInternal(nextMatch);
        }
        await putGame(scheduleBotThink(nextMatch)).catch(() => null);
      }
    }
  }
  return g;
}

export async function advanceDueBotTurn(gameId: string): Promise<StoredGameRecord | null> {
  const g = await getGameById(gameId);
  if (!g) return null;
  if (g.status !== "live") return g;
  if (g.mode === "arena" && !ARENA_ENABLED) return g;

  const active = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
  if (!active.botId) return g;

  const due = !g.botThinkUntil || Date.now() >= g.botThinkUntil - 80;
  if (!due) return g;

  const prevUpdated = g.updatedAt;
  const updated = await applyBotMoveInternal(g);
  try {
    await putGame(updated, prevUpdated);
  } catch (err) {
    if (isOccConflict(err)) return (await getGameById(gameId)) ?? updated;
    throw err;
  }
  return updated;
}

export async function joinWaitingGame(
  gameId: string,
  joiner: PublicUser,
  inviteToken?: string | null,
): Promise<{ ok: true; game: StoredGameRecord } | { ok: false; error: string; status: number }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const g = await getGameById(gameId);
    if (!g) return { ok: false, error: "Game not found.", status: 404 };
    if (g.mode !== "friend") {
      return { ok: false, error: "This board does not accept invite joins.", status: 403 };
    }
    if (g.playerOne.userId === joiner.id || g.playerTwo.userId === joiner.id) {
      return { ok: true, game: g };
    }
    if (g.status !== "waiting") {
      return { ok: false, error: "This board already has two players.", status: 409 };
    }
    const joinerLive = await findLiveGameForUser(joiner.id);
    if (joinerLive) {
      return { ok: false, error: "Finish your current game first.", status: 409 };
    }
    if (g.rated && joiner.isGuest) {
      return { ok: false, error: "Create a free account to join rated friend matches.", status: 401 };
    }
    if (g.vegasScoring && joiner.isGuest) {
      return { ok: false, error: "Create a free account to join Vegas scoring games.", status: 401 };
    }
    const isInvitedRematchTarget = g.rematchTargetUserId === joiner.id;
    if (g.inviteToken && !isInvitedRematchTarget && g.inviteToken !== inviteToken) {
      return { ok: false, error: "Invalid or missing friend invite token.", status: 403 };
    }

    const now = Date.now();
    const joinedSeat: SeatPlayer = {
      ...makePlayerSeatFromUser(joiner, g.minutesPerSide, g.dictionary),
      rack: g.playerTwo.rack,
    };
    const swapped = Boolean(g.swapSeatsOnJoin);
    let nextP1 = swapped ? joinedSeat : g.playerOne;
    let nextP2 = swapped ? g.playerOne : joinedSeat;
    // First-game friend invites: coin flip who moves first so the creator
    // does not always start. Skipped for rematch/series lobbies, where
    // alternation is already guaranteed (swapSeatsOnJoin, or the creator
    // being the previous seat-1 player). Whole seat objects swap, so each
    // player keeps the rack dealt to them (initial racks recomputed below).
    if (
      !swapped &&
      !g.boutMeta &&
      !g.rematchTargetUserId &&
      !g.seriesId &&
      crypto.randomInt(2) === 1
    ) {
      [nextP1, nextP2] = [nextP2, nextP1];
    }
    const updated: StoredGameRecord = {
      ...g,
      status: "live",
      readySeats: [false, false],
      updatedAt: now,
      turnStartedAt: now,
      playerOne: nextP1,
      playerTwo: nextP2,
      initialP1Rack: nextP1.rack.map((t) => t.letter).join(""),
      initialP2Rack: nextP2.rack.map((t) => t.letter).join(""),
      swapSeatsOnJoin: undefined,
    };
    try {
      await putGame(updated, g.updatedAt);
      return { ok: true, game: updated };
    } catch (err) {
      if (isOccConflict(err) && attempt < 2) continue;
      throw err;
    }
  }
  return { ok: false, error: "Could not join table; please retry.", status: 409 };
}

export async function commitPlayerAction(
  gameId: string,
  actorUser: PublicUser | null,
  body:
    | { action: "play"; placements: TilePlacement[]; clockSec?: number }
    | { action: "pass"; clockSec?: number }
    | { action: "swap"; tileIds: string[]; clockSec?: number }
    | { action: "challenge" }
    | { action: "resign" }
    | { action: "ready" }
    | { action: "abort" }
    | { action: "gift_time" }
    | { action: "check_timeout" },
): Promise<
  | { ok: true; game: StoredGameRecord; notice: string }
  | { ok: false; error: string }
> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await commitPlayerActionOnce(gameId, actorUser, body);
    } catch (err) {
      // Retry on ANY failure: Convex surfaces OCC conflicts as generic
      // "Server Error"s (undetectable), and transient socket resets are
      // common under load. Each attempt re-reads fresh state and the
      // OCC-guarded write prevents double-apply.
      if (attempt < 2) continue;
      console.error("[koala] commitPlayerAction failed after retries", gameId, err);
      return { ok: false, error: "The game changed under you - please try that move again." };
    }
  }
  return { ok: false, error: "Game state changed concurrently; please try again." };
}

async function commitPlayerActionOnce(
  gameId: string,
  actorUser: PublicUser | null,
  body:
    | { action: "play"; placements: TilePlacement[]; clockSec?: number }
    | { action: "pass"; clockSec?: number }
    | { action: "swap"; tileIds: string[]; clockSec?: number }
    | { action: "challenge" }
    | { action: "resign" }
    | { action: "ready" }
    | { action: "abort" }
    | { action: "gift_time" }
    | { action: "check_timeout" },
): Promise<
  | { ok: true; game: StoredGameRecord; notice: string }
  | { ok: false; error: string }
> {
  const stored = await getGameById(gameId);
  if (!stored) return { ok: false, error: "Game not found." };
  const expectedUpdatedAt = stored.updatedAt;

  let g: StoredGameRecord = {
    ...stored,
    board: { ...stored.board },
    playerOne: { ...stored.playerOne, rack: [...stored.playerOne.rack] },
    playerTwo: { ...stored.playerTwo, rack: [...stored.playerTwo.rack] },
    moves: [...stored.moves],
  };

  if (g.status === "waiting") {
    return { ok: false, error: "Waiting for opponent to join." };
  }
  if (g.status === "done") {
    return { ok: false, error: "Game has already ended." };
  }

  // Determine actor seat strictly from authenticated user
  if (!actorUser) {
    return { ok: false, error: "Sign in required to play." };
  }
  let actorSeat: 0 | 1 | null = null;
  if (g.playerOne.userId === actorUser.id) actorSeat = 0;
  else if (g.playerTwo.userId === actorUser.id) actorSeat = 1;
  let isAnnotatorActor = false;
  if (actorSeat === null && (await isGameAnnotator(g, actorUser.id))) {
    // Annotators record moves for whoever is to move on a physical board.
    isAnnotatorActor = true;
    actorSeat = g.turnIndex;
  }
  if (actorSeat === null) {
    return { ok: false, error: "You are not seated in this game." };
  }
  if (
    isAnnotatorActor &&
    (body.action === "resign" || body.action === "gift_time" || body.action === "ready" || body.action === "abort")
  ) {
    return { ok: false, error: "Annotators record moves, they cannot resign, gift time, or ready up." };
  }

  if (body.action === "resign") {
    g.status = "done";
    g.winnerIndex = actorSeat === 0 ? 1 : 0;
    g.endReason = `${actorSeat === 0 ? g.playerOne.name : g.playerTwo.name} resigned`;
    g.updatedAt = Date.now();
    g = await finalizeRatings(g);
    await putGame(g, expectedUpdatedAt);
    return { ok: true, game: g, notice: g.endReason ?? "Player resigned." };
  }

  if (body.action === "gift_time") {
    if (g.rated) {
      return { ok: false, error: "Time gifts are only available in casual games." };
    }
    if (g.status !== "live") {
      return { ok: false, error: "This game is not live." };
    }
    const giver = actorSeat === 0 ? g.playerOne : g.playerTwo;
    const receiver = actorSeat === 0 ? g.playerTwo : g.playerOne;
    if (!receiver.userId && !receiver.botId) {
      return { ok: false, error: "Your opponent has not joined yet." };
    }
    const now = Date.now();
    if (g.lastTimeGiftAt && now - g.lastTimeGiftAt < 30_000) {
      return { ok: false, error: "You can gift time again in a few seconds." };
    }
    receiver.clockSec = Math.min(180 * 60, receiver.clockSec + 15);
    g.lastTimeGiftAt = now;
    g.updatedAt = now;
    appendSystemFeed(g, `${giver.name} gifted +15 seconds to ${receiver.name}.`);
    await putGame(g, expectedUpdatedAt);
    return {
      ok: true,
      game: g,
      notice: `You gifted +15 seconds to ${receiver.name}.`,
    };
  }

  if (body.action === "ready") {
    const seats: [boolean, boolean] = g.readySeats ? [...g.readySeats] : [true, true];
    const wasReady = seats[0] && seats[1];
    seats[actorSeat] = true;
    g.readySeats = seats;
    const now = Date.now();
    if (!wasReady && seats[0] && seats[1]) {
      g.turnStartedAt = now;
    }
    g.updatedAt = now;
    await putGame(g, expectedUpdatedAt);
    return {
      ok: true,
      game: g,
      notice: seats[0] && seats[1] ? "Both players ready, clocks running." : "",
    };
  }

  if (body.action === "check_timeout") {
    const settled = await settleTimeouts([g], Date.now());
    if (settled.mutated) {
      const finished = settled.games[0];
      await putGame(finished, expectedUpdatedAt);
      return { ok: true, game: finished, notice: finished.endReason ?? "Time." };
    }
    return { ok: true, game: g, notice: "" };
  }

  if (body.action === "abort") {
    const playCount = g.moves.filter((m) => m.kind === "play").length;
    if (playCount > 6) {
      return { ok: false, error: "Games past 6 plays can only be resigned." };
    }
    const actorName = actorSeat === 0 ? g.playerOne.name : g.playerTwo.name;
    const canInstantAbort =
      g.mode === "bot" ||
      (g.mode !== "tournament" && playCount < 2) ||
      (g.abortRequestedBy !== undefined && g.abortRequestedBy !== actorSeat);
    if (!canInstantAbort) {
      g.abortRequestedBy = actorSeat;
      g.updatedAt = Date.now();
      await putGame(g, expectedUpdatedAt);
      return { ok: true, game: g, notice: `${actorName} requested to abort the game.` };
    }
    g.status = "done";
    g.winnerIndex = "draw";
    g.abortRequestedBy = undefined;
    g.endReason =
      g.mode === "bot" || playCount < 2 ? "Game aborted" : "Game aborted by mutual agreement";
    g.updatedAt = Date.now();
    await putGame(g, expectedUpdatedAt);
    return { ok: true, game: g, notice: g.endReason };
  }

  if (body.action === "challenge") {
    if (g.moves.length === 0) return { ok: false, error: "No move to challenge." };
    const last = g.moves[g.moves.length - 1];
    if (last.kind !== "play" || last.challenged) {
      return { ok: false, error: "That play cannot be challenged." };
    }
    // Only the player to move may challenge, and only the opponent's last play.
    if (actorSeat !== g.turnIndex) return { ok: false, error: "Only the player to move can challenge." };
    if (last.playerIndex === actorSeat) return { ok: false, error: "You cannot challenge your own move." };

    const challenger = actorSeat === 0 ? g.playerOne : g.playerTwo;
    const mover = last.playerIndex === 0 ? g.playerOne : g.playerTwo;
    const kwg = getKwgLexicon(g.dictionary);
    const badWords = (last.wordsFormed ?? [last.word]).filter((w) => w.length >= 2 && !kwg.contains(w));

    if (badWords.length > 0) {
      restoreChallengedPlay(g, last, mover);
      last.challenged = true;
      last.challengeResult = "upheld";
      last.points = 0;
      last.totalScore = mover.score;
      last.word = `${last.word} (Challenged!)`;
      last.invalidWords = badWords;
      g.turnIndex = actorSeat;
      g.turnCount += 1; // advance turn number to avoid duplicate move keys
      g.turnStartedAt = Date.now();
      g.updatedAt = Date.now();
      g.lastWordKeys = [];
      g.pendingOutplay = false;
      Object.assign(last, buildSnapshotMeta(g));
      appendSystemFeed(
        g,
        `${challenger.name} challenged ${mover.name}'s play. ${badWords.join(", ")} removed.`,
      );
      if (g.challengeRule === "triple") {
        g.status = "done";
        g.winnerIndex = actorSeat;
        g.endReason = `${mover.name} played an invalid word under Triple challenge`;
        g = await finalizeRatings(g);
        await putGame(g, expectedUpdatedAt);
        return {
          ok: true,
          game: g,
          notice: `Challenge upheld! ${badWords.join(", ")} is not in ${g.dictionary}. Triple challenge: ${mover.name} loses.`,
        };
      }
      await putGame(g, expectedUpdatedAt);
      return {
        ok: true,
        game: g,
        notice: `Challenge upheld! ${badWords.join(", ")} is not in ${g.dictionary}.`,
      };
    }

    last.challenged = true;
    last.challengeResult = "denied";
    let msg = `${last.word} is valid in ${g.dictionary}!`;
    const challengeBonus =
      g.challengeRule === "ten" ? 10 : g.challengeRule === "five" ? 5 : 0;
    if (challengeBonus > 0) {
      // Woogles scoring: a valid challenged word earns the mover a 5/10 point bonus,
      // and the challenger still takes their turn.
      mover.score += challengeBonus;
      last.points = (last.points ?? 0) + challengeBonus;
      last.totalScore = mover.score;
      last.word = `${last.word} (+${challengeBonus} challenge bonus)`;
      msg += ` ${mover.name} +${challengeBonus} challenge bonus.`;
    } else if (g.challengeRule === "double") {
      g.turnIndex = last.playerIndex;
      g.turnStartedAt = Date.now();
      g.turnCount += 1; // a denied challenge still advances turn number
      msg += " Challenger loses turn.";
      const nextActiveSeat = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
      if (!g.pendingOutplay && g.mode === "bot" && nextActiveSeat.botId) {
        g = scheduleBotThink(g);
      }
    } else if (g.challengeRule === "triple") {
      g.status = "done";
      g.winnerIndex = last.playerIndex;
      g.endReason = `${challenger.name} challenged a valid play under Triple challenge`;
      g.pendingOutplay = false;
      g.updatedAt = Date.now();
      appendSystemFeed(g, `${challenger.name} challenged a valid play. Triple challenge: ${challenger.name} loses.`);
      g = await finalizeRatings(g);
      await putGame(g, expectedUpdatedAt);
      return {
        ok: true,
        game: g,
        notice: `${msg} Triple challenge: ${challenger.name} loses.`,
      };
    }
    appendSystemFeed(g, msg);
    g.updatedAt = Date.now();
    // If this was a challenge on a final outplay, the play stands -> finish.
    if (g.pendingOutplay) {
      const rated = await finalizeOutplay(g);
      await putGame(rated, expectedUpdatedAt);
      return { ok: true, game: rated, notice: msg };
    }
    await putGame(g, expectedUpdatedAt);
    return { ok: true, game: g, notice: msg };
  }

  if (g.turnIndex !== actorSeat) {
    return { ok: false, error: "Not your turn." };
  }

  const mover = actorSeat === 0 ? g.playerOne : g.playerTwo;
  const opp = actorSeat === 0 ? g.playerTwo : g.playerOne;

  // Server-authoritative clock with increment & overtime (-10 pts/min). Client-supplied clockSec is ignored.
  const waitingOnReady = isClockWaitingOnReady(g);
  const turnStartedAt = g.turnStartedAt ?? g.updatedAt ?? Date.now();
  const elapsedSec = waitingOnReady
    ? 0
    : Math.max(0, Math.floor((Date.now() - turnStartedAt) / 1000));
  const nextClock = mover.clockSec - elapsedSec;

  // Opening a play clears any pending abort offer and confirms both clocks are running.
  g.readySeats = [true, true];
  g.abortRequestedBy = undefined;

  // Reject a move that arrives after the mover's overtime limit has expired.
  const gameOt = getOvertimeMaxSec(g);
  if (g.status === "live" && !mover.botId && nextClock <= -gameOt) {
    const ended = await endGameOnTimeout(g, actorSeat);
    await putGame(ended.game, expectedUpdatedAt);
    return ended;
  }

  const preOvertimeScore = mover.score;
  const preRackStr = mover.rack.map((t) => t.letter).join("");
  const overtimePenalty = mover.botId ? 0 : applyOvertimePenalty(mover, nextClock, gameOt);
  if (mover.botId) {
    mover.clockSec = Math.max(0, nextClock);
  }
  if (overtimePenalty > 0) {
    g.moves.push({
      turn: g.turnCount,
      playerIndex: actorSeat,
      playerName: mover.name,
      playerHandle: mover.handle,
      avatarUrl: mover.avatarUrl,
      coord: ", ",
      word: "Overtime",
      hookedWord: "Overtime",
      rackStr: preRackStr,
      prevScore: preOvertimeScore,
      points: -overtimePenalty,
      totalScore: mover.score,
      clockSecAfter: mover.clockSec,
      kind: "overtime",
      ...buildSnapshotMeta(g),
      time: formatHHMM(),
    });
  }
  const prevScore = mover.score;

  // Final-move challenge window.
  if (g.pendingOutplay) {
    if (body.action === "pass") {
      const rated = await finalizeOutplay(g);
      await putGame(rated, expectedUpdatedAt);
      return { ok: true, game: rated, notice: rated.endReason ?? "Played out." };
    }
    if (body.action === "play" || body.action === "swap") {
      return { ok: false, error: "Play-out pending; challenge or pass." };
    }
    // challenge falls through to the challenge branch
  }

  let notice = "";

  if (body.action === "pass") {
    g.consecutivePasses += 1;
    g.moves.push({
      turn: g.turnCount,
      playerIndex: actorSeat,
      playerName: mover.name,
      playerHandle: mover.handle,
      avatarUrl: mover.avatarUrl,
      coord: ", ",
      word: "Pass",
      hookedWord: "Pass",
      rackStr: preRackStr,
      prevScore,
      points: 0,
      totalScore: prevScore,
      clockSecAfter: mover.clockSec,
      kind: "pass",
      ...buildSnapshotMeta(g),
      time: formatHHMM(),
    });
    notice = `${mover.name} passed.`;
  } else if (body.action === "swap") {
    if (g.bag.length < 7) {
      return { ok: false, error: "Need at least 7 tiles in the bag to exchange." };
    }
    if (!Array.isArray(body.tileIds) || body.tileIds.length === 0) {
      return { ok: false, error: "Select at least 1 tile to exchange." };
    }
    if (!body.tileIds.every((id) => typeof id === "string")) {
      return { ok: false, error: "Invalid tile selection." };
    }
    const idSet = new Set(body.tileIds);
    const toReturn: string[] = [];
    const kept: RackTile[] = [];
    for (const rt of mover.rack) {
      if (idSet.has(rt.id)) toReturn.push(rt.letter);
      else kept.push(rt);
    }
    if (toReturn.length === 0) {
      return { ok: false, error: "Selected tiles were not found on your rack." };
    }

    const drawn = drawTiles(g.bag, toReturn.length, "swp");
    const newBag = [...drawn.remaining, ...toReturn];
    for (let i = newBag.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [newBag[i], newBag[j]] = [newBag[j], newBag[i]];
    }
    g.bag = newBag;
    mover.rack = alphagramRack([...kept, ...drawn.drawn]);
    g.consecutivePasses += 1;

    g.moves.push({
      turn: g.turnCount,
      playerIndex: actorSeat,
      playerName: mover.name,
      playerHandle: mover.handle,
      avatarUrl: mover.avatarUrl,
      coord: ", ",
      word: `Exch ${toReturn.length}`,
      hookedWord: `Exch ${toReturn.length}`,
      rackStr: preRackStr,
      prevScore,
      points: 0,
      totalScore: prevScore,
      clockSecAfter: mover.clockSec,
      kind: "swap",
      ...buildSnapshotMeta(g),
      time: formatHHMM(),
    });
    notice = `${mover.name} exchanged ${toReturn.length} tile${toReturn.length > 1 ? "s" : ""}.`;
  } else {
    const kwg = getKwgLexicon(g.dictionary);
    const ackeeBoard = Board.fromRecord(g.board);
    const safePlacements = sanitizePlacements(body.placements);
    if (safePlacements === null) {
      return { ok: false, error: "Invalid tile placements." };
    }
    const val = validateHumanPlacement(
      ackeeBoard,
      kwg,
      safePlacements,
      mover.rack.map((t) => t.letter),
    );
    if (!val.ok) {
      return { ok: false, error: val.reason };
    }

    if (val.isPhony && g.challengeRule === "void") {
      return {
        ok: false,
        error: `${val.invalidWords.join(", ")} is not in ${g.dictionary}.`,
      };
    }

    // Bot automatically challenges phonies under Lose Turn / +5pt
    if (val.isPhony && opp.botId) {
      g.consecutivePasses = 0;
      g.moves.push({
        turn: g.turnCount,
        playerIndex: actorSeat,
        playerName: mover.name,
        playerHandle: mover.handle,
        avatarUrl: mover.avatarUrl,
        coord: val.coord,
        word: `${val.word} (Challenged!)`,
        hookedWord: `${val.hookedWord} (Challenged!)`,
        rackStr: preRackStr,
        prevScore,
        points: 0,
        totalScore: prevScore,
        clockSecAfter: mover.clockSec,
        kind: "challenge",
        invalidWords: val.invalidWords,
        challenged: true,
        challengeResult: "upheld",
        ...buildSnapshotMeta(g),
        time: formatHHMM(),
      });
      // Successful challenge: turn passes to the challenger (the bot).
      g.turnIndex = actorSeat === 0 ? 1 : 0;
      g.turnCount += 1;
      g.updatedAt = Date.now();
      g.turnStartedAt = Date.now();
      notice = appendOvertimeNote(
        `${opp.name} challenged "${val.invalidWords[0]}"! Turn lost.`,
        overtimePenalty,
        mover.name,
      );
      appendSystemFeed(g, `${opp.name} challenged ${mover.name}'s play. ${val.invalidWords.join(", ")} removed.`);
      if (g.challengeRule === "triple") {
        g.status = "done";
        g.winnerIndex = g.turnIndex;
        g.endReason = `${mover.name} played an invalid word under Triple challenge`;
        g = await finalizeRatings(g);
        await putGame(g, expectedUpdatedAt);
        return {
          ok: true,
          game: g,
          notice: `${notice} Triple challenge: ${mover.name} loses.`,
        };
      }
      const nextChallenger = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
      if (g.mode === "bot" && nextChallenger.botId) {
        g = scheduleBotThink(g);
      }
      await putGame(g, expectedUpdatedAt);
      return { ok: true, game: g, notice };
    }

    const playedKeys: string[] = [];
    const remainingRack = [...mover.rack];
    for (const tp of val.tilesPlaced) {
      const k = `${tp.r},${tp.c}`;
      g.board[k] = {
        letter: tp.letter,
        points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter] ?? 0),
        isBlank: tp.isBlank,
        locked: true,
        turnPlayed: g.turnCount,
      };
      playedKeys.push(k);

      const target = tp.isBlank ? "?" : tp.letter;
      const rIdx = remainingRack.findIndex((rt) => rt.letter === target);
      if (rIdx !== -1) remainingRack.splice(rIdx, 1);
    }

    const refill = drawTiles(g.bag, Math.max(0, 7 - remainingRack.length), "p");
    g.bag = refill.remaining;
    mover.rack = alphagramRack([...remainingRack, ...refill.drawn]);
    mover.score = prevScore + val.score;
    g.lastWordKeys = playedKeys;
    g.consecutivePasses = 0;

    g.moves.push({
      turn: g.turnCount,
      playerIndex: actorSeat,
      playerName: mover.name,
      playerHandle: mover.handle,
      avatarUrl: mover.avatarUrl,
      coord: val.coord,
      word: val.word,
      hookedWord: val.hookedWord,
      rackStr: preRackStr,
      prevScore,
      points: val.score,
      totalScore: mover.score,
      clockSecAfter: mover.clockSec,
      kind: "play",
      tilesPlaced: val.tilesPlaced,
      wordsFormed: val.wordsFormed.map((w) => w.word),
      invalidWords: val.invalidWords,
      drawnLetters: refill.drawn.map((t) => t.letter),
      ...buildSnapshotMeta(g),
      time: formatHHMM(),
    });
    notice = "";

    if (g.bag.length === 0 && mover.rack.length === 0) {
      const oppLeft = rackPointSum(opp.rack);
      if (g.challengeRule === "void") {
        mover.score += oppLeft * 2;
        g.status = "done";
        g.endReason = `${mover.name} played out (+${oppLeft * 2} rack bonus)`;
        g.winnerIndex =
          g.playerOne.score === g.playerTwo.score
            ? "draw"
            : g.playerOne.score > g.playerTwo.score
              ? 0
              : 1;
        g = await finalizeRatings(g);
        await putGame(g, expectedUpdatedAt);
        return { ok: true, game: g, notice: appendOvertimeNote(g.endReason ?? "Played out.", overtimePenalty, mover.name) };
      }
      // Challenge window for the final move under "double"/"five".
      g.pendingOutplay = true;
      g.turnIndex = actorSeat === 0 ? 1 : 0;
      g.turnCount += 1;
      g.turnStartedAt = Date.now();
      g.updatedAt = Date.now();
      const nextChallenger = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
      if (g.mode === "bot" && nextChallenger.botId) {
        g = scheduleBotThink(g);
      }
      await putGame(g, expectedUpdatedAt);
      return {
        ok: true,
        game: g,
        notice: appendOvertimeNote(`${mover.name} played out; ${opp.name} may challenge.`, overtimePenalty, mover.name),
      };
    }
  }

  if (g.consecutivePasses >= 6) {
    g = await finishByPasses(g);
    await putGame(g, expectedUpdatedAt);
    return { ok: true, game: g, notice: appendOvertimeNote(g.endReason ?? "Game over.", overtimePenalty, mover.name) };
  }

  notice = appendOvertimeNote(notice, overtimePenalty, mover.name);

  if ((g.incrementSec ?? 0) > 0 && g.status === "live") {
    mover.clockSec = Math.min(180 * 60, mover.clockSec + (g.incrementSec ?? 0));
    const latest = g.moves[g.moves.length - 1];
    if (latest && latest.playerIndex === actorSeat) {
      latest.clockSecAfter = mover.clockSec;
    }
  }

  g.turnIndex = actorSeat === 0 ? 1 : 0;
  g.turnCount += 1;
  g.updatedAt = Date.now();
  g.turnStartedAt = Date.now();

  const nextBotSeat = g.turnIndex === 0 ? g.playerOne : g.playerTwo;
  if (g.mode === "bot" && nextBotSeat.botId && g.status === "live") {
    g = scheduleBotThink(g);
  }

  await putGame(g, expectedUpdatedAt);
  return { ok: true, game: g, notice };
}

export async function postGameChat(
  gameId: string,
  channel: "player" | "crowd",
  sender: {
    name: string;
    handle: string;
    avatarUrl: string;
    countryCode: string;
    highestBadgeId?: string;
    isFoundingPlayer?: boolean;
  },
  text: string,
  badge?: string,
): Promise<StoredGameRecord | null> {
  const clean = text.trim().slice(0, 240);
  if (!clean) return await getGameById(gameId);

  const msg: ChatItem = {
    id: `${channel}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sender: sender.name,
    handle: sender.handle,
    avatarUrl: sender.avatarUrl,
    countryCode: sender.countryCode,
    badge,
    highestBadgeId: sender.highestBadgeId,
    isFoundingPlayer: sender.isFoundingPlayer,
    text: clean,
    time: formatHHMM(),
    createdAt: Date.now(),
  };

  return await convexMutation<StoredGameRecord | null>(api.games.appendChat, {
    id: gameId,
    channel,
    message: msg,
  });
}

/** True when this user is the claimed annotator for the game's tournament table. */
export async function isGameAnnotator(
  game: StoredGameRecord,
  userId: string | null,
): Promise<boolean> {
  if (!userId || !game.tournamentMeta?.tableId) return false;
  const tbl = await convexQuery<{ annotatorUserId?: string } | null>(
    api.tournaments.getTableById,
    { id: game.tournamentMeta.tableId },
  ).catch(() => null);
  return tbl?.annotatorUserId === userId;
}

export async function sanitizeGameForViewer(
  game: StoredGameRecord,
  viewerUserId: string | null,
  mode: "play" | "watch",
): Promise<ClientGameView> {
  const isAnnotator =
    mode === "play" && viewerUserId ? await isGameAnnotator(game, viewerUserId) : false;
  let viewerSeat: 0 | 1 | "spectator" = "spectator";
  if (mode === "play" && viewerUserId) {
    if (game.playerOne.userId === viewerUserId) viewerSeat = 0;
    else if (game.playerTwo.userId === viewerUserId) viewerSeat = 1;
    else if (isAnnotator) viewerSeat = game.turnIndex;
  }

  // Hidden information: seated players in /game/[id] ("play" mode) only see their own rack.
  // Spectators in /watch/[id] ("watch" mode) can see both racks across all match types
  // (toggled client-side by the viewer's rack preference). Annotators record a physical
  // game, so they see the board and the mover's rack like a spectator would.
  const done = game.status === "done";
  const isArena = game.mode === "arena";
  const isWatchView = mode === "watch";
  // Vegas bouts/tournaments: racks are never exposed to spectators (or via
  // move-history snapshots), including after the game ends. Seated players
  // still see their own rack in play mode.
  const hideSpectatorRacks = Boolean(game.boutMeta) || Boolean(game.vegasScoring);
  const showP1Rack =
    (viewerSeat === 0 && game.playerOne.userId === viewerUserId) ||
    (!hideSpectatorRacks && (done || isArena || isWatchView || isAnnotator));
  const showP2Rack =
    (viewerSeat === 1 && game.playerTwo.userId === viewerUserId) ||
    (!hideSpectatorRacks && (done || isArena || isWatchView || isAnnotator));

  // Player view unseen = bag + hidden opponent rack. Spectator view unseen = strictly tiles in bag.
  const unseenPool = [...game.bag];
  if (!showP1Rack) unseenPool.push(...game.playerOne.rack.map((t) => t.letter));
  if (!showP2Rack) unseenPool.push(...game.playerTwo.rack.map((t) => t.letter));
  unseenPool.sort();

  const sanitizedMoves = game.moves.map((m) => {
    const canSeeAll = !hideSpectatorRacks && (done || isArena || isWatchView || isAnnotator);
    const seatUserId = m.playerIndex === 0 ? game.playerOne.userId : game.playerTwo.userId;
    const canSeeRack = canSeeAll || (viewerSeat === m.playerIndex && seatUserId === viewerUserId);
    return {
      ...m,
      rackStr: canSeeRack ? m.rackStr : "",
      p1RackAfter: canSeeAll
        ? m.p1RackAfter
        : viewerSeat === 0 && game.playerOne.userId === viewerUserId
          ? m.p1RackAfter
          : undefined,
      p2RackAfter: canSeeAll
        ? m.p2RackAfter
        : viewerSeat === 1 && game.playerTwo.userId === viewerUserId
          ? m.p2RackAfter
          : undefined,
      bagLettersAfter: canSeeAll ? m.bagLettersAfter : undefined,
    };
  });

  const now = Date.now();
  const activeThinking =
    game.status === "live" &&
    !!game.botThinkUntil &&
    !!(game.turnIndex === 0 ? game.playerOne : game.playerTwo).botId;

  const elapsedThinkSec =
    activeThinking && game.botThinkStartedAt
      ? Math.max(0, Math.floor((now - game.botThinkStartedAt) / 1000))
      : 0;

  // Server-authoritative clock: the active seat's clock is reduced by elapsed turn time.
  const activeSeat = game.turnIndex === 0 ? game.playerOne : game.playerTwo;
  const activeIsBot = !!activeSeat.botId;
  const pausedForReady = isClockWaitingOnReady(game);
  const humanTurnElapsed =
    game.status === "live" && !activeIsBot && !pausedForReady && game.turnStartedAt
      ? Math.max(0, Math.floor((now - game.turnStartedAt) / 1000))
      : 0;

  let p1Clock = game.playerOne.clockSec;
  let p2Clock = game.playerTwo.clockSec;

  if (game.status === "live") {
    if (activeIsBot && activeThinking) {
      if (game.turnIndex === 0) p1Clock = Math.max(5, game.playerOne.clockSec - elapsedThinkSec);
      else p2Clock = Math.max(5, game.playerTwo.clockSec - elapsedThinkSec);
    } else if (!activeIsBot) {
      const ot = getOvertimeMaxSec(game);
      if (game.turnIndex === 0) p1Clock = Math.max(-ot, game.playerOne.clockSec - humanTurnElapsed);
      else p2Clock = Math.max(-ot, game.playerTwo.clockSec - humanTurnElapsed);
    }
  }

  let nextArenaMatchId: string | null = null;
  if (game.mode === "arena" && game.status === "done" && game.arenaSlot) {
    const arena = await listArenaGames();
    nextArenaMatchId =
      arena.find((g) => g.mode === "arena" && g.arenaSlot === game.arenaSlot && g.status === "live")
        ?.id ?? null;
  }

  const canSeeViewers = isWatchView || viewerSeat === 0 || viewerSeat === 1;
  const activeViewers = canSeeViewers ? await resolveActiveViewerProfiles(game) : undefined;

  return {
    id: game.id,
    mode: game.mode,
    dictionary: game.dictionary,
    minutesPerSide: game.minutesPerSide,
    challengeRule: game.challengeRule,
    rated: game.rated,
    status: game.status,
    winnerIndex: game.winnerIndex,
    endReason: game.endReason,
    turnIndex: game.turnIndex,
    turnCount: game.turnCount,
    consecutivePasses: game.consecutivePasses,
    pendingOutplay: Boolean(game.pendingOutplay),
    viewerSeat,
    isAnnotator,
    playerOne: {
      ...game.playerOne,
      clockSec: p1Clock,
      rackCount: game.playerOne.rack.length,
      rack: showP1Rack ? game.playerOne.rack : [],
    },
    playerTwo: {
      ...game.playerTwo,
      clockSec: p2Clock,
      rackCount: game.playerTwo.rack.length,
      rack: showP2Rack ? game.playerTwo.rack : [],
    },
    bagCount: game.bag.length,
    unseenCount: unseenPool.length,
    unseenLetters: unseenPool,
    initialP1Rack: !hideSpectatorRacks && (done || isArena) ? game.initialP1Rack : undefined,
    initialP2Rack: !hideSpectatorRacks && (done || isArena) ? game.initialP2Rack : undefined,
    isBotThinking: activeThinking,
    botThinkUntil: activeThinking ? (game.botThinkUntil ?? null) : null,
    board: game.board,
    lastWordKeys: game.lastWordKeys,
    moves: sanitizedMoves,
    playerChat: mode === "play" ? game.playerChat : [],
    crowdComments: mode === "watch" ? game.crowdComments : [],
    viewerCount: pruneViewersMap(game.activeViewers, now).count,
    activeViewers,
    nextArenaMatchId,
    tournamentMeta: game.tournamentMeta,
    boutMeta: game.boutMeta,
    vegasScoring: game.vegasScoring,
    vegasTerms: game.vegasTerms,
    inviteToken:
      viewerSeat === 0 && game.mode === "friend" && game.status === "waiting"
        ? game.inviteToken
        : undefined,
    overtimeMaxSec: game.overtimeMaxSec ?? OVERTIME_MAX_SEC,
    incrementSec: game.incrementSec ?? 0,
    readySeats: game.readySeats,
    abortRequestedBy: game.abortRequestedBy,
    p1RatingBefore: game.p1RatingBefore,
    p1RatingAfter: game.p1RatingAfter,
    p1RatingDelta: game.p1RatingDelta,
    p2RatingBefore: game.p2RatingBefore,
    p2RatingAfter: game.p2RatingAfter,
    p2RatingDelta: game.p2RatingDelta,
    seriesId: game.seriesId,
    seriesGameNumber: game.seriesGameNumber,
    rematchGameId: game.rematchGameId,
    createdAt: game.createdAt,
    updatedAt: game.updatedAt,
  };
}

export async function createOrJoinRematch(
  prevGameId: string,
  actor: PublicUser,
): Promise<{ ok: true; gameId: string; inviteToken?: string } | { ok: false; error: string; status: number }> {
  const prev = await getGameById(prevGameId);
  if (!prev) return { ok: false, error: "Previous game not found.", status: 404 };
  if (prev.mode === "arena") {
    return { ok: false, error: "Exhibition games cannot be rematched.", status: 400 };
  }
  const isP1 = prev.playerOne.userId === actor.id;
  const isP2 = prev.playerTwo.userId === actor.id;
  if (!isP1 && !isP2) {
    return { ok: false, error: "Only players from this match can start a rematch.", status: 403 };
  }
  if (prev.status !== "done") {
    return { ok: false, error: "Finish the current game before starting a rematch.", status: 409 };
  }

  const seriesId = prev.seriesId ?? prev.id;
  const nextNum = (prev.seriesGameNumber ?? 1) + 1;

  if (prev.mode === "bot") {
    const botId = prev.playerOne.botId ?? prev.playerTwo.botId ?? "bramble";

    // Santa's series is first to three. Once it is decided, the door is shut
    // until midnight UTC instead of quietly spawning a sixth game.
    if (isSantaSeriesId(prev.seriesId)) {
      const summary = await convexQuery<{
        series: { gamesPlayed: number; userWins: number; oppWins: number; draws: number };
      }>(api.games.headToHead, {
        userId: actor.id,
        opponentKey: `b:${botId}`,
        seriesId: prev.seriesId,
      });
      const progress = santaSeriesProgress({
        gamesPlayed: summary.series.gamesPlayed,
        userWins: summary.series.userWins,
        santaWins: summary.series.oppWins,
        draws: summary.series.draws,
      });
      if (progress.complete) {
        return {
          ok: false,
          error: progress.won
            ? "You already took this door. The next one opens at midnight UTC."
            : "This door is closed. The next one opens at midnight UTC.",
          status: 409,
        };
      }
    }

    const rec = await createGameRecord({
      mode: "bot",
      creator: actor,
      botId,
      dictionary: prev.dictionary,
      minutesPerSide: prev.minutesPerSide,
      overtimeMaxSec: prev.overtimeMaxSec,
      incrementSec: prev.incrementSec,
      challengeRule: prev.challengeRule,
      firstSeatIsBot: !prev.playerOne.botId,
      rated: prev.rated,
      seriesId,
      seriesGameNumber: nextNum,
    });
    return { ok: true, gameId: rec.id };
  }

  if (prev.rematchGameId) {
    const existingRematch = await getGameById(prev.rematchGameId);
    if (existingRematch && existingRematch.status !== "done") {
      if (existingRematch.status === "waiting" && existingRematch.playerOne.userId !== actor.id) {
        const joined = await joinWaitingGame(
          existingRematch.id,
          actor,
          existingRematch.inviteToken,
        );
        if (joined.ok) {
          return { ok: true, gameId: joined.game.id };
        }
      }
      return {
        ok: true,
        gameId: existingRematch.id,
        inviteToken: existingRematch.inviteToken,
      };
    }
  }

  const opponentSeat = isP1 ? prev.playerTwo : prev.playerOne;
  const rec = await createGameRecord({
    mode: "friend",
    creator: actor,
    dictionary: prev.dictionary,
    minutesPerSide: prev.minutesPerSide,
    overtimeMaxSec: prev.overtimeMaxSec,
    incrementSec: prev.incrementSec,
    challengeRule: prev.challengeRule,
    rated: actor.isGuest ? false : prev.rated,
    seriesId,
    seriesGameNumber: nextNum,
    ...(prev.vegasScoring ? { vegasScoring: true } : {}),
    ...(prev.vegasTerms ? { vegasTerms: prev.vegasTerms } : {}),
    swapSeatsOnJoin: isP1,
    ...(opponentSeat.userId ? { rematchTargetUserId: opponentSeat.userId } : {}),
  });

  await putGame({
    ...prev,
    seriesId,
    seriesGameNumber: prev.seriesGameNumber ?? 1,
    rematchGameId: rec.id,
    updatedAt: Date.now(),
  }).catch(() => null);

  if (opponentSeat.handle && opponentSeat.userId) {
    const privateOpponent = await getPrivateUserByHandle(opponentSeat.handle).catch(() => null);
    if (
      privateOpponent &&
      !privateOpponent.isGuest &&
      privateOpponent.email &&
      privateOpponent.preferences?.emailNotifications !== false
    ) {
      const mail = buildRematchEmail({
        recipientHandle: opponentSeat.handle,
        challengerHandle: actor.handle,
        challengerName: actor.fullName,
        gameId: rec.id,
        inviteToken: rec.inviteToken,
        dictionary: prev.dictionary,
        minutesPerSide: prev.minutesPerSide,
        rated: rec.rated,
        seriesGameNumber: nextNum,
      });
      sendKoalaEmailBackground({
        to: privateOpponent.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
    }
  }

  return { ok: true, gameId: rec.id, inviteToken: rec.inviteToken };
}

export interface HeadToHeadSummary {
  leftName: string;
  rightName: string;
  leftWins: number;
  rightWins: number;
  draws: number;
  totalGames: number;
  leftAvgScore: number;
  rightAvgScore: number;
  seriesId: string | null;
  seriesGameNumber: number;
  seriesLeftWins: number;
  seriesRightWins: number;
  seriesDraws: number;
  seriesCompletedGames: number;
}

export async function getGameSeriesStats(
  gameId: string,
  viewerUserId: string | null,
): Promise<HeadToHeadSummary | null> {
  const g = await getGameById(gameId);
  if (!g || g.mode === "arena") return null;

  const p1UserId = g.playerOne.userId;
  const p2UserId = g.playerTwo.userId;

  // Determine anchor human userId (required to query indexed user games).
  let anchorSeat: 0 | 1 | null = null;
  if (viewerUserId && p1UserId === viewerUserId) anchorSeat = 0;
  else if (viewerUserId && p2UserId === viewerUserId) anchorSeat = 1;
  else if (p1UserId) anchorSeat = 0;
  else if (p2UserId) anchorSeat = 1;
  if (anchorSeat === null) return null;

  const anchorPlayer = anchorSeat === 0 ? g.playerOne : g.playerTwo;
  const oppPlayer = anchorSeat === 0 ? g.playerTwo : g.playerOne;
  const anchorUserId = anchorPlayer.userId;
  if (!anchorUserId) return null;

  const oppKey = oppPlayer.botId
    ? `b:${oppPlayer.botId}`
    : oppPlayer.userId
      ? `u:${oppPlayer.userId}`
      : "";
  if (!oppKey) return null;

  const seriesId = g.seriesId ?? (g.seriesGameNumber && g.seriesGameNumber > 1 ? g.id : undefined);
  let raw: {
    totalGames: number;
    userWins: number;
    oppWins: number;
    draws: number;
    userAvgScore: number;
    oppAvgScore: number;
    series: {
      seriesId: string | null;
      gamesPlayed: number;
      userWins: number;
      oppWins: number;
      draws: number;
    };
  };
  try {
    raw = await convexQuery<typeof raw>(api.games.headToHead, {
      userId: anchorUserId,
      opponentKey: oppKey,
      ...(seriesId ? { seriesId } : {}),
    });
  } catch {
    return null;
  }

  // Always present current Seat 0 (left) vs Seat 1 (right) consistently with the HUD order!
  const anchorIsLeft = anchorSeat === 0;
  return {
    leftName: g.playerOne.name,
    rightName: g.playerTwo.name,
    leftWins: anchorIsLeft ? raw.userWins : raw.oppWins,
    rightWins: anchorIsLeft ? raw.oppWins : raw.userWins,
    draws: raw.draws,
    totalGames: raw.totalGames,
    leftAvgScore: anchorIsLeft ? raw.userAvgScore : raw.oppAvgScore,
    rightAvgScore: anchorIsLeft ? raw.oppAvgScore : raw.userAvgScore,
    seriesId: g.seriesId ?? null,
    seriesGameNumber: g.seriesGameNumber ?? 1,
    seriesLeftWins: anchorIsLeft ? raw.series.userWins : raw.series.oppWins,
    seriesRightWins: anchorIsLeft ? raw.series.oppWins : raw.series.userWins,
    seriesDraws: raw.series.draws,
    seriesCompletedGames: raw.series.gamesPlayed,
  };
}

/**
 * A board with no activity for far longer than its own turn length has been
 * abandoned: the player closed the tab, the bot can no longer be ticked, and
 * nothing will ever move it again. The record still exists (history, ratings),
 * but it must not sit in the watch lobby as if a game were in progress.
 */
const ABANDONED_MIN_MS = 20 * 60_000;

function isAbandonedLiveGame(game: StoredGameRecord, now: number): boolean {
  // `updatedAt` moves when spectators join or a viewer heartbeat lands, so it
  // says nothing about whether the players are still there. The current turn's
  // start (or the bot's pending think, or the last auto tick) is the honest
  // signal; a board with none of those has never started moving.
  const lastActivity =
    Math.max(game.turnStartedAt ?? 0, game.botThinkUntil ?? 0, game.lastAutoTickAt ?? 0) ||
    game.createdAt;
  const perTurnMs = Math.max(1, game.minutesPerSide) * 60_000;
  return now - lastActivity > Math.max(ABANDONED_MIN_MS, perTurnMs * 3);
}

export async function listLobbyGamesSummary(viewerUserId?: string | null) {
  await ensureAndAdvanceArenaGames(ARENA_LOBBY_MIN_INTERVAL_MS);
  let games = await listLiveGames();
  if (!ARENA_ENABLED) games = games.filter((g) => g.mode !== "arena");
  const before = games.map((g) => g.status);
  const settled = await settleTimeouts(games, Date.now());
  if (settled.mutated) {
    const changed = settled.games.filter((g, i) => g.status !== before[i]);
    await putGames(changed);
    games = settled.games;
  }
  const now = Date.now();

  const liveWatchGames: LobbyWatchCard[] = games
    .filter((g) => g.status === "live" && !isAbandonedLiveGame(g, now))
    .sort((a, b) => {
      // Showcase in-progress games with real tiles ahead of 0-0 unstarted tables
      const aStarted = a.moves.length > 0 ? 1 : 0;
      const bStarted = b.moves.length > 0 ? 1 : 0;
      if (aStarted !== bStarted) return bStarted - aStarted;

      const aHuman = a.mode !== "arena" ? 1 : 0;
      const bHuman = b.mode !== "arena" ? 1 : 0;
      if (aHuman !== bHuman) return bHuman - aHuman;

      return (
        pruneViewersMap(b.activeViewers, now).count -
        pruneViewersMap(a.activeViewers, now).count
      );
    })
    // One live card per human player: if stale duplicates exist, the
    // best-ranked game wins and the rest stay off the watch list.
    .filter((() => {
      const seated = new Set<string>();
      return (g) => {
        const ids = [g.playerOne.userId, g.playerTwo.userId].filter(
          (id): id is string => Boolean(id),
        );
        if (ids.some((id) => seated.has(id))) return false;
        ids.forEach((id) => seated.add(id));
        return true;
      };
    })())
    .slice(0, 6)
    .map((g) => {
      const last = g.moves[g.moves.length - 1];
      return {
        id: g.id,
        mode: g.mode,
        arenaSlot: g.arenaSlot ?? null,
        dictionary: g.dictionary,
        minutesPerSide: g.minutesPerSide,
        status: g.status,
        playerOne: {
          name: g.playerOne.name,
          handle: g.playerOne.handle,
          avatarUrl: g.playerOne.avatarUrl,
          countryCode: g.playerOne.countryCode,
          rating: g.playerOne.rating,
          score: g.playerOne.score,
        },
        playerTwo: {
          name: g.playerTwo.name,
          handle: g.playerTwo.handle,
          avatarUrl: g.playerTwo.avatarUrl,
          countryCode: g.playerTwo.countryCode,
          rating: g.playerTwo.rating,
          score: g.playerTwo.score,
        },
        lastMoveWord: last?.word,
        lastMovePoints: last?.points,
        viewerCount: pruneViewersMap(g.activeViewers, now).count,
        board: g.board,
        lastWordKeys: g.lastWordKeys,
        updatedAt: g.updatedAt,
      };
    });

  const userActiveGames = viewerUserId
    ? (await listUserActiveGames(viewerUserId))
        .filter(
          (g) =>
            g.mode !== "arena" &&
            g.status !== "done" &&
            (g.playerOne.userId === viewerUserId || g.playerTwo.userId === viewerUserId),
        )
        .slice(0, 10)
        .map((g) => ({
          id: g.id,
          dictionary: g.dictionary,
          minutesPerSide: g.minutesPerSide,
          playerOne: {
            name: g.playerOne.name,
            handle: g.playerOne.handle,
            score: g.playerOne.score,
            rating: g.playerOne.rating,
          },
          playerTwo: {
            name: g.playerTwo.name,
            handle: g.playerTwo.handle,
            avatarUrl: g.playerTwo.avatarUrl,
            countryCode: g.playerTwo.countryCode,
            score: g.playerTwo.score,
            rating: g.playerTwo.rating,
          },
          turnIndex: g.turnIndex,
          status: g.status,
          updatedAt: g.updatedAt,
        }))
    : [];

  return {
    liveWatchGames,
    userActiveGames,
    botRoster: KOALA_BOTS,
  };
}

export interface RatingBucketStats {
  gamesPlayed: number;
  averageGame: number;
  averagePlay: number;
  highGame: number;
  bestPlay: number;
  bingos: number;
  lastUpdatedAt: number | null;
}

export interface UserStatsSummary {
  gamesPlayed: number;
  activeGames: number;
  gamesWon: number;
  pointsScored: number;
  bingosPlayed: number;
  phoniesPlayed: number;
  challengesWon: number;
  highGame: number;
  bestPlay: number;
  averageGame: number;
  bucketStats: Record<RatingBucketKey, RatingBucketStats>;
}

function emptyBucketStats(): RatingBucketStats {
  return {
    gamesPlayed: 0,
    averageGame: 0,
    averagePlay: 0,
    highGame: 0,
    bestPlay: 0,
    bingos: 0,
    lastUpdatedAt: null,
  };
}

/** Pure career & per-bucket stat aggregator (testable without database round-trips). */
export function aggregateUserCareerStats(userId: string, games: StoredGameRecord[]): UserStatsSummary {
  const seen = new Set<string>();
  let gamesPlayed = 0;
  let activeGames = 0;
  let gamesWon = 0;
  let pointsScored = 0;
  let bingosPlayed = 0;
  let phoniesPlayed = 0;
  let challengesWon = 0;
  let highGame = 0;
  let bestPlay = 0;

  const bucketAcc: Record<
    RatingBucketKey,
    {
      gamesPlayed: number;
      pointsScored: number;
      playPoints: number;
      playCount: number;
      highGame: number;
      bestPlay: number;
      bingos: number;
      lastUpdatedAt: number | null;
    }
  > = {
    cswRapid: { gamesPlayed: 0, pointsScored: 0, playPoints: 0, playCount: 0, highGame: 0, bestPlay: 0, bingos: 0, lastUpdatedAt: null },
    cswRegular: { gamesPlayed: 0, pointsScored: 0, playPoints: 0, playCount: 0, highGame: 0, bestPlay: 0, bingos: 0, lastUpdatedAt: null },
    cswBlitz: { gamesPlayed: 0, pointsScored: 0, playPoints: 0, playCount: 0, highGame: 0, bestPlay: 0, bingos: 0, lastUpdatedAt: null },
    nwlRapid: { gamesPlayed: 0, pointsScored: 0, playPoints: 0, playCount: 0, highGame: 0, bestPlay: 0, bingos: 0, lastUpdatedAt: null },
  };

  for (const g of games) {
    if (g.mode === "arena" || seen.has(g.id)) continue;
    seen.add(g.id);
    const isP1 = g.playerOne.userId === userId;
    const isP2 = g.playerTwo.userId === userId;
    if (!isP1 && !isP2) continue;

    if (g.status === "live") {
      activeGames += 1;
      continue;
    }
    if (g.status !== "done") continue;

    gamesPlayed += 1;
    const myIdx: 0 | 1 = isP1 ? 0 : 1;
    const mySeat = isP1 ? g.playerOne : g.playerTwo;
    const myScore = typeof mySeat.score === "number" ? mySeat.score : 0;
    if (g.winnerIndex === myIdx) gamesWon += 1;
    pointsScored += myScore;
    if (myScore > highGame) highGame = myScore;

    const bucketKey = getRatingBucket(g.dictionary, g.minutesPerSide);
    const b = bucketAcc[bucketKey];
    b.gamesPlayed += 1;
    b.pointsScored += myScore;
    if (myScore > b.highGame) b.highGame = myScore;
    if (b.lastUpdatedAt === null || g.updatedAt > b.lastUpdatedAt) {
      b.lastUpdatedAt = g.updatedAt;
    }

    for (const m of g.moves ?? []) {
      const isUpheldChallenge = m.challenged && m.challengeResult === "upheld";
      if (isUpheldChallenge) {
        if (m.playerIndex === myIdx) phoniesPlayed += 1;
        else challengesWon += 1;
      }
      if (m.playerIndex === myIdx && m.kind === "play" && !isUpheldChallenge) {
        const pts = typeof m.points === "number" ? m.points : 0;
        b.playPoints += pts;
        b.playCount += 1;
        if (pts > bestPlay) bestPlay = pts;
        if (pts > b.bestPlay) b.bestPlay = pts;
        if (Array.isArray(m.tilesPlaced) && m.tilesPlaced.length >= 7) {
          bingosPlayed += 1;
          b.bingos += 1;
        }
      }
    }
  }

  const bucketStats: Record<RatingBucketKey, RatingBucketStats> = {
    cswRapid: emptyBucketStats(),
    cswRegular: emptyBucketStats(),
    cswBlitz: emptyBucketStats(),
    nwlRapid: emptyBucketStats(),
  };
  for (const key of Object.keys(bucketAcc) as RatingBucketKey[]) {
    const a = bucketAcc[key];
    bucketStats[key] = {
      gamesPlayed: a.gamesPlayed,
      averageGame: a.gamesPlayed > 0 ? Math.round(a.pointsScored / a.gamesPlayed) : 0,
      averagePlay: a.playCount > 0 ? Math.round(a.playPoints / a.playCount) : 0,
      highGame: a.highGame,
      bestPlay: a.bestPlay,
      bingos: a.bingos,
      lastUpdatedAt: a.lastUpdatedAt,
    };
  }

  return {
    gamesPlayed,
    activeGames,
    gamesWon,
    pointsScored,
    bingosPlayed,
    phoniesPlayed,
    challengesWon,
    highGame,
    bestPlay,
    averageGame: gamesPlayed > 0 ? Math.round(pointsScored / gamesPlayed) : 0,
    bucketStats,
  };
}

export async function computeUserStats(userId: string): Promise<UserStatsSummary> {
  const games = await listUserGames(userId);
  return aggregateUserCareerStats(userId, games);
}

/**
 * Career stats with and without one finished game. A single read gives the
 * game-end hook its before/after comparison without a second Convex round-trip.
 */
export async function computeUserStatsAroundGame(
  userId: string,
  gameId: string,
): Promise<{ before: UserStatsSummary; after: UserStatsSummary }> {
  const games = await listUserGames(userId);
  return {
    before: aggregateUserCareerStats(
      userId,
      games.filter((game) => game.id !== gameId),
    ),
    after: aggregateUserCareerStats(userId, games),
  };
}

export interface UserGameHistoryItem {
  id: string;
  mode: StoredGameRecord["mode"];
  dictionary: DictionaryName;
  minutesPerSide: number;
  overtimeMaxSec: number;
  incrementSec: number;
  challengeRule: StoredGameRecord["challengeRule"];
  rated: boolean;
  result: "win" | "loss" | "draw";
  myScore: number;
  opponentScore: number;
  viewerWentFirst: boolean;
  ratingDelta?: number;
  ratingAfter?: number;
  seriesId?: string;
  seriesGameNumber?: number;
  opponent: {
    name: string;
    handle: string;
    avatarUrl: string;
    countryCode: string;
    rating: number;
  };
  moveCount: number;
  endReason?: string;
  endedAt: number;
}

/** Finished (non-arena) games for a player, newest first, for profile review. */
export async function migrateGuestGames(
  guestUserId: string,
  registeredUser: PublicUser,
): Promise<void> {
  const games = await listUserGames(guestUserId);
  for (const g of games) {
    let changed = false;
    const nextP1 = { ...g.playerOne };
    const nextP2 = { ...g.playerTwo };
    if (nextP1.userId === guestUserId) {
      nextP1.userId = registeredUser.id;
      nextP1.name = registeredUser.fullName;
      nextP1.handle = registeredUser.handle;
      nextP1.avatarUrl = registeredUser.avatarUrl;
      nextP1.countryCode = registeredUser.countryCode;
      changed = true;
    }
    if (nextP2.userId === guestUserId) {
      nextP2.userId = registeredUser.id;
      nextP2.name = registeredUser.fullName;
      nextP2.handle = registeredUser.handle;
      nextP2.avatarUrl = registeredUser.avatarUrl;
      nextP2.countryCode = registeredUser.countryCode;
      changed = true;
    }
    if (!changed) continue;
    const nextMoves = g.moves.map((m) =>
      (m.playerIndex === 0 && g.playerOne.userId === guestUserId) ||
      (m.playerIndex === 1 && g.playerTwo.userId === guestUserId)
        ? {
            ...m,
            playerName: registeredUser.fullName,
            playerHandle: registeredUser.handle,
            avatarUrl: registeredUser.avatarUrl,
          }
        : m,
    );
    await putGame(
      {
        ...g,
        playerOne: nextP1,
        playerTwo: nextP2,
        moves: nextMoves,
      },
      g.updatedAt,
    ).catch(() => null);
  }
}

export async function listUserGameHistory(
  userId: string,
  limit = 40,
): Promise<UserGameHistoryItem[]> {
  const games = await listUserGames(userId);
  const capped = Math.max(1, Math.min(80, limit));

  return games
    .filter((g) => g.status === "done" && g.mode !== "arena")
    .filter((g) => g.playerOne.userId === userId || g.playerTwo.userId === userId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, capped)
    .map((g) => {
      const isP1 = g.playerOne.userId === userId;
      const me = isP1 ? g.playerOne : g.playerTwo;
      const opponent = isP1 ? g.playerTwo : g.playerOne;
      const mySeat = isP1 ? 0 : 1;
      const ratingDelta = isP1 ? g.p1RatingDelta : g.p2RatingDelta;
      const ratingAfter = isP1 ? g.p1RatingAfter : g.p2RatingAfter;

      let result: UserGameHistoryItem["result"];
      if (g.winnerIndex === "draw") {
        result = "draw";
      } else if (typeof g.winnerIndex === "number") {
        result = g.winnerIndex === mySeat ? "win" : "loss";
      } else {
        result =
          me.score === opponent.score ? "draw" : me.score > opponent.score ? "win" : "loss";
      }

      return {
        id: g.id,
        mode: g.mode,
        dictionary: g.dictionary,
        minutesPerSide: g.minutesPerSide,
        overtimeMaxSec: g.overtimeMaxSec ?? OVERTIME_MAX_SEC,
        incrementSec: g.incrementSec ?? 0,
        challengeRule: g.challengeRule,
        rated: g.rated,
        result,
        myScore: me.score,
        opponentScore: opponent.score,
        viewerWentFirst: isP1,
        ratingDelta,
        ratingAfter,
        seriesId: g.seriesId,
        seriesGameNumber: g.seriesGameNumber,
        opponent: {
          name: opponent.name,
          handle: opponent.handle,
          avatarUrl: opponent.avatarUrl,
          countryCode: opponent.countryCode,
          rating: opponent.rating,
        },
        moveCount: g.moves.length,
        endReason: g.endReason,
        endedAt: g.updatedAt,
      };
    });
}

export interface BotMasteryEntry {
  botId: string;
  wins: number;
  losses: number;
  draws: number;
  bestMargin: number | null;
  defeated: boolean;
}

export async function getUserBotProgress(
  userId: string,
): Promise<Record<string, BotMasteryEntry>> {
  const result: Record<string, BotMasteryEntry> = {};
  for (const bot of KOALA_BOTS) {
    result[bot.id] = {
      botId: bot.id,
      wins: 0,
      losses: 0,
      draws: 0,
      bestMargin: null,
      defeated: false,
    };
  }
  const games = await listUserGames(userId);
  for (const g of games) {
    if (g.status !== "done" || g.mode !== "bot") continue;
    const isP1 = g.playerOne.userId === userId;
    const isP2 = g.playerTwo.userId === userId;
    if (!isP1 && !isP2) continue;

    const mySeat = isP1 ? 0 : 1;
    const me = isP1 ? g.playerOne : g.playerTwo;
    const opp = isP1 ? g.playerTwo : g.playerOne;
    const botId = opp.botId;
    if (!botId || !result[botId]) continue;

    const entry = result[botId];
    const margin = me.score - opp.score;
    if (g.winnerIndex === mySeat) {
      entry.wins += 1;
      entry.defeated = true;
      entry.bestMargin = entry.bestMargin === null ? margin : Math.max(entry.bestMargin, margin);
    } else if (g.winnerIndex === "draw") {
      entry.draws += 1;
    } else {
      entry.losses += 1;
    }
  }
  return result;
}

export async function saveGameKoachReport(
  gameId: string,
  seatKey: "0" | "1",
  analysis: KoachAnalysis,
): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const latest = await getStoredGameById(gameId);
    if (!latest) return;
    const expectedUpdatedAt = latest.updatedAt;
    const updated: StoredGameRecord = {
      ...latest,
      koachReports: {
        ...(latest.koachReports ?? {}),
        [seatKey]: analysis,
      },
      updatedAt: Date.now(),
    };
    try {
      await putGame(updated, expectedUpdatedAt);
      return;
    } catch (err) {
      if (!isOccConflict(err) || attempt === 1) return;
    }
  }
}
