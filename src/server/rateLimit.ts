/**
 * Lightweight in-memory sliding-window rate limiter.
 *
 * NOTE: per-process only. On multi-instance/serverless, back this with a shared
 * store (Redis / DB) to enforce global limits. Still blocks the common single
 * Node deployment and the obvious local floods.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const store = new Map<string, Bucket>();
const MAX_KEYS = 100_000;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  let bucket = store.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
  }
  bucket.count += 1;
  store.set(key, bucket);

  if (store.size > MAX_KEYS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }

  const allowed = bucket.count <= limit;
  return {
    allowed,
    retryAfterMs: allowed ? 0 : Math.max(0, bucket.resetAt - now),
    remaining: Math.max(0, limit - bucket.count),
  };
}

export function getClientIp(req: { headers: { get(name: string): string | null } }): string {
  // Prefer headers set by the infrastructure layer (not spoofable by clients):
  // - cf-connecting-ip: Cloudflare sets this; not forwarded from client
  // - x-vercel-forwarded-for: Vercel edge sets this to the real client IP
  // - x-real-ip: set by nginx/trusted reverse proxy
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const vercel = req.headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0].trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  // x-forwarded-for is client-spoofable when not behind a strict proxy.
  // We still read it as a last resort (single-instance dev), but it cannot
  // be trusted for security-sensitive rate limiting in production.
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0].trim();
    if (first) return first;
  }
  return "local";
}
