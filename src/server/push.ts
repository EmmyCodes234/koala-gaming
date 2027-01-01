import crypto from "node:crypto";
import { api } from "../../convex/_generated/api";
import { convexMutation, convexQuery } from "./convex";
import type { StoredGameRecord } from "./gameStore";

export type PushCategory =
  | "your_turn"
  | "matches"
  | "results"
  | "tournaments"
  | "clubs"
  | "mentions"
  | "vegas"
  | "account"
  | "digest";

export interface EnqueuePushInput {
  userId: string;
  kind: string;
  category: PushCategory;
  title: string;
  body: string;
  url?: string;
  data?: Record<string, unknown>;
  collapseKey?: string;
  threadId?: string;
  priority?: "high" | "normal";
  sound?: string;
  channelId?: string;
  scheduledFor?: number;
  expiresAt?: number;
  dedupeKey?: string;
}

/** Queue a push notification. Never throws into the calling domain flow. */
export async function enqueuePush(input: EnqueuePushInput): Promise<string | null> {
  if (!input.userId) return null;
  try {
    return await convexMutation<string>(api.push.enqueueNotification, {
      userId: input.userId,
      kind: input.kind,
      category: input.category,
      title: input.title,
      body: input.body,
      url: input.url,
      data: input.data,
      collapseKey: input.collapseKey,
      threadId: input.threadId,
      priority: input.priority ?? "normal",
      sound: input.sound,
      channelId: input.channelId,
      scheduledFor: input.scheduledFor,
      expiresAt: input.expiresAt,
      dedupeKey: input.dedupeKey,
    });
  } catch (error) {
    console.error("[push] enqueue failed", error);
    return null;
  }
}

// ---------- Live activity snapshots ----------

export interface GameLiveSnapshot {
  gameId: string;
  status: string;
  dictionary: string;
  p1Name: string;
  p1Handle: string;
  p1Score: number;
  p2Name: string;
  p2Handle: string;
  p2Score: number;
  turn: number;
  p1Clock: number;
  p2Clock: number;
  turnStartedAt: number | null;
  turnEndsAt: number | null;
  lastWord: string;
  lastWordPoints: number;
  lastWordBy: number;
  winner: string | null;
  endReason: string;
  pendingOutplay: boolean;
  updatedAt: number;
  url: string;
}

export function buildGameLiveSnapshot(game: StoredGameRecord): GameLiveSnapshot {
  const last = game.moves.length > 0 ? game.moves[game.moves.length - 1] : null;
  const activePlayer = game.turnIndex === 0 ? game.playerOne : game.playerTwo;
  const otMax = game.overtimeMaxSec ?? 300;
  let turnEndsAt: number | null = null;
  if (game.status === "live") {
    const start = game.turnStartedAt ?? game.updatedAt;
    if (activePlayer.clockSec > 0) turnEndsAt = start + activePlayer.clockSec * 1000;
    else turnEndsAt = start + Math.max(0, otMax + activePlayer.clockSec) * 1000;
  }
  const winner = game.winnerIndex === "draw"
    ? "draw"
    : game.winnerIndex === 0
      ? "0"
      : game.winnerIndex === 1
        ? "1"
        : null;
  return {
    gameId: game.id,
    status: game.status === "done" ? "done" : "live",
    dictionary: game.dictionary,
    p1Name: game.playerOne.name,
    p1Handle: game.playerOne.handle,
    p1Score: game.playerOne.score,
    p2Name: game.playerTwo.name,
    p2Handle: game.playerTwo.handle,
    p2Score: game.playerTwo.score,
    turn: game.turnIndex,
    p1Clock: game.playerOne.clockSec,
    p2Clock: game.playerTwo.clockSec,
    turnStartedAt: game.turnStartedAt ?? null,
    turnEndsAt,
    lastWord: last ? last.hookedWord || last.word || "" : "",
    lastWordPoints: last?.points ?? 0,
    lastWordBy: last?.playerIndex ?? -1,
    winner,
    endReason: game.endReason ?? "",
    pendingOutplay: Boolean(game.pendingOutplay),
    updatedAt: game.updatedAt,
    url: `game/${game.id}`,
  };
}

function snapshotHash(snapshot: GameLiveSnapshot): string {
  const { updatedAt: _updatedAt, ...stable } = snapshot;
  return crypto.createHash("sha1").update(JSON.stringify(stable)).digest("hex");
}

