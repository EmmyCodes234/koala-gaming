import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey, clean } from "./lib/guards";

type AnyRecord = Record<string, unknown>;

/**
 * Child writes (entries, rounds, tables, feed) keep the room's realtime
 * fingerprint fresh through `updatedAt`, but must never bump `revision`:
 * that is the optimistic-concurrency token for tournament-level actions
 * (pause, finish, settings), so a heartbeat bumping it makes every director
 * action fail with OCC_CONFLICT mid-round.
 */
async function touchTournament(ctx: MutationCtx, tournamentId: string, now: number): Promise<void> {
  const row = await ctx.db
    .query("tournaments")
    .withIndex("by_public_id", (q) => q.eq("id", tournamentId))
    .unique();
  if (!row) return;
  const data = row.data as AnyRecord;
  await ctx.db.patch(row._id, {
    updatedAt: now,
    data: clean({ ...data, updatedAt: now }),
  });
}

/** Public sanitized revision fingerprint for noticeboard polling/realtime. */
export const noticeboardRevision = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("tournaments")
      .withIndex("by_updatedAt")
      .order("desc")
      .take(1);
    return rows[0] ? `${rows[0].id}:${rows[0].revision}:${rows[0].updatedAt}` : "empty";
  },
});

/** Public sanitized revision fingerprint for a single tournament room. */
export const roomRevision = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("tournaments")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (!row) return null;
    return {
      id: row.id,
      status: row.status,
      revision: row.revision,
      updatedAt: row.updatedAt,
    };
  },
});

/** Public sanitized revision fingerprint for a single waiting room / table. */
export const tableRevision = query({
  args: { tournamentId: v.string(), tableNumber: v.number() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("tournamentTables")
      .withIndex("by_tournamentId_and_tableNumber", (q) =>
        q.eq("tournamentId", args.tournamentId).eq("tableNumber", args.tableNumber),
      )
      .order("desc")
      .take(4);
    const latest = rows[0];
    if (!latest) return null;
    return {
      id: latest.id,
      status: latest.status,
      gameId: latest.gameId ?? null,
      updatedAt: latest.updatedAt,
    };
  },
});

export const listNoticeboard = query({
  args: { serverKey: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const take = Math.min(Math.max(args.limit ?? 80, 1), 120);
    const rows = await ctx.db
      .query("tournaments")
      .withIndex("by_updatedAt")
      .order("desc")
      .take(take);
    return rows.map((r) => r.data);
  },
});

export const getBySlug = query({
  args: { serverKey: v.string(), slug: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournaments")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    return row?.data ?? null;
  },
});

export const getById = query({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournaments")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row?.data ?? null;
  },
});

export const getRoomBundle = query({
  args: { serverKey: v.string(), tournamentId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const tournament = await ctx.db
      .query("tournaments")
      .withIndex("by_public_id", (q) => q.eq("id", args.tournamentId))
      .unique();
    if (!tournament) return null;

    // Safety caps, sized far beyond a real one-day event (128 players Ã— 9
    // rounds â‰ˆ 600 tables). Hitting one is reported, never silent.
    const ENTRY_LIMIT = 500;
    const ROUND_LIMIT = 100;
    const TABLE_LIMIT = 2000;
    const FEED_LIMIT = 60;

    const entries = await ctx.db
      .query("tournamentEntries")
      .withIndex("by_tournamentId", (q) => q.eq("tournamentId", args.tournamentId))
      .take(ENTRY_LIMIT);

    const rounds = await ctx.db
      .query("tournamentRounds")
      .withIndex("by_tournamentId_and_roundNumber", (q) => q.eq("tournamentId", args.tournamentId))
      .take(ROUND_LIMIT);

    const tables = await ctx.db
      .query("tournamentTables")
      .withIndex("by_tournamentId_and_roundNumber", (q) => q.eq("tournamentId", args.tournamentId))
      .take(TABLE_LIMIT);

    const feed = await ctx.db
      .query("tournamentFeed")
      .withIndex("by_tournamentId_and_createdAt", (q) => q.eq("tournamentId", args.tournamentId))
      .order("desc")
      .take(FEED_LIMIT);

    const chat = await ctx.db
      .query("tournamentChat")
      .withIndex("by_tournamentId_and_createdAt", (q) => q.eq("tournamentId", args.tournamentId))
      .order("desc")
      .take(250);

    return {
      tournament: tournament.data,
      entries: entries.map((e) => e.data),
      rounds: rounds.map((r) => r.data),
      tables: tables.map((t) => t.data),
      feed: feed.map((f) => f.data).reverse(),
      chat: chat.map((c) => c.data).reverse(),
      truncated: {
        entries: entries.length >= ENTRY_LIMIT,
        rounds: rounds.length >= ROUND_LIMIT,
        tables: tables.length >= TABLE_LIMIT,
      },
    };
  },
});

