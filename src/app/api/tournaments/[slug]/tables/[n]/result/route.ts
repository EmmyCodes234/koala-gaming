import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { directorTableControl, flagTableDispute } from "@/server/tournamentStore";
import type { TableDispute } from "@/lib/tournaments";

function parseTableNumber(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 500) return null;
  return n;
}

interface ResultBody {
  action?:
    | "seat_player"
    | "post_result"
    | "amend_result"
    | "forfeit"
    | "void"
    | "resolve_dispute"
    | "dispute";
  targetUserId?: string;
  p1Score?: number;
  p2Score?: number;
  firstSeat?: 0 | 1;
  winnerSeat?: 0 | 1;
  reason?: string;
  category?: TableDispute["category"];
  note?: string;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; n: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_res::${user.id}::${ip}`, 80, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const { slug, n } = await context.params;
  const tableNumber = parseTableNumber(n);
  if (!tableNumber) {
    return NextResponse.json({ error: "Invalid table number." }, { status: 400 });
  }

  let body: ResultBody;
  try {
    body = (await readJsonBody<ResultBody>(req, 8 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  try {
  if (body.action === "dispute") {
    const res = await flagTableDispute({
      slug,
      tableNumber,
      user,
      category: body.category ?? "score",
      note: body.note,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (
    body.action === "seat_player" ||
    body.action === "post_result" ||
    body.action === "amend_result" ||
    body.action === "forfeit" ||
    body.action === "void" ||
    body.action === "resolve_dispute"
  ) {
    const res = await directorTableControl({
      slug,
      tableNumber,
      actor: user,
      action: body.action,
      targetUserId: body.targetUserId,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      firstSeat: body.firstSeat,
      winnerSeat: body.winnerSeat,
      reason: body.reason,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(
      { ok: true, table: res.table },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  } catch (err) {
    console.error("[tournaments] table result failed", slug, tableNumber, err);
    return NextResponse.json(
      { error: "Could not save the table result \u2014 the table may have changed under you. Please retry." },
      { status: 500 },
    );
  }
  return NextResponse.json({ error: "Unknown table result action." }, { status: 400 });
}
