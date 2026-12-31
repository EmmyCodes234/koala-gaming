import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  computePublishChecklist,
  createNextSeriesOccurrence,
  directorEventControl,
  doorListAction,
  getTournamentRoom,
  listTournamentAuditForCrew,
  manageCrew,
  manageDivisions,
  previewRoundForDirector,
  publishCustomRound,
  reopenTournament,
  repairUnstartedRound,
  setEntryTeam,
} from "@/server/tournamentStore";
import {
  getFieldLocks,
  PAIRING_METHODS,
  type AdvancedPairingOptions,
  type CrewRole,
  type PairingIntent,
  type PairingMethod,
} from "@/lib/tournaments";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_dir_get::${ip}`, 180, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const { slug } = await context.params;
  const room = await getTournamentRoom(slug, user.id);
  if (!room) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  if (!room.isCrew) {
    return NextResponse.json({ error: "Crew access required." }, { status: 403 });
  }

  const intentParam = req.nextUrl.searchParams.get("intent") as PairingIntent | null;
  const allowRepeat = req.nextUrl.searchParams.get("allowRepeat") === "1";
  const gibsonize = req.nextUrl.searchParams.get("gibsonize") === "1";
  const byePlacement =
    req.nextUrl.searchParams.get("byePlacement") === "top_down"
      ? "top_down"
      : "lowest_no_bye";
  const methodParam = req.nextUrl.searchParams.get("method") as PairingMethod | null;
  const factorParam = Number(req.nextUrl.searchParams.get("factor"));
  const fontesParam = Number(req.nextUrl.searchParams.get("fontesSize"));

  const [previewRes, auditRes] = await Promise.all([
    room.myRole === "host" || room.myRole === "director"
      ? previewRoundForDirector(slug, user, {
          intent: intentParam ?? undefined,
          allowRepeat,
          advanced: {
            gibsonize,
            byePlacement,
            ...(methodParam && (PAIRING_METHODS as readonly string[]).includes(methodParam)
              ? { method: methodParam }
              : {}),
            ...(Number.isFinite(factorParam) && factorParam > 0 ? { factor: factorParam } : {}),
            ...(Number.isFinite(fontesParam) && fontesParam > 0 ? { fontesSize: fontesParam } : {}),
          },
        })
      : Promise.resolve(null),
    listTournamentAuditForCrew(slug, user),
  ]);

  const checklist = computePublishChecklist(room.tournament);
  const locks = getFieldLocks(room.tournament, room.tables.length > 0);

  return NextResponse.json(
    {
      checklist,
      locks,
      pairing: previewRes && previewRes.ok ? previewRes : null,
      audit: auditRes.ok ? auditRes.audit : [],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

interface DirectorBody {
  action?:
    | "publish_round"
    | "repair_round"
    | "pause"
    | "resume"
    | "announce"
    | "add_player"
    | "remove_entry"
    | "update_settings"
    | "set_vegas_scoring"
    | "cancel"
    | "return_to_draft"
    | "delete_draft"
    | "split_divisions"
    | "rename_division"
    | "move_division"
    | "add_crew"
    | "remove_crew"
    | "change_crew_role"
    | "door_toggle_here"
    | "door_walk_in"
    | "door_no_show"
    | "door_close"
    | "set_entry_team"
    | "create_next_occurrence"
    | "reopen";
  intent?: PairingIntent;
  allowRepeat?: boolean;
  earlyPair?: boolean;
  advanced?: AdvancedPairingOptions;
  manualPairs?: Array<{ p1UserId: string; p2UserId: string }>;
  byeUserId?: string | null;
  byeUserIds?: string[];
  team?: string;
  reason?: string;
  message?: string;
  handle?: string;
  guestName?: string;
  targetUserId?: string;
  enabled?: boolean;
  confirmName?: string;
  splitCount?: 2 | 3;
  divisionId?: string;
  targetDivisionId?: string;
  name?: string;
  role?: CrewRole;
  settings?: Record<string, unknown>;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_dir_post::${user.id}::${ip}`, 80, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  let body: DirectorBody;
  try {
    body = (await readJsonBody<DirectorBody>(req, 16 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const { slug } = await context.params;

  if (body.action === "publish_round") {
    const res = await publishCustomRound(slug, user, {
      intent: body.intent ?? "similar_records",
      allowRepeat: body.allowRepeat,
      earlyPair: body.earlyPair,
      advanced: body.advanced,
      manualPairs: body.manualPairs,
      byeUserId: body.byeUserId,
      byeUserIds: Array.isArray(body.byeUserIds)
        ? body.byeUserIds.filter((id) => typeof id === "string" && id.length > 0).slice(0, 16)
        : undefined,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(
      { ok: true, round: res.round, tables: res.tables },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "set_entry_team") {
    const res = await setEntryTeam({
      slug,
      actor: user,
      targetUserId: body.targetUserId,
      team: body.team,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "repair_round") {
    const res = await repairUnstartedRound(slug, user, body.reason ?? "");
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (
    body.action === "pause" ||
    body.action === "resume" ||
    body.action === "announce" ||
    body.action === "add_player" ||
    body.action === "remove_entry" ||
    body.action === "update_settings" ||
    body.action === "set_vegas_scoring" ||
    body.action === "cancel" ||
    body.action === "return_to_draft" ||
    body.action === "delete_draft"
  ) {
    const res = await directorEventControl({
      slug,
      actor: user,
      action: body.action,
      message: body.message,
      handle: body.handle,
      targetUserId: body.targetUserId,
      enabled: body.enabled,
      reason: body.reason,
      confirmName: body.confirmName,
      settings: body.settings as Record<string, never>,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  }

  if (
    body.action === "split_divisions" ||
    body.action === "rename_division" ||
    body.action === "move_division"
  ) {
    const res = await manageDivisions({
      slug,
      actor: user,
      action:
        body.action === "split_divisions"
          ? "split"
          : body.action === "rename_division"
            ? "rename"
            : "move_entry",
      splitCount: body.splitCount,
      divisionId: body.divisionId,
      name: body.name,
      targetUserId: body.targetUserId,
      targetDivisionId: body.targetDivisionId,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  }

  if (
    body.action === "add_crew" ||
    body.action === "remove_crew" ||
    body.action === "change_crew_role"
  ) {
    const res = await manageCrew({
      slug,
      actor: user,
      action:
        body.action === "add_crew"
          ? "add"
          : body.action === "remove_crew"
            ? "remove"
            : "change_role",
      handle: body.handle,
      targetUserId: body.targetUserId,
      role: body.role,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  }

  if (
    body.action === "door_toggle_here" ||
    body.action === "door_walk_in" ||
    body.action === "door_no_show" ||
    body.action === "door_close"
  ) {
    const res = await doorListAction({
      slug,
      actor: user,
      action:
        body.action === "door_toggle_here"
          ? "toggle_here"
          : body.action === "door_walk_in"
            ? "walk_in"
            : body.action === "door_no_show"
              ? "no_show"
              : "close_door",
      targetUserId: body.targetUserId,
      handle: body.handle,
      guestName: body.guestName,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "create_next_occurrence") {
    const res = await createNextSeriesOccurrence(slug, user);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "reopen") {
    const res = await reopenTournament({
      slug,
      actor: user,
      reason: body.reason ?? "",
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({ error: "Unknown director action." }, { status: 400 });
}
