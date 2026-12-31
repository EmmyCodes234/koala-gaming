import { NextRequest, NextResponse } from "next/server";
import { listForgeRankedPlayers, listRankedPlayers } from "@/server/authStore";
import { getCurrentUser } from "@/server/httpAuth";

const CATEGORIES = ["cswRapid", "cswRegular", "cswBlitz", "nwlRapid"] as const;
type RatingCategory = (typeof CATEGORIES)[number];

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isCategory(value: string | null): value is RatingCategory {
  return !!value && (CATEGORIES as readonly string[]).includes(value);
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("category");
  const category: RatingCategory = isCategory(raw) ? raw : "cswRapid";
  const scope = req.nextUrl.searchParams.get("scope") === "forge" ? "forge" : "club";
  const user = await getCurrentUser(req);

  try {
    let ranked;
    if (scope === "forge") {
      const players = await listForgeRankedPlayers(50);
      ranked = players.map((player, index) => ({
        ...player,
        rank: index + 1,
        rating: player.forgeRating ?? 1200,
      }));
    } else {
      const players = await listRankedPlayers(50);
      ranked = [...players]
        .sort((a, b) => {
          const aRating = a.ratings?.[category] ?? 0;
          const bRating = b.ratings?.[category] ?? 0;
          return bRating - aRating || a.handle.localeCompare(b.handle);
        })
        .map((player, index) => ({
          ...player,
          rank: index + 1,
          rating: player.ratings?.[category] ?? 0,
        }));
    }

    return NextResponse.json(
      {
        scope,
        category,
        players: ranked,
        you: user ? ranked.find((player) => player.id === user.id) ?? null : null,
        updatedAt: Date.now(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "The clubhouse table is unavailable right now." },
      { status: 503 },
    );
  }
}
