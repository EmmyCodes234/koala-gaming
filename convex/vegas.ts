import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey } from "./lib/guards";
import type { Id } from "./_generated/dataModel";

/**
 * Koala Vegas bout lifecycle. The Next.js server is the only writer
 * (serverKey): it owns validation, coin tosses, game creation, and the
 * Biggies derivation. These functions make every state transition atomic
 * and idempotent — game resolution in particular can be safely retried by
 * the sync sweeper without ever double-awarding a Biggie.
 */

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function publicProfile(ctx: QueryCtx, userId: string | undefined) {
  if (!userId) return null;
  const row = await ctx.db
    .query("users")
    .withIndex("by_public_id", (q) => q.eq("id", userId))
    .unique();
  if (!row) return null;
  const d = row.data as Record<string, unknown>;
  return {
    id: String(d.id ?? userId),
    handle: String(d.handle ?? ""),
    fullName: String(d.fullName ?? ""),
    countryCode: String(d.countryCode ?? "NG"),
    avatarUrl: String(d.avatarUrl ?? ""),
  };
}

function sanitizeBout(bout: {
  _id: Id<"bouts">;
  title?: string;
  description?: string;
  formatBestOf: number;
  gamesRequiredToWin: number;
  matchStakeKobo: number;
  biggieValueKobo: number;
  rated: boolean;
  dictionary: string;
  minutesPerSide: number;
  challengeRule: string;
  visibility: string;
  status: string;
  conditionsVersion: number;
  acceptedVersionP1: number;
  acceptedVersionP2: number;
  firstPlayerIndex?: number;
  currentGameNumber: number;
  playerOneWins: number;
  playerTwoWins: number;
  scheduledStartAt?: number;
  expiresAt: number;
  startedAt?: number;
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
}) {
  return {
    id: bout._id,
    title: bout.title,
    description: bout.description,
    formatBestOf: bout.formatBestOf,
    gamesRequiredToWin: bout.gamesRequiredToWin,
    matchStakeKobo: bout.matchStakeKobo,
    biggieValueKobo: bout.biggieValueKobo,
    rated: bout.rated,
    dictionary: bout.dictionary,
    minutesPerSide: bout.minutesPerSide,
    challengeRule: bout.challengeRule,
    visibility: bout.visibility,
    status: bout.status,
    conditionsVersion: bout.conditionsVersion,
    acceptedVersionP1: bout.acceptedVersionP1,
    acceptedVersionP2: bout.acceptedVersionP2,
    firstPlayerIndex: bout.firstPlayerIndex,
    currentGameNumber: bout.currentGameNumber,
    playerOneWins: bout.playerOneWins,
    playerTwoWins: bout.playerTwoWins,
    scheduledStartAt: bout.scheduledStartAt,
    expiresAt: bout.expiresAt,
    startedAt: bout.startedAt,
    completedAt: bout.completedAt,
    createdAt: bout.createdAt,
    updatedAt: bout.updatedAt,
  };
}

const boutFields = {
  title: v.optional(v.string()),
  description: v.optional(v.string()),
  formatBestOf: v.number(),
  gamesRequiredToWin: v.number(),
  matchStakeKobo: v.number(),
  biggieValueKobo: v.number(),
  rated: v.boolean(),
  dictionary: v.string(),
  minutesPerSide: v.number(),
  challengeRule: v.string(),
  visibility: v.string(),
  scheduledStartAt: v.optional(v.number()),
};

