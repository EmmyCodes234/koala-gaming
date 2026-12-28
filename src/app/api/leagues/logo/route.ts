import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { attachTeamLogo, signTeamLogoUpload } from "@/server/leagueStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

type LogoBody = { action?: unknown; storageId?: unknown };

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user || user.isGuest) {
    return NextResponse.json(
      { ok: false, error: "Log in with a registered Koala account to upload your team logo." },
      { status: 401 },
    );
  }
  const limited = rateLimit(`league_logo::${user.id}::${getClientIp(req)}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, error: "Slow down — too many attempts." }, { status: 429 });
  }

  let body: LogoBody;
  try {
    body = (await readJsonBody<LogoBody>(req, 8_192)) ?? {};
  } catch (e) {
    if (e instanceof BodyTooLargeError) {
      return NextResponse.json({ ok: false, error: "Request too large." }, { status: 413 });
    }
    if (e instanceof InvalidJsonError) {
      return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
    }
    throw e;
  }

  if (body.action === "sign") {
    const url = await signTeamLogoUpload(user);
    return NextResponse.json({ ok: true, url });
  }
  if (body.action === "attach") {
    const res = await attachTeamLogo(user, body.storageId);
    return NextResponse.json(res, { status: res.ok ? 200 : 400 });
  }
  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
