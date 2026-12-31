import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { deleteClub, getClubRoom, updateClub } from "@/server/clubStore";
import { listTournamentsByClub } from "@/server/tournamentStore";

export async function GET(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const ip = getClientIp(req);
  const limited = rateLimit(`club_room::${ip}`, 240, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const user = await getCurrentUser(req);
  const room = await getClubRoom(slug, user?.id);
  if (!room) return NextResponse.json({ error: "Club not found." }, { status: 404 });
  const canSeeEvents =
    room.access === "owner" || room.access === "director" || room.access === "member" || (room.club.visibility === "public" && room.access !== "blocked");
  const tournaments = canSeeEvents ? await listTournamentsByClub(room.club.id, 20).catch(() => []) : [];
  return NextResponse.json({ ...room, tournaments }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_patch::${user.id}::${ip}`, 40, 60_000);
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
  const res = await updateClub(slug, user, body);
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not update club." }, { status: res.error === "FORBIDDEN" ? 403 : 400 });
  const room = await getClubRoom(slug, user.id);
  return NextResponse.json(room, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const { slug } = await context.params;
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`club_delete::${user.id}::${ip}`, 10, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const res = await deleteClub(slug, user);
  if (!res.ok) return NextResponse.json({ error: res.error ?? "Could not delete club." }, { status: res.error === "FORBIDDEN" ? 403 : res.error === "NOT_FOUND" ? 404 : 400 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
