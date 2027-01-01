import { NextRequest, NextResponse } from "next/server";
import { api } from "../../../../../convex/_generated/api";
import { convexMutation } from "@/server/convex";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/**
 * Register/unregister an Expo push token for the signed-in user (mobile).
 * Tokens live on the user record (never exposed via the public user shape).
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`push-token::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many changes. Slow down." }, { status: 429 });
  }

  let body: { token?: unknown; platform?: unknown };
  try {
    body = (await readJsonBody(req, 2_048)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const platform = body.platform === "ios" || body.platform === "android" ? body.platform : null;
  if (!token.startsWith("ExponentPushToken[") || token.length > 200 || !platform) {
    return NextResponse.json({ error: "Invalid push token." }, { status: 400 });
  }

  await convexMutation(api.users.update, {
    id: user.id,
    patch: { pushToken: token, pushPlatform: platform },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  await convexMutation(api.users.update, {
    id: user.id,
    patch: { pushToken: undefined, pushPlatform: undefined },
  });
  return NextResponse.json({ ok: true });
}
