import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { joinClub } from "@/server/clubStore";

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in to join this club." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_join::${user.id}::${ip}`, 40, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const res = await joinClub(slug, user);
  if (!res.ok) {
    const status = res.error === "NOT_FOUND" ? 404 : res.error === "BANNED" ? 403 : 400;
    return NextResponse.json({ error: res.error ?? "Could not join club." }, { status });
  }
  return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
}
