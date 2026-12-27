import crypto from "crypto";
import { api } from "../../convex/_generated/api";
import { COUNTRIES, getDefaultAvatarUrl } from "@/lib/countries";
import { advanceDailyStreak, getPrevUtcDateKey } from "@/lib/dailyUtils";
import {
  highestBadgeId,
  sanitizeAchievements,
  type UserAchievement,
} from "@/lib/achievements";
import { DEFAULT_FORGE_RATING, DEFAULT_RATING, forgeRatingAfter } from "@/lib/elo";
import type { PersonalLeak } from "@/lib/koach";
import { KoalaPreferences, mergePreferences, sanitizePreferences } from "@/lib/preferences";
import { convexMutation, convexPublicQuery, convexQuery } from "./convex";

export const SESSION_COOKIE_NAME = "koala_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const LAST_SEEN_THROTTLE_MS = 120 * 1000;

// Sliding-window brute-force login throttle (per process; Convex is the data store).
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const MAX_FAILED_LOG_KEYS = 50_000;
const failedLoginLog = new Map<string, number[]>();
const VALID_COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

export interface StoredUser {
  id: string;
  handle: string;
  handleLower: string;
  fullName: string;
  email: string;
  countryCode: string;
  avatarUrl: string;
  bio: string;
  passwordSalt: string;
  passwordHash: string;
  ratings: {
    cswRapid: number;
    cswRegular: number;
    cswBlitz: number;
    nwlRapid: number;
  };
  isGuest?: boolean;
  dailyStreak?: number;
  dailyBestStreak?: number;
  dailyLastSolvedDate?: string;
  dailySolvedDates?: string[];
  forgeRating?: number;
  forgeSolved?: number;
  forgeAttempted?: number;
  forgeStreak?: number;
  forgeBestStreak?: number;
  forgeLastDailySolved?: string;
  forgeLastDailyDate?: string;
  forgeLastDailyWon?: boolean;
  createdAt: number;
  lastSeenAt: number;
  preferences?: Partial<KoalaPreferences>;
  achievements?: UserAchievement[];
  personalLeaks?: PersonalLeak[];
}

export interface PublicUser {
  id: string;
  handle: string;
  fullName: string;
  countryCode: string;
  avatarUrl: string;
  bio: string;
  ratings: StoredUser["ratings"];
  online: boolean;
  isGuest?: boolean;
  dailyStreak?: number;
  dailyBestStreak?: number;
  dailyLastSolvedDate?: string;
  forgeRating?: number;
  forgeSolved?: number;
  forgeAttempted?: number;
  forgeStreak?: number;
  forgeBestStreak?: number;
  achievements?: UserAchievement[];
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
}

/** The currently authenticated user, who may see their own private fields. */
export type PrivateUser = PublicUser & {
  email: string;
  preferences?: Partial<KoalaPreferences>;
  personalLeakCount?: number;
};

interface SessionRecord {
  jti: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

const RESERVED_HANDLES = new Set([
  "admin",
  "koala",
  "system",
  "support",
  "moderator",
  "guest",
  "pebble",
  "baloney",
  "dozey",
  "bramble",
  "gumleaf",
  "dropbear",
]);

function isValidSecret(s: unknown): s is string {
  return typeof s === "string" && s.length >= 32;
}

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET || process.env.KOALA_SESSION_SECRET;
  if (!isValidSecret(envSecret)) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  }
  return envSecret;
}

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;

function hashPassword(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey.toString("hex"));
    });
  });
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "hex");
  const bBuf = Buffer.from(b, "hex");
  if (aBuf.length !== bBuf.length || aBuf.length === 0) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function signPayload(payload: string): string {
  return crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("hex");
}

function defaultRatings() {
  return {
    cswRapid: DEFAULT_RATING,
    cswRegular: DEFAULT_RATING,
    cswBlitz: DEFAULT_RATING,
    nwlRapid: DEFAULT_RATING,
  };
}

