import { NextRequest, NextResponse } from "next/server";
import { searchRegisteredPlayers } from "@/server/authStore";
import { getCurrentUser } from "@/server/httpAuth";

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("q") ?? "").trim().replace(/^@/, "");
  const user = await getCurrentUser(req);
  const players =
    raw.length >= 2 ? await searchRegisteredPlayers(raw, user?.id, 8) : [];

  return NextResponse.json(
    { players },
    { headers: { "Cache-Control": "no-store" } },
  );
}
