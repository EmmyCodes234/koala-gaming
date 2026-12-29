import { NextRequest, NextResponse } from "next/server";
import type { Id } from "@/../convex/_generated/dataModel";
import { getCurrentUser } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getBoutCentre } from "@/server/vegasStore";

/** Polling endpoint for the live Bout Centre (5s client ticks while in progress). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const token = req.nextUrl.searchParams.get("t") ?? undefined;
  const user = await getCurrentUser().catch(() => null);
  const ip = getClientIp(req);
  const limited = rateLimit(`vegas_centre::${user?.id ?? ip}::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Slow down." }, { status: 429 });
  }
  const data = await getBoutCentre(id as Id<"bouts">, user && !user.isGuest ? user.id : undefined, token);
  if (!data) return NextResponse.json({ error: "Bout not found." }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
