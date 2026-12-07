import { NextRequest, NextResponse } from "next/server";
import { getUserPersonalLeaks, recordUserLeakAttempt } from "@/server/authStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  createForgeSession,
  createLeakForgeSession,
  forgeGamePayload,
  forgeSolutionForSession,
  playForgeSession,
  previewForgeSession,
} from "@/server/trainingPuzzle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function readSeed(raw: string | null): number {
  if (!raw) return (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.floor(parsed) >>> 0;
}

function readStars(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(5, Math.floor(parsed)));
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `forge-get::${user.id}::${ip}` : `forge-get::guest::${ip}`,
    user ? 12 : 6,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many puzzle requests. Give the forge a moment." },
      { status: 429 },
    );
  }

  const rawMode = req.nextUrl.searchParams.get("mode");
  const mode = rawMode === "practice" ? "practice" : rawMode === "leaks" ? "leaks" : "daily";
  const seed = readSeed(req.nextUrl.searchParams.get("seed"));
  const minStars = readStars(req.nextUrl.searchParams.get("stars"));

  if (mode === "leaks") {
    if (!user || user.isGuest) {
      return NextResponse.json(
        { needsAuth: true, error: "Sign in to drill missed plays from your real matches." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    const leaks = await getUserPersonalLeaks(user.id);
    if (leaks.length === 0) {
      return NextResponse.json(
        { emptyLeaks: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const requestedGameId = (req.nextUrl.searchParams.get("game") ?? "").trim();
    const skipId = (req.nextUrl.searchParams.get("skip") ?? "").trim();
    const chosen =
      (requestedGameId ? leaks.find((l) => l.gameId === requestedGameId) : undefined) ??
      (skipId ? leaks.find((l) => l.id !== skipId) : undefined) ??
      leaks[seed % leaks.length];
    const idx = Math.max(0, leaks.findIndex((l) => l.id === chosen.id)) + 1;
    const session = createLeakForgeSession(chosen, leaks.length, idx);
    return NextResponse.json(
      { game: forgeGamePayload(session) },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const session = createForgeSession({ mode, seed, minStars });
    if (!session) {
      return NextResponse.json(
        { error: "The forge could not build this position. Try another seed." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { game: forgeGamePayload(session) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "The forge is busy. Try again in a moment." },
      { status: 503 },
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `forge-post::${user.id}::${ip}` : `forge-post::guest::${ip}`,
    user ? 60 : 30,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many moves. Slow down and read the board." },
      { status: 429 },
    );
  }

  let body: {
    gameId?: string;
    action?: string;
    tilesPlaced?: unknown;
  } = {};
  try {
    body =
      (await readJsonBody<{
        gameId?: string;
        action?: string;
        tilesPlaced?: unknown;
      }>(req, 12_000)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid move." }, { status: 400 });
  }

  const gameId = typeof body.gameId === "string" ? body.gameId : "";
  if (!gameId) {
    return NextResponse.json({ error: "Start a position first." }, { status: 400 });
  }

  if (body.action === "solution") {
    const solution = forgeSolutionForSession(gameId);
    if (!solution) {
      return NextResponse.json(
        { error: "That position has expired. Start a fresh one." },
        { status: 404 },
      );
    }
    return NextResponse.json({ solution }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "preview") {
    if (!Array.isArray(body.tilesPlaced)) {
      return NextResponse.json({ error: "Place a tile first." }, { status: 400 });
    }
    const outcome = previewForgeSession(gameId, body.tilesPlaced);
    if (outcome.kind === "expired") {
      return NextResponse.json(
        { error: "That position has expired. Start a fresh one." },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { preview: outcome.preview },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const pass = body.action === "pass";
  if (!pass && !Array.isArray(body.tilesPlaced)) {
    return NextResponse.json({ error: "Place a move first, or pass." }, { status: 400 });
  }

  const outcome = playForgeSession(gameId, body.tilesPlaced, pass);
  if (outcome.kind === "expired") {
    return NextResponse.json(
      { error: "That position has expired. Start a fresh one." },
      { status: 404 },
    );
  }
  if (outcome.kind === "illegal") {
    return NextResponse.json({ error: outcome.error }, { status: 400 });
  }

  if (outcome.leakId && user && !user.isGuest && (outcome.events.status === "won" || outcome.events.status === "lost")) {
    await recordUserLeakAttempt(user.id, outcome.leakId, outcome.events.status === "won").catch(() => {
      // Non-fatal if user leak counter update races
    });
  }

  return NextResponse.json(
    { game: outcome.game, events: outcome.events },
    { headers: { "Cache-Control": "no-store" } },
  );
}
