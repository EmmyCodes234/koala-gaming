import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { postClubMessage } from "@/server/clubStore";

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_msg::${user.id}::${ip}`, 60, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  let body: any = {};
  try {
    body = (await readJsonBody<any>(req, 4 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
  const res = await postClubMessage(slug, user, String(body.body ?? ""));
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not post message." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