export async function notifyGameLiveActivity(game: StoredGameRecord): Promise<void> {
  if (game.status !== "live" && game.status !== "done") return;
  const snapshot = buildGameLiveSnapshot(game);
  try {
    await convexMutation(api.push.enqueueLiveActivityUpdate, {
      gameId: game.id,
      snapshot,
      snapshotHash: snapshotHash(snapshot),
    });
  } catch (error) {
    console.error("[push] live activity enqueue failed", error);
  }
}

// ---------- Game event pushes (your turn / finished) ----------

const PUSHABLE_GAME_MODES = new Set<StoredGameRecord["mode"]>(["seek", "friend", "tournament"]);

export async function notifyGameStateChanged(game: StoredGameRecord): Promise<void> {
  await notifyGameLiveActivity(game);
  if (!PUSHABLE_GAME_MODES.has(game.mode)) return;
  const now = Date.now();

  if (game.status === "live") {
    const readyOk = !game.readySeats || (game.readySeats[0] && game.readySeats[1]);
    if (!readyOk) return;
    const activeSeat = game.turnIndex;
    const active = activeSeat === 0 ? game.playerOne : game.playerTwo;
    const opponent = activeSeat === 0 ? game.playerTwo : game.playerOne;
    if (!active.userId || active.botId || !opponent.userId) return;
    const last = game.moves.length > 0 ? game.moves[game.moves.length - 1] : null;
    let body = `Your game with ${opponent.name} is ready.`;
    if (last && last.playerIndex !== activeSeat) {
      if (last.kind === "play") {
        body = `${last.playerName} played ${last.hookedWord || last.word} for ${last.points}.`;
      } else if (last.kind === "pass") {
        body = `${last.playerName} passed. The board is yours.`;
      } else if (last.kind === "swap") {
        body = `${last.playerName} swapped tiles. Your move.`;
      } else if (last.kind === "challenge") {
        body = `${last.playerName} made a challenge. Your move.`;
      } else {
        body = `${last.playerName} moved. Your turn.`;
      }
    }
    await enqueuePush({
      userId: active.userId,
      kind: "game_your_turn",
      category: "your_turn",
      title: "Your turn",
      body,
      url: `game/${game.id}`,
      data: { gameId: game.id },
      collapseKey: `game-${game.id}`,
      threadId: `game-${game.id}`,
      priority: "high",
      channelId: "your_turn",
      scheduledFor: now + 4_000,
      expiresAt: now + 45 * 60_000,
      dedupeKey: `turn:${game.id}:${game.turnCount}:${game.turnIndex}:${last?.turn ?? 0}`,
    });
    return;
  }

  if (game.status === "done") {
    const seats: Array<{ seat: 0 | 1; player: StoredGameRecord["playerOne"]; opp: StoredGameRecord["playerOne"] }> = [
      { seat: 0, player: game.playerOne, opp: game.playerTwo },
      { seat: 1, player: game.playerTwo, opp: game.playerOne },
    ];
    for (const { seat, player, opp } of seats) {
      if (!player.userId || player.botId) continue;
      const draw = game.winnerIndex === "draw";
      const won = game.winnerIndex === seat;
      const title = draw ? "Draw" : won ? "You won" : "Game finished";
      const body = draw
        ? `You drew ${player.score}-${opp.score} with ${opp.name}.`
        : won
          ? `You beat ${opp.name} ${player.score}-${opp.score}.`
          : `${opp.name} won ${opp.score}-${player.score}.`;
      await enqueuePush({
        userId: player.userId,
        kind: "game_finished",
        category: "results",
        title,
        body,
        url: `game/${game.id}`,
        data: { gameId: game.id },
        collapseKey: `game-result-${game.id}`,
        threadId: `game-${game.id}`,
        priority: "normal",
        channelId: "games",
        dedupeKey: `finish:${game.id}:${player.userId}`,
      });
    }
  }
}

// ---------- Seeks / challenges ----------

