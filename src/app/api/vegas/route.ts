import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { createBout } from "@/server/vegasStore";

type CreateBody = {
  mode?: unknown;
  invitedHandle?: unknown;
  title?: unknown;
  description?: unknown;
  formatBestOf?: unknown;
  stakeNaira?: unknown;
  biggieValueNaira?: unknown;
  rated?: unknown;
  visibility?: unknown;
  scheduledStartAt?: unknown;
};

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user || user.isGuest) {
    return NextResponse.json(
      { ok: false, error: "Log in with a registered Koala account to create a bout." },
      { status: 401 },
    );
  }
  const limited = rateLimit(`vegas_create::${user.id}::${getClientIp(req)}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, error: "Slow down — too many attempts." }, { status: 429 });
  }
  let body: CreateBody;
  try {
    body = (await readJsonBody<CreateBody>(req, 16_384)) ?? {};
  } catch (e) {
    if (e instanceof BodyTooLargeError) return NextResponse.json({ ok: false, error: "Request too large." }, { status: 413 });
    if (e instanceof InvalidJsonError) return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
    throw e;
  }
  const res = await createBout(user, body);
  return NextResponse.json(res, { status: res.ok ? 201 : res.status });
}
