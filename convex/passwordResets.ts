import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey } from "./lib/guards";

export const create = mutation({
  args: {
    serverKey: v.string(),
    tokenHash: v.string(),
    userId: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    // Invalidate any prior reset links for this user so only the newest link stays active.
    const existing = await ctx.db
      .query("passwordResets")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .take(50);
    for (const row of existing) {
      await ctx.db.delete(row._id);
    }
    await ctx.db.insert("passwordResets", {
      tokenHash: args.tokenHash,
      userId: args.userId,
      createdAt: args.createdAt,
      expiresAt: args.expiresAt,
    });
    return null;
  },
});

export const getByTokenHash = query({
  args: {
    serverKey: v.string(),
    tokenHash: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("passwordResets")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    if (!row) return null;
    return {
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      usedAt: row.usedAt ?? null,
    };
  },
});

export const consumeByTokenHash = mutation({
  args: {
    serverKey: v.string(),
    tokenHash: v.string(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("passwordResets")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    if (!row || row.usedAt || row.expiresAt <= args.now) {
      return { ok: false as const };
    }
    await ctx.db.patch(row._id, { usedAt: args.now });
    const allForUser = await ctx.db
      .query("passwordResets")
      .withIndex("by_userId", (q) => q.eq("userId", row.userId))
      .take(50);
    for (const r of allForUser) {
      if (r._id !== row._id) await ctx.db.delete(r._id);
    }
    return { ok: true as const, userId: row.userId };
  },
});

export const clearForUser = mutation({
  args: {
    serverKey: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("passwordResets")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .take(50);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    return null;
  },
});

export const pruneExpiredInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("passwordResets")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", now))
      .take(200);
    for (const row of expired) {
      await ctx.db.delete(row._id);
    }
    return expired.length;
  },
});
