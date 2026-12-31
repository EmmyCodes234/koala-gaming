import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { listQrScorecards } from "@/server/tournamentStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_qr_cards::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const { slug } = await context.params;
  const res = await listQrScorecards(slug, user, req.nextUrl.origin);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ cards: res.cards }, { headers: { "Cache-Control": "no-store" } });
}
