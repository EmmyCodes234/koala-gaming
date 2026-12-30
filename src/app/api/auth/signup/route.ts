import { NextRequest, NextResponse } from "next/server";
import { createUserAccount, revokeSessionToken, SESSION_COOKIE_NAME } from "@/server/authStore";
import { sendKoalaEmailBackground } from "@/server/email/resend";
import { buildWelcomeEmail } from "@/server/email/templates";
import { migrateGuestGames } from "@/server/gameStore";
import { attachSessionCookie, getCurrentUser, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  try {
    const ip = getClientIp(req);
    const limited = rateLimit(`signup::${ip}`, 5, 60 * 60 * 1000);
    if (!limited.allowed) {
      return NextResponse.json(
        { error: "Too many signups. Try again later." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)) } },
      );
    }

    const body = (await readJsonBody<{
      handle?: string;
      fullName?: string;
      email?: string;
      countryCode?: string;
      password?: string;
      confirmPassword?: string;
    }>(req, 8_192)) ?? {};

    if ((body.password ?? "") !== (body.confirmPassword ?? "")) {
      return NextResponse.json({ error: "Passwords do not match." }, { status: 400 });
    }

    const existingViewer = await getCurrentUser().catch(() => null);

    const res = await createUserAccount({
      handle: body.handle ?? "",
      fullName: body.fullName ?? "",
      email: body.email ?? "",
      countryCode: body.countryCode ?? "NG",
      password: body.password ?? "",
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    if (existingViewer?.isGuest) {
      await migrateGuestGames(existingViewer.id, res.user).catch(() => null);
      const oldToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
      await revokeSessionToken(oldToken).catch(() => null);
    }

    const cleanEmail = (body.email ?? "").trim().toLowerCase();
    if (cleanEmail) {
      const msg = buildWelcomeEmail({
        fullName: res.user.fullName,
        handle: res.user.handle,
      });
      sendKoalaEmailBackground({
        to: cleanEmail,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
    }

    const response = NextResponse.json({ user: res.user, token: res.token });
    return attachSessionCookie(response, res.token, isHttpsRequest(req));
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: "Invalid signup request." }, { status: 400 });
    }
    return NextResponse.json({ error: "Registration service unavailable." }, { status: 503 });
  }
}