/**
 * Current profile ratings for every entrant, keyed by user id. Used when
 * standings are recomputed so the room can show a live rating next to the
 * fixed signup rating without re-reading users on every room view.
 */
/** Live tournaments for the Node walkover/auto-pair sweeper. */
export const listLiveForSweep = query({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("tournaments")
      .withIndex("by_status_and_startsAt", (q) => q.eq("status", "live"))
      .take(50);
    return rows.map((r) => r.data);
  },
});

export const listByClub = query({
  args: { serverKey: v.string(), clubId: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const take = Math.min(Math.max(args.limit ?? 40, 1), 120);
    const rows = await ctx.db
      .query("tournaments")
      .withIndex("by_clubId_and_updatedAt", (q) => q.eq("clubId", args.clubId))
      .order("desc")
      .take(take);
    return rows.map((r) => r.data);
  },
});

export const getEntryRatings = query({
  args: { serverKey: v.string(), tournamentId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const entries = await ctx.db
      .query("tournamentEntries")
      .withIndex("by_tournamentId", (q) => q.eq("tournamentId", args.tournamentId))
      .take(200);
    const ratings: Record<string, unknown> = {};
    const seen = new Set<string>();
    for (const row of entries) {
      const userId = (row.data as { userId?: string }).userId;
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      const user = await ctx.db
        .query("users")
        .withIndex("by_public_id", (q) => q.eq("id", userId))
        .unique();
      const userRatings = (user?.data as { ratings?: unknown } | undefined)?.ratings;
      if (userRatings) ratings[userId] = userRatings;
    }
    return ratings;
  },
});

export const listUserEntries = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("tournamentEntries")
      .withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", args.userId))
      .order("desc")
      .take(30);
    return rows.map((r) => r.data);
  },
});

export const getTableById = query({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournamentTables")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row?.data ?? null;
  },
});

export const getTableByGameId = query({
  args: { serverKey: v.string(), gameId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournamentTables")
      .withIndex("by_gameId", (q) => q.eq("gameId", args.gameId))
      .unique();
    return row?.data ?? null;
  },
});

export const listAudit = query({
  args: { serverKey: v.string(), tournamentId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("tournamentAudit")
      .withIndex("by_tournamentId_and_createdAt", (q) => q.eq("tournamentId", args.tournamentId))
      .order("desc")
      .take(150);
    return rows.map((r) => r.data);
  },
});

export const putTournament = mutation({
  args: {
    serverKey: v.string(),
    tournament: v.any(),
    expectedRevision: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const t = args.tournament as AnyRecord;
    if (!t || typeof t.id !== "string" || typeof t.slug !== "string") {
      throw new Error("INVALID_TOURNAMENT");
    }
    const existing = await ctx.db
      .query("tournaments")
      .withIndex("by_public_id", (q) => q.eq("id", t.id as string))
      .unique();

    if (
      args.expectedRevision !== undefined &&
      existing &&
      existing.revision !== args.expectedRevision
    ) {
      throw new Error("OCC_CONFLICT");
    }

    const now = Date.now();
    const nextRevision = (existing ? existing.revision : 0) + 1;
    const payload = clean({ ...t, revision: nextRevision, updatedAt: now });
    const row = {
      data: payload,
      id: String(t.id),
      slug: String(t.slug),
      status: String(t.status ?? "draft"),
      kind: String(t.kind ?? "swiss"),
      visibility: String(t.visibility ?? "public"),
      rated: Boolean(t.rated ?? true),
      hostUserId: String(t.hostUserId ?? ""),
      ...(typeof t.clubId === "string" && t.clubId ? { clubId: String(t.clubId) } : {}),
      startsAt: typeof t.startsAt === "number" ? t.startsAt : now,
      ...(typeof t.provisionalUntil === "number" ? { provisionalUntil: t.provisionalUntil } : {}),
      revision: nextRevision,
      updatedAt: now,
      createdAt: typeof t.createdAt === "number" ? t.createdAt : now,
    };

    if (existing) {
      await ctx.db.replace(existing._id, row);
    } else {
      await ctx.db.insert("tournaments", row);
    }
    return payload;
  },
});

