import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { registerLeagueTeam, withdrawLeagueTeam } from "@/server/leagueStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

type RegisterBody = {
  teamName?: unknown;
  contact?: unknown;
  handles?: unknown;
};

async function requireCaptain(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return { error: NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 }) };
  }
  const user = await getCurrentUser();
  if (!user || user.isGuest) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Log in with a registered Koala account to register your team." },
        { status: 401 },
      ),
    };
  }
  return { user };
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  // Registration is open without an account: captains can stake interest
  // first and claim the team later by logging in as the captain.
  const sessionUser = await getCurrentUser().catch(() => null);
  const user = sessionUser && !sessionUser.isGuest ? sessionUser : null;

  const limited = rateLimit(`league_register::${user?.id ?? getClientIp(req)}::${getClientIp(req)}`, 10, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, error: "Slow down — too many attempts." }, { status: 429 });
  }

  let body: RegisterBody;
  try {
    body = (await readJsonBody<RegisterBody>(req, 16_384)) ?? {};
  } catch (e) {
    if (e instanceof BodyTooLargeError) {
      return NextResponse.json({ ok: false, error: "Request too large." }, { status: 413 });
    }
    if (e instanceof InvalidJsonError) {
      return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
    }
    throw e;
  }

  const res = await registerLeagueTeam(user, {
    teamName: body.teamName,
    contact: body.contact,
    handles: body.handles,
  });
  return NextResponse.json(res, { status: res.ok ? 201 : res.status });
}

export async function DELETE(req: NextRequest) {
  const gate = await requireCaptain(req);
  if ("error" in gate) return gate.error;
  const res = await withdrawLeagueTeam(gate.user);
  return NextResponse.json(res, { status: res.ok ? 200 : 404 });
}
