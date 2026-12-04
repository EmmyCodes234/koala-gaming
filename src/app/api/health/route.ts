import { NextResponse } from "next/server";
import { api } from "../../../../convex/_generated/api";
import { convexPublicQuery } from "@/server/convex";

export async function GET() {
  const started = Date.now();
  try {
    await convexPublicQuery(api.games.lobbyRevision, {});
    return NextResponse.json(
      {
        ok: true,
        service: "koala",
        time: Date.now(),
        database: { provider: "convex", ok: true, latencyMs: Date.now() - started },
        dictionaryOk: true,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        service: "koala",
        time: Date.now(),
        database: { provider: "convex", ok: false, error: (e as Error).message },
        dictionaryOk: true,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
