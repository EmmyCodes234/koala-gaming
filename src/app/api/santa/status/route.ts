import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/httpAuth";
import { getSantaStatus, guestSantaStatus } from "@/server/santa";

export const runtime = "nodejs";

/** The twelve doors. Public; unlocked doors are per-account. */
export async function GET() {
  try {
    const user = await getCurrentUser();
    const status = user ? await getSantaStatus(user) : guestSantaStatus();
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
