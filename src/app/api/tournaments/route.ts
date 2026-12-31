import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { awardAchievements } from "@/server/achievements";
import {
  createTournament,
  listNoticeboardTournaments,
} from "@/server/tournamentStore";
import type { ChallengeRule } from "@/lib/gameFormat";
import type { PairingIntent, VisibilityMode, WhereMode } from "@/lib/tournaments";
import type { DictionaryName } from "@/server/ackeePool";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trns_list::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  const data = await listNoticeboardTournaments(user?.id);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

interface CreateBody {
  name?: string;
  description?: string;
  startsAt?: number;
  where?: WhereMode;
  visibility?: VisibilityMode;
  kind?: "swiss" | "round_robin" | "arena";
  intent?: PairingIntent;
  totalRounds?: number;
  rated?: boolean;
  vegasScoring?: boolean;
  capacity?: number;
  dictionary?: DictionaryName;
  minutesPerSide?: number;
  overtimeMaxSec?: number;
  challengeRule?: ChallengeRule;
  allowLookers?: boolean;
  allowTableTalk?: boolean;
  publishNow?: boolean;
  recurrence?: "none" | "weekly" | "biweekly" | "monthly";
  clubSlug?: string;
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) {
    return NextResponse.json(
      { error: "Create an account to start a tournament." },
      { status: 401 },
    );
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`trns_create::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests. Slow down." }, { status: 429 });
  }

  let body: CreateBody;
  try {
    body = (await readJsonBody<CreateBody>(req, 8 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const res = await createTournament(user, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  // Hosting is its own badge, earned on the first published event.
  await awardAchievements(user.id, [{ badgeId: "host_first" }]).catch(() => {});

  return NextResponse.json(
    { tournament: res.tournament },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
