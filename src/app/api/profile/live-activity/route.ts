import { NextRequest, NextResponse } from "next/server";
import { api } from "../../../../../convex/_generated/api";
import { convexMutation } from "@/server/convex";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/**
 * Register / update a device's active lock-screen game activity (iOS ActivityKit
 * push token, or Android live notification tag), or end it.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`live-activity::${user.id}::${ip}`, 60, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many changes. Slow down." }, { status: 429 });
  let body: Record<string, unknown>;
  try {
    body = ((await readJsonBody(req, 12_288)) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
  const gameId = typeof body.gameId === "string" ? body.gameId.trim() : "";
  const activityId = typeof body.activityId === "string" ? body.activityId.trim() : "";
  const platform = body.platform === "ios" || body.platform === "android" ? body.platform : null;
  if (!deviceId || !gameId || !activityId || !platform) {
    return NextResponse.json({ error: "Invalid activity registration." }, { status: 400 });
  }
  const pushToken = typeof body.pushToken === "string" && body.pushToken.trim() ? body.pushToken.trim() : undefined;
  const pushEnvironment =
    body.pushEnvironment === "sandbox" || body.pushEnvironment === "production"
      ? body.pushEnvironment
      : undefined;
  const viewingAs = body.viewingAs === "watching" || body.viewingAs === "playing" ? body.viewingAs : undefined;
  await convexMutation(api.push.registerLiveActivity, {
    userId: user.id,
    deviceId,
    gameId,
    activityId,
    platform,
    ...(pushToken ? { pushToken } : {}),
    ...(pushEnvironment ? { pushEnvironment } : {}),
    ...(viewingAs ? { viewingAs } : {}),
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  let deviceId = new URL(req.url).searchParams.get("deviceId") || "";
  let gameId: string | undefined = new URL(req.url).searchParams.get("gameId") || undefined;
  let activityId: string | undefined = new URL(req.url).searchParams.get("activityId") || undefined;
  if (!deviceId) {
    try {
      const body = ((await readJsonBody(req, 2_048)) ?? {}) as {
        deviceId?: unknown;
        gameId?: unknown;
        activityId?: unknown;
      };
      if (typeof body.deviceId === "string") deviceId = body.deviceId;
      if (typeof body.gameId === "string") gameId = body.gameId;
      if (typeof body.activityId === "string") activityId = body.activityId;
    } catch {
      // ignore
    }
  }
  if (!deviceId) return NextResponse.json({ error: "deviceId required." }, { status: 400 });
  await convexMutation(api.push.endLiveActivity, {
    userId: user.id,
    deviceId,
    ...(gameId ? { gameId } : {}),
    ...(activityId ? { activityId } : {}),
  });
  return NextResponse.json({ ok: true });
}