export function isSafeAvatarUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;

  // Same-origin: only static avatar assets under /avatars/. Never API paths, never protocol-relative.
  if (trimmed.startsWith("/")) {
    return trimmed.startsWith("/avatars/") && !trimmed.includes("..") && !trimmed.includes("//");
  }

  // Only trusted DiceBear avatar SVG host (prevents arbitrary external IP/Referer tracking).
  if (trimmed.startsWith("https://")) {
    if (trimmed.length > 512) return false;
    try {
      const u = new URL(trimmed);
      if (u.username || u.password) return false;
      return u.hostname === "api.dicebear.com";
    } catch {
      return false;
    }
  }

  // Inline images: raster only (no SVG, which can carry script), base64, bounded to fit PATCH limit.
  if (trimmed.startsWith("data:image/")) {
    if (trimmed.length > 65_000) return false;
    const head = trimmed.slice(0, 32).toLowerCase();
    const allowed = [
      "data:image/png;base64,",
      "data:image/jpeg;base64,",
      "data:image/webp;base64,",
      "data:image/gif;base64,",
    ];
    return allowed.some((p) => head.startsWith(p));
  }

  return false;
}

export function toPublicUser(u: StoredUser): PublicUser {
  const achievements = sanitizeAchievements(u.achievements);
  const highest = highestBadgeId(achievements);
  return {
    id: u.id,
    handle: u.handle,
    fullName: u.fullName,
    countryCode: u.countryCode,
    avatarUrl: u.avatarUrl,
    bio: u.bio,
    ratings: u.ratings,
    online: Date.now() - u.lastSeenAt < 1000 * 60 * 5,
    ...(u.isGuest ? { isGuest: true } : {}),
    ...(typeof u.dailyStreak === "number" ? { dailyStreak: u.dailyStreak } : {}),
    ...(typeof u.dailyBestStreak === "number" ? { dailyBestStreak: u.dailyBestStreak } : {}),
    ...(u.dailyLastSolvedDate ? { dailyLastSolvedDate: u.dailyLastSolvedDate } : {}),
    ...(typeof u.forgeRating === "number" ? { forgeRating: u.forgeRating } : {}),
    ...(typeof u.forgeSolved === "number" ? { forgeSolved: u.forgeSolved } : {}),
    ...(typeof u.forgeAttempted === "number" ? { forgeAttempted: u.forgeAttempted } : {}),
    ...(typeof u.forgeStreak === "number" ? { forgeStreak: u.forgeStreak } : {}),
    ...(typeof u.forgeBestStreak === "number" ? { forgeBestStreak: u.forgeBestStreak } : {}),
    ...(highest ? { highestBadgeId: highest } : {}),
    ...(achievements.some((entry) => entry.badgeId === "founding_player")
      ? { isFoundingPlayer: true }
      : {}),
    ...(achievements.length ? { achievements } : {}),
  };
}

/** Include private fields for the user viewing their own account only. */
export function toPrivateUser(u: StoredUser): PrivateUser {
  const activeLeaks = (u.personalLeaks ?? []).filter((l) => (l.masteredCount ?? 0) < 2);
  return {
    ...toPublicUser(u),
    email: u.email,
    ...(u.preferences ? { preferences: sanitizePreferences(u.preferences) } : {}),
    personalLeakCount: activeLeaks.length,
  };
}

export function validateHandleFormat(handle: string): { ok: true; clean: string } | { ok: false; reason: string } {
  const clean = handle.trim().replace(/^@/, "");
  if (clean.length < 3) return { ok: false, reason: "Handle must be at least 3 characters." };
  if (clean.length > 20) return { ok: false, reason: "Handle must be 20 characters or fewer." };
  if (!/^[a-zA-Z0-9_]+$/.test(clean)) {
    return { ok: false, reason: "Only letters, numbers, and underscores allowed." };
  }
  if (RESERVED_HANDLES.has(clean.toLowerCase()) || clean.toLowerCase().startsWith("guest_")) {
    return { ok: false, reason: "This handle is reserved." };
  }
  return { ok: true, clean };
}

