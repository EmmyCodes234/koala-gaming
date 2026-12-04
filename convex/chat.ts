import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey, clean } from "./lib/guards";

type AnyMessage = Record<string, unknown>;

export const listLobby = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const take = Math.min(Math.max(args.limit ?? 80, 1), 100);
    const rows = await ctx.db
      .query("lobbyChat")
      .withIndex("by_createdAt")
      .order("desc")
      .take(take);
    return rows.map((r) => r.data).reverse();
  },
});

export const postLobby = mutation({
  args: { serverKey: v.string(), message: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const message = args.message as AnyMessage;
    if (!message || typeof message.text !== "string") throw new Error("INVALID_MESSAGE");
    await ctx.db.insert("lobbyChat", {
      data: clean(message),
      createdAt: typeof message.createdAt === "number" ? message.createdAt : Date.now(),
    });
    // Keep the clubroom bounded.
    const rows = await ctx.db
      .query("lobbyChat")
      .withIndex("by_createdAt")
      .order("desc")
      .take(120);
    if (rows.length >= 120) {
      for (const old of rows.slice(100)) await ctx.db.delete(old._id);
    }
    return message;
  },
});

export const revision = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("lobbyChat")
      .withIndex("by_createdAt")
      .order("desc")
      .take(1);
    return rows[0]?.createdAt ?? 0;
  },
});
