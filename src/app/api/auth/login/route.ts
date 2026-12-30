import { NextRequest, NextResponse } from "next/server";
import { loginWithHandle } from "@/server/authStore";
import { attachSessionCookie, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  try {
    const ip = getClientIp(req);
    const limited = rateLimit(`login::${ip}`, 30, 10 * 60 * 1000);
    if (!limited.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)) } },
      );
    }

    const body = (await readJsonBody<{ handle?: string; password?: string }>(req, 2_048)) ?? {};
    const res = await loginWithHandle(body.handle ?? "", body.password ?? "", ip);
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error },
        { status: res.rateLimited ? 429 : 401 },
      );
    }
    const response = NextResponse.json({ user: res.user, token: res.token });
    return attachSessionCookie(response, res.token, isHttpsRequest(req));
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: "Invalid login payload." }, { status: 400 });
    }
    return NextResponse.json({ error: "Authentication service unavailable." }, { status: 503 });
  }
}