export const createBout = mutation({
  args: {
    serverKey: v.string(),
    creatorId: v.string(),
    playerTwoId: v.optional(v.string()),
    invitedPlayerId: v.optional(v.string()),
    inviteTokenHash: v.string(),
    expiresAt: v.number(),
    now: v.number(),
    ...boutFields,
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const id = await ctx.db.insert("bouts", {
      creatorId: args.creatorId,
      playerOneId: args.creatorId,
      playerTwoId: args.playerTwoId,
      invitedPlayerId: args.invitedPlayerId,
      inviteTokenHash: args.inviteTokenHash,
      title: args.title,
      description: args.description,
      formatBestOf: args.formatBestOf,
      gamesRequiredToWin: args.gamesRequiredToWin,
      matchStakeKobo: args.matchStakeKobo,
      biggieValueKobo: args.biggieValueKobo,
      rated: args.rated,
      dictionary: args.dictionary,
      minutesPerSide: args.minutesPerSide,
      challengeRule: args.challengeRule,
      visibility: args.visibility,
      status: "awaiting_opponent",
      conditionsVersion: 1,
      acceptedVersionP1: 1,
      acceptedVersionP2: 0,
      currentGameNumber: 1,
      playerOneWins: 0,
      playerTwoWins: 0,
      scheduledStartAt: args.scheduledStartAt,
      expiresAt: args.expiresAt,
      createdAt: args.now,
      updatedAt: args.now,
    });
    return { ok: true, id };
  },
});

export const acceptBout = mutation({
  args: {
    serverKey: v.string(),
    boutId: v.id("bouts"),
    userId: v.string(),
    token: v.optional(v.string()),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (bout.status !== "awaiting_opponent") return { ok: false, error: "This bout is no longer waiting for an opponent." };
    if (args.now > bout.expiresAt) return { ok: false, error: "This invitation has expired." };
    if (args.userId === bout.creatorId) return { ok: false, error: "You cannot accept your own bout." };
    if (bout.playerTwoId && bout.playerTwoId !== args.userId) {
      return { ok: false, error: "This bout was offered to another player." };
    }
    if (bout.invitedPlayerId && bout.invitedPlayerId !== args.userId) {
      return { ok: false, error: "This invitation was sent to a different player." };
    }
    if (!bout.playerTwoId) {
      if (!args.token) return { ok: false, error: "This invite link is missing its key. Open the full link you were sent." };
      const hash = await sha256Hex(args.token);
      if (hash !== bout.inviteTokenHash) return { ok: false, error: "This invite link is not valid for this bout." };
    }
    const ready = bout.acceptedVersionP1 === bout.conditionsVersion;
    await ctx.db.patch(bout._id, {
      playerTwoId: bout.playerTwoId ?? args.userId,
      acceptedVersionP2: bout.conditionsVersion,
      status: ready ? "ready" : "awaiting_opponent",
      updatedAt: args.now,
    });
    return { ok: true, status: ready ? "ready" : "awaiting_opponent" };
  },
});

export const declineBout = mutation({
  args: { serverKey: v.string(), boutId: v.id("bouts"), userId: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (bout.status !== "awaiting_opponent") return { ok: false, error: "This bout can no longer be declined." };
    const isInvited = bout.playerTwoId === args.userId || bout.invitedPlayerId === args.userId;
    if (!isInvited) return { ok: false, error: "Only the invited opponent can decline this bout." };
    await ctx.db.patch(bout._id, { status: "cancelled", declinedBy: args.userId, updatedAt: args.now });
    return { ok: true };
  },
});

export const editBout = mutation({
  args: {
    serverKey: v.string(),
    boutId: v.id("bouts"),
    creatorId: v.string(),
    expiresAt: v.number(),
    now: v.number(),
    ...boutFields,
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (bout.creatorId !== args.creatorId) return { ok: false, error: "Only the creator can edit this bout." };
    if (bout.status !== "awaiting_opponent" && bout.status !== "ready") {
      return { ok: false, error: "Conditions are locked once the bout has started." };
    }
    const version = bout.conditionsVersion + 1;
    await ctx.db.patch(bout._id, {
      title: args.title,
      description: args.description,
      formatBestOf: args.formatBestOf,
      gamesRequiredToWin: args.gamesRequiredToWin,
      matchStakeKobo: args.matchStakeKobo,
      biggieValueKobo: args.biggieValueKobo,
      rated: args.rated,
      dictionary: args.dictionary,
      minutesPerSide: args.minutesPerSide,
      challengeRule: args.challengeRule,
      visibility: args.visibility,
      scheduledStartAt: args.scheduledStartAt,
      expiresAt: args.expiresAt,
      conditionsVersion: version,
      acceptedVersionP1: version,
      acceptedVersionP2: 0,
      status: "awaiting_opponent",
      updatedAt: args.now,
    });
    return { ok: true, conditionsVersion: version };
  },
});