export const getEntryById = query({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournamentEntries")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row?.data ?? null;
  },
});

export const putEntry = mutation({
  args: {
    serverKey: v.string(),
    entry: v.any(),
    expectedUpdatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const e = args.entry as AnyRecord;
    if (!e || typeof e.id !== "string" || typeof e.tournamentId !== "string") {
      throw new Error("INVALID_ENTRY");
    }
    const now = Date.now();
    const payload = clean({ ...e, updatedAt: now });
    const existing = await ctx.db
      .query("tournamentEntries")
      .withIndex("by_public_id", (q) => q.eq("id", e.id as string))
      .unique();
    if (
      args.expectedUpdatedAt !== undefined &&
      existing &&
      existing.updatedAt !== args.expectedUpdatedAt
    ) {
      throw new Error("OCC_CONFLICT");
    }
    const row = {
      data: payload,
      id: String(e.id),
      tournamentId: String(e.tournamentId),
      userId: String(e.userId ?? ""),
      status: String(e.status ?? "registered"),
      divisionId: String(e.divisionId ?? "div_1"),
      updatedAt: now,
    };
    if (existing) {
      await ctx.db.replace(existing._id, row);
    } else {
      await ctx.db.insert("tournamentEntries", row);
    }
    await touchTournament(ctx, String(e.tournamentId), now);
    return payload;
  },
});

export const putRound = mutation({
  args: {
    serverKey: v.string(),
    round: v.any(),
    expectedUpdatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const r = args.round as AnyRecord;
    if (!r || typeof r.id !== "string" || typeof r.tournamentId !== "string") {
      throw new Error("INVALID_ROUND");
    }
    const now = Date.now();
    const payload = clean({ ...r, updatedAt: now });
    const existing = await ctx.db
      .query("tournamentRounds")
      .withIndex("by_public_id", (q) => q.eq("id", r.id as string))
      .unique();
    if (
      args.expectedUpdatedAt !== undefined &&
      existing &&
      existing.updatedAt !== args.expectedUpdatedAt
    ) {
      throw new Error("OCC_CONFLICT");
    }
    const row = {
      data: payload,
      id: String(r.id),
      tournamentId: String(r.tournamentId),
      roundNumber: typeof r.roundNumber === "number" ? r.roundNumber : 1,
      status: String(r.status ?? "unpaired"),
      updatedAt: now,
    };
    if (existing) {
      await ctx.db.replace(existing._id, row);
    } else {
      await ctx.db.insert("tournamentRounds", row);
    }
    await touchTournament(ctx, String(r.tournamentId), now);
    return payload;
  },
});

/**
 * File one finished game onto its tournament table and update the round
 * counter in the same transaction. Idempotent per (table, game): a retry or a
 * concurrent finalize sees the recorded slip and does nothing. Returns
 * `roundComplete` so the caller can finalize the event without racing.
 */
