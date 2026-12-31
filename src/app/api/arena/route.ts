import { NextResponse } from "next/server";
import { getArenaHeadToHead } from "@/server/gameStore";

export const dynamic = "force-dynamic";

/** Public all-time Santa vs Dropbear record + live board state (mobile Arena). */
export async function GET() {
  try {
    const data = await getArenaHeadToHead();
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 });
  }
}
