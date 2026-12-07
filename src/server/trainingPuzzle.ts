import crypto from "crypto";
import {
  createPersonalLeakPuzzle,
  forgePayloadFromSnapshot,
  generateForgePuzzle,
  playPersonalLeakMove,
  playPlayerMove,
  previewForgePlacement,
  type ForgeGamePayload,
  type ForgeMoveResult,
  type ForgePreview,
  type ForgePuzzle,
  type ForgeSnapshot,
  type ForgeSolution,
  type PersonalLeakMeta,
} from "@/lib/ackee/sequence";
import { getUtcDateKey } from "@/lib/dailyUtils";
import type { PersonalLeak } from "@/lib/koach";
import { getAckeeEvaluator, getKwgLexicon } from "./ackeePool";

export interface ForgeSession {
  id: string;
  puzzle: ForgePuzzle;
  puzzleNumber: number;
  dateKey?: string;
  isDaily: boolean;
  leak?: PersonalLeak;
  leakTotalPending?: number;
  current: ForgeSnapshot;
  createdAt: number;
  updatedAt: number;
}

interface ForgeStore {
  sessions: Map<string, ForgeSession>;
  dailyPuzzles: Map<string, ForgePuzzle>;
}

const globalForForge = globalThis as unknown as { __koalaForgeStore?: ForgeStore };

const MAX_SESSIONS = 400;
const SESSION_TTL_MS = 1000 * 60 * 60 * 2;
const TRAINING_EPOCH_MS = Date.UTC(2026, 0, 1);

function getStore(): ForgeStore {
  if (!globalForForge.__koalaForgeStore) {
    globalForForge.__koalaForgeStore = {
      sessions: new Map(),
      dailyPuzzles: new Map(),
    };
  }
  return globalForForge.__koalaForgeStore;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function evictSessions(): void {
  const store = getStore();
  const now = Date.now();
  for (const [id, session] of store.sessions) {
    if (now - session.updatedAt > SESSION_TTL_MS) store.sessions.delete(id);
  }
  while (store.sessions.size > MAX_SESSIONS) {
    const oldest = store.sessions.keys().next().value;
    if (!oldest) break;
    store.sessions.delete(oldest);
  }
}

export function getForgePuzzleNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  return Math.max(1, Math.floor((utc - TRAINING_EPOCH_MS) / 86_400_000) + 1);
}

function buildDailyPuzzle(dateKey: string): ForgePuzzle {
  const store = getStore();
  const cached = store.dailyPuzzles.get(dateKey);
  if (cached) return cached;

  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);
  const baseSeed = hashSeed(`koala-forge:${dateKey}`);
  const startedAt = Date.now();
  const totalBudgetMs = 18_000;

  for (let attempt = 0; attempt < 3; attempt++) {
    const remaining = totalBudgetMs - (Date.now() - startedAt);
    if (remaining < 3_000) break;
    const puzzle = generateForgePuzzle({
      kwg,
      evaluator,
      seed: (baseSeed + attempt * 0x9e3779b9) >>> 0,
      minStars: 2,
      deadlineMs: Math.min(10_000, remaining),
    });
    if (puzzle) {
      store.dailyPuzzles.set(dateKey, puzzle);
      return puzzle;
    }
  }

  // A difficult daily is preferred, but never leave the page empty.
  const fallbackBudget = Math.max(
    3_000,
    Math.min(6_000, totalBudgetMs + 4_000 - (Date.now() - startedAt)),
  );
  const fallback = generateForgePuzzle({
    kwg,
    evaluator,
    seed: baseSeed,
    deadlineMs: fallbackBudget,
  });
  if (fallback) {
    store.dailyPuzzles.set(dateKey, fallback);
    return fallback;
  }

  throw new Error("Could not forge the daily position.");
}

function buildPracticePuzzle(seed: number, minStars = 0): ForgePuzzle | null {
  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);

  let attemptSeed = seed >>> 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const puzzle = generateForgePuzzle({
      kwg,
      evaluator,
      seed: attemptSeed,
      minStars: minStars > 0 ? minStars : undefined,
      deadlineMs: 6_000,
    });
    if (puzzle) return puzzle;
    attemptSeed = (attemptSeed + 0x9e3779b9) >>> 0;
  }

  return generateForgePuzzle({ kwg, evaluator, seed, deadlineMs: 6_000 });
}

