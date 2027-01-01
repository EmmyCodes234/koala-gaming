"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import http2 from "node:http2";
import crypto from "node:crypto";

type AnyRecord = Record<string, any>;

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function parseJsonEnv(name: string): AnyRecord | null {
  const raw = process.env[name];
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    if (trimmed.startsWith("{")) return JSON.parse(trimmed);
    const decoded = Buffer.from(trimmed, "base64").toString("utf8");
    if (decoded.trim().startsWith("{")) return JSON.parse(decoded);
  } catch {
    // fall through
  }
  return null;
}

// ---------- APNs ----------

type ApnsConfig = { key: string; keyId: string; teamId: string; bundleId: string };

function apnsConfig(): ApnsConfig | null {
  const keyRaw = process.env.APNS_KEY_P8 || process.env.APNS_KEY || "";
  const keyId = process.env.APNS_KEY_ID || "";
  const teamId = process.env.APNS_TEAM_ID || "";
  const bundleId = process.env.APNS_BUNDLE_ID || "lol.koalas.app";
  if (!keyRaw || !keyId || !teamId) return null;
  let key = keyRaw.trim();
  if (!key.includes("BEGIN PRIVATE KEY")) {
    try {
      const decoded = Buffer.from(key, "base64").toString("utf8");
      if (decoded.includes("BEGIN PRIVATE KEY")) key = decoded.trim();
    } catch {
      // keep raw
    }
  }
  key = key.replace(/\\n/g, "\n");
  return { key, keyId, teamId, bundleId };
}

let apnsJwtCache: { token: string; issuedAt: number; keyId: string } | null = null;

function apnsJwt(config: ApnsConfig): string {
  const now = Math.floor(Date.now() / 1000);
  if (apnsJwtCache && apnsJwtCache.keyId === config.keyId && now - apnsJwtCache.issuedAt < 50 * 60) {
    return apnsJwtCache.token;
  }
  const header = b64url(JSON.stringify({ alg: "ES256", kid: config.keyId }));
  const claims = b64url(JSON.stringify({ iss: config.teamId, iat: now }));
  const signingInput = `${header}.${claims}`;
  const signature = crypto.sign("sha256", Buffer.from(signingInput), {
    key: config.key,
    dsaEncoding: "ieee-p1363",
  });
  const token = `${signingInput}.${b64url(signature)}`;
  apnsJwtCache = { token, issuedAt: now, keyId: config.keyId };
  return token;
}

const apnsSessions = new Map<string, http2.ClientHttp2Session>();

function apnsSession(host: string): http2.ClientHttp2Session {
  let session = apnsSessions.get(host);
  if (session && !session.closed && !session.destroyed) return session;
  session = http2.connect(`https://${host}`);
  session.on("error", () => {
    if (apnsSessions.get(host) === session) apnsSessions.delete(host);
  });
  session.on("goaway", () => {
    if (apnsSessions.get(host) === session) apnsSessions.delete(host);
  });
  session.on("close", () => {
    if (apnsSessions.get(host) === session) apnsSessions.delete(host);
  });
  session.setTimeout(60_000, () => {
    try { session?.close(); } catch { /* noop */ }
  });
  apnsSessions.set(host, session);
  return session;
}

type SendResult = { ok: boolean; status: number; reason?: string; retryable: boolean; invalidToken: boolean };