export async function notifyDirectChallenge(input: {
  seekId: string;
  creatorHandle: string;
  creatorName: string;
  targetUserId: string;
}): Promise<void> {
  await enqueuePush({
    userId: input.targetUserId,
    kind: "direct_challenge",
    category: "matches",
    title: "Direct challenge",
    body: `${input.creatorName} (@${input.creatorHandle}) challenged you.`,
    url: `play?challenge=${encodeURIComponent(input.creatorHandle)}`,
    data: { challengeHandle: input.creatorHandle },
    collapseKey: `challenge-${input.creatorHandle}`,
    threadId: "challenges",
    priority: "high",
    channelId: "games",
    dedupeKey: `challenge:${input.seekId}`,
  });
}

export async function notifyMatchFound(input: {
  gameId: string;
  userId: string;
  opponentHandle: string;
  opponentName: string;
}): Promise<void> {
  await enqueuePush({
    userId: input.userId,
    kind: "match_found",
    category: "matches",
    title: "Match found",
    body: `You're seated against ${input.opponentName} (@${input.opponentHandle}).`,
    url: `game/${input.gameId}`,
    data: { gameId: input.gameId },
    collapseKey: `game-${input.gameId}`,
    threadId: `game-${input.gameId}`,
    priority: "high",
    channelId: "games",
    dedupeKey: `match:${input.gameId}:${input.userId}`,
  });
}

// ---------- Tournaments ----------

export async function notifyTournamentRoundPaired(input: {
  tournamentId: string;
  slug: string;
  name: string;
  roundNumber: number;
  tables: Array<{
    tableNumber: number;
    isBye?: boolean;
    seats?: Array<{ userId?: string; handle?: string }>;
    playerOneUserId?: string;
    playerTwoUserId?: string;
  }>;
  excludeUserId?: string;
}): Promise<void> {
  for (const table of input.tables) {
    if (table.isBye) continue;
    const ids = new Set<string>();
    for (const seat of table.seats ?? []) {
      if (seat.userId) ids.add(seat.userId);
    }
    if (table.playerOneUserId) ids.add(table.playerOneUserId);
    if (table.playerTwoUserId) ids.add(table.playerTwoUserId);
    for (const userId of ids) {
      if (userId === input.excludeUserId) continue;
      const seats = table.seats ?? [];
      const oppSeat = seats.find((s) => s.userId !== userId);
      const opp = oppSeat ? `@${oppSeat.handle ?? "opponent"}` : "your opponent";
      await enqueuePush({
        userId,
        kind: "tournament_pairing",
        category: "tournaments",
        title: `${input.name} · Round ${input.roundNumber}`,
        body: `You're paired against ${opp} at Table ${table.tableNumber}.`,
        url: `tournaments/${input.slug}/table/${table.tableNumber}`,
        data: {
          tournamentId: input.tournamentId,
          tournamentSlug: input.slug,
          tableNumber: table.tableNumber,
          roundNumber: input.roundNumber,
        },
        collapseKey: `tournament-${input.tournamentId}`,
        threadId: `tournament-${input.tournamentId}`,
        priority: "high",
        channelId: "tournaments",
        dedupeKey: `tour:pair:${input.tournamentId}:${input.roundNumber}:${table.tableNumber}:${userId}`,
      });
    }
  }
}

export async function notifyTournamentFinished(input: {
  tournamentId: string;
  slug: string;
  name: string;
  userIds: string[];
  excludeUserId?: string;
}): Promise<void> {
  for (const userId of new Set(input.userIds)) {
    if (!userId || userId === input.excludeUserId) continue;
    await enqueuePush({
      userId,
      kind: "tournament_final",
      category: "tournaments",
      title: input.name,
      body: "Final standings are in.",
      url: `tournaments/${input.slug}/report`,
      data: { tournamentId: input.tournamentId, tournamentSlug: input.slug },
      collapseKey: `tournament-${input.tournamentId}`,
      threadId: `tournament-${input.tournamentId}`,
      priority: "normal",
      channelId: "tournaments",
      dedupeKey: `tour:final:${input.tournamentId}:${userId}`,
    });
  }
}

// ---------- Clubs ----------