export const recordTableResult = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    gameId: v.string(),
    slip: v.any(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournamentTables")
      .withIndex("by_public_id", (q) => q.eq("id", args.tableId))
      .unique();
    if (!row) return { ok: false as const, reason: "table_missing" };

    const table = row.data as AnyRecord;
    const existingSlip = table.scoreSlip as AnyRecord | undefined;
    if (row.status === "recorded" && existingSlip?.gameId === args.gameId) {
      return { ok: true as const, duplicate: true, roundNumber: row.roundNumber, roundComplete: false };
    }

    const incoming = args.slip as AnyRecord;
    const slip = clean({
      ...incoming,
      version: (typeof existingSlip?.version === "number" ? existingSlip.version : 0) + 1,
    });
    const nextTable = clean({
      ...table,
      status: "recorded",
      gameId: args.gameId,
      scoreSlip: slip,
      slipsHistory: [...((table.slipsHistory as unknown[]) ?? []), slip],
      updatedAt: args.now,
    });
    await ctx.db.replace(row._id, {
      ...row,
      data: nextTable,
      status: "recorded",
      gameId: args.gameId,
      updatedAt: args.now,
    });

    const roundRow = await ctx.db
      .query("tournamentRounds")
      .withIndex("by_tournamentId_and_roundNumber", (q) =>
        q.eq("tournamentId", row.tournamentId).eq("roundNumber", row.roundNumber),
      )
      .unique();
    let roundComplete = false;
    if (roundRow) {
      const roundTables = await ctx.db
        .query("tournamentTables")
        .withIndex("by_tournamentId_and_roundNumber", (q) =>
          q.eq("tournamentId", row.tournamentId).eq("roundNumber", row.roundNumber),
        )
        .take(2000);
      const completed = roundTables.filter((t) => t.status === "recorded").length;
      roundComplete = roundTables.length > 0 && completed === roundTables.length;
      await ctx.db.replace(roundRow._id, {
        ...roundRow,
        data: clean({
          ...(roundRow.data as AnyRecord),
          completedTables: completed,
          status: roundComplete ? "complete" : "open",
          ...(roundComplete ? { completedAt: args.now } : {}),
        }),
        status: roundComplete ? "complete" : "open",
        updatedAt: args.now,
      });
    }

    return { ok: true as const, duplicate: false, roundNumber: row.roundNumber, roundComplete };
  },
});

export const putTable = mutation({
  args: { serverKey: v.string(), table: v.any(), expectedUpdatedAt: v.optional(v.number()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const tbl = args.table as AnyRecord;
    if (!tbl || typeof tbl.id !== "string" || typeof tbl.tournamentId !== "string") {
      throw new Error("INVALID_TABLE");
    }
    const existing = await ctx.db
      .query("tournamentTables")
      .withIndex("by_public_id", (q) => q.eq("id", tbl.id as string))
      .unique();
    if (
      args.expectedUpdatedAt !== undefined &&
      existing &&
      existing.updatedAt !== args.expectedUpdatedAt
    ) {
      throw new Error("OCC_CONFLICT");
    }
    const now = Date.now();
    const payload = clean({ ...tbl, updatedAt: now });
    const row = {
      data: payload,
      id: String(tbl.id),
      tournamentId: String(tbl.tournamentId),
      roundNumber: typeof tbl.roundNumber === "number" ? tbl.roundNumber : 1,
      tableNumber: typeof tbl.tableNumber === "number" ? tbl.tableNumber : 1,
      status: String(tbl.status ?? "waiting"),
      ...(typeof tbl.playerOneUserId === "string" ? { playerOneUserId: tbl.playerOneUserId } : {}),
      ...(typeof tbl.playerTwoUserId === "string" ? { playerTwoUserId: tbl.playerTwoUserId } : {}),
      ...(typeof tbl.gameId === "string" ? { gameId: tbl.gameId } : {}),
      updatedAt: now,
    };
    if (existing) {
      await ctx.db.replace(existing._id, row);
    } else {
      await ctx.db.insert("tournamentTables", row);
    }
    await touchTournament(ctx, String(tbl.tournamentId), now);
    return payload;
  },
});

/**
 * Narrow writes for hot, concurrent paths.
 *
 * Whole-document `putTable`/`putEntry` from a stale snapshot loses a
 * concurrent writer's change in the same field group (the other player's
 * seat, a standings recompute, a check-in). The mutations below read the
 * current row inside the transaction and either merge only the caller's
 * owned fields (`patchTable`/`patchEntry`) or recompute the table lifecycle
 * from current state (seat/hold/nudge/presence), so two players acting at
 * once can never erase each other.
 */

async function loadTableRow(ctx: MutationCtx, tableId: string) {
  return await ctx.db
    .query("tournamentTables")
    .withIndex("by_public_id", (q) => q.eq("id", tableId))
    .unique();
}
type TableRow = NonNullable<Awaited<ReturnType<typeof loadTableRow>>>;

async function replaceTableRow(
  ctx: MutationCtx,
  row: TableRow,
  data: AnyRecord,
  now: number,
): Promise<AnyRecord> {
  const payload = clean({ ...data, updatedAt: now });
  await ctx.db.replace(row._id, {
    data: payload,
    id: String(data.id ?? row.id),
    tournamentId: String(data.tournamentId ?? row.tournamentId),
    roundNumber: typeof data.roundNumber === "number" ? data.roundNumber : row.roundNumber,
    tableNumber: typeof data.tableNumber === "number" ? data.tableNumber : row.tableNumber,
    status: String(data.status ?? row.status),
    ...(typeof data.playerOneUserId === "string" ? { playerOneUserId: data.playerOneUserId } : {}),
    ...(typeof data.playerTwoUserId === "string" ? { playerTwoUserId: data.playerTwoUserId } : {}),
    ...(typeof data.gameId === "string" ? { gameId: data.gameId } : {}),
    updatedAt: now,
  });
  return payload;
}

function cloneSeats(data: AnyRecord): AnyRecord[] {
  const seats = data.seats as AnyRecord[] | undefined;
  return Array.isArray(seats) ? seats.map((s) => ({ ...s })) : [];
}

export const patchTable = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    patch: v.any(),
    expectedUpdatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    if (
      args.expectedUpdatedAt !== undefined &&
      row.updatedAt !== args.expectedUpdatedAt
    ) {
      throw new Error("OCC_CONFLICT");
    }
    const safePatch = { ...((args.patch as AnyRecord) ?? {}) };
    delete safePatch.id;
    delete safePatch.tournamentId;
    const now = Date.now();
    const payload = await replaceTableRow(
      ctx,
      row,
      { ...((row.data as AnyRecord) ?? {}), ...safePatch },
      now,
    );
    await touchTournament(ctx, row.tournamentId, now);
    return payload;
  },
});