async function sendApns(
  sandbox: boolean,
  deviceToken: string,
  headers: Record<string, string>,
  payload: AnyRecord,
): Promise<SendResult> {
  const config = apnsConfig();
  if (!config) return { ok: false, status: 0, reason: "APNS_NOT_CONFIGURED", retryable: false, invalidToken: false };
  const host = sandbox ? "api.sandbox.push.apple.com" : "api.push.apple.com";
  const body = Buffer.from(JSON.stringify(payload));
  return await new Promise<SendResult>((resolve) => {
    let settled = false;
    const done = (result: SendResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      const session = apnsSession(host);
      const req = session.request({
        ":method": "POST",
        ":path": `/3/device/${deviceToken}`,
        ...headers,
        authorization: `bearer ${apnsJwt(config)}`,
        "content-type": "application/json",
        "content-length": String(body.length),
      });
      let status = 0;
      const chunks: Buffer[] = [];
      req.setTimeout(10_000, () => {
        req.close();
        done({ ok: false, status: 0, reason: "APNS_TIMEOUT", retryable: true, invalidToken: false });
      });
      req.on("response", (responseHeaders) => {
        status = Number(responseHeaders[":status"] || 0);
      });
      req.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      req.on("end", () => {
        let reason: string | undefined;
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
          reason = typeof parsed.reason === "string" ? parsed.reason : undefined;
        } catch {
          reason = undefined;
        }
        if (status === 200) {
          done({ ok: true, status, retryable: false, invalidToken: false });
          return;
        }
        const invalid = status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic";
        const retryable = status === 429 || status >= 500 || status === 0;
        done({ ok: false, status, reason: reason || `APNS_${status}`, retryable, invalidToken: invalid });
      });
      req.on("error", (error) => {
        done({ ok: false, status: 0, reason: error.message || "APNS_ERROR", retryable: true, invalidToken: false });
      });
      req.end(body);
    } catch (error: any) {
      done({ ok: false, status: 0, reason: error?.message || "APNS_CONNECT_ERROR", retryable: true, invalidToken: false });
    }
  });
}

// ---------- FCM HTTP v1 ----------

type FcmConfig = { projectId: string; clientEmail: string; privateKey: string; tokenUri: string };

function fcmConfig(): FcmConfig | null {
  const json = parseJsonEnv("FCM_SERVICE_ACCOUNT_JSON") || parseJsonEnv("FCM_SERVICE_ACCOUNT");
  if (!json || typeof json.project_id !== "string" || typeof json.client_email !== "string" || typeof json.private_key !== "string") {
    return null;
  }
  return {
    projectId: json.project_id,
    clientEmail: json.client_email,
    privateKey: json.private_key.replace(/\\n/g, "\n"),
    tokenUri: typeof json.token_uri === "string" ? json.token_uri : "https://oauth2.googleapis.com/token",
  };
}

let fcmAuthCache: { token: string; expiresAt: number; clientEmail: string } | null = null;

async function fcmAccessToken(config: FcmConfig): Promise<string> {
  const now = Date.now();
  if (fcmAuthCache && fcmAuthCache.clientEmail === config.clientEmail && fcmAuthCache.expiresAt > now + 60_000) {
    return fcmAuthCache.token;
  }
  const iat = Math.floor(now / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: config.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: config.tokenUri,
      iat,
      exp: iat + 3600,
    }),
  );
  const signingInput = `${header}.${claims}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(config.privateKey);
  const assertion = `${signingInput}.${b64url(signature)}`;
  const res = await fetch(config.tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${encodeURIComponent(assertion)}`,
  });
  if (!res.ok) throw new Error(`FCM_AUTH_${res.status}`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("FCM_AUTH_NO_TOKEN");
  const expiresAt = now + (data.expires_in ?? 3600) * 1000;
  fcmAuthCache = { token: data.access_token, expiresAt, clientEmail: config.clientEmail };
  return data.access_token;
}

async function sendFcm(token: string, message: AnyRecord): Promise<SendResult> {
  const config = fcmConfig();
  if (!config) return { ok: false, status: 0, reason: "FCM_NOT_CONFIGURED", retryable: false, invalidToken: false };
  try {
    const accessToken = await fcmAccessToken(config);
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ message: { ...message, token } }),
    });
    if (res.ok) return { ok: true, status: res.status, retryable: false, invalidToken: false };
    let status = res.status;
    let reason = `FCM_${res.status}`;
    let errorCode = "";
    try {
      const parsed: any = await res.json();
      reason = parsed?.error?.message || reason;
      status = parsed?.error?.code ?? status;
      const details = Array.isArray(parsed?.error?.details) ? parsed.error.details : [];
      errorCode = String(details.find((d: any) => d?.errorCode)?.errorCode ?? "");
    } catch {
      // ignore parse
    }
    const invalid =
      errorCode === "UNREGISTERED" ||
      errorCode === "SENDER_ID_MISMATCH" ||
      errorCode === "INVALID_ARGUMENT" && /token/i.test(reason);
    const retryable = res.status === 429 || res.status >= 500 || errorCode === "UNAVAILABLE" || errorCode === "INTERNAL";
    return { ok: false, status: res.status, reason: errorCode ? `${errorCode}: ${reason}` : reason, retryable, invalidToken: invalid };
  } catch (error: any) {
    return { ok: false, status: 0, reason: error?.message || "FCM_ERROR", retryable: true, invalidToken: false };
  }
}

