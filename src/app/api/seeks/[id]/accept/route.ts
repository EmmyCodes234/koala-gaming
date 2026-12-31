import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { acceptOpenSeek } from "@/server/seekStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) {
    return NextResponse.json(
      {
        error: user?.isGuest
          ? "Create a free account to join rated open seeks."
          : "Sign in to join an open table.",
      },
      { status: 401 },
    );
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`seekaccept::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const { id } = await context.params;
  const res = await acceptOpenSeek(id, user);
  if (!res.ok) {
    // 409 Conflict if already claimed/cancelled, 400 otherwise.
    const status = /claimed|cancelled|own/.test(res.error) ? 409 : 400;
    return NextResponse.json({ error: res.error }, { status });
  }
  return NextResponse.json({ gameId: res.gameId });
}
