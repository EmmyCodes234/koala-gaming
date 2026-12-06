import { NextRequest, NextResponse } from "next/server";
import { getCanopyEvent } from "@/lib/canopy";
import {
  getCanopyProfileForUser,
  getCanopyStatus,
  joinCanopyQueue,
  leaveCanopyQueue,
} from "@/server/canopyStore";
import { getUserByHandle } from "@/server/authStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("summary") === "1") {
    return NextResponse.json(
      { event: getCanopyEvent() },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const handle = req.nextUrl.searchParams.get("handle");
  if (handle) {
    const profileUser = await getUserByHandle(handle);
    if (!profileUser) {
      return NextResponse.json({ error: "Player not found." }, { status: 404 });
    }
    return NextResponse.json(
      { profile: await getCanopyProfileForUser(profileUser.id) },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const user = await getCurrentUser();
  const status = await getCanopyStatus(user?.id);
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user || user.isGuest) {
    return NextResponse.json(
      { error: "Create an account to enter the Canopy." },
      { status: 401 },
    );
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`canopy::${user.id}::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests. Slow down." }, { status: 429 });
  }

  const result = await joinCanopyQueue(user);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  await leaveCanopyQueue(user.id);
  return NextResponse.json({ ok: true });
}