// ---------- Preference/quiet helpers ----------

function prefKeyFor(category: string, kind: string): string | null {
  if (category === "account" || category === "security") return null;
  if (category === "your_turn") return "pushYourTurn";
  if (category === "matches") return "pushMatches";
  if (category === "results") return "pushResults";
  if (category === "tournaments") return "pushTournaments";
  if (category === "mentions") return "pushMentions";
  if (category === "vegas") return "pushVegas";
  if (category === "digest") return "pushDigest";
  if (category === "clubs") {
    return kind === "club_announcement" ? "pushClubAnnouncements" : "pushClubs";
  }
  return null;
}

function channelFor(category: string, kind: string): string {
  if (category === "your_turn") return "your_turn";
  if (category === "tournaments") return "tournaments";
  if (category === "clubs" || category === "mentions") return "clubs";
  if (category === "matches" || category === "results" || category === "vegas") return "games";
  return "default";
}

function parseHHMM(value: string): number {
  const [h, m] = value.split(":").map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 22) * 60 + (Number.isFinite(m) ? m : 0);
}

function localMinutes(now: number, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || "UTC",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(now));
    const hour = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
    const minute = parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
    return (hour % 24) * 60 + minute;
  } catch {
    return new Date(now).getUTCHours() * 60 + new Date(now).getUTCMinutes();
  }
}

function quietState(prefs: AnyRecord, timeZone: string, now: number): { quiet: boolean; endAt: number } {
  if (!prefs.quietHoursEnabled) return { quiet: false, endAt: now };
  const start = parseHHMM(String(prefs.quietHoursStart ?? "22:00"));
  const end = parseHHMM(String(prefs.quietHoursEnd ?? "07:00"));
  const local = localMinutes(now, timeZone);
  const quiet = start === end
    ? false
    : start < end
      ? local >= start && local < end
      : local >= start || local < end;
  if (!quiet) return { quiet: false, endAt: now };
  let delta = (end - local + 1440) % 1440;
  if (delta === 0) delta = 1440;
  return { quiet: true, endAt: now + delta * 60_000 };
}

function uuid(): string {
  return crypto.randomUUID();
}

// ---------- Delivery actions ----------

