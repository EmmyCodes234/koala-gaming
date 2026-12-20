import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey } from "./lib/guards";

/**
 * Idempotent bookkeeping for the Bachs webhook. `record` is the dedupe gate:
 * the first delivery inserts the gift with `badgeGranted: false`, then the
 * Next server awards the patron badge and calls `markGranted`. A retried
 * delivery sees the row and only re-attempts the badge if it was never
 * granted, so a crash between the two steps cannot lose a badge or double-add.
 */
export const record = mutation({
  args: {
    serverKey: v.string(),
    eventId: v.string(),
    checkoutId: v.optional(v.string()),
    reference: v.optional(v.string()),
    userId: v.string(),
    amountNgn: v.number(),
    paidAmount: v.optional(v.number()),
    tierId: v.optional(v.string()),
    currency: v.string(),
    createdAt: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const existing = await ctx.db
      .query("donations")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (existing) {
      return { duplicate: true, badgeGranted: existing.badgeGranted };
    }
    await ctx.db.insert("donations", {
      eventId: args.eventId,
      ...(args.checkoutId ? { checkoutId: args.checkoutId } : {}),
      ...(args.reference ? { reference: args.reference } : {}),
      userId: args.userId,
      amountNgn: args.amountNgn,
      ...(args.paidAmount !== undefined ? { paidAmount: args.paidAmount } : {}),
      ...(args.tierId ? { tierId: args.tierId } : {}),
      currency: args.currency,
      badgeGranted: false,
      createdAt: args.createdAt,
    });
    return { duplicate: false, badgeGranted: false };
  },
});

export const markGranted = mutation({
  args: { serverKey: v.string(), eventId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const existing = await ctx.db
      .query("donations")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (!existing) return false;
    if (!existing.badgeGranted) {
      await ctx.db.patch(existing._id, { badgeGranted: true });
    }
    return true;
  },
});