export const cancelBout = mutation({
  args: { serverKey: v.string(), boutId: v.id("bouts"), actorUserId: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (args.actorUserId !== bout.creatorId && args.actorUserId !== bout.playerTwoId) {
      return { ok: false, error: "Only the two players can cancel this bout." };
    }
    if (bout.status !== "awaiting_opponent" && bout.status !== "ready") {
      return { ok: false, error: "This bout can no longer be cancelled." };
    }
    await ctx.db.patch(bout._id, { status: "cancelled", updatedAt: args.now });
    return { ok: true };
  },
});

export const regenerateInviteToken = mutation({
  args: {
    serverKey: v.string(),
    boutId: v.id("bouts"),
    creatorId: v.string(),
    inviteTokenHash: v.string(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (bout.creatorId !== args.creatorId) return { ok: false, error: "Only the creator can do that." };
    if (bout.status !== "awaiting_opponent" && bout.status !== "ready") {
      return { ok: false, error: "The invite link is locked once the bout starts." };
    }
    await ctx.db.patch(bout._id, { inviteTokenHash: args.inviteTokenHash, updatedAt: args.now });
    return { ok: true };
  },
});

export const beginBout = mutation({
  args: {
    serverKey: v.string(),
    boutId: v.id("bouts"),
    firstPlayerIndex: v.number(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (bout.status !== "ready") return { ok: false, error: "Both players must accept the current conditions first." };
    await ctx.db.patch(bout._id, {
      status: "in_progress",
      firstPlayerIndex: args.firstPlayerIndex,
      currentGameNumber: 1,
      startedAt: args.now,
      updatedAt: args.now,
    });
    return { ok: true };
  },
});

export const reserveNextGame = mutation({
  args: {
    serverKey: v.string(),
    boutId: v.id("bouts"),
    gameNumber: v.number(),
    seatPlayerIds: v.array(v.string()),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    if (bout.status !== "in_progress") return { ok: false, error: "Bout is not in progress." };
    const rows = await ctx.db
      .query("boutGames")
      .withIndex("by_boutId_and_gameNumber", (q) => q.eq("boutId", args.boutId))
      .collect();
    const open = rows.find((r) => r.status === "pending" || r.status === "live");
    if (open) return { ok: true, boutGameId: open._id, existing: true, gameId: open.gameId ?? null };
    const id = await ctx.db.insert("boutGames", {
      boutId: args.boutId,
      gameNumber: args.gameNumber,
      seatPlayerIds: args.seatPlayerIds,
      status: "pending",
      createdAt: args.now,
    });
    return { ok: true, boutGameId: id, existing: false };
  },
});

export const attachGameId = mutation({
  args: {
    serverKey: v.string(),
    boutGameId: v.id("boutGames"),
    gameId: v.string(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db.get(args.boutGameId);
    if (!row) return { ok: false, error: "Bout game not found." };
    if (row.gameId) return { ok: true, already: row.gameId === args.gameId };
    await ctx.db.patch(row._id, { gameId: args.gameId, status: "live", startedAt: args.now });
    return { ok: true, already: false };
  },
});

const awardValidator = v.object({
  category: v.string(),
  boutPlayerIndex: v.number(),
  resolutionType: v.string(),
  sourceTurn: v.optional(v.number()),
});

export const recordGameResolution = mutation({
  args: {
    serverKey: v.string(),
    boutGameId: v.id("boutGames"),
    now: v.number(),
    winnerBoutPlayer: v.union(v.number(), v.null()),
    isDraw: v.boolean(),
    isVoid: v.boolean(),
    playerOneScore: v.number(),
    playerTwoScore: v.number(),
    endReason: v.optional(v.string()),
    awards: v.array(awardValidator),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const boutGame = await ctx.db.get(args.boutGameId);
    if (!boutGame) return { ok: false, error: "Bout game not found." };
    if (boutGame.status === "resolved" || boutGame.status === "drawn" || boutGame.status === "void") {
      return { ok: true, already: true };
    }
    const bout = await ctx.db.get(boutGame.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };

    if (!args.isVoid) {
      for (const award of args.awards) {
        const existing = await ctx.db
          .query("biggieEvents")
          .withIndex("by_boutGameId_and_category", (q) =>
            q.eq("boutGameId", args.boutGameId).eq("category", award.category),
          )
          .collect();
        if (existing.length === 0) {
          await ctx.db.insert("biggieEvents", {
            boutId: boutGame.boutId,
            boutGameId: args.boutGameId,
            gameId: boutGame.gameId ?? "",
            category: award.category,
            boutPlayerIndex: award.boutPlayerIndex,
            resolutionType: award.resolutionType,
            sourceTurn: award.sourceTurn,
            createdAt: args.now,
          });
        }
      }
    }

    const newStatus = args.isVoid ? "void" : args.isDraw ? "drawn" : "resolved";
    await ctx.db.patch(boutGame._id, {
      status: newStatus,
      playerOneScore: args.playerOneScore,
      playerTwoScore: args.playerTwoScore,
      winnerBoutPlayer: args.winnerBoutPlayer ?? undefined,
      resolutionType: args.isVoid ? "void" : args.isDraw ? "draw" : "decided",
      endReason: args.endReason,
      completedAt: args.now,
    });

    const rows = await ctx.db
      .query("boutGames")
      .withIndex("by_boutId_and_gameNumber", (q) => q.eq("boutId", boutGame.boutId))
      .collect();
    const decisive = rows.filter((r) => r.status === "resolved");
    const wins: [number, number] = [0, 0];
    for (const r of rows) {
      if (r.status !== "resolved") continue;
      if (r.winnerBoutPlayer === 0) wins[0] += 1;
      else if (r.winnerBoutPlayer === 1) wins[1] += 1;
    }
    const completed = wins[0] >= bout.gamesRequiredToWin || wins[1] >= bout.gamesRequiredToWin;
    const maxDecisiveNumber = decisive.reduce((mx, r) => Math.max(mx, r.gameNumber), 0);
    await ctx.db.patch(bout._id, {
      playerOneWins: wins[0],
      playerTwoWins: wins[1],
      status: completed ? "completed" : bout.status,
      completedAt: completed ? args.now : bout.completedAt,
      currentGameNumber: completed ? bout.currentGameNumber : maxDecisiveNumber + 1,
      updatedAt: args.now,
    });
    return { ok: true, already: false, completed, wins };
  },
});

export const getBoutAdmin = query({
  args: { serverKey: v.string(), boutId: v.id("bouts") },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    return await ctx.db.get(args.boutId);
  },
});

export const listActiveBouts = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    return await ctx.db
      .query("bouts")
      .withIndex("by_status_and_updatedAt", (q) => q.eq("status", "in_progress"))
      .order("desc")
      .take(100);
  },
});

