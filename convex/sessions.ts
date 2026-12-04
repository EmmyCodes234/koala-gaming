import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey } from "./lib/guards";

const MAX_SESSIONS_PER_USER = 12;

export const create = mutation({
  args: {
    serverKey: v.string(),
    session: v.object({
      jti: v.string(),
      userId: v.string(),
      createdAt: v.number(),
      expiresAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const existing = await ctx.db
      .query("sessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.session.userId))
      .take(MAX_SESSIONS_PER_USER + 1);
    const active = existing
      .filter((s) => s.expiresAt > Date.now())
      .sort((a, b) => a.createdAt - b.createdAt);
    const overflow = active.length - (MAX_SESSIONS_PER_USER - 1);
    if (overflow > 0) {
      for (const old of active.slice(0, overflow)) await ctx.db.delete(old._id);
    }
    await ctx.db.insert("sessions", args.session);
    return null;
  },
});

export const getActive = query({
  args: { serverKey: v.string(), jti: v.string(), userId: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("sessions")
      .withIndex("by_jti", (q) => q.eq("jti", args.jti))
      .unique();
    if (!row) return null;
    if (row.userId !== args.userId || row.expiresAt <= args.now) return null;
    return row;
  },
});

export const verifyAndGetUser = query({
  args: { serverKey: v.string(), jti: v.string(), userId: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_jti", (q) => q.eq("jti", args.jti))
      .unique();
    if (!session || session.userId !== args.userId || session.expiresAt <= args.now) {
      return null;
    }
    const userRow = await ctx.db
      .query("users")
      .withIndex("by_public_id", (q) => q.eq("id", args.userId))
      .unique();
    return userRow?.data ?? null;
  },
});

export const revoke = mutation({
  args: { serverKey: v.string(), jti: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("sessions")
      .withIndex("by_jti", (q) => q.eq("jti", args.jti))
      .unique();
    if (row && row.userId === args.userId) await ctx.db.delete(row._id);
    return null;
  },
});

export const revokeAll = mutation({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("sessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .take(200);
    for (const row of rows) await ctx.db.delete(row._id);
    return null;
  },
});

export const pruneExpired = mutation({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    const rows = await ctx.db
      .query("sessions")
      .withIndex("by_expiresAt", (q) => q.lte("expiresAt", now))
      .take(500);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    return rows.length;
  },
});

export const pruneExpiredInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("sessions")
      .withIndex("by_expiresAt", (q) => q.lte("expiresAt", now))
      .take(500);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    return rows.length;
  },
});