export const deliverNotification = internalAction({
  args: { jobId: v.id("notificationJobs") },
  handler: async (ctx, args): Promise<void> => {
    const claimed = await ctx.runMutation(internal.push.claimJob, { jobId: args.jobId });
    if (!claimed) return;
    const context: any = await ctx.runQuery(internal.push.getJobContext, { jobId: args.jobId });
    if (!context) return;
    const job = context.job as AnyRecord;
    const prefs = context.prefs as AnyRecord;
    const devices = (context.devices ?? []) as AnyRecord[];
    const now = Date.now();

    const finalize = async (status: string, error?: string, invalidTokens?: string[]) => {
      await ctx.runMutation(internal.push.finalizeJob, {
        jobId: args.jobId,
        status,
        ...(error ? { error } : {}),
        ...(invalidTokens && invalidTokens.length ? { invalidTokens } : {}),
      });
    };

    if (!prefs.pushEnabled && job.category !== "account") {
      await finalize("skipped", "push_disabled");
      return;
    }
    const prefKey = prefKeyFor(String(job.category), String(job.kind));
    if (prefKey && prefs[prefKey] === false) {
      await finalize("skipped", "category_disabled");
      return;
    }
    if (Number(prefs.notificationsPausedUntil ?? 0) > now && job.category !== "account") {
      await finalize("skipped", "paused");
      return;
    }

    const eligible = devices.filter((d) => d.pushToken && d.notificationsEnabled);
    if (eligible.length === 0) {
      await finalize("skipped", "no_devices");
      return;
    }

    const data = (job.data ?? {}) as AnyRecord;
    const gameId = typeof data.gameId === "string" ? data.gameId : "";
    const body = String(job.body ?? "");
    const invalidTokens: string[] = [];
    const errors: string[] = [];
    let sentCount = 0;
    let suppressed = 0;
    let deferred = false;
    let deferAt = Number.MAX_SAFE_INTEGER;
    let transient = false;

    for (const device of eligible) {
      if (
        gameId &&
        device.activeGameId === gameId &&
        now - Number(device.lastSeenAt ?? 0) < 30_000 &&
        ["your_turn", "results", "matches"].includes(String(job.category))
      ) {
        suppressed++;
        continue;
      }
      const quiet = quietState(prefs, String(device.timezone || "UTC"), now);
      if (quiet.quiet && job.category !== "account" && job.category !== "your_turn") {
        deferred = true;
        deferAt = Math.min(deferAt, quiet.endAt);
        continue;
      }
      const silent = quiet.quiet || data.silent === true;
      if (device.platform === "ios") {
        const payload: AnyRecord = {
          aps: {
            alert: { title: job.title, body },
            ...(job.threadId ? { "thread-id": job.threadId } : {}),
            "interruption-level": silent ? "passive" : job.priority === "high" ? "time-sensitive" : "active",
            ...(silent ? {} : { sound: job.sound || "default" }),
          },
          url: job.url || "",
          kind: job.kind,
          category: job.category,
          ...data,
        };
        const headers: Record<string, string> = {
          "apns-topic": apnsConfig()?.bundleId ?? "lol.koalas.app",
          "apns-push-type": "alert",
          "apns-priority": !silent && job.priority === "high" ? "10" : "5",
          "apns-id": uuid(),
        };
        if (job.collapseKey) headers["apns-collapse-id"] = String(job.collapseKey).slice(0, 64);
        const result = await sendApns(device.pushEnvironment === "sandbox", String(device.pushToken), headers, payload);
        if (result.ok) sentCount++;
        else if (result.invalidToken) invalidTokens.push(String(device.pushToken));
        else {
          errors.push(result.reason || "apns_error");
          if (result.retryable) transient = true;
        }
      } else if (device.platform === "android") {
        const channelId = silent ? "quiet" : String(job.channelId || channelFor(String(job.category), String(job.kind)));
        const message: AnyRecord = {
          notification: {
            title: job.title,
            body,
            ...(silent ? {} : { sound: job.sound || "default" }),
          },
          data: {
            url: String(job.url || ""),
            kind: String(job.kind || ""),
            category: String(job.category || ""),
            gameId,
            payload: JSON.stringify(data),
            ...(job.threadId ? { threadId: String(job.threadId) } : {}),
          },
          android: {
            priority: !silent && job.priority === "high" ? "HIGH" : "NORMAL",
            ttl: "86400s",
            notification: {
              channel_id: channelId,
              ...(job.collapseKey ? { tag: String(job.collapseKey) } : {}),
              ...(silent ? { default_sound: false } : { default_sound: true }),
              notification_priority: !silent && job.priority === "high" ? "PRIORITY_HIGH" : "PRIORITY_DEFAULT",
              visibility: "PUBLIC",
            },
          },
        };
        const result = await sendFcm(String(device.pushToken), message);
        if (result.ok) sentCount++;
        else if (result.invalidToken) invalidTokens.push(String(device.pushToken));
        else {
          errors.push(result.reason || "fcm_error");
          if (result.retryable) transient = true;
        }
      }
    }

    if (sentCount > 0) {
      await finalize("sent");
      return;
    }
    if (deferred && deferAt < Number.MAX_SAFE_INTEGER) {
      await ctx.runMutation(internal.push.rescheduleJob, {
        jobId: args.jobId,
        nextAttemptAt: deferAt + 60_000,
        note: "quiet_hours",
      });
      return;
    }
    if (invalidTokens.length) {
      const onlyInvalid = !transient && errors.length === 0;
      await finalize(onlyInvalid ? "failed" : transient ? "pending" : "failed", errors.join("; ") || "invalid_tokens", invalidTokens);
      return;
    }
    if (transient) {
      await finalize("pending", errors.join("; ") || "transient");
      return;
    }
    await finalize("skipped", suppressed > 0 ? "active_in_app" : errors.join("; ") || "no_eligible_devices");
  },
});

