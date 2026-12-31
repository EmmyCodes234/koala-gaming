import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getExportBundle, saveExportNamesAndMark } from "@/server/tournamentStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_exp_get::${ip}`, 120, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { slug } = await context.params;
  const res = await getExportBundle(slug, user);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
}

interface ExportBody {
  realNames?: Record<string, string>;
  format?: string;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_exp_post::${user.id}::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  let body: ExportBody;
  try {
    body = (await readJsonBody<ExportBody>(req, 16 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const { slug } = await context.params;
  const res = await saveExportNamesAndMark({
    slug,
    actor: user,
    realNames: body.realNames,
    format: body.format,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
