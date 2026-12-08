import { NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getDirectorPublicRecord } from "@/server/tournamentStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ handle: string }> },
) {
  const ip = getClientIp(req);
  const limited = rateLimit(`dir_rec::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const { handle } = await context.params;
  const record = await getDirectorPublicRecord(decodeURIComponent(handle));
  if (!record) {
    return NextResponse.json({ error: "Director not found." }, { status: 404 });
  }
  return NextResponse.json({ record }, { headers: { "Cache-Control": "no-store" } });
}
