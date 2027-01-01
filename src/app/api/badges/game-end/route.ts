import { NextRequest, NextResponse } from "next/server";
import { awardBadgesForFinishedGame } from "@/server/badges";
import { getStoredGameById } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";

/**
 * Awards the stat badges a just-finished game crossed, with a real earned
 * date. Called once by each seated player's result card. Missing the call is
 * harmless: the profile view backfills the same badges as retroactive.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const user = await getCurrentUser(req);
    if (!user) {
      return NextResponse.json({ badges: [] }, { status: 401 });
    }

    const ip = getClientIp(req);
    const limited = rateLimit(`badges_game_end::${user.id}::${ip}`, 20, 60_000);
    if (!limited.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Slow down." },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const gameId =
      body && typeof body === "object"
        ? (body as Record<string, unknown>).gameId
        : null;
    if (typeof gameId !== "string" || gameId.trim().length === 0) {
      return NextResponse.json({ error: "Missing game." }, { status: 400 });
    }

    const game = await getStoredGameById(gameId.trim());
    if (!game) {
      return NextResponse.json({ error: "Game not found." }, { status: 404 });
    }

    const badges = await awardBadgesForFinishedGame(user, game);
    return NextResponse.json(
      { badges },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
