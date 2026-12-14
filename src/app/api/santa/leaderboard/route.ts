import { NextResponse } from "next/server";
import { getSantaLeaderboard } from "@/server/santa";

export const runtime = "nodejs";

/** Public Santa leaderboard (named-bot prize standings). */
export async function GET() {
  try {
    const leaderboard = await getSantaLeaderboard(50);
    return NextResponse.json({ leaderboard }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
