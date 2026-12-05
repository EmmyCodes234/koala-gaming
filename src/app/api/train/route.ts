import { NextRequest, NextResponse } from "next/server";
import { getUtcDateKey } from "@/lib/dailyUtils";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  getDailyTrainingEntry,
  getPracticeTrainingEntry,
  getTrainingEntryById,
  gradeTrainingEntry,
  trainingPayload,
} from "@/server/trainingPuzzle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `train-get::${user.id}::${ip}` : `train-get::guest::${ip}`,
    user ? 12 : 6,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many puzzle requests. Give the forge a moment." },
      { status: 429 },
    );
  }

  const mode = req.nextUrl.searchParams.get("mode") === "practice" ? "practice" : "daily";
  const dateKey = getUtcDateKey();
  const minStars = readStars(req.nextUrl.searchParams.get("stars"));

  try {
    const entry =
      mode === "practice"
        ? getPracticeTrainingEntry(
            readSeed(req.nextUrl.searchParams.get("seed")),
            minStars,
          )
        : getDailyTrainingEntry(dateKey);

    if (!entry) {
      return NextResponse.json(
        { error: "The forge could not build this position. Try another seed." },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { puzzle: trainingPayload(entry) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "The forge is busy. Try again in a moment." },
      { status: 503 },
    );
  }
}

function readSeed(raw: string | null): number {
  if (!raw) {
    // A fresh practice puzzle when the client did not ask for a specific one.
    return (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.floor(parsed) >>> 0;
}

function readStars(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(5, Math.floor(parsed)));
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `train-post::${user.id}::${ip}` : `train-post::guest::${ip}`,
    user ? 40 : 20,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many answers. Slow down and read the board." },
      { status: 429 },
    );
  }

  let body: { id?: string; optionKey?: string; rackGuess?: unknown } = {};
  try {
    body =
      (await readJsonBody<{ id?: string; optionKey?: string; rackGuess?: unknown }>(
        req,
        8_000,
      )) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid answer." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  const optionKey = typeof body.optionKey === "string" ? body.optionKey : "";
  if (!id || !optionKey) {
    return NextResponse.json({ error: "Pick a play first." }, { status: 400 });
  }

  try {
    const entry = getTrainingEntryById(id);
    if (!entry) {
      return NextResponse.json(
        { error: "That puzzle has expired. Load a fresh one." },
        { status: 404 },
      );
    }

    const result = gradeTrainingEntry(entry, optionKey, body.rackGuess);
    if (!result) {
      return NextResponse.json(
        { error: "That play is not part of this puzzle." },
        { status: 400 },
      );
    }
    return NextResponse.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "That puzzle has expired. Load a fresh one." },
      { status: 503 },
    );
  }
}
