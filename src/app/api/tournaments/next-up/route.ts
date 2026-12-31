import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getNextUpForUser } from "@/server/tournamentStore";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trns_nextup::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  const nextUp = await getNextUpForUser(user?.id);
  return NextResponse.json({ nextUp }, { headers: { "Cache-Control": "no-store" } });
}
