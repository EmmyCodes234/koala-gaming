import { NextRequest, NextResponse } from "next/server";
import type { Id } from "@/../convex/_generated/dataModel";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  acceptBout,
  cancelBout,
  declineBout,
  editBout,
  regenerateInviteLink,
  startBout,
} from "@/server/vegasStore";

type ActionBody = {
  action?: unknown;
  token?: unknown;
  title?: unknown;
  description?: unknown;
  formatBestOf?: unknown;
  stakeNaira?: unknown;
  biggieValueNaira?: unknown;
  rated?: unknown;
  visibility?: unknown;
  scheduledStartAt?: unknown;
};

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user || user.isGuest) {
    return NextResponse.json(
      { ok: false, error: "Log in with a registered Koala account to act on this bout." },
      { status: 401 },
    );
  }
  const limited = rateLimit(`vegas_bout::${user.id}::${getClientIp(req)}`, 30, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, error: "Slow down — too many attempts." }, { status: 429 });
  }
  const { id } = await ctx.params;
  const boutId = id as Id<"bouts">;

  let body: ActionBody;
  try {
    body = (await readJsonBody<ActionBody>(req, 16_384)) ?? {};
  } catch (e) {
    if (e instanceof BodyTooLargeError) return NextResponse.json({ ok: false, error: "Request too large." }, { status: 413 });
    if (e instanceof InvalidJsonError) return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
    throw e;
  }

  switch (body.action) {
    case "accept": {
      const token = typeof body.token === "string" && body.token ? body.token : undefined;
      const res = await acceptBout(user, boutId, token);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }
    case "decline": {
      const res = await declineBout(user, boutId);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }
    case "cancel": {
      const res = await cancelBout(user, boutId);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }
    case "start": {
      const res = await startBout(user, boutId);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }
    case "regenerate-link": {
      const res = await regenerateInviteLink(user, boutId);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }
    case "edit": {
      const res = await editBout(user, boutId, {
        title: body.title,
        description: body.description,
        formatBestOf: body.formatBestOf,
        stakeNaira: body.stakeNaira,
        biggieValueNaira: body.biggieValueNaira,
        rated: body.rated,
        visibility: body.visibility,
        scheduledStartAt: body.scheduledStartAt,
      });
      return NextResponse.json(res, { status: res.ok ? 200 : (res.status ?? 400) });
    }
    default:
      return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
  }
}
