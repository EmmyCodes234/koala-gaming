import { NextRequest, NextResponse } from "next/server";
import { getUserByHandle, listRegisteredPlayers, type PublicUser } from "@/server/authStore";
import { getCurrentUser } from "@/server/httpAuth";

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("q") ?? "").trim().replace(/^@/, "");
  const q = raw.toLowerCase();
  const user = await getCurrentUser();

  const registered = await listRegisteredPlayers(user?.id);
  const seen = new Set<string>();
  const players: PublicUser[] = [];

  if (q.length >= 2) {
    const exact = await getUserByHandle(q);
    if (
      exact &&
      exact.id !== user?.id &&
      !exact.isGuest &&
      !exact.handle.toLowerCase().startsWith("guest_")
    ) {
      players.push(exact);
      seen.add(exact.id);
    }
  }

  for (const player of registered) {
    if (seen.has(player.id)) continue;
    if (
      q &&
      !player.handle.toLowerCase().includes(q) &&
      !player.fullName.toLowerCase().includes(q)
    ) {
      continue;
    }
    players.push(player);
    seen.add(player.id);
    if (players.length >= 8) break;
  }

  return NextResponse.json(
    { players: players.slice(0, 8) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
