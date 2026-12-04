import { NextRequest, NextResponse } from "next/server";
import { Board } from "@/lib/ackee/board";
import { TilePlacement } from "@/lib/ackee/constants";
import { validateHumanPlacement } from "@/lib/ackee/validator";
import { getKwgLexicon } from "@/server/ackeePool";
import { getStoredGameById } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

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
  const limited = rateLimit(`validate::${user.id}::${ip}`, 60, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ ok: false, reason: "Too many requests." }, { status: 429 });
  }

  const game = await getStoredGameById(id);
  if (!game) {
    return NextResponse.json({ ok: false, reason: "Game not found." }, { status: 404 });
  }

  let body: { placements?: unknown };
  try {
    body = (await readJsonBody<{ placements?: unknown }>(req, 8_192)) ?? {};
  } catch {
    return NextResponse.json({ ok: false, reason: "Invalid request." }, { status: 400 });
  }

  const rawPlacements = Array.isArray(body.placements) ? body.placements : [];
  const placements: TilePlacement[] = [];
  for (const p of rawPlacements) {
    if (!p || typeof p !== "object") continue;
    const o = p as Record<string, unknown>;
    if (!Number.isInteger(o.r) || !Number.isInteger(o.c)) continue;
    if (typeof o.letter !== "string" || o.letter.length !== 1) continue;
    placements.push({ r: o.r as number, c: o.c as number, letter: o.letter, isBlank: !!o.isBlank });
  }

  if (placements.length === 0) {
    return NextResponse.json({ ok: false, reason: "" });
  }

  let seatRack: string[];
  if (game.playerTwo.userId === user.id) {
    seatRack = game.playerTwo.rack.map((t) => t.letter);
  } else if (game.playerOne.userId === user.id) {
    seatRack = game.playerOne.rack.map((t) => t.letter);
  } else {
    return NextResponse.json({ ok: false, reason: "Not seated in this game." }, { status: 403 });
  }

  const kwg = getKwgLexicon(game.dictionary);
  const ackeeBoard = Board.fromRecord(game.board);
  const res = validateHumanPlacement(ackeeBoard, kwg, placements, seatRack);

  // Under challenge rules ("double"/"five"), do not leak dictionary validity before committing.
  if (res.ok && game.challengeRule !== "void") {
    return NextResponse.json(
      { ...res, isPhony: false, invalidWords: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
}
