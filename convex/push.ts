import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, mutation } from "./_generated/server";
import { assertServerKey } from "./lib/guards";

const MAX_ATTEMPTS = 5;
const SENDING_STALE_MS = 2 * 60_000;
const LIVE_ACTIVITY_STALE_MS = 4 * 60 * 60_000;

type AnyPrefs = Record<string, unknown>;

function boolPref(prefs: AnyPrefs, key: string, fallback: boolean): boolean {
  const value = prefs[key];
  return typeof value === "boolean" ? value : fallback;
}

function normalizePrefs(data: unknown): Record<string, unknown> {
  const prefs = ((data as { preferences?: AnyPrefs } | null)?.preferences ?? {}) as AnyPrefs;
  return {
    pushEnabled: boolPref(prefs, "pushEnabled", true),
    pushYourTurn: boolPref(prefs, "pushYourTurn", true),
    pushMatches: boolPref(prefs, "pushMatches", true),
    pushResults: boolPref(prefs, "pushResults", true),
    pushTournaments: boolPref(prefs, "pushTournaments", true),
    pushClubs: boolPref(prefs, "pushClubs", true),
    pushClubAnnouncements: boolPref(prefs, "pushClubAnnouncements", true),
    pushMentions: boolPref(prefs, "pushMentions", true),
    pushVegas: boolPref(prefs, "pushVegas", true),
    pushPreviews: boolPref(prefs, "pushPreviews", false),
    liveActivitiesEnabled: boolPref(prefs, "liveActivitiesEnabled", true),
    quietHoursEnabled: boolPref(prefs, "quietHoursEnabled", false),
    quietHoursStart: typeof prefs.quietHoursStart === "string" ? prefs.quietHoursStart : "22:00",
    quietHoursEnd: typeof prefs.quietHoursEnd === "string" ? prefs.quietHoursEnd : "07:00",
    pushDigest: boolPref(prefs, "pushDigest", false),
    notificationsPausedUntil:
      typeof prefs.notificationsPausedUntil === "number" ? prefs.notificationsPausedUntil : 0,
  };
}

function devicePatchFromDb(row: any) {
  return {
    id: row._id,
    deviceId: row.deviceId,
    platform: row.platform,
    pushToken: row.pushToken ?? null,
    pushEnvironment: row.pushEnvironment ?? "production",
    liveActivityStartToken: row.liveActivityStartToken ?? null,
    timezone: row.timezone ?? "UTC",
    notificationsEnabled: Boolean(row.notificationsEnabled),
    liveActivitiesEnabled: Boolean(row.liveActivitiesEnabled),
    activeGameId: row.activeGameId ?? "",
    lastSeenAt: row.lastSeenAt ?? 0,
  };
}

