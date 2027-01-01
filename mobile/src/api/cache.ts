// Fast client-side API cache: sync memory reads for instant first paint plus
// debounced disk persistence across launches (stale-while-revalidate).
import * as FileSystem from 'expo-file-system/legacy';

type CacheEntry<T = any> = { data: T; ts: number };

const MEM_LIMIT = 140;
const DISK_LIMIT = 90;
const MAX_ENTRY_BYTES = 320_000;
const MAX_DISK_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const mem = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<any>>();
let hydrated = false;
let hydratePromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function cacheFile(): string | null {
  const dir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  return dir ? `${dir}koala-api-cache-v1.json` : null;
}

/** Short stable hash used to scope cache entries to the signed-in token. */
export function hashToken(token: string | null): string {
  if (!token) return 'anon';
  let h = 5381;
  for (let i = 0; i < token.length; i++) h = ((h << 5) + h + token.charCodeAt(i)) | 0;
  return `s${(h >>> 0).toString(36)}`;
}

function defaultMaxAge(path: string): number {
  if (
    path === '/api/games' ||
    path === '/api/seeks' ||
    path === '/api/chat/lobby' ||
    path.startsWith('/api/auth/me?players=1')
  ) return 30 * 60_000;
  if (path.startsWith('/api/games/')) return 10 * 60_000;
  return 24 * 60 * 60_000;
}

function shouldPersist(path: string): boolean {
  if (path.startsWith('/api/games/')) return false; // live room polling; memory only
  if (path.startsWith('/api/players/') && !path.endsWith('/profile')) return false; // presence polling
  return (
    path === '/api/games' ||
    path.startsWith('/api/seeks') ||
    path === '/api/chat/lobby' ||
    path.startsWith('/api/auth/me?') ||
    path.startsWith('/api/tournaments') ||
    path.startsWith('/api/ranks') ||
    path.startsWith('/api/clubs') ||
    path === '/api/profile/history' ||
    path === '/api/bots/progress' ||
    path.startsWith('/api/public/') ||
    path.startsWith('/api/players/')
  );
}

function pruneMem() {
  while (mem.size > MEM_LIMIT) {
    const first = mem.keys().next().value;
    if (first === undefined) break;
    mem.delete(first);
  }
}

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void persistNow();
  }, 600);
}

async function persistNow() {
  const file = cacheFile();
  if (!file) return;
  const now = Date.now();
  const entries = [...mem.entries()]
    .filter(([key, entry]) => {
      const path = key.slice(key.indexOf('|') + 1);
      return shouldPersist(path) && now - entry.ts < MAX_DISK_AGE_MS;
    })
    .sort((a, b) => b[1].ts - a[1].ts)
    .slice(0, DISK_LIMIT);
  const out: Record<string, CacheEntry> = {};
  let totalBytes = 0;
  const MAX_DISK_TOTAL_BYTES = 2_200_000;
  for (const [key, entry] of entries) {
    try {
      const json = JSON.stringify(entry.data);
      if (json.length > MAX_ENTRY_BYTES) continue;
      if (totalBytes + json.length > MAX_DISK_TOTAL_BYTES) continue;
      totalBytes += json.length;
      out[key] = entry;
    } catch {
      // non-serializable response; skip
    }
  }
  try {
    await FileSystem.writeAsStringAsync(file, JSON.stringify(out), { encoding: FileSystem.EncodingType.UTF8 });
  } catch {
    // cache persistence is best-effort
  }
}

/** Load persisted cache once at startup. Safe to call multiple times. */
export function hydrateApiCache(): Promise<void> {
  if (hydrated) return Promise.resolve();
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    const file = cacheFile();
    if (!file) { hydrated = true; return; }
    try {
      const info = await FileSystem.getInfoAsync(file);
      if (info.exists) {
        const raw = await FileSystem.readAsStringAsync(file, { encoding: FileSystem.EncodingType.UTF8 });
        const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
        const now = Date.now();
        for (const [key, entry] of Object.entries(parsed)) {
          if (!entry || typeof entry.ts !== 'number' || now - entry.ts > MAX_DISK_AGE_MS) continue;
          if (!mem.has(key)) mem.set(key, entry);
        }
      }
    } catch {
      // corrupt/missing cache is fine
    } finally {
      hydrated = true;
      pruneMem();
    }
  })();
  return hydratePromise;
}

export function getCacheEntry<T>(key: string, maxAgeMs: number): T | null {
  const entry = mem.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > maxAgeMs) return null;
  return entry.data as T;
}

export function setCacheEntry(key: string, data: any): void {
  if (data === undefined) return;
  mem.delete(key);
  mem.set(key, { data, ts: Date.now() });
  pruneMem();
  const path = key.slice(key.indexOf('|') + 1);
  if (shouldPersist(path)) schedulePersist();
}

export function clearApiCache(): void {
  mem.clear();
  inflight.clear();
  const file = cacheFile();
  if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
  if (file) void FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});
}

export function getInflight(key: string): Promise<any> | undefined {
  return inflight.get(key);
}
export function setInflight(key: string, promise: Promise<any>): void {
  inflight.set(key, promise);
  const cleanup = () => { if (inflight.get(key) === promise) inflight.delete(key); };
  promise.then(cleanup, cleanup);
}

/** Synchronous cache read used by screens for instant first paint. */
export function readCachedApi<T>(path: string, scope: string, maxAgeMs?: number): T | null {
  return getCacheEntry<T>(`${scope}|${path}`, maxAgeMs ?? defaultMaxAge(path));
}
