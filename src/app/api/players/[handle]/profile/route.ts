import { NextRequest, NextResponse } from "next/server";
import { getUserByHandle } from "@/server/authStore";
import { syncAchievements } from "@/server/badges";
import {
  computeUserStats,
  getPlayerActivitySnapshot,
  listUserGameHistory,
} from "@/server/gameStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/**
 * Full public profile payload (mobile parity with the web /u/[handle] page):
 * identity + career stats + recent history + live activity + achievements.
 * Guests and bots have no public profile, so they 404.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ handle: string }> },
) {
  const { handle } = await context.params;
  const ip = getClientIp(req);
  const limited = rateLimit(`player-profile::${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const player = await getUserByHandle(handle).catch(() => null);
  if (!player || player.isGuest || player.handle.toLowerCase().startsWith("guest_")) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  const [stats, history, activity] = await Promise.all([
    computeUserStats(player.id).catch(() => null),
    listUserGameHistory(player.id, 24).catch(() => []),
    getPlayerActivitySnapshot(player.id, player.online).catch(() => null),
  ]);

  // Award any badges this player already qualifies for (web parity: profiles
  // backfill achievements on view).
  const achievements = await syncAchievements(player, stats).catch(
    () => player.achievements ?? [],
  );

  return NextResponse.json(
    { player: { ...player, achievements }, stats, history, activity },
    { headers: { "Cache-Control": "no-store" } },
  );
}