export function validatePasswordStrength(password: string): { ok: true } | { ok: false; reason: string } {
  if (password.length < 8) {
    return { ok: false, reason: "Password must be at least 8 characters." };
  }
  if (password.length > 128) {
    return { ok: false, reason: "Password must be 128 characters or fewer." };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { ok: false, reason: "Password must include at least one letter and one number." };
  }
  if (/^(.)\1+$/.test(password)) {
    return { ok: false, reason: "Choose a less predictable password." };
  }
  return { ok: true };
}

export async function checkHandleAvailability(handle: string): Promise<{
  available: boolean;
  reason?: string;
}> {
  const check = validateHandleFormat(handle);
  if (!check.ok) return { available: false, reason: check.reason };
  const taken = await convexQuery<StoredUser | null>(api.users.getByHandle, {
    handleLower: check.clean.toLowerCase(),
  });
  return taken ? { available: false, reason: "Handle is already taken." } : { available: true };
}

export async function createUserAccount(input: {
  handle: string;
  fullName: string;
  email: string;
  countryCode: string;
  password: string;
}): Promise<{ ok: true; user: PublicUser; token: string } | { ok: false; error: string }> {
  const hCheck = await checkHandleAvailability(input.handle);
  if (!hCheck.available) {
    return { ok: false, error: hCheck.reason ?? "Invalid handle." };
  }

  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 60) {
    return { ok: false, error: "Full name must be between 2 and 60 characters." };
  }

  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const pwCheck = validatePasswordStrength(input.password);
  if (!pwCheck.ok) {
    return { ok: false, error: pwCheck.reason };
  }

  const emailTaken = await convexQuery<boolean>(api.users.emailExists, { email });
  if (emailTaken) {
    return { ok: false, error: "An account with this email already exists." };
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const now = Date.now();
  const cleanHandle = input.handle.trim().replace(/^@/, "");
  const rawCountry = (input.countryCode || "NG").trim().toUpperCase().slice(0, 2);
  const cleanCountry = VALID_COUNTRY_CODES.has(rawCountry) ? rawCountry : "NG";

  const user: StoredUser = {
    id: `usr_${now}_${crypto.randomBytes(4).toString("hex")}`,
    handle: cleanHandle,
    handleLower: cleanHandle.toLowerCase(),
    fullName,
    email,
    countryCode: cleanCountry,
    avatarUrl: getDefaultAvatarUrl(cleanHandle),
    bio: "New Koala club member.",
    passwordSalt: salt,
    passwordHash: await hashPassword(input.password, salt),
    ratings: defaultRatings(),
    createdAt: now,
    lastSeenAt: now,
  };

  try {
    await convexMutation(api.users.create, { user });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes("HANDLE_TAKEN")) return { ok: false, error: "Handle is already taken." };
    if (msg.includes("EMAIL_TAKEN")) return { ok: false, error: "An account with this email already exists." };
    throw e;
  }

  return {
    ok: true,
    user: toPublicUser(user),
    token: await signSessionToken(user.id),
  };
}

/** Issue an ephemeral guest player record so visitors can enter bot or friend boards in 1 tap. */
export async function createGuestAccount(): Promise<{ user: PublicUser; token: string }> {
  const now = Date.now();
  const short = crypto.randomBytes(3).toString("hex");
  const handle = `guest_${short}`;
  const id = `usr_guest_${now}_${short}`;
  const salt = crypto.randomBytes(16).toString("hex");
  const randomPw = crypto.randomBytes(24).toString("hex");

  const guest: StoredUser = {
    id,
    handle,
    handleLower: handle,
    fullName: `Guest #${short.toUpperCase().slice(0, 4)}`,
    email: `${id}@guest.koalas.lol`,
    countryCode: "UN",
    avatarUrl: getDefaultAvatarUrl(handle),
    bio: "Playing as a guest on Koala.",
    passwordSalt: salt,
    passwordHash: await hashPassword(randomPw, salt),
    ratings: defaultRatings(),
    isGuest: true,
    createdAt: now,
    lastSeenAt: now,
  };

  await convexMutation(api.users.create, { user: guest });
  return {
    user: toPublicUser(guest),
    token: await signSessionToken(guest.id),
  };
}