export const patchEntry = mutation({
  args: {
    serverKey: v.string(),
    entryId: v.string(),
    patch: v.any(),
    expectedUpdatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const existing = await ctx.db
      .query("tournamentEntries")
      .withIndex("by_public_id", (q) => q.eq("id", args.entryId))
      .unique();
    if (!existing) throw new Error("ENTRY_NOT_FOUND");
    if (
      args.expectedUpdatedAt !== undefined &&
      existing.updatedAt !== args.expectedUpdatedAt
    ) {
      throw new Error("OCC_CONFLICT");
    }
    const safePatch = { ...((args.patch as AnyRecord) ?? {}) };
    delete safePatch.id;
    delete safePatch.tournamentId;
    const now = Date.now();
    const merged = { ...((existing.data as AnyRecord) ?? {}), ...safePatch };
    const payload = clean({ ...merged, updatedAt: now });
    await ctx.db.replace(existing._id, {
      data: payload,
      id: String(merged.id ?? existing.id),
      tournamentId: String(merged.tournamentId ?? existing.tournamentId),
      userId: String(merged.userId ?? existing.userId),
      status: String(merged.status ?? existing.status),
      divisionId: String(merged.divisionId ?? existing.divisionId),
      updatedAt: now,
    });
    await touchTournament(ctx, String(merged.tournamentId ?? existing.tournamentId), now);
    return payload;
  },
});

/**
 * Hold expiry, stale-looker pruning and (optionally) one seat's presence —
 * recomputed from the current row so concurrent polls never clobber seats.
 * Presence-only updates skip the tournament touch to avoid churning the
 * room fingerprint on every heartbeat.
 */
export const applyTableLifecycle = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    now: v.number(),
    dealMs: v.number(),
    presenceMs: v.number(),
    seatIndexToTouch: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    let changed = false;
    let lifecycleChanged = false;

    const hold = data.hold as AnyRecord | undefined;
    if (hold && typeof hold.expiresAt === "number" && args.now >= hold.expiresAt) {
      delete data.hold;
      const seats = cloneSeats(data);
      const bothSeated =
        seats.length >= 2 && Boolean(seats[0]?.seatedAt) && Boolean(seats[1]?.seatedAt);
      if (bothSeated) {
        data.status = "set";
        data.dealCountdownEndsAt = args.now + args.dealMs;
      } else if (seats.some((s) => Boolean(s.seatedAt))) {
        data.status = "half_seated";
      } else {
        data.status = "waiting";
      }
      changed = true;
      lifecycleChanged = true;
    }

    const lookers = (data.lookers as AnyRecord[] | undefined) ?? [];
    const freshLookers = lookers.filter(
      (l) => args.now - (typeof l.lastSeenAt === "number" ? l.lastSeenAt : 0) <= args.presenceMs,
    );
    if (freshLookers.length !== lookers.length) {
      data.lookers = freshLookers;
      changed = true;
    }

    if (
      args.seatIndexToTouch !== undefined &&
      (data.status === "waiting" ||
        data.status === "half_seated" ||
        data.status === "set" ||
        data.status === "held")
    ) {
      const seats = cloneSeats(data);
      const seat = seats[args.seatIndexToTouch];
      if (seat && (!seat.lastSeenAt || args.now - (seat.lastSeenAt as number) > 10_000)) {
        seat.lastSeenAt = args.now;
        data.seats = seats;
        changed = true;
      }
    }

    if (!changed) return clean({ ...data, updatedAt: row.updatedAt });
    const payload = await replaceTableRow(ctx, row, data, args.now);
    if (lifecycleChanged) await touchTournament(ctx, row.tournamentId, args.now);
    return payload;
  },
});

