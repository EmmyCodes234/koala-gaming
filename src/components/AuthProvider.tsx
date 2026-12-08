"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RatingBucketKey } from "@/lib/gameFormat";
import { saveLocalPreferences } from "@/lib/useKoalaPreferences";
import type { PrivateUser, PublicUser } from "@/server/authStore";
import type { RatingBucketStats } from "@/server/gameStore";

export interface AuthStatsSummary {
  gamesPlayed: number;
  activeGames?: number;
  gamesWon?: number;
  pointsScored?: number;
  bingosPlayed?: number;
  phoniesPlayed?: number;
  challengesWon?: number;
  highGame?: number;
  bestPlay?: number;
  averageGame?: number;
  bucketStats?: Record<RatingBucketKey, RatingBucketStats>;
}

interface AuthContextValue {
  user: PrivateUser | null;
  onlinePlayers: PublicUser[];
  /** Online-first clubroom roster, including the signed-in player. */
  clubroomPlayers: PublicUser[];
  stats: AuthStatsSummary | null;
  authLoaded: boolean;
  refreshAuth: (opts?: { includeStats?: boolean; includePlayers?: boolean }) => Promise<void>;
  setAuthUser: (next: PrivateUser | PublicUser | null) => void;
}

const AUTH_HINT_KEY = "koala_auth_hint_v1";

function toCachedPublicUser(u: PrivateUser | PublicUser): PublicUser {
  return u;
}

function readCachedUser(): PrivateUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicUser;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.handle !== "string") {
      return null;
    }
    return { ...parsed, email: "" };
  } catch {
    return null;
  }
}

function writeCachedUser(u: PrivateUser | PublicUser | null) {
  if (typeof window === "undefined") return;
  try {
    if (!u) {
      window.localStorage.removeItem(AUTH_HINT_KEY);
    } else {
      window.localStorage.setItem(AUTH_HINT_KEY, JSON.stringify(toCachedPublicUser(u)));
    }
  } catch {
    // ignore storage errors
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PrivateUser | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<PublicUser[]>([]);
  const [stats, setStats] = useState<AuthStatsSummary | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const clubroomPlayers = useMemo<PublicUser[]>(() => {
    const others = onlinePlayers.filter((p) => !p.isGuest);
    if (user && !user.isGuest && !others.some((p) => p.id === user.id)) {
      return [{ ...user, online: true }, ...others];
    }
    return others;
  }, [onlinePlayers, user]);

  const inFlightRef = useRef<Promise<void> | null>(null);

  const applyServerUser = useCallback((next: PrivateUser | null) => {
    setUser((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    writeCachedUser(next);
    if (next?.preferences) {
      saveLocalPreferences(next.preferences);
    }
    if (!next) {
      setStats(null);
    }
    setAuthLoaded(true);
  }, []);

  const refreshAuth = useCallback(
    async (opts?: { includeStats?: boolean; includePlayers?: boolean }) => {
      if (inFlightRef.current && !opts?.includeStats) {
        return inFlightRef.current;
      }
      const lite = opts?.includeStats ? "0" : "1";
      const players = opts?.includePlayers === false ? "0" : "1";
      let req: Promise<void> | null = null;
      req = (async () => {
        try {
          const res = await fetch(`/api/auth/me?lite=${lite}&players=${players}`, {
            cache: "no-store",
          });
          if (!res.ok) {
            setAuthLoaded(true);
            return;
          }
          const data = (await res.json()) as {
            user?: PrivateUser | null;
            onlinePlayers?: PublicUser[];
            stats?: AuthStatsSummary | null;
          };
          const nextUser = data.user ?? null;
          applyServerUser(nextUser);
          if (opts?.includePlayers !== false && Array.isArray(data.onlinePlayers)) {
            const nextPlayers = data.onlinePlayers;
            setOnlinePlayers((prev) =>
              JSON.stringify(prev) === JSON.stringify(nextPlayers) ? prev : nextPlayers,
            );
          }
          if (opts?.includeStats) {
            setStats(data.stats ?? null);
          }
        } catch {
          setAuthLoaded(true);
        } finally {
          if (inFlightRef.current === req) {
            inFlightRef.current = null;
          }
        }
      })();
      if (!opts?.includeStats) {
        inFlightRef.current = req;
      }
      return req;
    },
    [applyServerUser],
  );

  const setAuthUser = useCallback((next: PrivateUser | PublicUser | null) => {
    const normalized: PrivateUser | null = next
      ? { email: "", ...next }
      : null;
    setUser(normalized);
    writeCachedUser(normalized);
    if (!normalized) {
      setStats(null);
    }
    setAuthLoaded(true);
  }, []);

  useEffect(() => {
    const cached = readCachedUser();
    if (cached) {
      setUser(cached);
      setAuthLoaded(true);
    }
    void refreshAuth({ includeStats: false, includePlayers: true });

    const onAuthChanged = (e: Event) => {
      const ce = e as CustomEvent<PrivateUser | PublicUser | null | undefined>;
      if (ce.detail === null) {
        setAuthUser(null);
      } else if (ce.detail) {
        setAuthUser(ce.detail);
      }
      void refreshAuth({ includeStats: true, includePlayers: true });
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === AUTH_HINT_KEY) {
        if (!e.newValue) {
          setUser(null);
          setStats(null);
        }
        void refreshAuth({ includeStats: false, includePlayers: true });
      }
    };

    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void refreshAuth({ includeStats: false, includePlayers: true });
      }
    };

    // Keep the clubroom presence list (and "who is online" counts) fresh while
    // the tab is open. Presence is lastSeen-based, so this also refreshes yours.
    const presenceTimer = window.setInterval(() => {
      if (document.hidden) return;
      void refreshAuth({ includeStats: false, includePlayers: true });
    }, 60_000);

    window.addEventListener("koala-auth-changed", onAuthChanged);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(presenceTimer);
      window.removeEventListener("koala-auth-changed", onAuthChanged);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshAuth, setAuthUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        onlinePlayers,
        clubroomPlayers,
        stats,
        authLoaded,
        refreshAuth,
        setAuthUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