function recordFailedLoginAttempt(key: string): { limited: boolean } {
  const now = Date.now();
  const recent = (failedLoginLog.get(key) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  failedLoginLog.set(key, recent);
  if (failedLoginLog.size > MAX_FAILED_LOG_KEYS) {
    const oldest = failedLoginLog.keys().next().value;
    if (oldest !== undefined) failedLoginLog.delete(oldest);
  }
  return { limited: recent.length >= LOGIN_MAX_FAILURES };
}

function isLoginRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (failedLoginLog.get(key) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length === 0) {
    failedLoginLog.delete(key);
    return false;
  }
  failedLoginLog.set(key, recent);
  return recent.length >= LOGIN_MAX_FAILURES;
}

export async function loginWithHandle(
  handle: string,
  password: string,
  clientKey = "local",
): Promise<{ ok: true; user: PublicUser; token: string } | { ok: false; error: string; rateLimited?: boolean }> {
  const clean = handle.trim().replace(/^@/, "").toLowerCase();
  const throttleKey = `${clean || "_empty"}::${clientKey}`;

  if (isLoginRateLimited(throttleKey) || isLoginRateLimited(`ip::${clientKey}`)) {
    return {
      ok: false,
      error: "Too many failed sign-in attempts. Wait a few minutes and try again.",
      rateLimited: true,
    };
  }

  const user = await convexQuery<StoredUser | null>(api.users.getByHandle, { handleLower: clean });
  if (!user) {
    const attempt = recordFailedLoginAttempt(throttleKey);
    recordFailedLoginAttempt(`ip::${clientKey}`);
    return {
      ok: false,
      error: attempt.limited
        ? "Too many failed sign-in attempts. Wait a few minutes and try again."
        : "Invalid handle or password.",
      rateLimited: attempt.limited,
    };
  }

  if (typeof user.passwordSalt !== "string" || typeof user.passwordHash !== "string") {
    return { ok: false, error: "Invalid handle or password." };
  }
  const candidateHex = await hashPassword(password, user.passwordSalt);
  if (!timingSafeHexEqual(candidateHex, user.passwordHash)) {
    const attempt = recordFailedLoginAttempt(throttleKey);
    recordFailedLoginAttempt(`ip::${clientKey}`);
    return {
      ok: false,
      error: attempt.limited
        ? "Too many failed sign-in attempts. Wait a few minutes and try again."
        : "Invalid handle or password.",
      rateLimited: attempt.limited,
    };
  }

  failedLoginLog.delete(throttleKey);
  failedLoginLog.delete(`ip::${clientKey}`);

  const now = Date.now();
  const updated: StoredUser = { ...user, lastSeenAt: now };
  await convexMutation(api.users.update, { id: user.id, patch: { lastSeenAt: now } });

  return {
    ok: true,
    user: toPublicUser(updated),
    token: await signSessionToken(user.id),
  };
}

export async function signSessionToken(userId: string): Promise<string> {
  const now = Date.now();
  const exp = now + SESSION_TTL_MS;
  const jti = crypto.randomBytes(16).toString("hex");
  const session: SessionRecord = { jti, userId, createdAt: now, expiresAt: exp };
  await convexMutation(api.sessions.create, { session });

  const payload = `${userId}.${jti}.${exp}`;
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token?: string | null): Promise<PrivateUser | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [userId, jti, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !jti || !Number.isFinite(exp) || exp < Date.now()) return null;

  const expectedSig = signPayload(`${userId}.${jti}.${expStr}`);
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  const user = await convexQuery<StoredUser | null>(api.sessions.verifyAndGetUser, {
    jti,
    userId,
    now: Date.now(),
  });
  if (!user) return null;

  const now = Date.now();
  if (typeof user.lastSeenAt !== "number" || now - user.lastSeenAt >= LAST_SEEN_THROTTLE_MS) {
    user.lastSeenAt = now;
    try {
      await convexMutation(api.users.update, { id: userId, patch: { lastSeenAt: now } });
    } catch {
      /* presence is best-effort */
    }
  }
  return toPrivateUser(user);
}

