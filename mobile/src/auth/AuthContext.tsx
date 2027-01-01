import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch, AuthResponse, ApiUser, clearToken, setToken, getToken } from '@/api/client';
import { registerPushNotifications, unregisterPushNotifications } from '@/lib/pushNotifications';

type AuthState = {
  user: ApiUser | null;
  loading: boolean;
  signIn: (handle: string, password: string) => Promise<void>;
  signInGuest: () => Promise<void>;
  signUp: (input: { handle: string; fullName: string; email: string; countryCode: string; password: string; confirmPassword: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const token = await getToken();
    if (!token) { setUser(null); return; }
    try {
      const data = await apiFetch<{ user: ApiUser | null }>('/api/auth/me?lite=1&players=0');
      setUser(data.user ?? null);
      if (!data.user) await clearToken();
    } catch {
      // keep token on transient errors; clear on explicit 401 handled by caller paths
      setUser(null);
    }
  }

  useEffect(() => {
    (async () => {
      try { await refresh(); } finally { setLoading(false); }
    })();
  }, []);

  // Register the device push token once signed in (no-ops in Expo Go).
  useEffect(() => {
    if (!user?.id) return;
    void registerPushNotifications();
  }, [user?.id]);

  async function signIn(handle: string, password: string) {
    const data = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ handle, password }),
    });
    if (!data.token || typeof data.token !== 'string') {
      throw new Error('Login succeeded but no session token was returned. Make sure the server is updated for mobile auth.');
    }
    await setToken(data.token);
    setUser(data.user);
  }

  async function signInGuest() {
    const data = await apiFetch<AuthResponse>('/api/auth/guest', {
      method: 'POST',
      auth: false,
      body: '{}',
    });
    if (!data.token || typeof data.token !== 'string') {
      throw new Error('Guest sign-in succeeded but no session token was returned. Make sure the server is updated for mobile auth.');
    }
    await setToken(data.token);
    setUser(data.user);
  }

  async function signUp(input: { handle: string; fullName: string; email: string; countryCode: string; password: string; confirmPassword: string }) {
    const data = await apiFetch<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(input),
    });
    if (!data.token || typeof data.token !== 'string') {
      throw new Error('Signup succeeded but no session token was returned. Make sure the server is updated for mobile auth.');
    }
    await setToken(data.token);
    setUser(data.user);
  }

  async function signOut() {
    await unregisterPushNotifications();
    try { await apiFetch('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
    await clearToken();
    setUser(null);
  }

  const value = useMemo(() => ({ user, loading, signIn, signInGuest, signUp, signOut, refresh }), [user, loading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used within AuthProvider');
  return v;
}
