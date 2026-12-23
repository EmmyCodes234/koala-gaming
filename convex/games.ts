import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey, clean } from "./lib/guards";

const MAX_GAMES = 500;
const MAX_DONE_ARENA = 24;
const WAITING_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

type AnyGame = Record<string, unknown>;

function indexedRow(game: AnyGame) {
  const p1 = game.playerOne as Record<string, unknown> | undefined;
  const p2 = game.playerTwo as Record<string, unknown> | undefined;
  const arenaSlot = typeof game.arenaSlot === "number" ? game.arenaSlot : undefined;
  return {
    data: clean(game),
    id: String(game.id),
    status: String(game.status ?? "waiting"),
    mode: String(game.mode ?? "bot"),
    ...(arenaSlot !== undefined ? { arenaSlot } : {}),
    ...(typeof p1?.userId === "string" ? { playerOneUserId: p1.userId } : {}),
    ...(typeof p2?.userId === "string" ? { playerTwoUserId: p2.userId } : {}),
    updatedAt: typeof game.updatedAt === "number" ? game.updatedAt : Date.now(),
    createdAt: typeof game.createdAt === "number" ? game.createdAt : Date.now(),
  };
}

/**
 * Compact seat projection for the Santa leaderboard. Kept separate from the
 * full game blob so refreshing the public board reads ~300 bytes per game
 * instead of the whole board + move log + chat (~28 KB per game).
 */
function santaSeat(p: any) {
  return p
    ? {
        userId: p.userId ?? null,
        handle: p.handle ?? null,
        name: p.name ?? null,
        avatarUrl: p.avatarUrl ?? null,
        countryCode: p.countryCode ?? null,
        botId: p.botId ?? null,
        highestBadgeId: p.highestBadgeId ?? null,
        score: typeof p.score === "number" ? p.score : 0,
      }
    : null;
}

function santaSummary(game: AnyGame) {
  const seriesId = game.seriesId;
  if (typeof seriesId !== "string" || !seriesId.startsWith("santa:")) return null;
  if (game.status !== "done") return null;
  return {
    gameId: String(game.id),
    seriesId,
    ...(game.winnerIndex !== undefined ? { winnerIndex: clean(game.winnerIndex) } : {}),
    playerOne: clean(santaSeat(game.playerOne)),
    playerTwo: clean(santaSeat(game.playerTwo)),
    updatedAt: typeof game.updatedAt === "number" ? game.updatedAt : Date.now(),
  };
}

async function upsertSantaSummary(ctx: { db: any }, game: AnyGame) {
  const summary = santaSummary(game);
  if (!summary) return;
  const existing = await ctx.db
    .query("santaResults")
    .withIndex("by_gameId", (q: any) => q.eq("gameId", summary.gameId))
    .unique();
  if (existing) await ctx.db.replace(existing._id, summary);
  else await ctx.db.insert("santaResults", summary);
}

/** All games (bounded). Server-only; used by the migration and stats paths. */
export const listAll = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db.query("games").take(MAX_GAMES);
    return rows.map((r) => r.data);
  },
});

/** Lightweight projection for pruning / lobby decisions. Server-only. */
export const listMeta = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db.query("games").take(MAX_GAMES);
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      mode: r.mode,
      arenaSlot: r.arenaSlot ?? null,
      playerOneUserId: r.playerOneUserId ?? null,
      playerTwoUserId: r.playerTwoUserId ?? null,
      updatedAt: r.updatedAt,
      createdAt: r.createdAt,
    }));
  },
});

export const getRaw = query({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("games")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row?.data ?? null;
  },
});

export const listLiveArena = query({
  args: { serverKey: v.string(), slots: v.array(v.number()), legacyIds: v.optional(v.array(v.string())) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const out: unknown[] = [];
    const seen = new Set<string>();
    for (const slot of args.slots) {
      const liveRows = await ctx.db
        .query("games")
        .withIndex("by_mode_arenaSlot_status", (q) =>
          q.eq("mode", "arena").eq("arenaSlot", slot).eq("status", "live"),
        )
        .take(4);
      for (const row of liveRows) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        out.push(row.data);
      }
    }
    for (const legacyId of args.legacyIds ?? []) {
      const legacy = await ctx.db
        .query("games")
        .withIndex("by_public_id", (q) => q.eq("id", legacyId))
        .unique();
      if (legacy && !seen.has(legacy.id)) {
        seen.add(legacy.id);
        out.push(legacy.data);
      }
    }
    return out;
  },
});