export async function revokeSessionToken(token?: string | null): Promise<void> {
  if (!token) return;
  const parts = token.split(".");
  if (parts.length !== 4) return;
  const [userId, jti] = parts;
  if (!userId || !jti) return;
  await convexMutation(api.sessions.revoke, { jti, userId });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await convexMutation(api.sessions.revokeAll, { userId });
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: true; token: string; user: PrivateUser } | { ok: false; error: string }> {
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user) return { ok: false, error: "Account not found." };

  const candidateHex = await hashPassword(currentPassword, user.passwordSalt);
  if (!timingSafeHexEqual(candidateHex, user.passwordHash)) {
    return { ok: false, error: "Current password is incorrect." };
  }

  const pwCheck = validatePasswordStrength(newPassword);
  if (!pwCheck.ok) return { ok: false, error: pwCheck.reason };

  const sameHex = await hashPassword(newPassword, user.passwordSalt);
  if (timingSafeHexEqual(sameHex, user.passwordHash)) {
    return { ok: false, error: "Choose a new password that is different from your current one." };
  }

  const nextSalt = crypto.randomBytes(16).toString("hex");
  const now = Date.now();
  await convexMutation(api.users.update, {
    id: userId,
    patch: {
      passwordSalt: nextSalt,
      passwordHash: await hashPassword(newPassword, nextSalt),
      lastSeenAt: now,
    },
  });

  await convexMutation(api.passwordResets.clearForUser, { userId });
  await revokeAllUserSessions(userId);
  return { ok: true, token: await signSessionToken(userId), user: toPrivateUser({ ...user, lastSeenAt: now }) };
}

const RESET_TOKEN_TTL_MS = 1000 * 60 * 30;

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

async function findStoredUserByIdentifier(identifier: string): Promise<StoredUser | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@") && !trimmed.startsWith("@")) {
    return await convexQuery<StoredUser | null>(api.users.getByEmail, {
      email: trimmed.toLowerCase(),
    });
  }
  const cleanHandle = trimmed.replace(/^@/, "").toLowerCase();
  if (!cleanHandle) return null;
  return await convexQuery<StoredUser | null>(api.users.getByHandle, {
    handleLower: cleanHandle,
  });
}

export async function requestPasswordReset(
  identifier: string,
): Promise<{ created: false } | { created: true; user: PrivateUser; rawToken: string }> {
  const user = await findStoredUserByIdentifier(identifier);
  if (!user) {
    return { created: false };
  }
  const rawToken = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  await convexMutation(api.passwordResets.create, {
    tokenHash: hashResetToken(rawToken),
    userId: user.id,
    createdAt: now,
    expiresAt: now + RESET_TOKEN_TTL_MS,
  });
  return { created: true, user: toPrivateUser(user), rawToken };
}

export async function validatePasswordResetToken(
  rawToken: string,
): Promise<{ valid: true; handle: string } | { valid: false; reason: string }> {
  const clean = rawToken.trim();
  if (!/^[a-f0-9]{48,128}$/i.test(clean)) {
    return { valid: false, reason: "This reset link has expired or has already been used." };
  }
  const row = await convexQuery<{
    userId: string;
    createdAt: number;
    expiresAt: number;
    usedAt: number | null;
  } | null>(api.passwordResets.getByTokenHash, { tokenHash: hashResetToken(clean) });

  if (!row || row.usedAt || row.expiresAt <= Date.now()) {
    return { valid: false, reason: "This reset link has expired or has already been used." };
  }

  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: row.userId });
  if (!user) {
    return { valid: false, reason: "This reset link is no longer valid." };
  }
  return { valid: true, handle: user.handle };
}

