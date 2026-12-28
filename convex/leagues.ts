import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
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
    claimed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const teamName = args.teamName.trim();
    const teamNameLower = teamName.toLowerCase();
    if (teamName.length < 2 || teamName.length > 40) {
      return { ok: false, error: "Team name must be 2–40 characters." };
    }
    if (args.players.length < 1 || args.players.length > SQUAD_SIZE) {
      return {
        ok: false,
        error: `Register with 1–${SQUAD_SIZE} players — interest now, complete six by 10 January.`,
      };
    }
    const userIds = args.players.map((p) => p.userId);
    if (new Set(userIds).size !== userIds.length) {
      return { ok: false, error: "A squad cannot contain the same player twice." };
    }
    if (args.captainUserId && !userIds.includes(args.captainUserId)) {
      return { ok: false, error: "The captain must be one of the six squad players." };
    }
    if (
      !args.captainUserId &&
      !args.players.some((p) => p.handle.toLowerCase() === args.captainHandle.trim().toLowerCase())
    ) {
      return { ok: false, error: "The captain must be one of the six squad players." };
    }

    const seasonRows = (
      await ctx.db
        .query("leagueRegistrations")
        .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
        .order("asc")
        .collect()
    ).filter((r) => r.status !== "withdrawn");

    const captainLower = args.captainHandle.trim().toLowerCase();
    const existing = seasonRows.find((r) => r.captainHandle.toLowerCase() === captainLower);
    if (existing && existing.playerUserIds.length >= SQUAD_SIZE) {
      return { ok: false, error: "You have already registered a complete team for this season." };
    }
    if (
      seasonRows.some((r) => r._id !== existing?._id && r.teamNameLower === teamNameLower)
    ) {
      return { ok: false, error: `“${teamName}” is already registered. Pick another name.` };
    }
    const claimed = new Map<string, string>();
    for (const r of seasonRows) {
      if (r._id === existing?._id) continue;
      r.playerUserIds.forEach((uid, i) => claimed.set(uid, r.playerHandles[i] ?? uid));
    }
    const clash = args.players.find((p) => claimed.has(p.userId));
    if (clash) {
      return {
        ok: false,
        error: `@${clash.handle} is already in squad “${seasonRows.find((r) => r.playerUserIds.includes(clash.userId))?.teamName ?? "another team"}”.`,
      };
    }

    const now = Date.now();
    const isComplete = args.players.length >= SQUAD_SIZE;
    const claimedFlag = (args.claimed ?? Boolean(args.captainUserId)) || Boolean(existing?.claimed);
    let id: (typeof seasonRows)[number]["_id"];
    if (existing) {
      await ctx.db.patch(existing._id, {
        teamName,
        teamNameLower,
        captainUserId: args.captainUserId || existing.captainUserId,
        contact: args.contact.trim().slice(0, 120),
        playerUserIds: userIds,
        playerHandles: args.players.map((p) => p.handle),
        claimed: claimedFlag,
        ...(isComplete && !existing.completedAt ? { completedAt: now } : {}),
      });
      id = existing._id;
    } else {
      id = await ctx.db.insert("leagueRegistrations", {
        season: args.season,
        teamName,
        teamNameLower,
        captainUserId: args.captainUserId,
        captainHandle: args.captainHandle,
        contact: args.contact.trim().slice(0, 120),
        playerUserIds: userIds,
        playerHandles: args.players.map((p) => p.handle),
        status: isComplete ? "registered" : "interest",
        claimed: claimedFlag,
        ...(isComplete ? { completedAt: now } : {}),
        createdAt: now,
      });
    }

    // Recompute statuses: complete squads by completion order take the 12
    // league spots (then waitlist); incomplete squads are interest only.
    const allRows = (
      await ctx.db
        .query("leagueRegistrations")
        .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
        .order("asc")
        .collect()
    ).filter((r) => r.status !== "withdrawn");
    const completes = allRows
      .filter((r) => r.playerUserIds.length >= SQUAD_SIZE)
      .sort((a, b) => (a.completedAt ?? a.createdAt) - (b.completedAt ?? b.createdAt));
    let status = "interest";
    let position = 0;
    for (let i = 0; i < completes.length; i++) {
      const r = completes[i];
      if (!r) continue;
      const next = i < LEAGUE_TEAMS ? "registered" : "waitlist";
      if (r._id === id) {
        status = next;
        position = i + 1;
      }
      if (r.status !== next) await ctx.db.patch(r._id, { status: next });
    }
    for (const r of allRows) {
      if (r.playerUserIds.length < SQUAD_SIZE && r.status !== "interest") {
        await ctx.db.patch(r._id, { status: "interest" });
      }
    }
    return { ok: true, id, position, status, claimed: claimedFlag, teamsRegistered: completes.length };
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
    const active = rows.filter((r) => r.status !== "withdrawn");
    const out: {
      teamName: string;
      captainHandle: string;
      playerHandles: string[];
      status: string;
      logoUrl: string | null;
      createdAt: number;
    }[] = [];
    for (const r of active) {
      out.push({
        teamName: r.teamName,
        captainHandle: r.captainHandle,
        playerHandles: r.playerHandles,
        status: r.status,
        logoUrl:
          r.logoStorageId && r.logoStatus === "approved"
            ? await ctx.storage.getUrl(r.logoStorageId)
            : null,
        createdAt: r.createdAt,
      });
    }
    return out;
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
    captainHandle: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const byCaptain = await ctx.db
      .query("leagueRegistrations")
      .withIndex("by_captainUserId_and_season", (q) =>
        q.eq("captainUserId", args.captainUserId).eq("season", args.season),
      )
      .collect();
    let active = byCaptain.find((r) => r.status !== "withdrawn");
    if (!active) {
      const seasonRows = await ctx.db
        .query("leagueRegistrations")
        .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
        .order("asc")
        .collect();
      active = seasonRows.find(
        (r) =>
          r.status !== "withdrawn" &&
          r.captainHandle.toLowerCase() === args.captainHandle.trim().toLowerCase(),
      );
      if (active && active.captainUserId && active.captainUserId !== args.captainUserId) {
        return { ok: false, error: "This team is already linked to a different captain account." };
      }
    }
    if (!active) return { ok: false, error: "No active registration found for this captain." };
    await ctx.db.patch(active._id, {
      status: "withdrawn",
      captainUserId: args.captainUserId,
      claimed: true,
    });
    return { ok: true, teamName: active.teamName };
  },
});