export const listMyBouts = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const asP1 = await ctx.db
      .query("bouts")
      .withIndex("by_playerOneId_and_updatedAt", (q) => q.eq("playerOneId", args.userId))
      .order("desc")
      .take(50);
    const asP2 = await ctx.db
      .query("bouts")
      .withIndex("by_playerTwoId_and_updatedAt", (q) => q.eq("playerTwoId", args.userId))
      .order("desc")
      .take(50);
    const merged = new Map<string, (typeof asP1)[number]>();
    for (const b of [...asP1, ...asP2]) merged.set(b._id, b);
    return [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

export const listPublicBouts = query({
  args: {},
  handler: async (ctx) => {
    const statuses = ["ready", "in_progress", "completed"] as const;
    const all = [];
    for (const status of statuses) {
      const rows = await ctx.db
        .query("bouts")
        .withIndex("by_status_and_updatedAt", (q) => q.eq("status", status))
        .order("desc")
        .take(20);
      all.push(...rows.filter((r) => r.visibility === "public"));
    }
    const sorted = all.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20);
    const out = [];
    for (const b of sorted) {
      out.push({
        ...sanitizeBout(b),
        players: [await publicProfile(ctx, b.playerOneId), await publicProfile(ctx, b.playerTwoId)] as const,
      });
    }
    return out;
  },
});