export async function completePasswordReset(
  rawToken: string,
  newPassword: string,
): Promise<{ ok: true; user: PrivateUser; token: string } | { ok: false; error: string }> {
  const clean = rawToken.trim();
  if (!/^[a-f0-9]{48,128}$/i.test(clean)) {
    return { ok: false, error: "This reset link has expired or has already been used." };
  }

  const pwCheck = validatePasswordStrength(newPassword);
  if (!pwCheck.ok) return { ok: false, error: pwCheck.reason };

  const tokenHash = hashResetToken(clean);
  const row = await convexQuery<{
    userId: string;
    createdAt: number;
    expiresAt: number;
    usedAt: number | null;
  } | null>(api.passwordResets.getByTokenHash, { tokenHash });

  if (!row || row.usedAt || row.expiresAt <= Date.now()) {
    return { ok: false, error: "This reset link has expired or has already been used." };
  }

  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: row.userId });
  if (!user) {
    return { ok: false, error: "Account not found." };
  }

  const sameHex = await hashPassword(newPassword, user.passwordSalt);
  if (timingSafeHexEqual(sameHex, user.passwordHash)) {
    return { ok: false, error: "Choose a new password that is different from your current one." };
  }

  const now = Date.now();
  const consumed = await convexMutation<{ ok: boolean }>(api.passwordResets.consumeByTokenHash, {
    tokenHash,
    now,
  });
  if (!consumed.ok) {
    return { ok: false, error: "This reset link has expired or has already been used." };
  }

  const nextSalt = crypto.randomBytes(16).toString("hex");
  await convexMutation(api.users.update, {
    id: user.id,
    patch: {
      passwordSalt: nextSalt,
      passwordHash: await hashPassword(newPassword, nextSalt),
      lastSeenAt: now,
    },
  });

  await revokeAllUserSessions(user.id);
  const token = await signSessionToken(user.id);
  return { ok: true, user: toPrivateUser({ ...user, lastSeenAt: now }), token };
}

export async function getPrivateUserByHandle(handle: string): Promise<PrivateUser | null> {
  const clean = handle.trim().replace(/^@/, "").toLowerCase();
  if (!clean) return null;
  const user = await convexQuery<StoredUser | null>(api.users.getByHandle, {
    handleLower: clean,
  });
  return user ? toPrivateUser(user) : null;
}

export async function getUserById(userId: string): Promise<PublicUser | null> {
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  return user ? toPublicUser(user) : null;
}

export async function getUserByHandle(handle: string): Promise<PublicUser | null> {
  const clean = handle.trim().replace(/^@/, "").toLowerCase();
  if (!clean) return null;
  const user = await convexQuery<StoredUser | null>(api.users.getByHandle, {
    handleLower: clean,
  });
  return user ? toPublicUser(user) : null;
}

export async function updateUserProfile(
  userId: string,
  patch: Partial<Pick<PublicUser, "fullName" | "countryCode" | "avatarUrl" | "bio">> & {
    preferences?: Partial<KoalaPreferences>;
  },
): Promise<PrivateUser | null> {
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user) return null;

  const next: Partial<StoredUser> = { lastSeenAt: Date.now() };
  if (patch.fullName !== undefined && patch.fullName.trim().length >= 2) {
    next.fullName = patch.fullName.trim().slice(0, 60);
  }
  if (patch.countryCode !== undefined) {
    const cc = patch.countryCode.trim().toUpperCase();
    if (VALID_COUNTRY_CODES.has(cc)) {
      next.countryCode = cc;
    }
  }
  if (patch.avatarUrl !== undefined && isSafeAvatarUrl(patch.avatarUrl)) {
    next.avatarUrl = patch.avatarUrl.trim();
  }
  if (patch.bio !== undefined) {
    next.bio = patch.bio.trim().slice(0, 180);
  }
  if (patch.preferences !== undefined) {
    next.preferences = mergePreferences(user.preferences, patch.preferences);
  }

  const updated = await convexMutation<StoredUser | null>(api.users.update, {
    id: userId,
    patch: next,
  });
  return updated ? toPrivateUser(updated) : null;
}


export async function adjustUserRating(
  userId: string,
  dictionary: "CSW24" | "NWL23",
  minutesPerSide: number,
  newRating: number,
): Promise<number> {
  const res = await convexMutation<{ rating: number } | null>(api.users.adjustRating, {
    id: userId,
    dictionary,
    minutesPerSide,
    newRating,
  });
  return res?.rating ?? newRating;
}

