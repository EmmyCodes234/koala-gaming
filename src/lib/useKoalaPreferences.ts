"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_PREFERENCES,
  KoalaPreferences,
  PREFERENCES_EVENT,
  PREFERENCES_STORAGE_KEY,
  mergePreferences,
  sanitizePreferences,
} from "./preferences";

const SOUND_STORAGE_KEY = "koala-sound-v1";

export function loadLocalPreferences(): KoalaPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    const parsed = raw ? sanitizePreferences(JSON.parse(raw)) : {};
    const legacySound = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (parsed.soundEnabled === undefined && (legacySound === "on" || legacySound === "off")) {
      parsed.soundEnabled = legacySound !== "off";
    }
    return mergePreferences(parsed);
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function saveLocalPreferences(patch: Partial<KoalaPreferences>): KoalaPreferences {
  const current = loadLocalPreferences();
  const next = mergePreferences(current, patch);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(next));
      window.localStorage.setItem(SOUND_STORAGE_KEY, next.soundEnabled ? "on" : "off");
      document.cookie = `koala-appearance=${next.appearance}; path=/; max-age=31536000; samesite=lax`;
      window.dispatchEvent(new CustomEvent<KoalaPreferences>(PREFERENCES_EVENT, { detail: next }));
    } catch {
      // ignore storage quota/privacy-mode errors
    }
  }
  return next;
}

export async function saveUserPreferences(
  patch: Partial<KoalaPreferences>,
): Promise<{ prefs: KoalaPreferences; synced: boolean }> {
  const next = saveLocalPreferences(patch);
  try {
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: next }),
    });
    if (res.ok) {
      const data = (await res.json()) as { user?: { preferences?: Partial<KoalaPreferences> } };
      if (data.user?.preferences) {
        const merged = saveLocalPreferences(data.user.preferences);
        return { prefs: merged, synced: true };
      }
      return { prefs: next, synced: true };
    }
    return { prefs: next, synced: false };
  } catch {
    return { prefs: next, synced: false };
  }
}

export function useKoalaPreferences(): readonly [
  KoalaPreferences,
  (patch: Partial<KoalaPreferences>, syncAccount?: boolean) => Promise<void>,
  boolean,
] {
  const [prefs, setPrefs] = useState<KoalaPreferences>(() => ({ ...DEFAULT_PREFERENCES }));
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setPrefs(loadLocalPreferences());
    setHydrated(true);

    const onChange = (e: Event) => {
      const ce = e as CustomEvent<KoalaPreferences>;
      setPrefs(ce.detail ? mergePreferences(ce.detail) : loadLocalPreferences());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFERENCES_STORAGE_KEY || e.key === SOUND_STORAGE_KEY) {
        setPrefs(loadLocalPreferences());
      }
    };
    const onAuthChanged = (e: Event) => {
      const ce = e as CustomEvent<{ preferences?: Partial<KoalaPreferences> } | null>;
      if (ce.detail?.preferences) {
        const merged = saveLocalPreferences(ce.detail.preferences);
        setPrefs(merged);
      }
    };

    window.addEventListener(PREFERENCES_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    window.addEventListener("koala-auth-changed", onAuthChanged);
    return () => {
      window.removeEventListener(PREFERENCES_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("koala-auth-changed", onAuthChanged);
    };
  }, []);

  const update = useCallback(async (patch: Partial<KoalaPreferences>, syncAccount = true) => {
    const next = saveLocalPreferences(patch);
    setPrefs(next);
    if (syncAccount) {
      await saveUserPreferences(patch);
    }
  }, []);

  return [prefs, update, hydrated] as const;
}
