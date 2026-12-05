import { NextRequest, NextResponse } from "next/server";
import { getKwgLexicon } from "@/server/ackeePool";
import { getStoredGameById } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

/**
 * Void-rule dictionary lookup. Under Void challenges phonies are rejected
 * instantly, so dictionary validity is public information. Other rules hide
 * validity until a play is committed and must not use this endpoint.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ ok: false, reason: "Invalid request origin." }, { status: 403 });
  }
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, reason: "Sign in to play." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`wordcheck::${user.id}::${ip}`, 40, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, reason: "Too many lookups." }, { status: 429 });
  }

  const game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ ok: false, reason: "Game not found." }, { status: 404 });
  }
  if (game.challengeRule !== "void") {
    return NextResponse.json(
      { ok: false, reason: "Word check is only available under Void challenges." },
      { status: 403 },
    );
  }

  let body: { word?: unknown };
  try {
    body = (await readJsonBody<{ word?: unknown }>(req, 512)) ?? {};
  } catch {
    return NextResponse.json({ ok: false, reason: "Invalid request." }, { status: 400 });
  }

  const word = typeof body.word === "string" ? body.word.trim().toUpperCase() : "";
  if (!/^[A-Z]{2,15}$/.test(word)) {
    return NextResponse.json({ ok: false, reason: "Enter a word of 2–15 letters." });
  }

  const kwg = getKwgLexicon(game.dictionary);
  const valid = kwg.contains(word);
  return NextResponse.json(
    {
      ok: true,
      word,
      valid,
      dictionary: game.dictionary,
      reason: valid ? undefined : `${word} is not in ${game.dictionary}.`,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
