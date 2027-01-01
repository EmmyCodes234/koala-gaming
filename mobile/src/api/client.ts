import * as SecureStore from 'expo-secure-store';
import {
  clearApiCache, getInflight, hashToken, readCachedApi,
  setCacheEntry, setInflight,
} from '@/api/cache';
import { prefetchImages } from '@/lib/imageCache';
import { API_BASE } from '@/api/config';

export { API_BASE } from '@/api/config';
const TOKEN_KEY = 'koala_session_token';

// Keep the session token in memory so requests don't hit the keychain every call.
let cachedToken: string | null | undefined;
let tokenPromise: Promise<string | null> | null = null;

export async function getToken(): Promise<string | null> {
  if (cachedToken !== undefined) return cachedToken;
  if (tokenPromise) return tokenPromise;
  tokenPromise = (async () => {
    try {
      cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
    } catch {
      cachedToken = null;
    }
    tokenPromise = null;
    return cachedToken ?? null;
  })();
  return tokenPromise;
}

export function getTokenSync(): string | null {
  return cachedToken ?? null;
}

export async function setToken(token: string): Promise<void> {
  cachedToken = token;
  tokenPromise = null;
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  cachedToken = null;
  tokenPromise = null;
  clearApiCache();
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

type ApiOptions = RequestInit & { auth?: boolean; noCache?: boolean };

/** Synchronous read of the last successful GET response (instant screen paint). */
export function getCachedApi<T>(
  path: string,
  opts: { auth?: boolean; maxAgeMs?: number } = {},
): T | null {
  const token = opts.auth === false ? null : getTokenSync();
  return readCachedApi<T>(path, hashToken(token), opts.maxAgeMs);
}

/** Seed the cache after a mutation response (login/signup/profile edits). */
export function cacheApiData(path: string, data: any, opts: { auth?: boolean; maxAgeMs?: number } = {}): void {
  if (opts.auth === false) return;
  setCacheEntry(`${hashToken(getTokenSync())}|${path}`, data);
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const token = options.auth === false ? null : await getToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const method = (options.method ?? 'GET').toUpperCase();
  const isGet = method === 'GET';
  const cacheKey = `${hashToken(token)}|${path}`;
  if (isGet && !options.noCache) {
    const pending = getInflight(cacheKey);
    if (pending) return pending as Promise<T>;
  }

  const run = (async () => {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { error: text || 'Invalid response' }; }

    if (!res.ok) {
      const msg = data?.error || `Request failed (${res.status})`;
      const err = new Error(msg) as Error & { status?: number; data?: any };
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if (isGet && !options.noCache) {
      setCacheEntry(cacheKey, data);
      // Warm avatar images at the network layer so lists paint instantly.
      prefetchFromPayload(data);
    }
    return data as T;
  })();

  if (isGet && !options.noCache) setInflight(cacheKey, run);
  return run;
}

/** Scan a response for avatar/logo URLs and warm expo-image's disk cache. */
function prefetchFromPayload(value: unknown): void {
  const urls: string[] = [];
  const walk = (node: unknown, depth: number) => {
    if (depth > 4 || urls.length >= 40) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if ((key === 'avatarUrl' || key === 'logoUrl' || key === 'imageUrl') && typeof child === 'string') {
        urls.push(child);
      } else {
        walk(child, depth + 1);
      }
    }
  };
  walk(value, 0);
  if (urls.length > 0) prefetchImages(urls);
}

export type ApiUser = {
  id: string;
  handle: string;
  fullName: string;
  countryCode: string;
  avatarUrl: string;
  bio: string;
  ratings: { cswRapid: number; cswRegular: number; cswBlitz: number; nwlRapid: number };
  online?: boolean;
  isGuest?: boolean;
  email?: string;
  preferences?: Record<string, unknown>;
  achievements?: Array<{ badgeId: string; earnedAt: number; detail?: string }>;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  dailyBestStreak?: number;
  forgeBestStreak?: number;
};

export type AuthResponse = { user: ApiUser; token: string };
