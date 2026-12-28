import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey } from "./lib/guards";

/**
 * Koala League team registrations (Season 1). The Next.js server is the only
 * writer: it resolves handles to users, enforces captain session + signup
 * rules, then calls `registerTeam` with the shared server key. The public
 * list query never returns contact details or user ids.
 */

const SQUAD_SIZE = 6;
const LEAGUE_TEAMS = 12;

export const registerTeam = mutation({
  args: {
    serverKey: v.string(),
    season: v.string(),
    teamName: v.string(),
    captainUserId: v.string(),
    captainHandle: v.string(),
    contact: v.string(),
    players: v.array(v.object({ userId: v.string(), handle: v.string() })),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const teamName = args.teamName.trim();
    const teamNameLower = teamName.toLowerCase();
    if (teamName.length < 2 || teamName.length > 40) {
      return { ok: false, error: "Team name must be 2–40 characters." };
    }
    if (args.players.length !== SQUAD_SIZE) {
      return { ok: false, error: `Squads are exactly ${SQUAD_SIZE} players.` };
    }
    const userIds = args.players.map((p) => p.userId);
    if (new Set(userIds).size !== userIds.length) {
      return { ok: false, error: "A squad cannot contain the same player twice." };
    }
    if (!userIds.includes(args.captainUserId)) {
      return { ok: false, error: "The captain must be one of the six squad players." };
    }

    const seasonRows = (
      await ctx.db
        .query("leagueRegistrations")
        .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
        .order("asc")
        .collect()
    ).filter((r) => r.status !== "withdrawn");

    if (seasonRows.some((r) => r.teamNameLower === teamNameLower)) {
      return { ok: false, error: `“${teamName}” is already registered. Pick another name.` };
    }
    if (seasonRows.some((r) => r.captainUserId === args.captainUserId)) {
      return { ok: false, error: "You have already registered a team for this season." };
    }
    const claimed = new Map<string, string>();
    for (const r of seasonRows) {
      r.playerUserIds.forEach((uid, i) => claimed.set(uid, r.playerHandles[i] ?? uid));
    }
    const clash = args.players.find((p) => claimed.has(p.userId));
    if (clash) {
      return {
        ok: false,
        error: `@${clash.handle} is already in squad “${seasonRows.find((r) => r.playerUserIds.includes(clash.userId))?.teamName ?? "another team"}”.`,
      };
    }

    const position = seasonRows.length + 1;
    const status = position <= LEAGUE_TEAMS ? "registered" : "waitlist";
    const id = await ctx.db.insert("leagueRegistrations", {
      season: args.season,
      teamName,
      teamNameLower,
      captainUserId: args.captainUserId,
      captainHandle: args.captainHandle,
      contact: args.contact.trim().slice(0, 120),
      playerUserIds: userIds,
      playerHandles: args.players.map((p) => p.handle),
      status,
      createdAt: Date.now(),
    });
    return { ok: true, id, position, status, teamsRegistered: seasonRows.length + 1 };
  },
});

/** Public album feed: names and handles only — never contact details. */
export const listPublicRegistrations = query({
  args: { season: v.string() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("leagueRegistrations")
      .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
      .order("asc")
      .collect();
    return rows
      .filter((r) => r.status !== "withdrawn")
      .map((r) => ({
        teamName: r.teamName,
        captainHandle: r.captainHandle,
        playerHandles: r.playerHandles,
        status: r.status,
        createdAt: r.createdAt,
      }));
  },
});

/** Director-only view (server key): includes captain contact + user ids. */
export const listRegistrationsAdmin = query({
  args: { serverKey: v.string(), season: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("leagueRegistrations")
      .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
      .order("asc")
      .collect();
    return rows.filter((r) => r.status !== "withdrawn");
  },
});

/** Captain withdraws their own team (frees the name and squad places). */
export const withdrawTeam = mutation({
  args: {
    serverKey: v.string(),
    season: v.string(),
    captainUserId: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("leagueRegistrations")
      .withIndex("by_captainUserId_and_season", (q) =>
        q.eq("captainUserId", args.captainUserId).eq("season", args.season),
      )
      .collect();
    const active = rows.find((r) => r.status !== "withdrawn");
    if (!active) return { ok: false, error: "No active registration found for this captain." };
    await ctx.db.patch(active._id, { status: "withdrawn" });
    return { ok: true, teamName: active.teamName };
  },
});