export const listArena = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("games")
      .withIndex("by_mode", (q) => q.eq("mode", "arena"))
      .take(30);
    return rows.map((r) => r.data);
  },
});

/**
 * Done Santa's Twelve Doors series games for the public leaderboard.
 * Reads the compact `santaResults` projection, never full game blobs.
 */
export const listSantaSeriesDone = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db.query("santaResults").withIndex("by_seriesId").take(2000);
    return rows.map((r) => ({
      seriesId: r.seriesId,
      winnerIndex: r.winnerIndex ?? null,
      playerOne: r.playerOne ?? null,
      playerTwo: r.playerTwo ?? null,
    }));
  },
});

/**
 * One-time backfill: project existing finished Santa games into `santaResults`.
 * Paginated (250 done games per batch, ~7 MB) so no single execution comes
 * near Convex's 16 MB read cap; batches chain themselves through the scheduler.
 */
export const backfillSantaResults = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("games")
      .withIndex("by_status", (q) => q.eq("status", "done"))
      .order("desc")
      .paginate({ numItems: 250, cursor: args.cursor ?? null });
    let inserted = 0;
    for (const row of page.page) {
      const summary = santaSummary(row.data as AnyGame);
      if (!summary) continue;
      const existing = await ctx.db
        .query("santaResults")
        .withIndex("by_gameId", (q) => q.eq("gameId", summary.gameId))
        .unique();
      if (existing) continue;
      await ctx.db.insert("santaResults", summary);
      inserted += 1;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.games.backfillSantaResults, {
        cursor: page.continueCursor,
      });
    }
    return { inserted, isDone: page.isDone };
  },
});

export const listLive = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("games")
      .withIndex("by_status_updatedAt", (q) => q.eq("status", "live"))
      .order("desc")
      .take(24);
    return rows.map((r) => r.data);
  },
});

/**
 * Oldest live games first, for the Node timeout sweeper. Abandoned games are
 * the oldest by updatedAt, so they surface first even in a large room where
 * `listLive`'s 24-row UI cap would hide them.
 */
export const listLiveForSweep = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("games")
      .withIndex("by_status_updatedAt", (q) => q.eq("status", "live"))
      .order("asc")
      .take(200);
    return rows.map((r) => r.data);
  },
});

export const userStats = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const asP1 = await ctx.db
      .query("games")
      .withIndex("by_playerOneUserId", (q) => q.eq("playerOneUserId", args.userId))
      .order("desc")
      .take(200);
    const asP2 = await ctx.db
      .query("games")
      .withIndex("by_playerTwoUserId", (q) => q.eq("playerTwoUserId", args.userId))
      .order("desc")
      .take(200);

    const seen = new Set<string>();
    let gamesPlayed = 0;
    let activeGames = 0;
    let gamesWon = 0;
    let pointsScored = 0;
    let bingosPlayed = 0;
    let highGame = 0;
    let bestPlay = 0;

    for (const row of [...asP1, ...asP2]) {
      if (row.mode === "arena" || seen.has(row.id)) continue;
      seen.add(row.id);
      const g = row.data as AnyGame;
      const p1 = g.playerOne as Record<string, unknown> | undefined;
      const p2 = g.playerTwo as Record<string, unknown> | undefined;
      const isP1 = p1?.userId === args.userId;
      const isP2 = p2?.userId === args.userId;
      if (!isP1 && !isP2) continue;

      if (row.status === "live") {
        activeGames += 1;
        continue;
      }
      if (row.status !== "done") continue;

      gamesPlayed += 1;
      const mySeat = isP1 ? p1 : p2;
      const myIdx = isP1 ? 0 : 1;
      const myScore = typeof mySeat?.score === "number" ? mySeat.score : 0;
      if (g.winnerIndex === myIdx) gamesWon += 1;
      pointsScored += myScore;
      if (myScore > highGame) highGame = myScore;

      const moves = Array.isArray(g.moves) ? (g.moves as Record<string, unknown>[]) : [];
      for (const m of moves) {
        if (m.playerIndex === myIdx && m.kind === "play") {
          const tilesPlaced = Array.isArray(m.tilesPlaced) ? m.tilesPlaced : [];
          if (tilesPlaced.length >= 7) bingosPlayed += 1;
          const pts = typeof m.points === "number" ? m.points : 0;
          if (pts > bestPlay) bestPlay = pts;
        }
      }
    }

    return {
      gamesPlayed,
      activeGames,
      gamesWon,
      pointsScored,
      bingosPlayed,
      highGame,
      bestPlay,
      averageGame: gamesPlayed > 0 ? Math.round(pointsScored / gamesPlayed) : 0,
    };
  },
});

