import { NextRequest, NextResponse } from "next/server";
import { getUserByHandle } from "@/server/authStore";
import { getPlayerActivitySnapshot } from "@/server/gameStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/**
 * Public player card data: the registered identity plus what they are doing
 * right now. Guests and bots never have a public profile, so they 404.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ handle: string }> },
) {
  const { handle } = await context.params;
  const ip = getClientIp(req);
  const limited = rateLimit(`player-card::${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const player = await getUserByHandle(handle).catch(() => null);
  if (!player || player.isGuest || player.handle.toLowerCase().startsWith("guest_")) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  const activity = await getPlayerActivitySnapshot(player.id, player.online).catch(() => ({
    online: player.online,
    activity: { kind: "idle" as const },
  }));

  return NextResponse.json(
    { player, activity },
    { headers: { "Cache-Control": "no-store" } },
  );
}
