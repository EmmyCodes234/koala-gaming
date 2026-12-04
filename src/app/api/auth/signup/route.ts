import { NextRequest, NextResponse } from "next/server";
import { createUserAccount } from "@/server/authStore";
import { sendKoalaEmailBackground } from "@/server/email/resend";
import { buildWelcomeEmail } from "@/server/email/templates";
import { attachSessionCookie, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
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

    const response = NextResponse.json({ user: res.user });
    return attachSessionCookie(response, res.token, isHttpsRequest(req));
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: "Invalid signup request." }, { status: 400 });
    }
    return NextResponse.json({ error: "Registration service unavailable." }, { status: 503 });
  }
}
