import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey, clean } from "./lib/guards";

type AnyUser = Record<string, unknown>;

function publicUser(u: AnyUser, now: number) {
  return {
    id: String(u.id ?? ""),
    handle: String(u.handle ?? ""),
    fullName: String(u.fullName ?? ""),
    countryCode: String(u.countryCode ?? "NG"),
    avatarUrl: String(u.avatarUrl ?? ""),
    bio: String(u.bio ?? ""),
    ratings: u.ratings,
    online:
      typeof u.lastSeenAt === "number" && now > 0 ? now - (u.lastSeenAt as number) < 1000 * 60 * 5 : false,
    forgeRating: typeof u.forgeRating === "number" ? u.forgeRating : undefined,
    forgeSolved: typeof u.forgeSolved === "number" ? u.forgeSolved : undefined,
    forgeAttempted: typeof u.forgeAttempted === "number" ? u.forgeAttempted : undefined,
    forgeStreak: typeof u.forgeStreak === "number" ? u.forgeStreak : undefined,
    forgeBestStreak: typeof u.forgeBestStreak === "number" ? u.forgeBestStreak : undefined,
    achievements: Array.isArray(u.achievements) ? u.achievements : undefined,
    highestBadgeId: typeof u.highestBadgeId === "string" ? u.highestBadgeId : undefined,
  };
}

export const getPrivate = query({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("users")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row?.data ?? null;
  },
});

export const getByHandle = query({
  args: { serverKey: v.string(), handleLower: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("users")
      .withIndex("by_handleLower", (q) => q.eq("handleLower", args.handleLower))
      .unique();
    return row?.data ?? null;
  },
});

export const getByEmail = query({
  args: { serverKey: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email.trim().toLowerCase()))
      .unique();
    return row?.data ?? null;
  },
});

export const getPublic = query({
  args: { id: v.string(), now: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("users")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row ? publicUser(row.data as AnyUser, args.now ?? 0) : null;
  },
});

export const checkHandle = query({
  args: { handle: v.string() },
  handler: async (ctx, args) => {
    const cleanHandle = args.handle.trim().replace(/^@/, "").toLowerCase();
    if (cleanHandle.length < 3 || cleanHandle.length > 20 || !/^[a-z0-9_]+$/.test(cleanHandle)) {
      return { available: false, reason: "Invalid handle." };
    }
    const taken = await ctx.db
      .query("users")
      .withIndex("by_handleLower", (q) => q.eq("handleLower", cleanHandle))
      .unique();
    return taken ? { available: false, reason: "Handle is already taken." } : { available: true };
  },
});

export const emailExists = query({
  args: { serverKey: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
    return !!row;
  },
});

export const create = mutation({
  args: { serverKey: v.string(), user: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const user = args.user as AnyUser;
    if (!user || typeof user.id !== "string" || typeof user.handleLower !== "string") {
      throw new Error("INVALID_USER");
    }
    const byHandle = await ctx.db
      .query("users")
      .withIndex("by_handleLower", (q) => q.eq("handleLower", user.handleLower as string))
      .unique();
    if (byHandle) throw new Error("HANDLE_TAKEN");
    const byEmail = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", String(user.email ?? "")))
      .unique();
    if (byEmail) throw new Error("EMAIL_TAKEN");
    await ctx.db.insert("users", {
      data: clean(user),
      id: user.id,
      handleLower: user.handleLower as string,
      email: String(user.email ?? ""),
      lastSeenAt: typeof user.lastSeenAt === "number" ? user.lastSeenAt : Date.now(),
    });
    return null;
  },
});

export const update = mutation({
  args: { serverKey: v.string(), id: v.string(), patch: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("users")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const patch = args.patch as AnyUser;
    const data = clean({ ...(row.data as AnyUser), ...patch });
    const lastSeenAt =
      typeof patch.lastSeenAt === "number" ? patch.lastSeenAt : row.lastSeenAt;
    await ctx.db.replace(row._id, {
      data,
      id: row.id,
      handleLower: row.handleLower,
      email: row.email,
      lastSeenAt,
    });
    return data;
  },
});