export const setSeatSeated = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    seatIndex: v.number(),
    seated: v.boolean(),
    now: v.number(),
    dealMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    if (data.status === "live" || data.status === "recorded") {
      return { ok: true as const, changed: false, table: clean(data) };
    }
    const seats = cloneSeats(data);
    const mySeat = seats[args.seatIndex];
    if (!mySeat) return { ok: false as const, reason: "seat_missing", table: clean(data) };

    if (args.seated) {
      mySeat.seatedAt = mySeat.seatedAt ?? args.now;
      mySeat.lastSeenAt = args.now;
      const hold = data.hold as AnyRecord | undefined;
      const holdActive =
        data.status === "held" &&
        hold &&
        typeof hold.expiresAt === "number" &&
        args.now < hold.expiresAt;
      const bothSeated =
        seats.length >= 2 && Boolean(seats[0]?.seatedAt) && Boolean(seats[1]?.seatedAt);
      const nextStatus = holdActive ? "held" : bothSeated ? "set" : "half_seated";
      data.status = nextStatus;
      data.dealCountdownEndsAt =
        nextStatus === "set"
          ? ((data.dealCountdownEndsAt as number | undefined) ?? args.now + args.dealMs)
          : undefined;
    } else {
      mySeat.seatedAt = undefined;
      mySeat.lastSeenAt = args.now;
      const otherSeated = seats.some((s, idx) => idx !== args.seatIndex && Boolean(s.seatedAt));
      data.status = otherSeated ? "half_seated" : "waiting";
      data.dealCountdownEndsAt = undefined;
      delete data.hold;
    }
    data.seats = seats;
    const payload = await replaceTableRow(ctx, row, data, args.now);
    await touchTournament(ctx, row.tournamentId, args.now);
    return { ok: true as const, changed: true, table: payload };
  },
});

export const placeTableHold = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    seatIndex: v.number(),
    userId: v.string(),
    handle: v.string(),
    name: v.string(),
    now: v.number(),
    holdMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    if (data.status === "live" || data.status === "recorded") {
      return { ok: false as const, reason: "table_closed", table: clean(data) };
    }
    const seats = cloneSeats(data);
    const mySeat = seats[args.seatIndex];
    if (!mySeat) return { ok: false as const, reason: "seat_missing", table: clean(data) };
    if (mySeat.holdUsed) return { ok: false as const, reason: "hold_used", table: clean(data) };
    mySeat.holdUsed = true;
    mySeat.lastSeenAt = args.now;
    data.seats = seats;
    data.status = "held";
    data.dealCountdownEndsAt = undefined;
    data.hold = {
      byUserId: args.userId,
      byHandle: args.handle,
      byName: args.name,
      startedAt: args.now,
      expiresAt: args.now + args.holdMs,
    };
    const payload = await replaceTableRow(ctx, row, data, args.now);
    await touchTournament(ctx, row.tournamentId, args.now);
    return { ok: true as const, changed: true, table: payload };
  },
});

