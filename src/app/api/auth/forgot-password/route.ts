import { NextRequest, NextResponse } from "next/server";
import { requestPasswordReset } from "@/server/authStore";
import { getPublicSiteUrl, sendKoalaEmail } from "@/server/email/resend";
import { buildPasswordResetEmail } from "@/server/email/templates";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ipLimit = rateLimit(`forgot-pw::ip::${ip}`, 8, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests right now. Please wait a few minutes and try again." },
      { status: 429 },
    );
  }

  let identifier = "";
  try {
    const body = (await readJsonBody<{ identifier?: unknown; useSignedIn?: unknown }>(req, 1_024)) ?? {};
    if (body.useSignedIn === true) {
      const signedIn = await getCurrentUser(req);
      if (!signedIn) {
        return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
      }
      identifier = signedIn.email || signedIn.handle;
    } else if (typeof body.identifier === "string") {
      identifier = body.identifier.trim();
    }
  } catch {
    return NextResponse.json({ error: "Please enter a valid handle or email." }, { status: 400 });
  }

  if (!identifier || identifier.length > 120) {
    return NextResponse.json({ error: "Enter your Koala handle or email address." }, { status: 400 });
  }

  const idLimit = rateLimit(`forgot-pw::id::${identifier.toLowerCase()}`, 4, 15 * 60 * 1000);
  if (!idLimit.allowed) {
    return NextResponse.json(
      { error: "A reset link was recently requested. Please check your inbox or wait a few minutes." },
      { status: 429 },
    );
  }

  try {
    const res = await requestPasswordReset(identifier);
    if (res.created && res.user.email) {
      const resetUrl = `${getPublicSiteUrl()}/reset-password?code=${encodeURIComponent(res.rawToken)}`;
      const msg = buildPasswordResetEmail({
        fullName: res.user.fullName,
        handle: res.user.handle,
        resetUrl,
      });
      const sent = await sendKoalaEmail({
        to: res.user.email,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
      if (!sent.ok && !sent.skipped) {
        // 503 (not 502): Cloudflare replaces origin 502 responses with its own
        // HTML error page, so the JSON error never reaches the client.
        console.error(`[forgot-password] reset email failed for=${res.user.handle} error="${sent.error ?? "unknown"}"`);
        return NextResponse.json(
          { error: "Could not deliver the reset email right now. Please try again in a moment." },
          { status: 503 },
        );
      }
    }

    return NextResponse.json({
      ok: true,
      message: "If an account matches that handle or email, a reset link is on the way.",
    });
  } catch {
    return NextResponse.json(
      { error: "Password recovery is temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
}