export const adjustRating = mutation({
  args: {
    serverKey: v.string(),
    id: v.string(),
    dictionary: v.union(v.literal("CSW24"), v.literal("NWL23")),
    minutesPerSide: v.number(),
    newRating: v.optional(v.number()),
    /** Preferred: apply a delta to whatever the player's current rating is. */
    delta: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("users")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const user = row.data as AnyUser;
    const base = (user.ratings ?? {}) as Record<string, number>;
    const bucket =
      args.dictionary === "NWL23"
        ? "nwlRapid"
        : args.minutesPerSide <= 4
          ? "cswBlitz"
          : args.minutesPerSide <= 12
            ? "cswRapid"
            : "cswRegular";
    const current = typeof base[bucket] === "number" ? base[bucket] : 1500;
    // Deltas are applied to the live value so concurrent finishes cannot
    // overwrite each other; an absolute value is still accepted for callers
    // that already know the final number.
    const target = args.delta !== undefined ? current + args.delta : args.newRating;
    if (target === undefined || !Number.isFinite(target)) return { rating: current };
    const clamped = Math.max(800, Math.min(2800, Math.round(target)));
    const data = clean({ ...user, ratings: { ...base, [bucket]: clamped } });
    await ctx.db.replace(row._id, {
      data,
      id: row.id,
      handleLower: row.handleLower,
      email: row.email,
      lastSeenAt: row.lastSeenAt,
    });
    return { rating: clamped };
  },
});

export const listRegistered = query({
  args: { excludeId: v.optional(v.string()), limit: v.optional(v.number()), now: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const take = Math.min(Math.max(args.limit ?? 20, 1), 50);
    const rows = await ctx.db
      .query("users")
      .withIndex("by_lastSeenAt")
      .order("desc")
      .take(take + (args.excludeId ? 1 : 0));
    return rows
      .filter((r) => r.id !== args.excludeId)
      .slice(0, take)
      .map((r) => publicUser(r.data as AnyUser, args.now ?? 0));
  },
});

/** Global player counts for ops/announcements (registered humans vs guests). */
export const countRegistered = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("users").collect();
    const now = Date.now();
    const isHuman = (r: (typeof rows)[number]) => {
      const d = r.data as AnyUser;
      const handle = String(d.handle ?? "").toLowerCase();
      return d.isGuest !== true && !handle.startsWith("guest_");
    };
    const humans = rows.filter(isHuman);
    const activeWithin = (ms: number) =>
      humans.filter((r) => now - (r.lastSeenAt ?? 0) < ms).length;
    return {
      totalRows: rows.length,
      registered: humans.length,
      guests: rows.length - humans.length,
      onlineNow: activeWithin(5 * 60_000),
      active24h: activeWithin(24 * 3600_000),
      active7d: activeWithin(7 * 24 * 3600_000),
      foundingPlayers: humans.filter((r) =>
        Array.isArray((r.data as AnyUser).achievements) &&
        ((r.data as AnyUser).achievements as Array<{ badgeId?: string }>).some(
          (a) => a.badgeId === "founding_player",
        ),
      ).length,
    };
  },
});

/**
 * Handle/name search across ALL registered users (bounded scan of the most
 * recent 500 by lastSeenAt), relevance-scored: exact handle > handle prefix >
 * name prefix > handle substring > name substring. Ties break by recency.
 */
export const searchRegistered = query({
  args: {
    q: v.string(),
    excludeId: v.optional(v.string()),
    limit: v.optional(v.number()),
    now: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const term = args.q.trim().replace(/^@/, "").toLowerCase();
    if (term.length < 2) return [];
    const take = Math.min(Math.max(args.limit ?? 8, 1), 20);
    const rows = await ctx.db
      .query("users")
      .withIndex("by_lastSeenAt")
      .order("desc")
      .take(500);
    const scored: Array<{ row: (typeof rows)[number]; score: number }> = [];
    for (const row of rows) {
      if (row.id === args.excludeId) continue;
      const u = row.data as AnyUser;
      const handle = String(u.handle ?? "").toLowerCase();
      const name = String(u.fullName ?? "").toLowerCase();
      if (!handle.includes(term) && !name.includes(term)) continue;
      let score = 20;
      if (handle === term) score = 100;
      else if (handle.startsWith(term)) score = 80;
      else if (name.startsWith(term)) score = 60;
      else if (handle.includes(term)) score = 40;
      scored.push({ row, score });
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        ((b.row.lastSeenAt as number) ?? 0) - ((a.row.lastSeenAt as number) ?? 0),
    );
    return scored
      .slice(0, take)
      .map(({ row }) => publicUser(row.data as AnyUser, args.now ?? 0));
  },
});

/**
 * Admin-only cleanup utility runnable strictly via `npx convex run` (internalMutation).
 * Removes specified QA/test user IDs (plus their sessions, seeks, games, and lobby chat),
 * explicit game IDs, open seeks, and legacy waiting play-a-friend tables.
 */