export function createForgeSession(params: {
  mode: "daily" | "practice";
  seed?: number;
  minStars?: number;
}): ForgeSession | null {
  const { mode, seed, minStars } = params;
  const dateKey = getUtcDateKey();
  const isDaily = mode === "daily";

  const puzzle = isDaily
    ? buildDailyPuzzle(dateKey)
    : buildPracticePuzzle(seed ?? 0, minStars);
  if (!puzzle) return null;

  const id = crypto.randomBytes(16).toString("hex");
  const session: ForgeSession = {
    id,
    puzzle,
    puzzleNumber: isDaily
      ? getForgePuzzleNumber(dateKey)
      : 1000 + ((seed ?? 0) >>> 0) % 9000,
    ...(isDaily ? { dateKey } : {}),
    isDaily,
    current: puzzle.initial,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  evictSessions();
  getStore().sessions.set(id, session);
  return session;
}

export function createLeakForgeSession(
  leak: PersonalLeak,
  totalPending: number,
  displayNumber = 1,
): ForgeSession {
  const puzzle = createPersonalLeakPuzzle(leak);
  const id = crypto.randomBytes(16).toString("hex");
  const session: ForgeSession = {
    id,
    puzzle,
    puzzleNumber: displayNumber,
    isDaily: false,
    leak,
    leakTotalPending: totalPending,
    current: puzzle.initial,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  evictSessions();
  getStore().sessions.set(id, session);
  return session;
}

export function getForgeSession(gameId: string): ForgeSession | null {
  const session = getStore().sessions.get(gameId);
  if (!session) return null;
  if (Date.now() - session.updatedAt > SESSION_TTL_MS) {
    getStore().sessions.delete(gameId);
    return null;
  }
  return session;
}

export function forgeGamePayload(session: ForgeSession): ForgeGamePayload {
  const dict = session.leak?.dictionary ?? "CSW24";
  const leakMeta: PersonalLeakMeta | undefined = session.leak
    ? {
        leakId: session.leak.id,
        gameId: session.leak.gameId,
        dictionary: session.leak.dictionary,
        turnNumber: session.leak.turnNumber,
        playedWord: session.leak.playedWord,
        playedCoord: session.leak.playedCoord,
        playedScore: session.leak.playedScore,
        bestWord: session.leak.bestWord,
        bestCoord: session.leak.bestCoord,
        bestScore: session.leak.bestScore,
        isMissedBingo: session.leak.isMissedBingo,
        totalPending: session.leakTotalPending ?? 1,
      }
    : undefined;
  return forgePayloadFromSnapshot(session.current, {
    gameId: session.id,
    puzzleNumber: session.puzzleNumber,
    dateKey: session.dateKey,
    isDaily: session.isDaily,
    difficulty: session.puzzle.difficulty,
    brief: session.puzzle.brief,
    kwg: getKwgLexicon(dict),
    leakMeta,
  });
}

export type ForgePreviewOutcome =
  | { kind: "expired" }
  | { kind: "ok"; preview: ForgePreview };

export function previewForgeSession(
  gameId: string,
  tilesPlaced: unknown,
): ForgePreviewOutcome {
  const session = getForgeSession(gameId);
  if (!session) return { kind: "expired" };
  return {
    kind: "ok",
    preview: previewForgePlacement({
      snapshot: session.current,
      kwg: getKwgLexicon(session.leak?.dictionary ?? "CSW24"),
      tilesPlaced,
    }),
  };
}

export type ForgePlayOutcome =
  | { kind: "expired" }
  | { kind: "illegal"; error: string }
  | {
      kind: "ok";
      game: ForgeGamePayload;
      events: Extract<ForgeMoveResult, { kind: "ok" }>["events"];
      leakId?: string;
    };

export function playForgeSession(
  gameId: string,
  tilesPlaced: unknown,
  pass: boolean,
): ForgePlayOutcome {
  const session = getForgeSession(gameId);
  if (!session) return { kind: "expired" };

  const kwg = getKwgLexicon(session.leak?.dictionary ?? "CSW24");
  const result = session.leak
    ? playPersonalLeakMove({
        snapshot: session.current,
        kwg,
        leak: session.leak,
        tilesPlaced,
        pass,
      })
    : playPlayerMove({
        snapshot: session.current,
        kwg,
        tilesPlaced,
        pass,
      });
  if (result.kind === "illegal") {
    return { kind: "illegal", error: result.error };
  }

  session.current = result.snapshot;
  session.updatedAt = Date.now();

  return {
    kind: "ok",
    game: forgeGamePayload(session),
    events: result.events,
    ...(session.leak ? { leakId: session.leak.id } : {}),
  };
}

export function forgeSolutionForSession(gameId: string): ForgeSolution | null {
  const session = getForgeSession(gameId);
  return session ? session.puzzle.solution : null;
}
