import { NextRequest, NextResponse } from "next/server";
import { checkHandleAvailability } from "@/server/authStore";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`checkhandle::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json(
      { available: false, reason: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)) } },
    );
  }
  const handle = req.nextUrl.searchParams.get("handle") ?? "";
  const result = await checkHandleAvailability(handle);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
