import * as SecureStore from 'expo-secure-store';

export const API_BASE = process.env.EXPO_PUBLIC_API_BASE?.replace(/\/$/, '') || 'https://koalas.lol';
const TOKEN_KEY = 'koala_session_token';

export async function getToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

type ApiOptions = RequestInit & { auth?: boolean };

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const token = options.auth === false ? null : await getToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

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
  return data as T;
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
