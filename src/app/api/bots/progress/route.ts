import { NextRequest, NextResponse } from "next/server";
import { KOALA_BOTS } from "@/lib/scrabbleData";
import { getUserBotProgress, type BotMasteryEntry } from "@/server/gameStore";
import { getCurrentUser } from "@/server/httpAuth";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    const empty: Record<string, BotMasteryEntry> = {};
    for (const b of KOALA_BOTS) {
      empty[b.id] = {
        botId: b.id,
        wins: 0,
        losses: 0,
        draws: 0,
        bestMargin: null,
        defeated: false,
      };
    }
    return NextResponse.json({ progress: empty }, { headers: { "Cache-Control": "no-store" } });
  }
  const progress = await getUserBotProgress(user.id);
  return NextResponse.json({ progress }, { headers: { "Cache-Control": "no-store" } });
}
