import { mutation, query } from "./_generated/server";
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
    newRating: v.number(),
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
    const clamped = Math.max(800, Math.min(2800, Math.round(args.newRating)));
    const bucket =
      args.dictionary === "NWL23"
        ? "nwlRapid"
        : args.minutesPerSide <= 4
          ? "cswBlitz"
          : args.minutesPerSide <= 12
            ? "cswRapid"
            : "cswRegular";
    const data = clean({ ...user, ratings: { ...base, [bucket]: clamped } });
    await ctx.db.replace(row._id, {
      data,
      id: row.id,
      handleLower: row.handleLower,
      email: row.email,
      lastSeenAt: row.lastSeenAt,
    });
    return data;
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
