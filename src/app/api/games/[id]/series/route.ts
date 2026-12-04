import { NextRequest, NextResponse } from "next/server";
import { getGameSeriesStats } from "@/server/gameStore";
import { getCurrentUser } from "@/server/httpAuth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const series = await getGameSeriesStats(id, user?.id ?? null);
  return NextResponse.json({ series }, { headers: { "Cache-Control": "no-store" } });
}
