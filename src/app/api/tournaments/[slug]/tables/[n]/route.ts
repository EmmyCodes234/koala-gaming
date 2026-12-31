import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getWaitingRoom, performTableAction } from "@/server/tournamentStore";

function parseTableNumber(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 500) return null;
  return n;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string; n: string }> },
) {
  const ip = getClientIp(req);
  const user = await getCurrentUser(req);
  const sessionKey = user?.id ?? `ip:${ip}`;
  const limited = rateLimit(`trn_tbl_get::${sessionKey}`, 900, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const { slug, n } = await context.params;
  const tableNumber = parseTableNumber(n);
  if (!tableNumber) {
    return NextResponse.json({ error: "Invalid table number." }, { status: 400 });
  }

  const snap = await getWaitingRoom(slug, tableNumber, user?.id, sessionKey);
  if (!snap) {
    return NextResponse.json({ error: "Table not found." }, { status: 404 });
  }
  return NextResponse.json(snap, { headers: { "Cache-Control": "no-store" } });
}

interface TableActionBody {
  action?: "seat" | "leave_seat" | "hold" | "nudge" | "escalate" | "look_on" | "heartbeat";
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; n: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const ip = getClientIp(req);
  const user = await getCurrentUser(req);
  const sessionKey = user?.id ?? `ip:${ip}`;
  const limited = rateLimit(`trn_tbl_act::${sessionKey}`, 900, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const { slug, n } = await context.params;
  const tableNumber = parseTableNumber(n);
  if (!tableNumber) {
    return NextResponse.json({ error: "Invalid table number." }, { status: 400 });
  }

  let body: TableActionBody;
  try {
    body = (await readJsonBody<TableActionBody>(req, 4 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const allowedActions = new Set([
    "seat",
    "leave_seat",
    "hold",
    "nudge",
    "escalate",
    "look_on",
    "heartbeat",
  ]);
  if (!body.action || !allowedActions.has(body.action)) {
    return NextResponse.json({ error: "Invalid table action." }, { status: 400 });
  }

  const res = await performTableAction({
    slug,
    tableNumber,
    user,
    sessionKey,
    action: body.action,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json(res.snapshot, { headers: { "Cache-Control": "no-store" } });
}