export async function notifyClubAnnouncement(input: {
  clubId: string;
  clubName: string;
  slug: string;
  announcementId: string;
  title: string;
  body: string;
  actorUserId: string;
}): Promise<void> {
  const bundle = await convexQuery<any>(api.clubs.getRoomBundle, { clubId: input.clubId }).catch(() => null);
  const members = (bundle?.members ?? []) as Array<{ userId?: string; status?: string }>;
  for (const member of members) {
    if (!member.userId || member.status !== "active" || member.userId === input.actorUserId) continue;
    await enqueuePush({
      userId: member.userId,
      kind: "club_announcement",
      category: "clubs",
      title: input.clubName,
      body: `New board note: ${input.title}`,
      url: `clubs/${input.slug}`,
      data: { clubId: input.clubId, clubSlug: input.slug, snippet: input.body.slice(0, 120) },
      collapseKey: `club-board-${input.clubId}`,
      threadId: `club-${input.clubId}`,
      priority: "normal",
      channelId: "clubs",
      dedupeKey: `club:ann:${input.announcementId}:${member.userId}`,
    });
  }
}

export async function notifyClubJoinRequest(input: {
  clubId: string;
  clubName: string;
  slug: string;
  actorHandle: string;
  actorName: string;
  actorUserId: string;
}): Promise<void> {
  const bundle = await convexQuery<any>(api.clubs.getRoomBundle, { clubId: input.clubId }).catch(() => null);
  const members = (bundle?.members ?? []) as Array<{ userId?: string; role?: string; status?: string }>;
  for (const member of members) {
    if (!member.userId || member.status !== "active") continue;
    if (member.role !== "owner" && member.role !== "director") continue;
    if (member.userId === input.actorUserId) continue;
    await enqueuePush({
      userId: member.userId,
      kind: "club_join_request",
      category: "clubs",
      title: `${input.clubName} · Join request`,
      body: `${input.actorName} (@${input.actorHandle}) wants to join.`,
      url: `clubs/${input.slug}`,
      data: { clubId: input.clubId, clubSlug: input.slug },
      collapseKey: `club-join-${input.clubId}`,
      threadId: `club-${input.clubId}`,
      priority: "normal",
      channelId: "clubs",
      dedupeKey: `club:join:${input.clubId}:${input.actorUserId}:${Date.now()}`,
    });
  }
}

export async function notifyClubMentions(input: {
  clubId: string;
  clubName: string;
  slug: string;
  messageId: string;
  text: string;
  actorUserId: string;
  actorHandle: string;
}): Promise<void> {
  const tokens = new Set<string>();
  for (const match of input.text.matchAll(/@([A-Za-z0-9_]{2,32})/g)) {
    tokens.add(match[1].toLowerCase());
  }
  if (tokens.size === 0) return;
  const bundle = await convexQuery<any>(api.clubs.getRoomBundle, { clubId: input.clubId }).catch(() => null);
  const members = (bundle?.members ?? []) as Array<{ userId?: string; handle?: string; status?: string }>;
  for (const member of members) {
    if (!member.userId || member.status !== "active" || member.userId === input.actorUserId) continue;
    if (!member.handle || !tokens.has(member.handle.toLowerCase())) continue;
    await enqueuePush({
      userId: member.userId,
      kind: "club_mention",
      category: "mentions",
      title: input.clubName,
      body: `@${input.actorHandle} mentioned you in club chat.`,
      url: `clubs/${input.slug}`,
      data: {
        clubId: input.clubId,
        clubSlug: input.slug,
        snippet: input.text.slice(0, 140),
      },
      collapseKey: `club-chat-${input.clubId}`,
      threadId: `club-${input.clubId}`,
      priority: "normal",
      channelId: "clubs",
      dedupeKey: `club:mention:${input.messageId}:${member.userId}`,
    });
  }
}

// ---------- Vegas ----------

export async function notifyVegasInvite(input: {
  boutId: string;
  invitedUserId: string;
  creatorHandle: string;
  creatorName: string;
  bestOf: number;
  inviteToken?: string;
}): Promise<void> {
  await enqueuePush({
    userId: input.invitedUserId,
    kind: "vegas_invite",
    category: "vegas",
    title: "Vegas bout invite",
    body: `${input.creatorName} (@${input.creatorHandle}) invited you to a best-of-${input.bestOf} bout.`,
    url: `vegas/bout/${input.boutId}${input.inviteToken ? `?invite=${encodeURIComponent(input.inviteToken)}` : ""}`,
    data: { boutId: input.boutId, inviteToken: input.inviteToken, snippet: "" },
    collapseKey: `vegas-${input.boutId}`,
    threadId: "vegas",
    priority: "normal",
    channelId: "games",
    dedupeKey: `vegas:invite:${input.boutId}:${input.invitedUserId}`,
  });
}
