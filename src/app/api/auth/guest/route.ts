import { NextRequest, NextResponse } from "next/server";
import { createGuestAccount } from "@/server/authStore";
import { attachSessionCookie, getCurrentUser, isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const existing = await getCurrentUser(req);
  if (existing) {
    return NextResponse.json({ user: existing });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`guest::${ip}`, 15, 60 * 60 * 1000);
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many guest sessions from this connection. Create an account to continue." },
      { status: 429 },
    );
  }

  try {
    const { user, token } = await createGuestAccount();
    const res = NextResponse.json({ user, token });
    return attachSessionCookie(res, token, isHttpsRequest(req));
  } catch {
    return NextResponse.json({ error: "Could not start guest session." }, { status: 503 });
  }
}
