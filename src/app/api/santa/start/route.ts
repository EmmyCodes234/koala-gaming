import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { startSantaSeries } from "@/server/santa";

export const runtime = "nodejs";

/**
 * Opens today's door, or resumes the live game of a series already in
 * progress. One official series per UTC day; the series id is the guard, so
 * there is no separate attempt table to keep in sync.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Create a free account to face Santa." },
        { status: 401 },
      );
    }

    const ip = getClientIp(req);
    const limited = rateLimit(`santa_start::${user.id}::${ip}`, 10, 60_000);
    if (!limited.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Slow down." },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    const result = await startSantaSeries(user);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { gameId: result.gameId, resumed: Boolean(result.resumed) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
