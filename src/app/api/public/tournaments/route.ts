import { NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getPublicTournamentsList } from "@/server/tournamentStore";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`pub_trns::${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const tournaments = await getPublicTournamentsList();
  return NextResponse.json(
    { tournaments },
    {
      headers: {
        "Cache-Control": "public, max-age=15",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