type CleanupQaArgs = {
  userIds: string[];
  gameIds?: string[];
  clearOpenSeeks?: boolean;
  clearWaitingFriendGames?: boolean;
};

async function cleanupQaDataImpl(ctx: MutationCtx, args: CleanupQaArgs) {
    const userSet = new Set(args.userIds);
    const deleted = {
      users: 0,
      sessions: 0,
      seeks: 0,
      games: 0,
      lobbyChat: 0,
    };

    for (const userId of args.userIds) {
      const userRow = await ctx.db
        .query("users")
        .withIndex("by_public_id", (q) => q.eq("id", userId))
        .unique();
      if (userRow) {
        await ctx.db.delete(userRow._id);
        deleted.users += 1;
      }

      const sessions = await ctx.db
        .query("sessions")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .take(100);
      for (const s of sessions) {
        await ctx.db.delete(s._id);
        deleted.sessions += 1;
      }

      const seeks = await ctx.db
        .query("seeks")
        .withIndex("by_creatorUserId", (q) => q.eq("creatorUserId", userId))
        .take(100);
      for (const sk of seeks) {
        await ctx.db.delete(sk._id);
        deleted.seeks += 1;
      }

      const asP1 = await ctx.db
        .query("games")
        .withIndex("by_playerOneUserId", (q) => q.eq("playerOneUserId", userId))
        .take(200);
      for (const g of asP1) {
        await ctx.db.delete(g._id);
        deleted.games += 1;
      }

      const asP2 = await ctx.db
        .query("games")
        .withIndex("by_playerTwoUserId", (q) => q.eq("playerTwoUserId", userId))
        .take(200);
      for (const g of asP2) {
        await ctx.db.delete(g._id);
        deleted.games += 1;
      }
    }

    for (const gameId of args.gameIds ?? []) {
      const g = await ctx.db
        .query("games")
        .withIndex("by_public_id", (q) => q.eq("id", gameId))
        .unique();
      if (g) {
        await ctx.db.delete(g._id);
        deleted.games += 1;
      }
    }

    if (args.clearOpenSeeks) {
      const openSeeks = await ctx.db
        .query("seeks")
        .withIndex("by_status", (q) => q.eq("status", "open"))
        .take(200);
      for (const sk of openSeeks) {
        await ctx.db.delete(sk._id);
        deleted.seeks += 1;
      }
    }

    if (args.clearWaitingFriendGames) {
      const waiting = await ctx.db
        .query("games")
        .withIndex("by_status", (q) => q.eq("status", "waiting"))
        .take(200);
      for (const g of waiting) {
        if (g.mode === "friend" || g.id.startsWith("friend_")) {
          await ctx.db.delete(g._id);
          deleted.games += 1;
        }
      }
    }

    if (userSet.size > 0) {
      const chatRows = await ctx.db
        .query("lobbyChat")
        .withIndex("by_createdAt")
        .order("desc")
        .take(200);
      for (const c of chatRows) {
        const msg = c.data as Record<string, unknown>;
        const uid = typeof msg.userId === "string" ? msg.userId : typeof msg.authorId === "string" ? msg.authorId : "";
        if (uid && userSet.has(uid)) {
          await ctx.db.delete(c._id);
          deleted.lobbyChat += 1;
        }
      }
    }

    return deleted;
}

export const cleanupQaData = internalMutation({
  args: {
    userIds: v.array(v.string()),
    gameIds: v.optional(v.array(v.string())),
    clearOpenSeeks: v.optional(v.boolean()),
    clearWaitingFriendGames: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => cleanupQaDataImpl(ctx, args),
});

/**
 * Server-key-gated twin of cleanupQaData for use by the trusted Next server
 * (same trust model as every other `serverKey` mutation). Defense in depth:
 * only rows whose handle matches the QA smoke-test pattern can be deleted
 * through this path — real accounts are unreachable even with the key.
 */
export const adminCleanupQaUsers = mutation({
  args: {
    serverKey: v.string(),
    userIds: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    if (args.userIds.length === 0 || args.userIds.length > 100) {
      throw new Error("INVALID_USER_COUNT");
    }
    const eligible: string[] = [];
    for (const userId of args.userIds) {
      const row = await ctx.db
        .query("users")
        .withIndex("by_public_id", (q) => q.eq("id", userId))
        .unique();
      const handle = String((row?.data as AnyUser | undefined)?.handle ?? "");
      if (/^qa(smoke|test)/i.test(handle)) eligible.push(userId);
    }
    return cleanupQaDataImpl(ctx, { userIds: eligible });
  },
});
