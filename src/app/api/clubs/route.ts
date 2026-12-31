import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { createClub, listClubs, listMyClubs } from "@/server/clubStore";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`clubs_list::${ip}`, 180, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const user = await getCurrentUser(req);
  const mine = req.nextUrl.searchParams.get("mine") === "1";
  const clubs = mine && user ? await listMyClubs(user.id) : await listClubs();
  return NextResponse.json({ clubs }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in to create a club." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`clubs_create::${user.id}::${ip}`, 10, 60_000);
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
  try {
    const res = await createClub(user, body);
    if (!res.created) return NextResponse.json({ error: "A club with that name already exists.", club: res.club }, { status: 409 });
    return NextResponse.json({ club: res.club }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not create club.";
    if (msg === "SIGN_IN_REQUIRED") return NextResponse.json({ error: "Sign in to create a club." }, { status: 401 });
    if (msg === "CLUB_NAME_TOO_SHORT") return NextResponse.json({ error: "Club name must be at least 3 characters." }, { status: 400 });
    return NextResponse.json({ error: "Could not create club." }, { status: 500 });
  }
}