/**
 * Apply a rating change to the player's live rating instead of overwriting it
 * with a number computed from a possibly stale snapshot. Returns the rating
 * that was written, or null if the player no longer exists.
 */
export async function adjustUserRatingBy(
  userId: string,
  dictionary: "CSW24" | "NWL23",
  minutesPerSide: number,
  delta: number,
): Promise<number | null> {
  const res = await convexMutation<{ rating: number } | null>(api.users.adjustRating, {
    id: userId,
    dictionary,
    minutesPerSide,
    delta,
  });
  return res?.rating ?? null;
}

export async function recordUserForgeResult(
  userId: string,
  params: {
    won: boolean;
    stars: number;
    dateKey?: string;
    isDaily: boolean;
  },
): Promise<{
  rating: number;
  solved: number;
  attempted: number;
  streak: number;
  bestStreak: number;
} | null> {
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user) return null;

  if (params.isDaily && params.dateKey && user.forgeLastDailyDate === params.dateKey) {
    return {
      rating: user.forgeRating ?? DEFAULT_FORGE_RATING,
      solved: user.forgeSolved ?? 0,
      attempted: user.forgeAttempted ?? 0,
      streak: user.forgeStreak ?? 0,
      bestStreak: user.forgeBestStreak ?? 0,
    };
  }

  const rating = forgeRatingAfter(
    user.forgeRating ?? DEFAULT_FORGE_RATING,
    params.stars,
    params.won,
  );

  let streak = user.forgeStreak ?? 0;
  let bestStreak = user.forgeBestStreak ?? 0;
  let lastDailySolved = user.forgeLastDailySolved;

  if (params.isDaily && params.dateKey) {
    if (params.won && lastDailySolved !== params.dateKey) {
      const advanced = advanceDailyStreak({
        currentStreak: streak,
        bestStreak,
        lastSolvedDate: lastDailySolved,
        dateKey: params.dateKey,
      });
      streak = advanced.dailyStreak;
      bestStreak = advanced.dailyBestStreak;
      lastDailySolved = advanced.dailyLastSolvedDate;
    } else if (!params.won && lastDailySolved === getPrevUtcDateKey(params.dateKey)) {
      streak = 0;
    }
  }
  bestStreak = Math.max(bestStreak, streak);

  const solved = (user.forgeSolved ?? 0) + (params.won ? 1 : 0);
  const attempted = (user.forgeAttempted ?? 0) + 1;

  await convexMutation(api.users.update, {
    id: userId,
    patch: {
      forgeRating: rating,
      forgeSolved: solved,
      forgeAttempted: attempted,
      forgeStreak: streak,
      forgeBestStreak: bestStreak,
      ...(lastDailySolved ? { forgeLastDailySolved: lastDailySolved } : {}),
      ...(params.isDaily && params.dateKey
        ? {
            forgeLastDailyDate: params.dateKey,
            forgeLastDailyWon: params.won,
          }
        : {}),
      lastSeenAt: Date.now(),
    },
  });

  return { rating, solved, attempted, streak, bestStreak };
}

/** QA smoke-test accounts (handles starting qasmoke/qatest) must never surface in player lists. */
export const QA_TEST_HANDLE_RE = /^qa(smoke|test)/i;

export function isQaTestHandle(handle: string): boolean {
  return QA_TEST_HANDLE_RE.test(handle);
}

export async function listForgeRankedPlayers(limit = 50): Promise<PublicUser[]> {
  const take = Math.max(1, Math.min(50, Math.floor(limit)));
  const rows = await convexPublicQuery<PublicUser[]>(api.users.listRegistered, {
    limit: take,
    now: Date.now(),
  });
  return rows
    .filter(
      (u) =>
        !u.isGuest &&
        !isQaTestHandle(u.handle) &&
        !u.handle.toLowerCase().startsWith("guest_") &&
        typeof u.forgeRating === "number",
    )
    .sort((a, b) => (b.forgeRating ?? 0) - (a.forgeRating ?? 0))
    .slice(0, take);
}

