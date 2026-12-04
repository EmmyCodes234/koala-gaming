/**
 * Server-to-server authorization for Convex functions.
 *
 * The Next.js server is the only trusted writer. It proves itself with a
 * 32+ byte shared secret (`KOALA_SERVER_KEY`) that is set both in the Next
 * environment and in the Convex deployment environment. Public browser
 * clients can only call the explicitly public, sanitized queries.
 *
 * This is intentionally not `ctx.auth`: the app keeps its own HMAC session
 * cookies and scrypt password hashing in the Node runtime, so Convex never
 * needs to accept a raw user id as proof of identity from a browser.
 */

function safeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function assertServerKey(serverKey: string | undefined): void {
  const expected = process.env.KOALA_SERVER_KEY;
  if (!expected || expected.length < 24) {
    throw new Error("CONVEX_SERVER_KEY_NOT_CONFIGURED");
  }
  if (!serverKey || !safeEqual(serverKey, expected)) {
    throw new Error("UNAUTHORIZED");
  }
}

export function isServerKey(serverKey: string | undefined): boolean {
  const expected = process.env.KOALA_SERVER_KEY;
  if (!expected || expected.length < 24) return false;
  if (!serverKey) return false;
  return safeEqual(serverKey, expected);
}

/** Remove `undefined` recursively; Convex values cannot contain undefined. */
export function clean<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => (v === undefined ? null : clean(v))) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = clean(v);
    }
    return out as T;
  }
  return value;
}

export function nowMs(): number {
  return Date.now();
}