export const headToHead = query({
  args: {
    serverKey: v.string(),
    userId: v.string(),
    opponentKey: v.string(),
    seriesId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const asP1 = await ctx.db
      .query("games")
      .withIndex("by_playerOneUserId", (q) => q.eq("playerOneUserId", args.userId))
      .order("desc")
      .take(200);
    const asP2 = await ctx.db
      .query("games")
      .withIndex("by_playerTwoUserId", (q) => q.eq("playerTwoUserId", args.userId))
      .order("desc")
      .take(200);

    const seen = new Set<string>();
    let totalGames = 0;
    let userWins = 0;
    let oppWins = 0;
    let draws = 0;
    let userTotalPts = 0;
    let oppTotalPts = 0;

    let seriesGames = 0;
    let seriesUserWins = 0;
    let seriesOppWins = 0;
    let seriesDraws = 0;

    for (const row of [...asP1, ...asP2]) {
      if (row.mode === "arena" || row.status !== "done" || seen.has(row.id)) continue;
      seen.add(row.id);

      const g = row.data as AnyGame;
      const p1 = g.playerOne as Record<string, unknown> | undefined;
      const p2 = g.playerTwo as Record<string, unknown> | undefined;
      const isP1 = p1?.userId === args.userId;
      const isP2 = p2?.userId === args.userId;
      if (!isP1 && !isP2) continue;

      const oppSeat = isP1 ? p2 : p1;
      const seatKey =
        typeof oppSeat?.botId === "string"
          ? `b:${oppSeat.botId}`
          : typeof oppSeat?.userId === "string"
            ? `u:${oppSeat.userId}`
            : "";
      if (seatKey !== args.opponentKey) continue;

      const mySeat = isP1 ? p1 : p2;
      const myIdx = isP1 ? 0 : 1;
      const oppIdx = isP1 ? 1 : 0;

      totalGames += 1;
      userTotalPts += typeof mySeat?.score === "number" ? mySeat.score : 0;
      oppTotalPts += typeof oppSeat?.score === "number" ? oppSeat.score : 0;

      if (g.winnerIndex === myIdx) userWins += 1;
      else if (g.winnerIndex === oppIdx) oppWins += 1;
      else if (g.winnerIndex === "draw") draws += 1;

      if (args.seriesId && (g.seriesId === args.seriesId || row.id === args.seriesId)) {
        seriesGames += 1;
        if (g.winnerIndex === myIdx) seriesUserWins += 1;
        else if (g.winnerIndex === oppIdx) seriesOppWins += 1;
        else if (g.winnerIndex === "draw") seriesDraws += 1;
      }
    }

    return {
      totalGames,
      userWins,
      oppWins,
      draws,
      userAvgScore: totalGames > 0 ? Math.round(userTotalPts / totalGames) : 0,
      oppAvgScore: totalGames > 0 ? Math.round(oppTotalPts / totalGames) : 0,
      series: {
        seriesId: args.seriesId ?? null,
        gamesPlayed: seriesGames,
        userWins: seriesUserWins,
        oppWins: seriesOppWins,
        draws: seriesDraws,
      },
    };
  },
});

