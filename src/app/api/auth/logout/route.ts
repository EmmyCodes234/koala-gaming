import { NextRequest, NextResponse } from "next/server";
import { revokeSessionToken, SESSION_COOKIE_NAME } from "@/server/authStore";
import { isHttpsRequest, isSameOriginRequest } from "@/server/httpAuth";

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  await revokeSessionToken(token);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req) || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
