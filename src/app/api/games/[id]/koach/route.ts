import { NextRequest, NextResponse } from "next/server";
import { getStoredGameById } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { runKoachForGame } from "@/server/koach/coach";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const { id } = await context.params;
  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `koach::${user.id}::${ip}` : `koach::guest::${ip}`,
    user ? 12 : 5,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many Koach requests. Give him a breather." },
      { status: 429 },
    );
  }

  const game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  let body: { seat?: unknown } = {};
  try {
    body = (await readJsonBody<{ seat?: unknown }>(req, 512)) ?? {};
  } catch {
    body = {};
  }
  const requestedSeat: 0 | 1 | null =
    body.seat === 0 ? 0 : body.seat === 1 ? 1 : null;

  const result = await runKoachForGame({
    game,
    requestedSeat,
    currentUserId: user?.id ?? null,
  });

  if (!result.eligible) {
    return NextResponse.json(
      {
        eligible: false,
        reason: result.reason,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      eligible: true,
      cached: result.cached,
      seatIndex: result.seatIndex,
      analysis: result.analysis,
      message: result.message ?? null,
      savedLeaksCount: result.savedLeaksCount,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