export const appendTableNudge = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    fromUserId: v.string(),
    toUserId: v.string(),
    now: v.number(),
    cooldownMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    const nudges = [...(((data.nudges as AnyRecord[] | undefined) ?? []).map((n) => ({ ...n })))];
    const last = nudges
      .filter((n) => n.fromUserId === args.fromUserId)
      .sort((a, b) => (b.sentAt as number) - (a.sentAt as number))[0];
    if (last && args.now - (last.sentAt as number) < args.cooldownMs) {
      return { ok: false as const, reason: "cooldown", table: clean(data) };
    }
    nudges.push({ fromUserId: args.fromUserId, toUserId: args.toUserId, sentAt: args.now });
    data.nudges = nudges;
    const payload = await replaceTableRow(ctx, row, data, args.now);
    await touchTournament(ctx, row.tournamentId, args.now);
    return { ok: true as const, changed: true, table: payload };
  },
});

export const escalateTable = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    reason: v.string(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    if (data.escalatedAt) return { ok: true as const, changed: false, table: clean(data) };
    data.escalatedAt = args.now;
    data.escalatedReason = args.reason;
    const payload = await replaceTableRow(ctx, row, data, args.now);
    await touchTournament(ctx, row.tournamentId, args.now);
    return { ok: true as const, changed: true, table: payload };
  },
});

export const touchTableLooker = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    sessionKey: v.string(),
    userId: v.optional(v.string()),
    handle: v.optional(v.string()),
    name: v.optional(v.string()),
    addLooker: v.boolean(),
    now: v.number(),
    presenceMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    const lookers = ((data.lookers as AnyRecord[] | undefined) ?? [])
      .filter(
        (l) =>
          l.sessionKey !== args.sessionKey &&
          args.now - (typeof l.lastSeenAt === "number" ? l.lastSeenAt : 0) <= args.presenceMs,
      )
      .map((l) => ({ ...l }));
    if (args.addLooker) {
      lookers.push({
        userId: args.userId,
        handle: args.handle,
        name: args.name,
        sessionKey: args.sessionKey,
        lastSeenAt: args.now,
      });
    }
    data.lookers = lookers;
    const payload = await replaceTableRow(ctx, row, data, args.now);
    return payload;
  },
});

/** Director seats a player (or everyone) — recomputed from the current row. */
export const seatTableByCrew = mutation({
  args: {
    serverKey: v.string(),
    tableId: v.string(),
    targetUserId: v.optional(v.string()),
    now: v.number(),
    dealMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await loadTableRow(ctx, args.tableId);
    if (!row) throw new Error("TABLE_NOT_FOUND");
    const data = { ...((row.data as AnyRecord) ?? {}) };
    const seats = cloneSeats(data).map((s) =>
      !args.targetUserId || s.userId === args.targetUserId
        ? { ...s, seatedAt: s.seatedAt ?? args.now, lastSeenAt: args.now }
        : s,
    );
    const bothSeated =
      seats.length >= 2 && Boolean(seats[0]?.seatedAt) && Boolean(seats[1]?.seatedAt);
    data.seats = seats;
    data.status = bothSeated ? "set" : "half_seated";
    if (bothSeated) data.dealCountdownEndsAt = args.now + args.dealMs;
    const payload = await replaceTableRow(ctx, row, data, args.now);
    await touchTournament(ctx, row.tournamentId, args.now);
    return payload;
  },
});

export const appendFeed = mutation({
  args: { serverKey: v.string(), item: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const item = args.item as AnyRecord;
    if (!item || typeof item.id !== "string" || typeof item.tournamentId !== "string") {
      throw new Error("INVALID_FEED_ITEM");
    }
    const now = typeof item.createdAt === "number" ? item.createdAt : Date.now();
    await ctx.db.insert("tournamentFeed", {
      data: clean({ ...item, createdAt: now }),
      id: String(item.id),
      tournamentId: String(item.tournamentId),
      createdAt: now,
    });
    await touchTournament(ctx, String(item.tournamentId), Date.now());
    return item;
  },
});

export const appendChat = mutation({
  args: { serverKey: v.string(), item: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const item = args.item as AnyRecord;
    if (!item || typeof item.id !== "string" || typeof item.tournamentId !== "string") {
      throw new Error("INVALID_CHAT_ITEM");
    }
    const now = typeof item.createdAt === "number" ? item.createdAt : Date.now();
    await ctx.db.insert("tournamentChat", {
      data: clean({ ...item, createdAt: now }),
      id: String(item.id),
      tournamentId: String(item.tournamentId),
      createdAt: now,
    });
    await touchTournament(ctx, String(item.tournamentId), Date.now());
    return item;
  },
});

