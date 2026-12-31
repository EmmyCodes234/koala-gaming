import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { leaveClub } from "@/server/clubStore";

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_leave::${user.id}::${ip}`, 40, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const res = await leaveClub(slug, user);
  if (!res.ok) {
    const status = res.error === "NOT_FOUND" ? 404 : res.error === "OWNER_CANNOT_LEAVE" ? 400 : 400;
    return NextResponse.json({ error: res.error ?? "Could not leave club." }, { status });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
