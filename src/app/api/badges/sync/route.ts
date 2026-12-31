import { NextRequest, NextResponse } from "next/server";
import { syncAchievements } from "@/server/badges";
import { computeUserStats } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";

/**
 * Backfills stat-based badges for the signed-in player and returns the full
 * achievement list. Public profiles sync server-side while rendering; this is
 * the path for `/profile`, which is client-rendered from the auth context.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const user = await getCurrentUser(req);
    if (!user) {
      return NextResponse.json({ achievements: [] }, { status: 401 });
    }

    const ip = getClientIp(req);
    const limited = rateLimit(`badges_sync::${user.id}::${ip}`, 12, 60_000);
    if (!limited.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Slow down." },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    const stats = await computeUserStats(user.id).catch(() => null);
    const achievements = await syncAchievements(user, stats);

    return NextResponse.json(
      { achievements },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
