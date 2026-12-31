import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { exportPlayerTournamentData } from "@/server/tournamentStore";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_mydata::${ip}`, 30, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const data = await exportPlayerTournamentData(user);
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="koala-${user.handle}-tournaments.json"`,
    },
  });
}
