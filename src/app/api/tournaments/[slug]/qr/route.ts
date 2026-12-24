import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getQrEntryContext, submitQrResult } from "@/server/tournamentStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_qr_get::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const { slug } = await context.params;
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const res = await getQrEntryContext(slug, token);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json(res.context, { headers: { "Cache-Control": "no-store" } });
}

interface QrSubmitBody {
  token?: string;
  tableId?: string;
  p1Score?: number;
  p2Score?: number;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const { slug } = await context.params;
  const body = (await req.json().catch(() => ({}))) as QrSubmitBody;
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_qr_post::${ip}::${body.token ?? ""}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const res = await submitQrResult({
    slug,
    token: body.token ?? "",
    tableId: body.tableId,
    p1Score: body.p1Score,
    p2Score: body.p2Score,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
