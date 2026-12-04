import { NextRequest, NextResponse } from "next/server";
import {
  changeUserPassword,
  revokeAllUserSessions,
  SESSION_COOKIE_NAME,
} from "@/server/authStore";
import { attachSessionCookie, getCurrentUser, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`security::${user.id}::${ip}`, 10, 10 * 60 * 1000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many security attempts. Wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)) } },
    );
  }

  try {
    const body = (await readJsonBody<{
      action?: unknown;
      currentPassword?: unknown;
      newPassword?: unknown;
    }>(req, 4_096)) ?? {};

    const isHttps = isHttpsRequest(req);

    if (body.action === "revoke_all_sessions") {
      await revokeAllUserSessions(user.id);
      const response = NextResponse.json({ ok: true, signedOut: true });
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps || process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      return response;
    }

    if (body.action === "change_password") {
      const res = await changeUserPassword(
        user.id,
        typeof body.currentPassword === "string" ? body.currentPassword : "",
        typeof body.newPassword === "string" ? body.newPassword : "",
      );
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      const response = NextResponse.json({ ok: true });
      return attachSessionCookie(response, res.token, isHttps);
    }

    return NextResponse.json({ error: "Unsupported security action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
