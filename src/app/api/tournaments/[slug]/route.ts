import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  checkInSelf,
  finishTournament,
  getTournamentRoom,
  joinTournament,
  pairNextRound,
  publishTournament,
  withdrawFromTournament,
} from "@/server/tournamentStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const ip = getClientIp(req);
  const user = await getCurrentUser(req);
  const limited = rateLimit(`trn_room::${user?.id ?? `ip:${ip}`}`, 240, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const { slug } = await context.params;
  const room = await getTournamentRoom(slug, user?.id);
  if (!room) {
    return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
  }
  return NextResponse.json(room, { headers: { "Cache-Control": "no-store" } });
}

interface RoomActionBody {
  action?: "join" | "withdraw" | "check_in" | "publish" | "pair_next" | "finish";
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_act::${user.id}::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests. Slow down." }, { status: 429 });
  }

  let body: RoomActionBody;
  try {
    body = (await readJsonBody<RoomActionBody>(req, 4 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const { slug } = await context.params;

  if (body.action === "join") {
    const res = await joinTournament(slug, user);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(
      { ok: true, entry: res.entry, waitlisted: res.waitlisted },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "withdraw") {
    const res = await withdrawFromTournament(slug, user);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "check_in") {
    const res = await checkInSelf(slug, user);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "publish") {
    const res = await publishTournament(slug, user);
    if (!res.ok) {
      const status = /only the host|only a director|can publish/i.test(res.error) ? 403 : 409;
      return NextResponse.json({ error: res.error }, { status });
    }
    return NextResponse.json({ ok: true, tournament: res.tournament }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "pair_next") {
    const res = await pairNextRound(slug, user);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(
      { ok: true, round: res.round, tables: res.tables },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "finish") {
    const res = await finishTournament(slug, user);
    if (!res.ok) {
      const status = /only the host|only a director|can finish/i.test(res.error) ? 403 : 409;
      return NextResponse.json({ error: res.error }, { status });
    }
    return NextResponse.json({ ok: true, tournament: res.tournament }, { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
