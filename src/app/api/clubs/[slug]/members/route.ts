import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { setClubMemberRole, setClubMemberStatus } from "@/server/clubStore";

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_members::${user.id}::${ip}`, 60, 60_000);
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
  const targetUserId = String(body.userId || "");
  if (!targetUserId) return NextResponse.json({ error: "Missing userId." }, { status: 400 });

  if (body.action === "approve") {
    const res = await setClubMemberStatus(slug, user, targetUserId, "active");
    if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not approve member." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "ban" || body.action === "remove") {
    const res = await setClubMemberStatus(slug, user, targetUserId, "banned");
    if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not update member." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "promote" || body.action === "demote") {
    const role = body.action === "promote" ? "director" : "member";
    const res = await setClubMemberRole(slug, user, targetUserId, role);
    if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not update role." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