export const deleteChat = mutation({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("tournamentChat")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row) return { deleted: false };
    await ctx.db.delete(row._id);
    await touchTournament(ctx, row.tournamentId, Date.now());
    return { deleted: true };
  },
});

export const appendAudit = mutation({
  args: { serverKey: v.string(), entry: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const entry = args.entry as AnyRecord;
    if (!entry || typeof entry.id !== "string" || typeof entry.tournamentId !== "string") {
      throw new Error("INVALID_AUDIT_ENTRY");
    }
    const now = typeof entry.createdAt === "number" ? entry.createdAt : Date.now();
    await ctx.db.insert("tournamentAudit", {
      data: clean({ ...entry, createdAt: now }),
      id: String(entry.id),
      tournamentId: String(entry.tournamentId),
      createdAt: now,
    });
    return entry;
  },
});

export const deleteDraft = mutation({
  args: { serverKey: v.string(), tournamentId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const existing = await ctx.db
      .query("tournaments")
      .withIndex("by_public_id", (q) => q.eq("id", args.tournamentId))
      .unique();
    if (!existing) return { deleted: false };
    if (existing.status !== "draft") {
      throw new Error("CANNOT_DELETE_PUBLISHED");
    }
    await ctx.db.delete(existing._id);
    return { deleted: true };
  },
});

export const getHostRules = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("hostRules")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();
    return row?.data ?? null;
  },
});

export const putHostRules = mutation({
  args: { serverKey: v.string(), userId: v.string(), rules: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    const payload = clean({ ...(args.rules as AnyRecord), userId: args.userId, updatedAt: now });
    const existing = await ctx.db
      .query("hostRules")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();
    if (existing) {
      await ctx.db.replace(existing._id, { data: payload, userId: args.userId, updatedAt: now });
    } else {
      await ctx.db.insert("hostRules", { data: payload, userId: args.userId, updatedAt: now });
    }
    return payload;
  },
});

export const deleteRoundTables = mutation({
  args: { serverKey: v.string(), tournamentId: v.string(), roundNumber: v.number() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const tables = await ctx.db
      .query("tournamentTables")
      .withIndex("by_tournamentId_and_roundNumber", (q) =>
        q.eq("tournamentId", args.tournamentId).eq("roundNumber", args.roundNumber),
      )
      .take(300);
    for (const t of tables) {
      await ctx.db.delete(t._id);
    }
    const round = await ctx.db
      .query("tournamentRounds")
      .withIndex("by_tournamentId_and_roundNumber", (q) =>
        q.eq("tournamentId", args.tournamentId).eq("roundNumber", args.roundNumber),
      )
      .unique();
    if (round) {
      await ctx.db.delete(round._id);
    }
    await touchTournament(ctx, args.tournamentId, Date.now());
    return { deletedTables: tables.length };
  },
});

/** Auto-archive rated events whose 24h provisional correction window has closed with no open disputes. */
export const archiveExpiredRatedInternal = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const candidates = await ctx.db
      .query("tournaments")
      .withIndex("by_status_and_startsAt", (q) => q.eq("status", "final"))
      .take(40);
    let archived = 0;
    for (const row of candidates) {
      if (typeof row.provisionalUntil !== "number" || now < row.provisionalUntil) continue;
      const tables = await ctx.db
        .query("tournamentTables")
        .withIndex("by_tournamentId_and_roundNumber", (q) => q.eq("tournamentId", row.id))
        .take(300);
      if (tables.some((t) => t.status === "disputed")) continue;
      const data = row.data as AnyRecord;
      const nextRevision = row.revision + 1;
      await ctx.db.patch(row._id, {
        status: "archived",
        revision: nextRevision,
        updatedAt: now,
        data: clean({
          ...data,
          status: "archived",
          archivedAt: now,
          revision: nextRevision,
          updatedAt: now,
        }),
      });
      await ctx.db.insert("tournamentFeed", {
        data: clean({
          id: `feed_archive_${row.id}_${now}`,
          tournamentId: row.id,
          kind: "event_state",
          text: "Results are now official and archived.",
          createdAt: now,
        }),
        id: `feed_archive_${row.id}_${now}`,
        tournamentId: row.id,
        createdAt: now,
      });
      archived += 1;
    }
    return { archived };
  },
});