export const registerDevice = mutation({
  args: {
    serverKey: v.string(),
    userId: v.string(),
    deviceId: v.string(),
    platform: v.string(),
    pushToken: v.optional(v.string()),
    pushEnvironment: v.optional(v.string()),
    liveActivityStartToken: v.optional(v.string()),
    appVersion: v.optional(v.string()),
    timezone: v.optional(v.string()),
    locale: v.optional(v.string()),
    notificationsEnabled: v.optional(v.boolean()),
    liveActivitiesEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    if (!args.deviceId || args.deviceId.length > 160) throw new Error("INVALID_DEVICE_ID");
    if (args.platform !== "ios" && args.platform !== "android") throw new Error("INVALID_PLATFORM");
    const token = args.pushToken?.trim() || undefined;
    if (token && token.length > 4096) throw new Error("INVALID_PUSH_TOKEN");
    if (token) {
      const existingToken = await ctx.db
        .query("pushDevices")
        .withIndex("by_pushToken", (q) => q.eq("pushToken", token))
        .collect();
      for (const row of existingToken) {
        if (row.userId !== args.userId || row.deviceId !== args.deviceId) {
          await ctx.db.patch(row._id, {
            pushToken: undefined,
            invalidatedAt: now,
            tokenInvalidReason: "reassigned",
            updatedAt: now,
          });
        }
      }
    }
    const existing = await ctx.db
      .query("pushDevices")
      .withIndex("by_userId_and_deviceId", (q) =>
        q.eq("userId", args.userId).eq("deviceId", args.deviceId),
      )
      .unique();
    const patch: Record<string, unknown> = {
      platform: args.platform,
      lastSeenAt: now,
      updatedAt: now,
    };
    if (args.pushToken !== undefined) patch.pushToken = token;
    if (args.pushEnvironment !== undefined) patch.pushEnvironment = args.pushEnvironment;
    if (args.liveActivityStartToken !== undefined) {
      patch.liveActivityStartToken = args.liveActivityStartToken.trim() || undefined;
    }
    if (args.appVersion !== undefined) patch.appVersion = args.appVersion;
    if (args.timezone !== undefined) patch.timezone = args.timezone;
    if (args.locale !== undefined) patch.locale = args.locale;
    if (args.notificationsEnabled !== undefined) patch.notificationsEnabled = args.notificationsEnabled;
    if (args.liveActivitiesEnabled !== undefined) patch.liveActivitiesEnabled = args.liveActivitiesEnabled;
    if (existing) {
      await ctx.db.patch(existing._id, {
        ...patch,
        ...(token ? { invalidatedAt: undefined, tokenInvalidReason: undefined } : {}),
      });
      return existing._id;
    }
    const id = await ctx.db.insert("pushDevices", {
      userId: args.userId,
      deviceId: args.deviceId,
      platform: args.platform,
      pushToken: token,
      pushEnvironment: args.pushEnvironment ?? "production",
      liveActivityStartToken: args.liveActivityStartToken?.trim() || undefined,
      appVersion: args.appVersion,
      timezone: args.timezone,
      locale: args.locale,
      notificationsEnabled: args.notificationsEnabled ?? true,
      liveActivitiesEnabled: args.liveActivitiesEnabled ?? true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  },
});

export const unregisterDevice = mutation({
  args: { serverKey: v.string(), userId: v.string(), deviceId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    const row = await ctx.db
      .query("pushDevices")
      .withIndex("by_userId_and_deviceId", (q) =>
        q.eq("userId", args.userId).eq("deviceId", args.deviceId),
      )
      .unique();
    if (row) {
      await ctx.db.patch(row._id, {
        pushToken: undefined,
        liveActivityStartToken: undefined,
        notificationsEnabled: false,
        updatedAt: now,
      });
    }
    const activities = await ctx.db
      .query("liveActivities")
      .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
      .collect();
    for (const activity of activities) {
      if (activity.userId === args.userId && activity.status === "active") {
        await ctx.db.patch(activity._id, { status: "ended", endedAt: now, updatedAt: now });
      }
    }
    return { ok: true };
  },
});

export const updatePresence = mutation({
  args: {
    serverKey: v.string(),
    userId: v.string(),
    deviceId: v.string(),
    activeGameId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("pushDevices")
      .withIndex("by_userId_and_deviceId", (q) =>
        q.eq("userId", args.userId).eq("deviceId", args.deviceId),
      )
      .unique();
    if (!row) return { ok: false };
    await ctx.db.patch(row._id, {
      activeGameId: args.activeGameId ?? "",
      lastSeenAt: Date.now(),
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

export const registerLiveActivity = mutation({
  args: {
    serverKey: v.string(),
    userId: v.string(),
    deviceId: v.string(),
    gameId: v.string(),
    activityId: v.string(),
    platform: v.string(),
    pushToken: v.optional(v.string()),
    pushEnvironment: v.optional(v.string()),
    viewingAs: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    if (args.platform !== "ios" && args.platform !== "android") throw new Error("INVALID_PLATFORM");
    const previous = await ctx.db
      .query("liveActivities")
      .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
      .collect();
    for (const row of previous) {
      if (row.status === "active" && row.activityId !== args.activityId) {
        await ctx.db.patch(row._id, { status: "ended", endedAt: now, updatedAt: now });
      }
    }
    const existing = await ctx.db
      .query("liveActivities")
      .withIndex("by_activityId", (q) => q.eq("activityId", args.activityId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        userId: args.userId,
        deviceId: args.deviceId,
        gameId: args.gameId,
        platform: args.platform,
        ...(args.pushToken !== undefined ? { pushToken: args.pushToken || undefined } : {}),
        ...(args.pushEnvironment !== undefined ? { pushEnvironment: args.pushEnvironment } : {}),
        ...(args.viewingAs !== undefined ? { viewingAs: args.viewingAs } : {}),
        status: "active",
        endedAt: undefined,
        updatedAt: now,
      });
      return existing._id;
    }
    const id = await ctx.db.insert("liveActivities", {
      userId: args.userId,
      deviceId: args.deviceId,
      gameId: args.gameId,
      activityId: args.activityId,
      platform: args.platform,
      pushToken: args.pushToken || undefined,
      pushEnvironment: args.pushEnvironment ?? "production",
      viewingAs: args.viewingAs,
      status: "active",
      startedAt: now,
      updatedAt: now,
    });
    return id;
  },
});

export const endLiveActivity = mutation({
  args: {
    serverKey: v.string(),
    userId: v.string(),
    deviceId: v.string(),
    gameId: v.optional(v.string()),
    activityId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    const rows = await ctx.db
      .query("liveActivities")
      .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
      .collect();
    for (const row of rows) {
      if (row.userId !== args.userId || row.status !== "active") continue;
      if (args.activityId && row.activityId !== args.activityId) continue;
      if (args.gameId && row.gameId !== args.gameId) continue;
      await ctx.db.patch(row._id, { status: "ended", endedAt: now, updatedAt: now });
    }
    return { ok: true };
  },
});

export const enqueueNotification = mutation({
  args: {
    serverKey: v.string(),
    userId: v.string(),
    kind: v.string(),
    category: v.string(),
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
    data: v.optional(v.any()),
    collapseKey: v.optional(v.string()),
    threadId: v.optional(v.string()),
    priority: v.optional(v.string()),
    sound: v.optional(v.string()),
    channelId: v.optional(v.string()),
    scheduledFor: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    dedupeKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const now = Date.now();
    if (args.dedupeKey) {
      const existing = await ctx.db
        .query("notificationJobs")
        .withIndex("by_dedupeKey", (q) => q.eq("dedupeKey", args.dedupeKey))
        .first();
      if (existing) return existing._id;
    }
    const scheduledFor = Math.max(now, args.scheduledFor ?? now);
    const id = await ctx.db.insert("notificationJobs", {
      userId: args.userId,
      kind: args.kind,
      category: args.category,
      title: args.title,
      body: args.body,
      url: args.url,
      data: args.data,
      collapseKey: args.collapseKey,
      threadId: args.threadId,
      priority: args.priority ?? "normal",
      sound: args.sound,
      channelId: args.channelId,
      scheduledFor,
      expiresAt: args.expiresAt,
      dedupeKey: args.dedupeKey,
      status: "pending",
      attempts: 0,
      nextAttemptAt: scheduledFor,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(Math.max(0, scheduledFor - now), internal.pushNode.deliverNotification, {
      jobId: id,
    });
    return id;
  },
});

export const enqueueLiveActivityUpdate = mutation({
  args: {
    serverKey: v.string(),
    gameId: v.string(),
    snapshot: v.any(),
    snapshotHash: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const activities = await ctx.db
      .query("liveActivities")
      .withIndex("by_gameId", (q) => q.eq("gameId", args.gameId))
      .collect();
    const active = activities.filter((a) => a.status === "active");
    if (active.length === 0) return null;
    const pending = await ctx.db
      .query("liveActivityUpdates")
      .withIndex("by_gameId", (q) => q.eq("gameId", args.gameId))
      .collect();
    for (const row of pending) {
      if (row.status === "pending") {
        await ctx.db.patch(row._id, { status: "skipped", updatedAt: Date.now() });
      }
    }
    const now = Date.now();
    const id = await ctx.db.insert("liveActivityUpdates", {
      gameId: args.gameId,
      snapshot: args.snapshot,
      snapshotHash: args.snapshotHash,
      status: "pending",
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(150, internal.pushNode.deliverLiveActivityUpdate, { updateId: id });
    return id;
  },
});

// ---- Internal functions used by the delivery worker ----

export const claimJob = internalMutation({
  args: { jobId: v.id("notificationJobs") },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return null;
    const now = Date.now();
    if (job.status !== "pending") return null;
    if (job.nextAttemptAt > now + 1_000) return null;
    if (job.expiresAt && job.expiresAt < now) {
      await ctx.db.patch(job._id, { status: "skipped", lastError: "expired", updatedAt: now });
      return null;
    }
    await ctx.db.patch(job._id, { status: "sending", updatedAt: now });
    return job;
  },
});

export const getJobContext = internalQuery({
  args: { jobId: v.id("notificationJobs") },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return null;
    const userRow = await ctx.db
      .query("users")
      .withIndex("by_public_id", (q) => q.eq("id", job.userId))
      .unique();
    const devices = await ctx.db
      .query("pushDevices")
      .withIndex("by_userId", (q) => q.eq("userId", job.userId))
      .collect();
    return {
      job: {
        id: job._id,
        userId: job.userId,
        kind: job.kind,
        category: job.category,
        title: job.title,
        body: job.body,
        url: job.url ?? null,
        data: job.data ?? null,
        collapseKey: job.collapseKey ?? null,
        threadId: job.threadId ?? null,
        priority: job.priority,
        sound: job.sound ?? null,
        channelId: job.channelId ?? null,
        attempts: job.attempts,
        scheduledFor: job.scheduledFor,
      },
      prefs: normalizePrefs(userRow?.data),
      devices: devices.filter((d) => !d.invalidatedAt).map(devicePatchFromDb),
    };
  },
});

export const finalizeJob = internalMutation({
  args: {
    jobId: v.id("notificationJobs"),
    status: v.string(), // sent | skipped | failed | pending
    error: v.optional(v.string()),
    invalidTokens: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return;
    const now = Date.now();
    for (const token of args.invalidTokens ?? []) {
      const rows = await ctx.db
        .query("pushDevices")
        .withIndex("by_pushToken", (q) => q.eq("pushToken", token))
        .collect();
      for (const row of rows) {
        await ctx.db.patch(row._id, {
          invalidatedAt: now,
          tokenInvalidReason: "provider_rejected",
          updatedAt: now,
        });
      }
    }
    const attempts = job.attempts + 1;
    if (args.status === "pending" && attempts < MAX_ATTEMPTS) {
      const delay = attempts === 1 ? 30_000 : attempts === 2 ? 2 * 60_000 : attempts === 3 ? 10 * 60_000 : 30 * 60_000;
      const nextAttemptAt = now + delay;
      await ctx.db.patch(job._id, {
        status: "pending",
        attempts,
        nextAttemptAt,
        lastError: args.error,
        updatedAt: now,
      });
      await ctx.scheduler.runAfter(delay, internal.pushNode.deliverNotification, { jobId: job._id });
      return;
    }
    const finalStatus =
      args.status === "pending" ? "failed" : args.status;
    await ctx.db.patch(job._id, {
      status: finalStatus,
      attempts,
      lastError: args.error,
      updatedAt: now,
      sentAt: finalStatus === "sent" ? now : job.sentAt,
    });
  },
});

export const rescheduleJob = internalMutation({
  args: { jobId: v.id("notificationJobs"), nextAttemptAt: v.number(), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return;
    const now = Date.now();
    const delay = Math.max(1_000, args.nextAttemptAt - now);
    await ctx.db.patch(job._id, {
      status: "pending",
      scheduledFor: args.nextAttemptAt,
      nextAttemptAt: args.nextAttemptAt,
      lastError: args.note,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(delay, internal.pushNode.deliverNotification, { jobId: job._id });
  },
});

export const claimLiveActivityUpdate = internalMutation({
  args: { updateId: v.id("liveActivityUpdates") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.updateId);
    if (!row) return null;
    if (row.status !== "pending") return null;
    const now = Date.now();
    if (row.nextAttemptAt > now + 1_000) return null;
    await ctx.db.patch(row._id, { status: "sending", updatedAt: now });
    return row;
  },
});

export const getLiveUpdateContext = internalQuery({
  args: { updateId: v.id("liveActivityUpdates") },
  handler: async (ctx, args) => {
    const update = await ctx.db.get(args.updateId);
    if (!update) return null;
    const activities = await ctx.db
      .query("liveActivities")
      .withIndex("by_gameId", (q) => q.eq("gameId", update.gameId))
      .collect();
    const active = activities.filter((a) => a.status === "active");
    const devices = await ctx.db.query("pushDevices").collect();
    const deviceByKey = new Map(devices.map((d) => [`${d.userId}:${d.deviceId}`, d]));
    return {
      update: {
        id: update._id,
        gameId: update.gameId,
        snapshot: update.snapshot,
        snapshotHash: update.snapshotHash,
        attempts: update.attempts,
      },
      activities: active.map((a) => {
        const device = deviceByKey.get(`${a.userId}:${a.deviceId}`);
        return {
          id: a._id,
          userId: a.userId,
          deviceId: a.deviceId,
          gameId: a.gameId,
          activityId: a.activityId,
          platform: a.platform,
          pushToken: a.pushToken ?? null,
          pushEnvironment: a.pushEnvironment ?? "production",
          devicePushToken: device?.pushToken ?? null,
          deviceInvalidated: Boolean(device?.invalidatedAt),
          userPrefs: normalizePrefs(
            // preferences are looked up below
            undefined,
          ),
        };
      }),
      users: await Promise.all(
        [...new Set(active.map((a) => a.userId))].map(async (userId) => {
          const row = await ctx.db
            .query("users")
            .withIndex("by_public_id", (q) => q.eq("id", userId))
            .unique();
          return { userId, prefs: normalizePrefs(row?.data) };
        }),
      ),
    };
  },
});

export const finalizeLiveActivityUpdate = internalMutation({
  args: {
    updateId: v.id("liveActivityUpdates"),
    status: v.string(), // sent | skipped | failed | pending
    error: v.optional(v.string()),
    snapshotHash: v.optional(v.string()),
    ended: v.optional(v.boolean()),
    invalidTokens: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const update = await ctx.db.get(args.updateId);
    if (!update) return;
    const now = Date.now();
    for (const token of args.invalidTokens ?? []) {
      const rows = await ctx.db
        .query("pushDevices")
        .withIndex("by_pushToken", (q) => q.eq("pushToken", token))
        .collect();
      for (const row of rows) {
        await ctx.db.patch(row._id, {
          invalidatedAt: now,
          tokenInvalidReason: "provider_rejected",
          updatedAt: now,
        });
      }
      const acts = await ctx.db
        .query("liveActivities")
        .withIndex("by_gameId", (q) => q.eq("gameId", update.gameId))
        .collect();
      for (const act of acts) {
        if (act.pushToken && token === act.pushToken) {
          await ctx.db.patch(act._id, { status: "ended", endedAt: now, updatedAt: now });
        }
      }
    }
    const attempts = update.attempts + 1;
    if (args.status === "pending" && attempts < 3) {
      const delay = attempts === 1 ? 20_000 : 90_000;
      await ctx.db.patch(update._id, {
        status: "pending",
        attempts,
        nextAttemptAt: now + delay,
        lastError: args.error,
        updatedAt: now,
      });
      await ctx.scheduler.runAfter(delay, internal.pushNode.deliverLiveActivityUpdate, {
        updateId: update._id,
      });
      return;
    }
    await ctx.db.patch(update._id, {
      status: args.status === "pending" ? "failed" : args.status,
      attempts,
      lastError: args.error,
      updatedAt: now,
    });
    if (args.status === "sent") {
      const activities = await ctx.db
        .query("liveActivities")
        .withIndex("by_gameId", (q) => q.eq("gameId", update.gameId))
        .collect();
      for (const activity of activities) {
        if (activity.status !== "active") continue;
        await ctx.db.patch(activity._id, {
          lastSnapshotHash: args.snapshotHash ?? update.snapshotHash,
          updatedAt: now,
          ...(args.ended ? { status: "ended", endedAt: now } : {}),
        });
      }
    }
  },
});

export const drainDue = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const staleBefore = now - SENDING_STALE_MS;
    // Requeue stale sending jobs after a worker crash.
    const sending = await ctx.db
      .query("notificationJobs")
      .withIndex("by_status_and_nextAttemptAt", (q) =>
        q.eq("status", "sending").lte("nextAttemptAt", staleBefore),
      )
      .take(20);
    for (const job of sending) {
      await ctx.db.patch(job._id, { status: "pending", nextAttemptAt: now, updatedAt: now });
      await ctx.scheduler.runAfter(0, internal.pushNode.deliverNotification, { jobId: job._id });
    }
    const due = await ctx.db
      .query("notificationJobs")
      .withIndex("by_status_and_nextAttemptAt", (q) =>
        q.eq("status", "pending").lte("nextAttemptAt", now),
      )
      .take(40);
    for (const job of due) {
      await ctx.scheduler.runAfter(0, internal.pushNode.deliverNotification, { jobId: job._id });
    }
    // Live activity updates: requeue stale sending + push due.
    const staleLive = await ctx.db
      .query("liveActivityUpdates")
      .withIndex("by_status_and_nextAttemptAt", (q) =>
        q.eq("status", "sending").lte("nextAttemptAt", staleBefore),
      )
      .take(20);
    for (const row of staleLive) {
      await ctx.db.patch(row._id, { status: "pending", nextAttemptAt: now, updatedAt: now });
      await ctx.scheduler.runAfter(0, internal.pushNode.deliverLiveActivityUpdate, { updateId: row._id });
    }
    const dueLive = await ctx.db
      .query("liveActivityUpdates")
      .withIndex("by_status_and_nextAttemptAt", (q) =>
        q.eq("status", "pending").lte("nextAttemptAt", now),
      )
      .take(30);
    for (const row of dueLive) {
      await ctx.scheduler.runAfter(0, internal.pushNode.deliverLiveActivityUpdate, { updateId: row._id });
    }
    // Expire abandoned live activities.
    const staleActivities = await ctx.db
      .query("liveActivities")
      .withIndex("by_status_and_updatedAt", (q) =>
        q.eq("status", "active").lte("updatedAt", now - LIVE_ACTIVITY_STALE_MS),
      )
      .take(40);
    for (const activity of staleActivities) {
      await ctx.db.patch(activity._id, { status: "ended", endedAt: now, updatedAt: now });
    }
    return { due: due.length, live: dueLive.length };
  },
});