export const listUserGames = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const asP1 = await ctx.db
      .query("games")
      .withIndex("by_playerOneUserId", (q) => q.eq("playerOneUserId", args.userId))
      .order("desc")
      .take(200);
    const asP2 = await ctx.db
      .query("games")
      .withIndex("by_playerTwoUserId", (q) => q.eq("playerTwoUserId", args.userId))
      .order("desc")
      .take(200);
    const seen = new Set<string>();
    const out: unknown[] = [];
    for (const row of [...asP1, ...asP2]) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      out.push(row.data);
    }
    return out;
  },
});

export const listUserActive = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    // Only live and waiting games matter to the caller; querying by
    // (player, status) avoids reading a player's entire game history just to
    // discover that they have nothing open. This endpoint is polled by the
    // profile and HUD, so the difference is a large share of database I/O.
    const seen = new Set<string>();
    const out: unknown[] = [];
    const add = (rows: { id: string; mode: string; data: unknown }[]) => {
      for (const row of rows) {
        if (row.mode === "arena") continue;
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        out.push(row.data);
      }
    };

    for (const status of ["live", "waiting"] as const) {
      add(
        await ctx.db
          .query("games")
          .withIndex("by_playerOneUserId_and_status", (q) =>
            q.eq("playerOneUserId", args.userId).eq("status", status),
          )
          .take(20),
      );
      add(
        await ctx.db
          .query("games")
          .withIndex("by_playerTwoUserId_and_status", (q) =>
            q.eq("playerTwoUserId", args.userId).eq("status", status),
          )
          .take(20),
      );
    }
    return out;
  },
});

/** Upsert a single game by its public id with optional optimistic concurrency guard. Server-only. */
export const put = mutation({
  args: {
    serverKey: v.string(),
    game: v.any(),
    expectedUpdatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const game = args.game as AnyGame;
    if (!game || typeof game.id !== "string") throw new Error("INVALID_GAME");
    const row = indexedRow(game);
    const existing = await ctx.db
      .query("games")
      .withIndex("by_public_id", (q) => q.eq("id", row.id))
      .unique();
    if (
      existing &&
      args.expectedUpdatedAt !== undefined &&
      existing.updatedAt !== args.expectedUpdatedAt
    ) {
      throw new Error("OCC_CONFLICT");
    }
    if (existing) await ctx.db.replace(existing._id, row);
    else await ctx.db.insert("games", row);
    await upsertSantaSummary(ctx, game);
    return null;
  },
});

/** Atomically update active spectators without clobbering concurrent moves or chat. */
export const updateViewers = mutation({
  args: {
    serverKey: v.string(),
    id: v.string(),
    viewerKey: v.string(),
    now: v.number(),
    ttlMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("games")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const data = row.data as AnyGame;
    const prevMap = (data.activeViewers ?? {}) as Record<string, unknown>;
    const nextMap: Record<string, number> = {};
    let prevCount = 0;
    for (const [k, ts] of Object.entries(prevMap)) {
      if (typeof ts === "number" && args.now - ts < args.ttlMs) {
        nextMap[k] = ts;
        prevCount += 1;
      }
    }
    const lastSeen = typeof prevMap[args.viewerKey] === "number" ? (prevMap[args.viewerKey] as number) : 0;
    nextMap[args.viewerKey] = args.now;
    const nextCount = Object.keys(nextMap).length;
    if (nextCount !== prevCount || args.now - lastSeen >= 10_000) {
      const nextData = clean({
        ...data,
        activeViewers: nextMap,
        viewerCount: nextCount,
      });
      await ctx.db.patch(row._id, { data: nextData });
      return nextData;
    }
    return data;
  },
});

