import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey, clean } from "./lib/guards";

type AnySeek = Record<string, unknown>;

const SEEK_TTL_MS = 1000 * 60 * 30;

export const listActive = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    const cutoff = args.now - SEEK_TTL_MS;
    const rows = await ctx.db
      .query("seeks")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .order("desc")
      .take(200);
    return rows.filter((r) => r.createdAt > cutoff).map((r) => r.data);
  },
});

export const findMatchedForUser = query({
  args: { serverKey: v.string(), userId: v.string(), now: v.optional(v.number()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = args.now ?? 0;
    const cutoff = now > 0 ? now - SEEK_TTL_MS : 0;
    const rows = await ctx.db
      .query("seeks")
      .withIndex("by_creatorUserId", (q) => q.eq("creatorUserId", args.userId))
      .order("desc")
      .take(20);
    for (const r of rows) {
      if (r.status !== "matched") continue;
      if (cutoff > 0 && r.createdAt <= cutoff) continue;
      const data = r.data as AnySeek;
      const gameId = typeof data.matchedGameId === "string" ? data.matchedGameId : null;
      if (!gameId) continue;
      const game = await ctx.db
        .query("games")
        .withIndex("by_public_id", (q) => q.eq("id", gameId))
        .unique();
      if (!game || game.status === "done") continue;
      return data;
    }
    return null;
  },
});

export const consumeMatched = mutation({
  args: { serverKey: v.string(), userId: v.string(), gameId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("seeks")
      .withIndex("by_creatorUserId", (q) => q.eq("creatorUserId", args.userId))
      .take(20);
    for (const row of rows) {
      if (row.status !== "matched") continue;
      const data = row.data as AnySeek;
      if (data.matchedGameId === args.gameId) {
        await ctx.db.delete(row._id);
      }
    }
    return null;
  },
});

export const create = mutation({
  args: { serverKey: v.string(), seek: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const seek = args.seek as AnySeek;
    if (!seek || typeof seek.id !== "string") throw new Error("INVALID_SEEK");
    const incomingCanopy = Boolean(seek.canopyEventId);
    const existing = await ctx.db
      .query("seeks")
      .withIndex("by_creatorUserId", (q) => q.eq("creatorUserId", String(seek.creatorUserId)))
      .take(20);
    for (const row of existing) {
      // Never delete a matched seek: its game may still be in flight. A normal
      // open table leaves the Canopy queue; a new Canopy seek only replaces
      // another Canopy seek.
      if (row.status !== "open") continue;
      const rowCanopy = Boolean((row.data as AnySeek).canopyEventId);
      if (!incomingCanopy || rowCanopy) {
        await ctx.db.delete(row._id);
      }
    }
    await ctx.db.insert("seeks", {
      data: clean(seek),
      id: seek.id,
      creatorUserId: String(seek.creatorUserId),
      status: String(seek.status ?? "open"),
      createdAt: typeof seek.createdAt === "number" ? seek.createdAt : Date.now(),
    });
    return null;
  },
});

export const cancel = mutation({
  args: { serverKey: v.string(), id: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("seeks")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (row && row.creatorUserId === args.userId) await ctx.db.delete(row._id);
    return null;
  },
});

/** Atomically claim an open seek so two players cannot both accept it. */
export const claim = mutation({
  args: { serverKey: v.string(), id: v.string(), acceptorId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("seeks")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row || row.status !== "open") {
      return { ok: false as const, error: "This open table was already claimed or cancelled." };
    }
    const data = row.data as AnySeek;
    if (String(data.creatorUserId) === args.acceptorId) {
      return { ok: false as const, error: "You cannot accept your own open table." };
    }
    const next = clean({ ...data, status: "matched" });
    await ctx.db.replace(row._id, {
      data: next,
      id: row.id,
      creatorUserId: row.creatorUserId,
      status: "matched",
      createdAt: row.createdAt,
    });
    return { ok: true as const, seek: next };
  },
});

export const markMatched = mutation({
  args: { serverKey: v.string(), id: v.string(), gameId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("seeks")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const next = clean({ ...(row.data as AnySeek), status: "matched", matchedGameId: args.gameId });
    await ctx.db.replace(row._id, {
      data: next,
      id: row.id,
      creatorUserId: row.creatorUserId,
      status: "matched",
      createdAt: row.createdAt,
    });
    return null;
  },
});

export const release = mutation({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("seeks")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return null;
    const next = clean({ ...(row.data as AnySeek), status: "open", matchedGameId: undefined });
    await ctx.db.replace(row._id, {
      data: next,
      id: row.id,
      creatorUserId: row.creatorUserId,
      status: "open",
      createdAt: row.createdAt,
    });
    return null;
  },
});

export const pruneExpiredInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - SEEK_TTL_MS;
    const rows = await ctx.db
      .query("seeks")
      .withIndex("by_createdAt", (q) => q.lt("createdAt", cutoff))
      .take(200);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    return rows.length;
  },
});