/** Logo deadline: Wednesday 13 January 2027, 20:00 WAT. */
const LOGO_DEADLINE_MS = Date.parse("2027-01-13T20:00:00+01:00");

export const generateLogoUploadUrl = mutation({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Captain attaches an uploaded logo to their active registration (pending director approval). */
export const attachLogo = mutation({
  args: {
    serverKey: v.string(),
    season: v.string(),
    captainUserId: v.string(),
    captainHandle: v.string(),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    if (Date.now() > LOGO_DEADLINE_MS) {
      return { ok: false, error: "The logo deadline was 13 January, 20:00. Tile crests are locked in at the draw." };
    }
    const byCaptain = await ctx.db
      .query("leagueRegistrations")
      .withIndex("by_captainUserId_and_season", (q) =>
        q.eq("captainUserId", args.captainUserId).eq("season", args.season),
      )
      .collect();
    let active = byCaptain.find((r) => r.status !== "withdrawn");
    if (!active) {
      // Unclaimed registration (submitted without login): claiming it now by
      // logging in as the captain is what links this account to the team.
      const seasonRows = await ctx.db
        .query("leagueRegistrations")
        .withIndex("by_season_and_createdAt", (q) => q.eq("season", args.season))
        .order("asc")
        .collect();
      active = seasonRows.find(
        (r) =>
          r.status !== "withdrawn" &&
          r.captainHandle.toLowerCase() === args.captainHandle.trim().toLowerCase(),
      );
      if (active && active.captainUserId && active.captainUserId !== args.captainUserId) {
        return { ok: false, error: "This team is already linked to a different captain account." };
      }
    }
    if (!active) return { ok: false, error: "No active registration found for this captain." };
    if (active.logoStatus === "approved") {
      return { ok: false, error: "Your logo is already approved and locked for the season." };
    }
    await ctx.db.patch(active._id, {
      logoStorageId: args.storageId,
      logoStatus: "pending",
      captainUserId: args.captainUserId,
      claimed: true,
    });
    return { ok: true, teamName: active.teamName };
  },
});

/** Director approval queue listing — internal only, run via Convex CLI with the admin key. */
export const adminListLogos = internalQuery({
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
        id: r._id,
        teamName: r.teamName,
        captainHandle: r.captainHandle,
        status: r.status,
        logoStatus: r.logoStatus ?? null,
        hasLogo: Boolean(r.logoStorageId),
      }));
  },
});

export const approveLogo = internalMutation({
  args: { id: v.id("leagueRegistrations") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id);
    if (!row?.logoStorageId) return { ok: false, error: "No logo file on this registration." };
    await ctx.db.patch(args.id, { logoStatus: "approved" });
    return { ok: true, teamName: row.teamName };
  },
});

export const rejectLogo = internalMutation({
  args: { id: v.id("leagueRegistrations") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id);
    if (!row) return { ok: false, error: "Registration not found." };
    await ctx.db.patch(args.id, { logoStatus: "rejected" });
    return { ok: true, teamName: row.teamName };
  },
});
