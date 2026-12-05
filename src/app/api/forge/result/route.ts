import { NextRequest, NextResponse } from "next/server";
import { recordUserForgeResult } from "@/server/authStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `forge-result::${user.id}::${ip}` : `forge-result::guest::${ip}`,
    30,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many results. Slow down." }, { status: 429 });
  }

  if (!user || user.isGuest) {
    return NextResponse.json({ ok: true, guest: true });
  }

  let body: {
    won?: boolean;
    stars?: number;
    dateKey?: string;
    isDaily?: boolean;
  } = {};
  try {
    body = (await readJsonBody<typeof body>(req, 4_000)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid result." }, { status: 400 });
  }

  const stats = await recordUserForgeResult(user.id, {
    won: Boolean(body.won),
    stars:
      typeof body.stars === "number" && Number.isFinite(body.stars)
        ? Math.max(1, Math.min(5, Math.floor(body.stars)))
        : 1,
    dateKey: typeof body.dateKey === "string" ? body.dateKey : undefined,
    isDaily: Boolean(body.isDaily),
  });

  if (!stats) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }
  return NextResponse.json(
    { ok: true, stats },
    { headers: { "Cache-Control": "no-store" } },
  );
}
