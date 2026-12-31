import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { clearClubLogo, getClubLogoUploadUrl, setClubLogo } from "@/server/clubStore";

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_logo::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  let body: any = {};
  try {
    body = (await readJsonBody<any>(req, 8 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const action = String(body.action ?? "");
  if (action === "prepare") {
    const res = await getClubLogoUploadUrl(slug, user);
    if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not prepare upload." }, { status: res.error === "FORBIDDEN" ? 403 : res.error === "NOT_FOUND" ? 404 : 400 });
    return NextResponse.json({ uploadUrl: res.uploadUrl }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "attach") {
    const storageId = String(body.storageId ?? "").trim();
    if (!storageId) return NextResponse.json({ error: "Missing storageId." }, { status: 400 });
    const res = await setClubLogo(slug, user, storageId);
    if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not save logo." }, { status: res.error === "FORBIDDEN" ? 403 : res.error === "NOT_FOUND" ? 404 : 400 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_logo::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const res = await clearClubLogo(slug, user);
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not clear logo." }, { status: res.error === "FORBIDDEN" ? 403 : res.error === "NOT_FOUND" ? 404 : 400 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
