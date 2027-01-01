import { NextRequest, NextResponse } from "next/server";
import { api } from "../../../../../convex/_generated/api";
import { convexMutation } from "@/server/convex";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/** Lightweight presence heartbeat: lets push skip turns for a room already open. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`presence::${user.id}::${ip}`, 180, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Slow down." }, { status: 429 });
  let body: { deviceId?: unknown; activeGameId?: unknown };
  try {
    body = ((await readJsonBody(req, 2_048)) ?? {}) as { deviceId?: unknown; activeGameId?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
  if (!deviceId) return NextResponse.json({ error: "deviceId required." }, { status: 400 });
  const activeGameId =
    typeof body.activeGameId === "string" && body.activeGameId.trim()
      ? body.activeGameId.trim().slice(0, 120)
      : "";
  await convexMutation(api.push.updatePresence, {
    userId: user.id,
    deviceId,
    activeGameId,
  });
  return NextResponse.json({ ok: true });
}
