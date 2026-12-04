import { NextResponse } from "next/server";
import { listUserGameHistory } from "@/server/gameStore";
import { getCurrentUser } from "@/server/httpAuth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const games = await listUserGameHistory(user.id, 40);
  return NextResponse.json({ games }, { headers: { "Cache-Control": "no-store" } });
}
