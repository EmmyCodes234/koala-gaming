import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { deleteClubAnnouncement, postClubAnnouncement, updateClubAnnouncement } from "@/server/clubStore";

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_ann::${user.id}::${ip}`, 30, 60_000);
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
  const res = await postClubAnnouncement(slug, user, { title: String(body.title ?? ""), body: String(body.body ?? ""), pinned: body.pinned === true });
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not post announcement." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  const res = await deleteClubAnnouncement(slug, user, id);
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not delete announcement." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_ann::${user.id}::${ip}`, 30, 60_000);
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
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  const res = await updateClubAnnouncement(slug, user, id, { title: String(body.title ?? ""), body: String(body.body ?? ""), pinned: body.pinned === true });
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not update announcement." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
