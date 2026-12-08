import { NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getPublicTournamentSnapshot } from "@/server/tournamentStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const ip = getClientIp(req);
  const limited = rateLimit(`pub_trn_one::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const { slug } = await context.params;
  const tournament = await getPublicTournamentSnapshot(slug);
  if (!tournament) {
    return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
  }
  return NextResponse.json(
    { tournament },
    {
      headers: {
        "Cache-Control": "public, max-age=15",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