export async function listRegisteredPlayers(excludeUserId?: string): Promise<PublicUser[]> {
  const rows = await convexPublicQuery<PublicUser[]>(api.users.listRegistered, {
    excludeId: excludeUserId,
    limit: 30,
    now: Date.now(),
  });
  return rows
    .filter(
      (u) => !u.isGuest && !isQaTestHandle(u.handle) && !u.handle.toLowerCase().startsWith("guest_"),
    )
    .slice(0, 20);
}

/**
 * Search across all registered players by handle or name (server-side, so
 * suggestions-as-you-type can find anyone, not just recent clubroom rows).
 */
export async function searchRegisteredPlayers(
  query: string,
  excludeUserId?: string,
  limit = 8,
): Promise<PublicUser[]> {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  if (q.length < 2) return [];
  const rows = await convexPublicQuery<PublicUser[]>(api.users.searchRegistered, {
    q,
    excludeId: excludeUserId,
    limit,
    now: Date.now(),
  });
  return rows.filter(
    (u) => !u.isGuest && !isQaTestHandle(u.handle) && !u.handle.toLowerCase().startsWith("guest_"),
  );
}

/**
 * A slightly wider clubroom list for the public rankings page. Convex keeps
 * this bounded; the page sorts the returned players by the chosen rating.
 */
export async function listRankedPlayers(limit = 50): Promise<PublicUser[]> {
  const take = Math.max(1, Math.min(50, Math.floor(limit)));
  const rows = await convexPublicQuery<PublicUser[]>(api.users.listRegistered, {
    limit: take,
    now: Date.now(),
  });
  return rows
    .filter(
      (u) => !u.isGuest && !isQaTestHandle(u.handle) && !u.handle.toLowerCase().startsWith("guest_"),
    )
    .slice(0, take);
}

const MAX_PERSONAL_LEAKS = 25;

export async function getUserPersonalLeaks(userId: string): Promise<PersonalLeak[]> {
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user || user.isGuest) return [];
  return (user.personalLeaks ?? []).filter((l) => (l.masteredCount ?? 0) < 2);
}

export async function mergeUserPersonalLeaks(
  userId: string,
  incoming: PersonalLeak[],
): Promise<PersonalLeak[]> {
  if (incoming.length === 0) return await getUserPersonalLeaks(userId);
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user || user.isGuest) return [];

  const existing = Array.isArray(user.personalLeaks) ? user.personalLeaks : [];
  const mergedMap = new Map<string, PersonalLeak>();
  // Incoming newest leaks take precedence by (gameId, ply) id.
  for (const item of [...incoming, ...existing]) {
    if (!item || !item.id || (item.masteredCount ?? 0) >= 2) continue;
    if (!mergedMap.has(item.id)) {
      mergedMap.set(item.id, item);
    }
  }
  const merged = [...mergedMap.values()]
    .sort((a, b) => b.createdAt - a.createdAt || b.equityLoss - a.equityLoss)
    .slice(0, MAX_PERSONAL_LEAKS);

  await convexMutation(api.users.update, {
    id: userId,
    patch: {
      personalLeaks: merged,
    },
  });
  return merged;
}

export async function recordUserLeakAttempt(
  userId: string,
  leakId: string,
  solved: boolean,
): Promise<PersonalLeak[]> {
  const user = await convexQuery<StoredUser | null>(api.users.getPrivate, { id: userId });
  if (!user || user.isGuest) return [];
  const existing = Array.isArray(user.personalLeaks) ? user.personalLeaks : [];
  const now = Date.now();
  const next = existing
    .map((item) => {
      if (item.id !== leakId) return item;
      const nextCount = solved ? (item.masteredCount ?? 0) + 1 : 0;
      return {
        ...item,
        masteredCount: nextCount,
        lastPracticedAt: now,
      };
    })
    .filter((item) => (item.masteredCount ?? 0) < 2);

  await convexMutation(api.users.update, {
    id: userId,
    patch: {
      personalLeaks: next,
    },
  });
  return next;
}
