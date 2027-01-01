import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { colors as darkColors } from '@/theme/tokens';
import { apiFetch, getToken, getCachedApi } from '@/api/client';
import { mergePreferences, type AppearanceMode } from '@/lib/preferences';

export type ThemeColors = { [K in keyof typeof darkColors]: string };
export type ResolvedMode = 'dark' | 'light';

// Web light palette from src/app/globals.css html[data-theme="light"].
export const lightColors: ThemeColors = {
  ...darkColors,
  bg: '#f3f0e9',
  app: '#f3f0e9',
  rail: '#f5f1e9',
  surface: '#ffffff',
  surface2: '#f8f5ef',
  surface3: '#ede8de',
  surface4: '#ded6c8',
  ink: '#231f1a',
  ink2: '#3e3830',
  ink3: '#5a5348',
  muted: '#6f675a',
  muted2: '#7c7365',
  faint: '#8a8072',
  line: 'rgba(35,31,26,0.08)',
  lineStrong: 'rgba(35,31,26,0.16)',
  washSoft: 'rgba(35,31,26,0.03)',
  wash: 'rgba(35,31,26,0.05)',
  washStrong: 'rgba(35,31,26,0.08)',
  gold: '#f0b400',
  goldInk: '#8a5a00',
  bronze: '#a96a35',
  emerald: '#17845c',
  emeraldInk: '#0e6b49',
  emeraldEdge: '#0b4f36',
  sky: '#2f6f9e',
  skyInk: '#28648f',
  crimson: '#c63548',
  crimsonInk: '#b02a3d',
};

interface ThemeCtx {
  colors: ThemeColors;
  appearance: AppearanceMode;
  resolvedMode: ResolvedMode;
  setAppearance: (mode: AppearanceMode) => void;
}

const Ctx = createContext<ThemeCtx>({
  colors: darkColors,
  appearance: 'dark',
  resolvedMode: 'dark',
  setAppearance: () => {},
});

const STORAGE_KEY = 'koala-appearance-v1';

function resolveMode(pref: AppearanceMode): ResolvedMode {
  if (pref === 'light') return 'light';
  if (pref === 'system') return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
  return 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearanceState] = useState<AppearanceMode>('dark');
  const [, setSchemeTick] = useState(0);

  useEffect(() => {
    const sub = Appearance.addChangeListener(() => setSchemeTick((t) => t + 1));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const cached = await SecureStore.getItemAsync(STORAGE_KEY);
        if (active && (cached === 'dark' || cached === 'light' || cached === 'system')) {
          setAppearanceState(cached);
        }
      } catch { /* ignore */ }
      // Warm start: the hydrated API cache already has the account appearance.
      try {
        const token = await getToken();
        if (!token) return;
        const cachedUser = getCachedApi<{ user?: { preferences?: unknown } }>('/api/auth/me?lite=1&players=0', {
          maxAgeMs: 7 * 24 * 60 * 60_000,
        });
        if (cachedUser?.user?.preferences) {
          const prefs = mergePreferences(cachedUser.user.preferences);
          if (active) setAppearanceState(prefs.appearance);
          return;
        }
        const data = await apiFetch<any>('/api/auth/me?lite=1&players=0');
        if (!active) return;
        const prefs = mergePreferences(data.user?.preferences);
        setAppearanceState(prefs.appearance);
        void SecureStore.setItemAsync(STORAGE_KEY, prefs.appearance).catch(() => null);
      } catch { /* keep cached/default */ }
    })();
    return () => { active = false; };
  }, []);

  const setAppearance = useCallback((mode: AppearanceMode) => {
    setAppearanceState(mode);
    void SecureStore.setItemAsync(STORAGE_KEY, mode).catch(() => null);
  }, []);

  const resolvedMode = resolveMode(appearance);
  const value = useMemo<ThemeCtx>(() => ({
    colors: resolvedMode === 'light' ? lightColors : darkColors,
    appearance,
    resolvedMode,
    setAppearance,
  }), [appearance, resolvedMode, setAppearance]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useKoalaColors(): ThemeColors {
  return useContext(Ctx).colors;
}

export function useKoalaAppearance(): ThemeCtx {
  return useContext(Ctx);
}
