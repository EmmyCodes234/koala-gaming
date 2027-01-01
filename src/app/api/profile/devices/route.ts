import { NextRequest, NextResponse } from "next/server";
import { api } from "../../../../../convex/_generated/api";
import { convexMutation } from "@/server/convex";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/**
 * Register / refresh / unregister a mobile install with the push system.
 * Tokens are native APNs (iOS) or FCM (Android) device tokens.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`push-device::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many changes. Slow down." }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = ((await readJsonBody(req, 16_384)) ?? {}) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
  const platform = body.platform === "ios" || body.platform === "android" ? body.platform : null;
  if (!deviceId || deviceId.length > 160 || !platform) {
    return NextResponse.json({ error: "Invalid device registration." }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token.trim() : undefined;
  if (token !== undefined && token.length > 4096) {
    return NextResponse.json({ error: "Invalid push token." }, { status: 400 });
  }
  const optionalString = (key: string, max: number) => {
    const value = body[key];
    return typeof value === "string" ? value.trim().slice(0, max) : undefined;
  };
  const optionalBool = (key: string) => (typeof body[key] === "boolean" ? (body[key] as boolean) : undefined);
  const envRaw = optionalString("pushEnvironment", 16);

  await convexMutation(api.push.registerDevice, {
    userId: user.id,
    deviceId,
    platform,
    ...(token !== undefined ? { pushToken: token } : {}),
    ...(envRaw === "sandbox" || envRaw === "production" ? { pushEnvironment: envRaw } : {}),
    ...(optionalString("liveActivityStartToken", 4096) !== undefined
      ? { liveActivityStartToken: optionalString("liveActivityStartToken", 4096) }
      : {}),
    ...(optionalString("appVersion", 64) !== undefined ? { appVersion: optionalString("appVersion", 64) } : {}),
    ...(optionalString("timezone", 80) !== undefined ? { timezone: optionalString("timezone", 80) } : {}),
    ...(optionalString("locale", 24) !== undefined ? { locale: optionalString("locale", 24) } : {}),
    ...(optionalBool("notificationsEnabled") !== undefined
      ? { notificationsEnabled: optionalBool("notificationsEnabled") }
      : {}),
    ...(optionalBool("liveActivitiesEnabled") !== undefined
      ? { liveActivitiesEnabled: optionalBool("liveActivitiesEnabled") }
      : {}),
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  let deviceId = new URL(req.url).searchParams.get("deviceId") || "";
  if (!deviceId) {
    try {
      const body = ((await readJsonBody(req, 2_048)) ?? {}) as { deviceId?: unknown };
      if (typeof body.deviceId === "string") deviceId = body.deviceId;
    } catch {
      // ignore
    }
  }
  if (!deviceId) return NextResponse.json({ error: "deviceId required." }, { status: 400 });
  await convexMutation(api.push.unregisterDevice, { userId: user.id, deviceId });
  return NextResponse.json({ ok: true });
}
