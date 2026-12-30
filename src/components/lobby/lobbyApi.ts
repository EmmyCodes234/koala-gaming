"use client";

import { useEffect, useState } from "react";
import type { PublicUser } from "@/server/authStore";

import type { ChallengeRule, DictionaryName } from "@/lib/gameFormat";
import type { VegasTerms } from "@/lib/vegasScorecard";

export type DictionaryChoice = DictionaryName;
export type { ChallengeRule };

export const DICTIONARY_OPTIONS: { value: DictionaryChoice; label: string }[] = [
  { value: "CSW24", label: "CSW24" },
  { value: "NWL23", label: "NWL23" },
];

export const CHALLENGE_RULES: ChallengeRule[] = [
  "void",
  "single",
  "double",
  "five",
  "ten",
  "triple",
];

export const CHALLENGE_RULE_OPTIONS: { value: ChallengeRule; label: string }[] = [
  { value: "void", label: "Void" },
  { value: "single", label: "Single" },
  { value: "double", label: "Double" },
  { value: "five", label: "5 pts" },
  { value: "ten", label: "10 pts" },
  { value: "triple", label: "Triple" },
];

export interface GameSetup {
  dictionary: DictionaryChoice;
  minutes: number;
  incrementSec: number;
  maxOvertimeMin: number;
  challengeRule: ChallengeRule;
  rated: boolean;
  vegasScoring?: boolean;
  vegasTerms?: VegasTerms | null;
}

type ApiSuccess<T> = { ok: true; data: T };
type ApiFailure = { ok: false; error: string; unauthorized?: boolean };

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

async function send<T>(
  path: string,
  method: "POST" | "DELETE",
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (res.status === 401) {
      return { ok: false, error: data.error ?? "Sign in or create an account to play.", unauthorized: true };
    }
    if (!res.ok) {
      return { ok: false, error: data.error ?? "Something went wrong. Try again." };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Network error. Check your connection and try again." };
  }
}

export async function ensureGuestSession() {
  return send<{ user?: PublicUser; error?: string }>("/api/auth/guest", "POST", {});
}

function setupPayload(setup: GameSetup) {
  return {
    dictionary: setup.dictionary,
    minutesPerSide: setup.minutes,
    incrementSec: setup.incrementSec,
    maxOvertimeMin: setup.maxOvertimeMin,
    challengeRule: setup.challengeRule,
    rated: setup.rated,
  };
}

function vegasPayload(setup: GameSetup) {
  return setup.vegasScoring
    ? { vegasScoring: true, ...(setup.vegasTerms ? { vegasTerms: setup.vegasTerms } : {}) }
    : {};
}

export function createFriendInviteTable(setup: GameSetup) {
  return send<{ gameId?: string; inviteToken?: string; error?: string }>("/api/games", "POST", {
    ...setupPayload(setup),
    ...vegasPayload(setup),
    mode: "friend",
    rated: setup.rated,
  });
}

export function quickStart(setup: GameSetup) {
  return send<{ gameId?: string; error?: string }>("/api/games", "POST", {
    ...setupPayload(setup),
    mode: "quick",
  });
}

export function startBotGame(botId: string, setup: GameSetup) {
  return send<{ gameId?: string; error?: string }>("/api/games", "POST", {
    ...setupPayload(setup),
    mode: "bot",
    botId,
  });
}

export function publishOpenTable(setup: GameSetup, targetHandle?: string) {
  return send<{ error?: string }>("/api/seeks", "POST", {
    ...setupPayload(setup),
    ...vegasPayload(setup),
    ...(targetHandle ? { targetHandle } : {}),
  });
}

export async function searchPlayers(query: string) {
  try {
    const res = await fetch(`/api/players?q=${encodeURIComponent(query)}`, {
      cache: "no-store",
    });
    if (!res.ok) return { ok: false as const, error: "Could not search players." };
    const data = (await res.json()) as { players?: PublicUser[] };
    return { ok: true as const, players: data.players ?? [] };
  } catch {
    return { ok: false as const, error: "Network error searching players." };
  }
}

/**
 * Suggestions-as-you-type for player search: debounced server search across
 * all registered players (the clubroom list alone only holds recent rows).
 * Queries under 2 chars are ignored; stale responses are discarded.
 */
export function usePlayerSearch(query: string) {
  const [suggestions, setSuggestions] = useState<PublicUser[]>([]);
  const [searching, setSearching] = useState(false);
  const term = query.trim().replace(/^@/, "");

  useEffect(() => {
    if (term.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const res = await searchPlayers(term);
      if (cancelled) return;
      setSearching(false);
      setSuggestions(res.ok ? res.players : []);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term]);

  return { suggestions, searching };
}

export function joinOpenTable(seekId: string) {
  return send<{ gameId?: string; error?: string }>(
    `/api/seeks/${encodeURIComponent(seekId)}/accept`,
    "POST",
  );
}

export function cancelOpenTable(seekId: string) {
  return send<{ error?: string }>(`/api/seeks?id=${encodeURIComponent(seekId)}`, "DELETE");
}

export function sendLobbyChatMessage(text: string) {
  return send<{ error?: string }>("/api/chat/lobby", "POST", { text });
}
