import { NextRequest, NextResponse } from "next/server";
import {
  changeUserPassword,
  revokeAllUserSessions,
  SESSION_COOKIE_NAME,
} from "@/server/authStore";
import { sendKoalaEmailBackground } from "@/server/email/resend";
import { buildSecurityAlertEmail } from "@/server/email/templates";
import { attachSessionCookie, getCurrentUser, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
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
      confirmPassword?: unknown;
    }>(req, 4_096)) ?? {};

    const isHttps = isHttpsRequest(req);

    if (body.action === "revoke_all_sessions") {
      await revokeAllUserSessions(user.id);
      if (user.email) {
        const msg = buildSecurityAlertEmail({
          fullName: user.fullName,
          handle: user.handle,
          kind: "signed_out_everywhere",
        });
        sendKoalaEmailBackground({
          to: user.email,
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
        });
      }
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
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      const confirmPassword =
        typeof body.confirmPassword === "string" ? body.confirmPassword : "";
      if (body.confirmPassword !== undefined && newPassword !== confirmPassword) {
        return NextResponse.json({ error: "New passwords do not match." }, { status: 400 });
      }
      const res = await changeUserPassword(user.id, currentPassword, newPassword);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      if (res.user.email) {
        const msg = buildSecurityAlertEmail({
          fullName: res.user.fullName,
          handle: res.user.handle,
          kind: "password_changed",
        });
        sendKoalaEmailBackground({
          to: res.user.email,
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
        });
      }
      const response = NextResponse.json({ ok: true, token: res.token });
      return attachSessionCookie(response, res.token, isHttps);
    }

    return NextResponse.json({ error: "Unsupported security action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
