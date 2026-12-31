import { NextRequest, NextResponse } from "next/server";
import { isChallengeRule } from "@/lib/gameFormat";
import { DictionaryName } from "@/server/ackeePool";
import { getPrivateUserByHandle, getUserByHandle } from "@/server/authStore";
import { sendKoalaEmailBackground } from "@/server/email/resend";
import { buildDirectChallengeEmail } from "@/server/email/templates";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import {
  cancelOpenSeek,
  createOpenSeek,
  findMatchedSeekForUser,
  listActiveSeeks,
} from "@/server/seekStore";
import { findLiveGameForUser } from "@/server/gameStore";
import { readJsonBody, safeInteger } from "@/server/httpBody";
import { parseVegasTerms } from "@/lib/vegasScorecard";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  const seeks = await listActiveSeeks(user?.id);
  const matched = user ? await findMatchedSeekForUser(user.id) : null;
  return NextResponse.json(
    { seeks, matchedGameId: matched?.matchedGameId ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) {
    return NextResponse.json({ error: "Create an account to publish or join open seeks." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`seek::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  let body: {
    dictionary?: unknown;
    minutesPerSide?: unknown;
    incrementSec?: unknown;
    maxOvertimeMin?: unknown;
    overtimeMinutes?: unknown;
    challengeRule?: unknown;
    rated?: unknown;
    vegasScoring?: unknown;
    vegasTerms?: unknown;
    targetHandle?: unknown;
  };
  try {
    body = (await readJsonBody(req, 2_048)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const dictionary: DictionaryName = body.dictionary === "NWL23" ? "NWL23" : "CSW24";
  const challengeRule = isChallengeRule(body.challengeRule) ? body.challengeRule : "void";

  const targetHandle =
    typeof body.targetHandle === "string" ? body.targetHandle.trim() : "";
  let targetUser = null;
  if (targetHandle) {
    targetUser = await getUserByHandle(targetHandle);
    if (!targetUser) {
      return NextResponse.json({ error: "No player found with that handle." }, { status: 404 });
    }
    if (targetUser.id === user.id) {
      return NextResponse.json({ error: "You cannot challenge yourself." }, { status: 400 });
    }
  }

  const wantVegas = body.vegasScoring === true;
  const parsedVegasTerms = wantVegas ? parseVegasTerms(body.vegasTerms) : null;
  if (parsedVegasTerms === "invalid") {
    return NextResponse.json(
      { error: "Vegas terms need a best-of (odd, 1–15) with stake and Biggie amounts of ₦0 or more." },
      { status: 400 },
    );
  }
  const vegasTerms = parsedVegasTerms ?? undefined;

  const liveGame = await findLiveGameForUser(user.id).catch(() => null);
  if (liveGame) {
    return NextResponse.json(
      { error: "Finish your current game first.", gameId: liveGame.id },
      { status: 409 },
    );
  }

  const seek = await createOpenSeek(user, {
    dictionary,
    minutesPerSide: safeInteger(body.minutesPerSide, 1, 180, 10),
    incrementSec: safeInteger(body.incrementSec, 0, 60, 0),
    overtimeMinutes: safeInteger(body.maxOvertimeMin ?? body.overtimeMinutes, 1, 30, 5),
    challengeRule,
    rated: body.rated !== false,
    vegasScoring: wantVegas,
    vegasTerms,
    targetUser,
  });

  if (targetUser) {
    const privateTarget = await getPrivateUserByHandle(targetUser.handle);
    if (privateTarget?.email && privateTarget.preferences?.emailNotifications !== false) {
      const msg = buildDirectChallengeEmail({
        recipientHandle: targetUser.handle,
        challengerHandle: user.handle,
        challengerRating: seek.rating,
        dictionary,
        minutesPerSide: seek.minutesPerSide,
        rated: seek.rated,
      });
      sendKoalaEmailBackground({
        to: privateTarget.email,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
    }
  }

  return NextResponse.json({ seek });
}

export async function DELETE(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`seekdel::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const id = req.nextUrl.searchParams.get("id") ?? "";
  await cancelOpenSeek(id, user.id);
  return NextResponse.json({ ok: true });
}
