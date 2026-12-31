import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  cloneTournamentFromPast,
  getHostHouseRules,
  listHostPastTournaments,
  saveHostHouseRules,
} from "@/server/tournamentStore";
import type { HostHouseRules } from "@/lib/tournaments";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_hr_get::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  const [rules, pastEvents] = await Promise.all([
    getHostHouseRules(user?.id),
    user && !user.isGuest ? listHostPastTournaments(user.id) : Promise.resolve([]),
  ]);
  return NextResponse.json(
    { rules, pastEvents },
    { headers: { "Cache-Control": "no-store" } },
  );
}

interface HouseRulesBody {
  action?: "save_rules" | "clone_past";
  rules?: Partial<HostHouseRules>;
  sourceSlug?: string;
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) {
    return NextResponse.json(
      { error: "Create an account to save house rules." },
      { status: 401 },
    );
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_hr_post::${user.id}::${ip}`, 40, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  let body: HouseRulesBody;
  try {
    body = (await readJsonBody<HouseRulesBody>(req, 8 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  if (body.action === "clone_past") {
    if (!body.sourceSlug) {
      return NextResponse.json({ error: "Choose a past event to copy." }, { status: 400 });
    }
    const res = await cloneTournamentFromPast(user, body.sourceSlug);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json(
      { ok: true, tournament: res.tournament, diffLine: res.diffLine },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const res = await saveHostHouseRules(user, body.rules ?? {});
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(
    { ok: true, rules: res.rules },
    { headers: { "Cache-Control": "no-store" } },
  );
}