export const getBoutPublic = query({
  args: {
    boutId: v.id("bouts"),
    token: v.optional(v.string()),
    viewerUserId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return null;
    const isPlayer =
      !!args.viewerUserId &&
      (args.viewerUserId === bout.playerOneId || args.viewerUserId === bout.playerTwoId);
    if (bout.visibility !== "public" && !isPlayer) {
      if (!args.token) return null;
      const hash = await sha256Hex(args.token);
      if (hash !== bout.inviteTokenHash) return null;
    }
    const gamesRaw = await ctx.db
      .query("boutGames")
      .withIndex("by_boutId_and_gameNumber", (q) => q.eq("boutId", args.boutId))
      .collect();
    const events = await ctx.db.query("biggieEvents").withIndex("by_boutId", (q) => q.eq("boutId", args.boutId)).collect();
    const byGame = new Map<string, typeof events>();
    const totals: [number, number] = [0, 0];
    for (const e of events) {
      const list = byGame.get(e.boutGameId) ?? [];
      list.push(e);
      byGame.set(e.boutGameId, list);
      if (e.boutPlayerIndex === 0 || e.boutPlayerIndex === 1) totals[e.boutPlayerIndex] += 1;
    }
    const games = [...gamesRaw]
      .sort((a, b) => a.gameNumber - b.gameNumber || a.createdAt - b.createdAt)
      .map((g) => ({
        id: g._id,
        gameId: g.gameId,
        gameNumber: g.gameNumber,
        seatPlayerIds: g.seatPlayerIds,
        status: g.status,
        playerOneScore: g.playerOneScore,
        playerTwoScore: g.playerTwoScore,
        winnerBoutPlayer: g.winnerBoutPlayer,
        resolutionType: g.resolutionType,
        endReason: g.endReason,
        startedAt: g.startedAt,
        completedAt: g.completedAt,
        awards: (byGame.get(g._id) ?? []).map((e) => ({
          category: e.category,
          boutPlayerIndex: e.boutPlayerIndex,
          resolutionType: e.resolutionType,
          sourceTurn: e.sourceTurn,
        })),
      }));
    const players = [
      await publicProfile(ctx, bout.playerOneId),
      await publicProfile(ctx, bout.playerTwoId),
    ] as const;
    return { bout: sanitizeBout(bout), players, games, biggieTotals: totals };
  },
});

/** Internal cleanup (admin CLI only): removes a bout, its games, Biggie
 * events, and the underlying Koala game records. Used for test bouts. */
export const deleteBoutCascade = internalMutation({
  args: { boutId: v.id("bouts") },
  handler: async (ctx, args) => {
    const bout = await ctx.db.get(args.boutId);
    if (!bout) return { ok: false, error: "Bout not found." };
    const games = await ctx.db
      .query("boutGames")
      .withIndex("by_boutId_and_gameNumber", (q) => q.eq("boutId", args.boutId))
      .collect();
    const events = await ctx.db.query("biggieEvents").withIndex("by_boutId", (q) => q.eq("boutId", args.boutId)).collect();
    for (const e of events) await ctx.db.delete(e._id);
    for (const g of games) {
      const gameId = g.gameId;
      if (gameId) {
        const koalaGames = await ctx.db
          .query("games")
          .withIndex("by_public_id", (q) => q.eq("id", gameId))
          .collect();
        for (const kg of koalaGames) await ctx.db.delete(kg._id);
      }
      await ctx.db.delete(g._id);
    }
    await ctx.db.delete(bout._id);
    return { ok: true, gamesRemoved: games.length, eventsRemoved: events.length };
  },
});
