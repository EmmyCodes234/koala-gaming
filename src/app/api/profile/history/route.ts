import { NextRequest, NextResponse } from "next/server";
import { listUserGameHistory } from "@/server/gameStore";
import { getCurrentUser } from "@/server/httpAuth";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const games = await listUserGameHistory(user.id, 40);
  return NextResponse.json({ games }, { headers: { "Cache-Control": "no-store" } });
}
