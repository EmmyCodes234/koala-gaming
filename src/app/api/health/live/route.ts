import { NextResponse } from "next/server";

/**
 * Liveness-only probe for Northflank readiness checks: proves the process
 * is accepting requests without touching Convex, so a slow dependency
 * cannot flap the instance out of rotation ("no healthy upstream").
 * The deep check with Convex latency stays at /api/health.
 */
export async function GET() {
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