export const deliverLiveActivityUpdate = internalAction({
  args: { updateId: v.id("liveActivityUpdates") },
  handler: async (ctx, args): Promise<void> => {
    const claimed = await ctx.runMutation(internal.push.claimLiveActivityUpdate, { updateId: args.updateId });
    if (!claimed) return;
    const context: any = await ctx.runQuery(internal.push.getLiveUpdateContext, { updateId: args.updateId });
    if (!context) return;
    const update = context.update as AnyRecord;
    const snapshot = update.snapshot as AnyRecord;
    const isEnd = snapshot?.status === "done";
    const prefsByUser = new Map<string, AnyRecord>();
    for (const entry of context.users ?? []) prefsByUser.set(entry.userId, entry.prefs);
    const now = Date.now();
    const invalidTokens: string[] = [];
    const errors: string[] = [];
    let sentCount = 0;
    let skipped = 0;
    let transient = false;

    for (const act of context.activities ?? []) {
      const prefs = prefsByUser.get(act.userId) ?? {};
      if (!prefs.liveActivitiesEnabled) {
        skipped++;
        continue;
      }
      if (act.platform === "ios") {
        if (!act.pushToken) {
          skipped++;
          continue;
        }
        const config = apnsConfig();
        if (!config) {
          skipped++;
          continue;
        }
        const payload = isEnd
          ? {
              aps: {
                timestamp: Math.floor(now / 1000),
                event: "end",
                "content-state": snapshot,
                "dismissal-date": Math.floor((now + 60_000) / 1000),
              },
            }
          : {
              aps: {
                timestamp: Math.floor(now / 1000),
                event: "update",
                "content-state": snapshot,
                "stale-date": Math.floor((now + 90_000) / 1000),
              },
            };
        const result = await sendApns(
          act.pushEnvironment === "sandbox",
          String(act.pushToken),
          {
            "apns-topic": `${config.bundleId}.push-type.liveactivity`,
            "apns-push-type": "liveactivity",
            "apns-priority": "10",
            "apns-id": uuid(),
          },
          payload,
        );
        if (result.ok) sentCount++;
        else if (result.invalidToken) invalidTokens.push(String(act.pushToken));
        else {
          errors.push(result.reason || "apns_live_error");
          if (result.retryable) transient = true;
        }
      } else if (act.platform === "android") {
        const token = act.devicePushToken;
        if (!token || act.deviceInvalidated) {
          skipped++;
          continue;
        }
        const message: AnyRecord = {
          data: {
            type: "koala_live_game",
            action: isEnd ? "end" : "update",
            gameId: String(update.gameId),
            snapshot: JSON.stringify(snapshot),
          },
          android: {
            priority: "HIGH",
            ttl: isEnd ? "60s" : "600s",
          },
        };
        const result = await sendFcm(String(token), message);
        if (result.ok) sentCount++;
        else if (result.invalidToken) invalidTokens.push(String(token));
        else {
          errors.push(result.reason || "fcm_live_error");
          if (result.retryable) transient = true;
        }
      } else {
        skipped++;
      }
    }

    const finalize = async (status: string) => {
      await ctx.runMutation(internal.push.finalizeLiveActivityUpdate, {
        updateId: args.updateId,
        status,
        ...(errors.length ? { error: errors.join("; ") } : {}),
        ...(invalidTokens.length ? { invalidTokens } : {}),
        ...(status === "sent"
          ? { snapshotHash: String(update.snapshotHash || ""), ended: isEnd }
          : {}),
      });
    };

    if (sentCount > 0) {
      await finalize("sent");
    } else if (transient) {
      await finalize("pending");
    } else if (invalidTokens.length) {
      await finalize("failed");
    } else {
      await finalize(skipped > 0 ? "skipped" : errors.length ? "failed" : "skipped");
    }
  },
});