/** Atomically append a player or crowd chat message inside a Convex transaction. */
export const appendChat = mutation({
  args: {
    serverKey: v.string(),
    id: v.string(),
    channel: v.union(v.literal("player"), v.literal("crowd")),
    message: v.any(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("games")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const data = row.data as AnyGame;
    const key = args.channel === "player" ? "playerChat" : "crowdComments";
    const existingList = Array.isArray(data[key]) ? (data[key] as unknown[]) : [];
    const now = Date.now();
    const nextData = clean({
      ...data,
      [key]: [...existingList.slice(-60), args.message],
      updatedAt: now,
    });
    await ctx.db.patch(row._id, { data: nextData, updatedAt: now });
    return nextData;
  },
});

/** Prune expired waiting tables and excess finished arena exhibitions (never human done games). */
async function runPruneStale(ctx: { db: any }, now: number) {
  let removed = 0;
  const arenaRows = await ctx.db
    .query("games")
    .withIndex("by_mode", (q: any) => q.eq("mode", "arena"))
    .take(200);
  const doneArena = arenaRows
    .filter((r: any) => r.status === "done")
    .sort((a: any, b: any) => b.updatedAt - a.updatedAt);
  for (const old of doneArena.slice(MAX_DONE_ARENA)) {
    await ctx.db.delete(old._id);
    removed += 1;
  }

  const waitingRows = await ctx.db
    .query("games")
    .withIndex("by_status", (q: any) => q.eq("status", "waiting"))
    .take(200);
  for (const w of waitingRows) {
    if (now - w.createdAt > WAITING_TTL_MS) {
      await ctx.db.delete(w._id);
      removed += 1;
    }
  }
  return removed;
}

export const pruneStale = mutation({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    return await runPruneStale(ctx, Date.now());
  },
});

export const pruneStaleInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await runPruneStale(ctx, Date.now());
  },
});

export const putMany = mutation({
  args: { serverKey: v.string(), games: v.array(v.any()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    for (const raw of args.games) {
      const game = raw as AnyGame;
      if (!game || typeof game.id !== "string") continue;
      const row = indexedRow(game);
      const existing = await ctx.db
        .query("games")
        .withIndex("by_public_id", (q) => q.eq("id", row.id))
        .unique();
      if (existing) await ctx.db.replace(existing._id, row);
      else await ctx.db.insert("games", row);
      await upsertSantaSummary(ctx, game);
    }
    return null;
  },
});

export const remove = mutation({
  args: { serverKey: v.string(), ids: v.array(v.string()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    for (const id of args.ids) {
      const existing = await ctx.db
        .query("games")
        .withIndex("by_public_id", (q) => q.eq("id", id))
        .unique();
      if (existing) await ctx.db.delete(existing._id);
      const summary = await ctx.db
        .query("santaResults")
        .withIndex("by_gameId", (q) => q.eq("gameId", id))
        .unique();
      if (summary) await ctx.db.delete(summary._id);
    }
    return null;
  },
});

/**
 * Public, hidden-information-free change fingerprint for a game.
 * Clients subscribe to this and refetch their authenticated view when it
 * changes; no racks, bag, chat or private data cross this boundary.
 */
export const revision = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("games")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const data = row.data as AnyGame;
    return {
      updatedAt: row.updatedAt,
      status: row.status,
      turnIndex: typeof data.turnIndex === "number" ? data.turnIndex : 0,
      turnCount: typeof data.turnCount === "number" ? data.turnCount : 0,
      viewerCount: typeof data.viewerCount === "number" ? data.viewerCount : 0,
    };
  },
});

/** Public change fingerprint for the lobby (games, seeks, chat, presence). */
export const lobbyRevision = query({
  args: {},
  handler: async (ctx) => {
    const game = await ctx.db.query("games").withIndex("by_updatedAt").order("desc").take(1);
    const seek = await ctx.db.query("seeks").withIndex("by_createdAt").order("desc").take(1);
    const chat = await ctx.db.query("lobbyChat").withIndex("by_createdAt").order("desc").take(1);
    const user = await ctx.db.query("users").withIndex("by_lastSeenAt").order("desc").take(1);
    const seenBucket = Math.floor((user[0]?.lastSeenAt ?? 0) / 120_000);
    return [
      game[0]?.updatedAt ?? 0,
      seek[0]?.createdAt ?? 0,
      chat[0]?.createdAt ?? 0,
      seenBucket,
    ].join(":");
  },
});
