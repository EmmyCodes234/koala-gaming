import { NextRequest, NextResponse } from "next/server";
import {
  completePasswordReset,
  validatePasswordResetToken,
} from "@/server/authStore";
import { sendKoalaEmailBackground } from "@/server/email/resend";
import { buildSecurityAlertEmail } from "@/server/email/templates";
import { attachSessionCookie, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  const check = await validatePasswordResetToken(code);
  if (!check.valid) {
    return NextResponse.json(
      { valid: false, reason: check.reason },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json(
    { valid: true, handle: check.handle },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`reset-pw::${ip}`, 10, 15 * 60 * 1000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes and try again." },
      { status: 429 },
    );
  }

  try {
    const body =
      (await readJsonBody<{
        code?: unknown;
        newPassword?: unknown;
        confirmPassword?: unknown;
      }>(req, 2_048)) ?? {};

    const code = typeof body.code === "string" ? body.code : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    const confirmPassword =
      typeof body.confirmPassword === "string" ? body.confirmPassword : "";

    if (newPassword !== confirmPassword) {
      return NextResponse.json({ error: "Passwords do not match." }, { status: 400 });
    }

    const res = await completePasswordReset(code, newPassword);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    if (res.user.email) {
      const msg = buildSecurityAlertEmail({
        fullName: res.user.fullName,
        handle: res.user.handle,
        kind: "password_reset",
      });
      sendKoalaEmailBackground({
        to: res.user.email,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
    }

    const response = NextResponse.json({ ok: true, user: res.user, token: res.token });
    return attachSessionCookie(response, res.token, isHttpsRequest(req));
  } catch {
    return NextResponse.json({ error: "Invalid reset request." }, { status: 400 });
  }
}
