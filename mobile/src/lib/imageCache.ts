import { Image } from 'expo-image';
import { API_BASE } from '@/api/config';

/** Normalize server-relative image paths and keep data URIs intact. */
export function resolveImageUrl(src?: string | null): string | undefined {
  if (!src) return undefined;
  const trimmed = src.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:')) return trimmed;
  if (trimmed.startsWith('/')) return `${API_BASE}${trimmed}`;
  return trimmed;
}

function toRasterDicebear(url: string): string {
  if (!url.includes('dicebear.com')) return url;
  return url.replace('/svg?', '/png?').replace('/svg&', '/png&').replace(/\/svg$/, '/png');
}

const avatarFallbackCache = new Map<string, string>();

export function defaultAvatarUrl(name: string): string {
  const seed = (name || 'koala').trim() || 'koala';
  const key = `default:${seed}`;
  const existing = avatarFallbackCache.get(key);
  if (existing) return existing;
  const url = `https://api.dicebear.com/9.x/thumbs/png?seed=${encodeURIComponent(seed)}&backgroundColor=f5b800,229968,3b78a8,e03e52`;
  if (avatarFallbackCache.size > 400) avatarFallbackCache.clear();
  avatarFallbackCache.set(key, url);
  return url;
}

/** Resolve an avatar src (uploaded/static/dicebear) with the web dicebear PNG fallback. */
export function resolveAvatarUrl(src: string | undefined | null, name: string): string {
  const resolved = resolveImageUrl(src);
  if (!resolved) return defaultAvatarUrl(name);
  if (resolved.includes('dicebear.com')) return toRasterDicebear(resolved);
  return resolved;
}

const prefetched = new Set<string>();

/** Warm expo-image's memory+disk cache for a list of URLs (deduped, bounded). */
export function prefetchImages(urls: Array<string | undefined | null>): void {
  const list: string[] = [];
  for (const raw of urls) {
    const url = resolveImageUrl(raw);
    if (!url || url.startsWith('data:') || prefetched.has(url)) continue;
    prefetched.add(url);
    list.push(url);
    if (list.length >= 48) break;
  }
  if (list.length === 0) return;
  Image.prefetch(list, 'memory-disk').catch(() => {
    for (const url of list) prefetched.delete(url);
  });
}

/** Prefetch one full avatar URL list from arbitrary nested objects (avatarUrl/logoUrl). */
export function prefetchImageFields(value: unknown, limit = 36): void {
  const urls: string[] = [];
  const walk = (node: unknown, depth: number) => {
    if (depth > 4 || urls.length >= limit) return;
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
  if (urls.length) prefetchImages(urls);
}
