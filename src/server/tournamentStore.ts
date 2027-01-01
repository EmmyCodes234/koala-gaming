import crypto from "crypto";
import { api } from "../../convex/_generated/api";
import { getRatingBucket, isChallengeRule, type ChallengeRule } from "@/lib/gameFormat";
import {
  buildChooserOptions,
  buildPairingPreview,
  computePublishChecklist,
  computeStandings,
  DEAL_COUNTDOWN_MS,
  DIVISION_DEFAULT_ID,
  DIVISION_DEFAULT_NAME,
  getFieldLocks,
  HOLD_MAX_MS,
  KOALA_DEFAULT_HOUSE_RULES,
  latestDirectorAnnouncement,
  NUDGE_COOLDOWN_MS,
  pairRoundDivisionAware,
  pickNextUpItem,
  PRESENCE_ONLINE_MS,
  RATED_CORRECTION_WINDOW_MS,
  effectiveRated,
  effectiveRules,
  recomputeEntriesFromTables,
  sanitizeDivisions,
  sanitizeRoundControls,
  walkoverAfterMs,
  walkoverDue,
  suggestDivisionSplit,
  type AdvancedPairingOptions,
  type CrewRole,
  type HostHouseRules,
  type NextUpItem,
  type PairingIntent,
  type PairingPreviewResult,
  type RoundChooserOption,
  type ScoreSlip,
  type StandingRow,
  type TableDispute,
  type TableSeat,
  type TournamentAuditEntry,
  type TournamentEntry,
  type TournamentChatItem,
  type TournamentFeedItem,
  type TournamentRecord,
  type TournamentRound,
  type TournamentTable,
  type VisibilityMode,
  type WhereMode,
} from "@/lib/tournaments";
import { dueStartReminder, type TournamentStartReminderKey } from "@/lib/tournaments";
import { sanitizePrizeConfig } from "@/lib/tournaments";
import { autoEjectWalkoverLimit, autoNoShowAfterMs, autoNoShowDue, countAutoWalkoverLosses } from "@/lib/tournaments";
import { CHAT_EDIT_WINDOW_MS, CHAT_REACTIONS, parseChatMentions } from "@/lib/tournaments";
import {
  buildExportPreflight,
  generateStandingsCsv,
  generateTouExport,
  generateTshArchiveExport,
  generateTshExport,
  type TshDivisionFile,
  type ExportPreflight,
} from "@/lib/tournamentExport";
import type { DictionaryName } from "./ackeePool";
import { adjustUserRatingBy, getPrivateUserByHandle, getUserByHandle, getUserById, type PublicUser } from "./authStore";
import { correctedGameEloDeltas } from "@/lib/elo";
import { convexMutation, convexQuery } from "./convex";
import { getClubBySlug, getClubRoom } from "./clubStore";
import { deleteVoiceNote, saveVoiceNote } from "./voiceStore";
import {
  createGameRecord,
  pickRating,
  setStoredGameVegasScoring,
  settleLiveGameForDirectorDecision,
  type StoredGameRecord,
} from "./gameStore";
import { awardSantaPodiumTrophies } from "./santa";
import { buildTournamentFinalEmail, buildTournamentJoinedEmail, buildTournamentRoundReadyEmail, buildTournamentStartReminderEmail } from "./email/templates";
import { sendKoalaEmailBackground } from "./email/resend";

interface RawRoomBundle {
  tournament: TournamentRecord;
  entries: TournamentEntry[];
  rounds: TournamentRound[];
  tables: TournamentTable[];
  feed: TournamentFeedItem[];
  chat?: TournamentChatItem[];
  /** Set when a read hit its safety cap; write paths must refuse it. */
  truncated?: { entries: boolean; rounds: boolean; tables: boolean };
}

export interface NoticeboardSnapshot {
  now: number;
  nextUp: NextUpItem | null;
  yourEvents: TournamentRecord[];
  onNow: TournamentRecord[];
  tonight: TournamentRecord[];
  thisWeek: TournamentRecord[];
  later: TournamentRecord[];
  recentFinished: TournamentRecord[];
  entryCounts: Record<string, number>;
}

export interface TournamentRoomSnapshot {
  now: number;
  tournament: TournamentRecord;
  entries: TournamentEntry[];
  rounds: TournamentRound[];
  tables: TournamentTable[];
  feed: TournamentFeedItem[];
  chat: TournamentChatItem[];
  standings: StandingRow[];
  myEntry: TournamentEntry | null;
  myTable: TournamentTable | null;
  isCrew: boolean;
  myRole: CrewRole | null;
  champion: StandingRow | null;
  /** True when a safety cap hid rows; consumers must not treat this as complete. */
  truncated?: boolean;
}

export interface WaitingRoomSnapshot {
  now: number;
  tournament: TournamentRecord;
  table: TournamentTable;
  mySeatIndex: 0 | 1 | null;
  isLooker: boolean;
  dealRemainingMs: number | null;
  holdRemainingMs: number | null;
  nudgeCooldownMs: number;
  /** Latest director announcement, mirrored so waiting players see it too. */
  announcement: TournamentFeedItem | null;
  chat: TournamentChatItem[];
  /** When the automatic walkover deadline hits for the seated player, if any. */
  walkoverDueAt: number | null;
  walkoverForMe: boolean;
  /** True when I am the player who has not arrived yet. */
  walkoverAgainstMe: boolean;
}

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const suffix = crypto.randomBytes(2).toString("hex");
  return `${base || "event"}-${suffix}`;
}

function getCrewRole(tournament: TournamentRecord, userId?: string | null): CrewRole | null {
  if (!userId) return null;
  if (tournament.hostUserId === userId) return "host";
  const found = tournament.crew.find((m) => m.userId === userId);
  return found?.role ?? null;
}

/**
 * Self-table lock: directors/crew can play in events they run, with automatic
 * engine scoring; any manual result action on their own table requires a
 * different crew member or an official.
 */
export function canCrewEditTable(
  tournament: TournamentRecord,
  table: TournamentTable,
  actorUserId: string,
): boolean {
  const role = getCrewRole(tournament, actorUserId);
  if (!role || role === "steward") return false;
  if (table.playerOneUserId === actorUserId || table.playerTwoUserId === actorUserId) {
    return false;
  }
  return true;
}

async function appendFeedItem(
  tournamentId: string,
  item: Omit<TournamentFeedItem, "id" | "tournamentId" | "createdAt">,
): Promise<void> {
  const now = Date.now();
  await convexMutation(api.tournaments.appendFeed, {
    item: {
      id: `feed_${now}_${crypto.randomBytes(3).toString("hex")}`,
      tournamentId,
      createdAt: now,
      ...item,
    },
  });
}

async function appendAuditLog(
  tournamentId: string,
  entry: Omit<TournamentAuditEntry, "id" | "tournamentId" | "createdAt">,
): Promise<void> {
  const now = Date.now();
  await convexMutation(api.tournaments.appendAudit, {
    entry: {
      id: `aud_${now}_${crypto.randomBytes(3).toString("hex")}`,
      tournamentId,
      createdAt: now,
      ...entry,
    },
  });
}

async function resolveTournamentBySlug(
  slug: string,
  now = Date.now(),
): Promise<TournamentRecord | null> {
  // Canopy rooms are retired, including old direct links to past events.
  if (slug === "canopy" || slug.startsWith("canopy-")) return null;
  return await convexQuery<TournamentRecord | null>(api.tournaments.getBySlug, { slug });
}

export async function getNextUpForUser(userId?: string | null, now = Date.now()): Promise<NextUpItem | null> {
  if (!userId) return null;
  const userEntries = await convexQuery<TournamentEntry[]>(api.tournaments.listUserEntries, {
    userId,
  });
  if (userEntries.length === 0) return null;

  const tournamentsById = new Map<string, TournamentRecord>();
  const tablesByTournamentId = new Map<string, TournamentTable[]>();
  const seen = new Set<string>();

  for (const entry of userEntries) {
    if (seen.has(entry.tournamentId)) continue;
    seen.add(entry.tournamentId);
    const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
      tournamentId: entry.tournamentId,
    });
    if (!bundle) continue;
    tournamentsById.set(bundle.tournament.id, bundle.tournament);
    tablesByTournamentId.set(bundle.tournament.id, bundle.tables);
  }

  return pickNextUpItem({
    userId,
    entries: userEntries,
    tournamentsById,
    tablesByTournamentId,
    now,
  });
}

export async function listNoticeboardTournaments(
  viewerUserId?: string | null,
  now = Date.now(),
): Promise<NoticeboardSnapshot> {
  const all = await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, { limit: 80 });

  const userEntries = viewerUserId
    ? await convexQuery<TournamentEntry[]>(api.tournaments.listUserEntries, { userId: viewerUserId })
    : [];
  const enteredTournamentIds = new Set(
    userEntries
      .filter((e) => e.status !== "withdrawn" && e.status !== "removed")
      .map((e) => e.tournamentId),
  );

  const visible = all.filter((t) => {
    if (t.status === "cancelled" || t.status === "voided") return false;
    if (t.status === "draft") {
      return Boolean(viewerUserId && getCrewRole(t, viewerUserId));
    }
    if (t.visibility === "link_only") {
      return Boolean(
        viewerUserId && (getCrewRole(t, viewerUserId) || enteredTournamentIds.has(t.id)),
      );
    }
    return true;
  });

  // Retired Canopy shells stay out of the noticeboard.
  const filtered = visible.filter((t) => !t.canopyEventId);

  const entryCounts: Record<string, number> = {};
  const tournamentsById = new Map<string, TournamentRecord>();
  const tablesByTournamentId = new Map<string, TournamentTable[]>();

  await Promise.all(
    filtered.slice(0, 24).map(async (t) => {
      tournamentsById.set(t.id, t);
      const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
        tournamentId: t.id,
      });
      if (bundle) {
        entryCounts[t.id] = bundle.entries.filter(
          (e) => e.status !== "withdrawn" && e.status !== "removed" && e.status !== "waitlisted",
        ).length;
        tablesByTournamentId.set(t.id, bundle.tables);
      }
    }),
  );

  const nextUp = viewerUserId
    ? pickNextUpItem({
        userId: viewerUserId,
        entries: userEntries,
        tournamentsById,
        tablesByTournamentId,
        now,
      })
    : null;

  const yourEvents = filtered.filter(
    (t) =>
      viewerUserId &&
      (enteredTournamentIds.has(t.id) || getCrewRole(t, viewerUserId) !== null),
  );

  const endOfTonight = now + 8 * 60 * 60_000;
  const endOfWeek = now + 7 * 24 * 60 * 60_000;

  const onNow: TournamentRecord[] = [];
  const tonight: TournamentRecord[] = [];
  const thisWeek: TournamentRecord[] = [];
  const later: TournamentRecord[] = [];
  const recentFinished: TournamentRecord[] = [];

  for (const t of filtered) {
    if (t.status === "live" || t.status === "paused" || t.status === "checkin") {
      onNow.push(t);
    } else if (t.status === "final" || t.status === "archived") {
      recentFinished.push(t);
    } else if (t.startsAt <= endOfTonight) {
      tonight.push(t);
    } else if (t.startsAt <= endOfWeek) {
      thisWeek.push(t);
    } else {
      later.push(t);
    }
  }

  onNow.sort((a, b) => a.startsAt - b.startsAt);
  tonight.sort((a, b) => a.startsAt - b.startsAt);
  thisWeek.sort((a, b) => a.startsAt - b.startsAt);
  later.sort((a, b) => a.startsAt - b.startsAt);
  recentFinished.sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    now,
    nextUp,
    yourEvents,
    onNow,
    tonight,
    thisWeek,
    later,
    recentFinished: recentFinished.slice(0, 8),
    entryCounts,
  };
}

function tournamentKindLabel(kind: TournamentRecord["kind"]): string {
  if (kind === "round_robin") return "Round robin";
  if (kind === "arena") return "Arena";
  return "Swiss";
}

function tournamentWhereLabel(where: TournamentRecord["where"]): string {
  if (where === "in_person") return "In person";
  if (where === "hybrid") return "Hybrid";
  return "Online";
}

function tournamentEmailDetails(t: TournamentRecord) {
  return {
    tournamentName: t.name,
    slug: t.slug,
    kindLabel: tournamentKindLabel(t.kind),
    whereLabel: tournamentWhereLabel(t.where),
    dictionary: t.rules.dictionary,
    minutesPerSide: t.rules.minutesPerSide,
    totalRounds: t.totalRounds,
    startsAt: t.startsAt,
    timezone: t.timezone,
    rated: t.rated,
  };
}

async function sendTournamentJoinedEmail(args: {
  user: PublicUser;
  tournament: TournamentRecord;
  waitlisted: boolean;
}): Promise<void> {
  if (args.user.isGuest || args.user.handle.toLowerCase().startsWith("guest_")) return;
  try {
    const privateUser = await getPrivateUserByHandle(args.user.handle);
    if (!privateUser?.email) return;
    if (privateUser.preferences?.emailNotifications === false) return;
    const mail = buildTournamentJoinedEmail({
      recipientHandle: args.user.handle,
      recipientName: privateUser.fullName || args.user.fullName || args.user.handle,
      details: tournamentEmailDetails(args.tournament),
      waitlisted: args.waitlisted,
    });
    sendKoalaEmailBackground({
      to: privateUser.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
  } catch {
    // Never block tournament actions on email.
  }
}

async function sendTournamentRoundReadyEmails(args: {
  tournament: TournamentRecord;
  roundNumber: number;
  tables: TournamentTable[];
}): Promise<void> {
  const realTables = args.tables.filter(
    (tbl) => !tbl.isBye && tbl.playerOneUserId && tbl.playerTwoUserId && tbl.status !== "recorded",
  );
  if (realTables.length === 0) return;
  const details = {
    tournamentName: args.tournament.name,
    slug: args.tournament.slug,
    dictionary: args.tournament.rules.dictionary,
    minutesPerSide: args.tournament.rules.minutesPerSide,
  };
  for (const tbl of realTables) {
    const [s1, s2] = tbl.seats;
    if (!s1 || !s2) continue;
    const pairs = [
      { seat: s1, opp: s2 },
      { seat: s2, opp: s1 },
    ];
    for (const pair of pairs) {
      if (pair.seat.handle.toLowerCase().startsWith("guest_")) continue;
      try {
        const privateUser = await getPrivateUserByHandle(pair.seat.handle);
        if (!privateUser?.email || privateUser.isGuest) continue;
        if (privateUser.preferences?.emailNotifications === false) continue;
        const mail = buildTournamentRoundReadyEmail({
          recipientHandle: pair.seat.handle,
          recipientName: privateUser.fullName || pair.seat.name || pair.seat.handle,
          details,
          roundNumber: args.roundNumber,
          opponentHandle: pair.opp.handle,
          tableNumber: tbl.tableNumber,
          tableUrl: `/tournaments/${args.tournament.slug}/table/${tbl.tableNumber}`,
        });
        sendKoalaEmailBackground({
          to: privateUser.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
        });
      } catch {
        // Never block pairing on email.
      }
    }
  }
}

async function sendTournamentFinalEmails(tournament: TournamentRecord): Promise<void> {
  try {
    const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
      tournamentId: tournament.id,
    });
    if (!bundle) return;
    const standings = computeStandings(bundle.entries);
    const totalPlayers = standings.length;
    const byUser = new Map(standings.map((s) => [s.entry.userId, s]));
    for (const entry of bundle.entries) {
      if (entry.handle.toLowerCase().startsWith("guest_")) continue;
      if (entry.status === "withdrawn" || entry.status === "removed") continue;
      const standing = byUser.get(entry.userId);
      if (!standing) continue;
      try {
        const privateUser = await getPrivateUserByHandle(entry.handle);
        if (!privateUser?.email || privateUser.isGuest) continue;
        if (privateUser.preferences?.emailNotifications === false) continue;
        const mail = buildTournamentFinalEmail({
          recipientHandle: entry.handle,
          recipientName: privateUser.fullName || entry.name || entry.handle,
          details: {
            tournamentName: tournament.name,
            slug: tournament.slug,
            rated: tournament.rated,
            totalRounds: tournament.totalRounds,
            kindLabel: tournamentKindLabel(tournament.kind),
          },
          rank: standing.rank,
          tied: standing.tied,
          wins: entry.wins,
          losses: entry.losses,
          draws: entry.draws,
          spread: entry.spread,
          totalPlayers,
        });
        sendKoalaEmailBackground({
          to: privateUser.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
        });
      } catch {
        // Never block finish on email.
      }
    }
  } catch {
    // Never block finish on email.
  }
}

async function sendTournamentStartReminderEmails(
  tournament: TournamentRecord,
  lead: TournamentStartReminderKey,
): Promise<number> {
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return 0;
  const details = tournamentEmailDetails(tournament);
  let sent = 0;
  for (const entry of bundle.entries) {
    if (
      entry.status !== "registered" &&
      entry.status !== "checked_in" &&
      entry.status !== "active"
    ) {
      continue;
    }
    if (entry.handle.toLowerCase().startsWith("guest_")) continue;
    try {
      const privateUser = await getPrivateUserByHandle(entry.handle);
      if (!privateUser?.email || privateUser.isGuest) continue;
      if (privateUser.preferences?.emailNotifications === false) continue;
      const mail = buildTournamentStartReminderEmail({
        recipientHandle: entry.handle,
        recipientName: privateUser.fullName || entry.name || entry.handle,
        details,
        lead,
      });
      sendKoalaEmailBackground({
        to: privateUser.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
      sent += 1;
    } catch {
      // Never block the reminder sweep on one recipient.
    }
  }
  return sent;
}

/**
 * Scheduled start reminders: email entrants 24h and 1h before `startsAt`.
 * Candidates come from the noticeboard listing (most recently updated
 * tournaments); a dedicated upcoming-for-sweep Convex query can replace
 * this later. Each reminder is claimed on the tournament record first
 * (OCC on revision), so restarts or overlapping sweeps never double-send.
 */
async function sweepStartReminders(
  now: number,
  prefetchedCandidates?: TournamentRecord[],
): Promise<number> {
  if (process.env.KOALA_TOURNAMENT_REMINDER_EMAILS === "0") return 0;
  const horizon = now + 24 * 60 * 60_000;
  const candidates =
    prefetchedCandidates ??
    (await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, {
      limit: 120,
    }).catch(() => [] as TournamentRecord[]));
  let sent = 0;
  for (const t of candidates) {
    if (!Number.isFinite(t.startsAt) || t.startsAt <= now || t.startsAt > horizon) continue;
    const lead = dueStartReminder(t, now);
    if (!lead) continue;
    const claimedKeys = Array.from(new Set([...(t.startRemindersSent ?? []), lead]));
    let claimed: TournamentRecord;
    try {
      claimed = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
        tournament: { ...t, startRemindersSent: claimedKeys },
        expectedRevision: t.revision,
      });
    } catch {
      continue; // Record changed under us; the next sweep re-evaluates.
    }
    let recipients = 0;
    try {
      recipients = await sendTournamentStartReminderEmails(claimed, lead);
    } catch (err) {
      console.error("[koala] tournament start reminder failed", t.id, lead, err);
    }
    sent += 1;
    await appendAuditLog(t.id, {
      actorUserId: t.hostUserId,
      actorHandle: t.hostHandle,
      role: "system",
      action: "tournament.start_reminder_sent",
      target: t.id,
      after: { lead, recipients },
    }).catch(() => null);
    await appendFeedItem(t.id, {
      kind: "event_state",
      text: `Start reminder (${lead}) sent to ${recipients} entrant${recipients === 1 ? "" : "s"}.`,
    }).catch(() => null);
  }
  return sent;
}

export async function createTournament(
  host: PublicUser,
  input: {
    name?: string;
    description?: string;
    startsAt?: number;
    where?: WhereMode;
    visibility?: VisibilityMode;
    kind?: "swiss" | "round_robin" | "arena";
    intent?: PairingIntent;
    totalRounds?: number;
    rated?: boolean;
    capacity?: number;
    dictionary?: DictionaryName;
    minutesPerSide?: number;
    incrementSec?: number;
    overtimeMaxSec?: number;
    challengeRule?: ChallengeRule;
    allowLookers?: boolean;
    allowTableTalk?: boolean;
    vegasScoring?: boolean;
    publishNow?: boolean;
    recurrence?: "none" | "weekly" | "biweekly" | "monthly";
    seriesId?: string;
    divisions?: unknown;
    roundControls?: unknown;
    autoPair?: boolean;
    pairingLag?: 0 | 1 | number;
    walkoverAfterSec?: number;
    autoNoShowAfterSec?: number;
    autoEjectAfterWalkovers?: number;
    slowModeSec?: number;
    prizes?: unknown;
    clubSlug?: string;
  },
): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string }> {
  if (host.isGuest) {
    return { ok: false, error: "Create an account to host a tournament." };
  }
  let clubLink: { clubId: string; clubSlug: string; clubName: string } | undefined;
  if (input.clubSlug) {
    const club = await getClubBySlug(String(input.clubSlug));
    if (!club) return { ok: false, error: "Club not found." };
    const room = await getClubRoom(club.slug, host.id);
    const member = room?.myMember ?? null;
    const allowed = member && member.status === "active" && (member.role === "owner" || member.role === "director");
    if (!allowed) return { ok: false, error: "Only club directors can create club events." };
    clubLink = { clubId: club.id, clubSlug: club.slug, clubName: club.name };
  }
  const now = Date.now();
  const name = (input.name ?? "").trim().slice(0, 64) || "Club Night · Open";
  const where: WhereMode =
    input.where === "in_person" || input.where === "hybrid" ? input.where : "online";
  const visibility: VisibilityMode = input.visibility === "link_only" ? "link_only" : "public";
  const kind =
    input.kind === "round_robin" || input.kind === "arena" ? input.kind : "swiss";
  const intent: PairingIntent =
    input.intent ??
    (kind === "arena"
      ? "arena"
      : kind === "round_robin"
        ? "everyone_plays_everyone"
        : "similar_records");
  const totalRounds =
    kind === "arena"
      ? 1
      : Math.max(2, Math.min(15, Math.round(Number(input.totalRounds) || 4)));
  const rawCapacity = input.capacity;
  const capacity =
    rawCapacity === undefined || rawCapacity === null || rawCapacity === 0 || rawCapacity === ("" as any)
      ? 0
      : Math.max(4, Math.min(256, Math.round(Number(rawCapacity) || 0)));
  const startsAt =
    typeof input.startsAt === "number" && Number.isFinite(input.startsAt)
      ? input.startsAt
      : now + 15 * 60_000;
  const rated = input.rated ?? true;
  const dictionary: DictionaryName = input.dictionary === "NWL23" ? "NWL23" : "CSW24";
  const minutesPerSide = Math.max(
    1,
    Math.min(60, Math.round(Number(input.minutesPerSide) || 10)),
  );
  const challengeRule: ChallengeRule = isChallengeRule(input.challengeRule)
    ? input.challengeRule
    : "double";
  const overtimeMaxSec =
    typeof input.overtimeMaxSec === "number" && Number.isFinite(input.overtimeMaxSec)
      ? Math.max(60, Math.min(1800, Math.round(input.overtimeMaxSec)))
      : 300;

  const id = `trn_${now}_${crypto.randomBytes(3).toString("hex")}`;
  const slug = makeSlug(name);

  const tournament: TournamentRecord = {
    id,
    slug,
    name,
    description: (input.description ?? "").trim().slice(0, 280) || undefined,
    kind,
    intent,
    where,
    visibility,
    status: input.publishNow === false ? "draft" : "registration",
    rated,
    hostUserId: host.id,
    hostHandle: host.handle,
    hostName: host.fullName,
    crew: [
      {
        userId: host.id,
        handle: host.handle,
        name: host.fullName,
        avatarUrl: host.avatarUrl,
        role: "host",
        addedAt: now,
      },
    ],
    startsAt,
    ...(kind === "arena" ? { endsAt: startsAt + 60 * 60_000 } : {}),
    timezone: "UTC",
    capacity,
    currentRound: 0,
    totalRounds,
    rules: {
      dictionary,
      minutesPerSide,
      incrementSec:
        typeof input.incrementSec === "number" && Number.isFinite(input.incrementSec)
          ? Math.max(0, Math.min(60, Math.round(input.incrementSec)))
          : 0,
      overtimeMaxSec,
      challengeRule,
      allowLookers: input.allowLookers ?? true,
      allowTableTalk: input.allowTableTalk ?? false,
      vegasScoring: input.vegasScoring === true,
    },
    divisions: sanitizeDivisions(input.divisions) ?? [
      { id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME },
    ],
    ...(sanitizeRoundControls(input.roundControls)
      ? { roundControls: sanitizeRoundControls(input.roundControls) ?? undefined }
      : {}),
    ...(input.autoPair ? { autoPair: true } : {}),
    ...(input.pairingLag === 1 ? { pairingLag: 1 as const } : {}),
    ...(typeof input.walkoverAfterSec === "number" && Number.isFinite(input.walkoverAfterSec)
      ? { walkoverAfterSec: Math.max(0, Math.min(1800, Math.round(input.walkoverAfterSec))) }
      : {}),
    ...(typeof input.autoNoShowAfterSec === "number" && Number.isFinite(input.autoNoShowAfterSec)
      ? { autoNoShowAfterSec: Math.max(0, Math.min(7200, Math.round(input.autoNoShowAfterSec))) }
      : {}),
    ...(typeof input.autoEjectAfterWalkovers === "number" && Number.isFinite(input.autoEjectAfterWalkovers)
      ? { autoEjectAfterWalkovers: Math.max(0, Math.min(10, Math.round(input.autoEjectAfterWalkovers))) }
      : {}),
    ...(typeof input.slowModeSec === "number" && Number.isFinite(input.slowModeSec)
      ? { slowModeSec: Math.max(0, Math.min(3600, Math.round(input.slowModeSec))) }
      : {}),
    ...(sanitizePrizeConfig(input.prizes) ? { prizes: sanitizePrizeConfig(input.prizes) } : {}),
    ...(input.recurrence && input.recurrence !== "none"
      ? {
          recurrence: input.recurrence,
          seriesId: input.seriesId ?? `ser_${now}_${crypto.randomBytes(2).toString("hex")}`,
        }
      : input.seriesId
        ? { seriesId: input.seriesId }
        : {}),
    ...(clubLink ? { clubId: clubLink.clubId, clubSlug: clubLink.clubSlug, clubName: clubLink.clubName } : {}),
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
    tournament,
  });

  await appendAuditLog(saved.id, {
    actorUserId: host.id,
    actorHandle: host.handle,
    role: "host",
    action: saved.status === "draft" ? "tournament.draft_created" : "tournament.published",
    target: saved.id,
    after: { name: saved.name, rated: saved.rated, kind: saved.kind, where: saved.where },
  });

  if (saved.status !== "draft") {
    await appendFeedItem(saved.id, {
      kind: "event_state",
      text: `${saved.name} is open for entries.`,
      actorHandle: host.handle,
    });
  }

  return { ok: true, tournament: saved };
}

export async function publishTournament(
  slug: string,
  actor: PublicUser,
): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string }> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found." };
  const role = getCrewRole(tournament, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can publish this event." };
  }
  if (tournament.status !== "draft" && tournament.status !== "scheduled") {
    return { ok: true, tournament };
  }
  const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
    tournament: { ...tournament, status: "registration" },
    expectedRevision: tournament.revision,
  });
  await appendFeedItem(updated.id, {
    kind: "event_state",
    text: "Entries are open.",
    actorHandle: actor.handle,
  });
  await appendAuditLog(updated.id, {
    actorUserId: actor.id,
    actorHandle: actor.handle,
    role,
    action: "tournament.published",
    target: updated.id,
  });
  return { ok: true, tournament: updated };
}

export async function getTournamentRoom(
  slug: string,
  viewerUserId?: string | null,
  now = Date.now(),
): Promise<TournamentRoomSnapshot | null> {
  let tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return null;

  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return null;

  // Lazy auto-archive when the 24h rated window closes with 0 open disputes.
  if (
    tournament.status === "final" &&
    typeof tournament.provisionalUntil === "number" &&
    now >= tournament.provisionalUntil &&
    !bundle.tables.some((t) => t.status === "disputed")
  ) {
    tournament = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, status: "archived", archivedAt: now },
    });
  }

  const entries = bundle.entries;
  const tables = bundle.tables;
  const feed = bundle.feed;

  const standings = computeStandings(entries);
  const myEntry = viewerUserId ? entries.find((e) => e.userId === viewerUserId) ?? null : null;
  const myTable =
    viewerUserId
      ? tables
          .filter(
            (t) =>
              t.roundNumber === tournament.currentRound &&
              (t.playerOneUserId === viewerUserId || t.playerTwoUserId === viewerUserId),
          )
          .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
      : null;

  const myRole = getCrewRole(tournament, viewerUserId);
  const champion =
    (tournament.status === "final" || tournament.status === "archived") && standings.length > 0
      ? standings[0]
      : null;

  return {
    now,
    tournament,
    entries,
    rounds: bundle.rounds.sort((a, b) => a.roundNumber - b.roundNumber),
    tables: tables.sort((a, b) => a.roundNumber - b.roundNumber || a.tableNumber - b.tableNumber),
    feed,
    chat: bundle.chat ?? [],
    standings,
    myEntry,
    myTable,
    isCrew: myRole !== null,
    myRole,
    champion,
    truncated: Boolean(
      bundle.truncated &&
        (bundle.truncated.tables || bundle.truncated.entries || bundle.truncated.rounds),
    ),
  };
}

export async function joinTournament(
  slug: string,
  user: PublicUser,
  options: { midEvent?: boolean } = {},
): Promise<
  | { ok: true; entry: TournamentEntry; waitlisted: boolean }
  | { ok: false; error: string; status: number }
> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  if (
    !options.midEvent &&
    tournament.kind !== "arena" &&
    tournament.status === "live" &&
    tournament.currentRound > 0
  ) {
    return {
      ok: false,
      error: "Entries are closed for this round. Ask a director if you're at the venue.",
      status: 409,
    };
  }
  if (tournament.rated && user.isGuest) {
    return { ok: false, error: "Create an account to join rated events.", status: 401 };
  }
  if (
    tournament.status === "final" ||
    tournament.status === "archived" ||
    tournament.status === "cancelled" ||
    tournament.status === "voided"
  ) {
    return { ok: false, error: "This event has already ended.", status: 400 };
  }

  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  const existing = bundle.entries.find((e) => e.userId === user.id);
  if (existing && existing.status !== "withdrawn" && existing.status !== "removed") {
    return { ok: true, entry: existing, waitlisted: existing.status === "waitlisted" };
  }

  const activeCount = bundle.entries.filter(
    (e) =>
      e.status !== "withdrawn" &&
      e.status !== "removed" &&
      e.status !== "waitlisted" &&
      e.status !== "disqualified",
  ).length;
  const waitlisted = tournament.capacity > 0 && activeCount >= tournament.capacity;
  const status = waitlisted
    ? "waitlisted"
    : tournament.status === "live"
      ? "active"
      : // Online entrants are present by definition when they join (there is
        // no self check-in button for online events); in-person entrants
        // stay "registered" until the door/self check-in marks them here.
        tournament.where === "online"
        ? "checked_in"
        : "registered";

  const rating = pickRating(user, tournament.rules.dictionary, tournament.rules.minutesPerSide);
  const entry: TournamentEntry = existing
    ? {
        ...existing,
        status,
        rating,
        highestBadgeId: user.highestBadgeId ?? undefined,
        isFoundingPlayer: user.isFoundingPlayer ?? undefined,
        updatedAt: now,
      }
    : {
        id: `ent_${tournament.id}_${user.id}`,
        tournamentId: tournament.id,
        userId: user.id,
        handle: user.handle,
        handleLower: user.handle.toLowerCase(),
        name: user.fullName,
        avatarUrl: user.avatarUrl,
        countryCode: user.countryCode,
        rating,
        highestBadgeId: user.highestBadgeId ?? undefined,
        isFoundingPlayer: user.isFoundingPlayer ?? undefined,
        status,
        divisionId: DIVISION_DEFAULT_ID,
        seed: bundle.entries.length + 1,
        wins: 0,
        losses: 0,
        draws: 0,
        points: 0,
        spread: 0,
        firsts: 0,
        byes: 0,
        gamesPlayed: 0,
        highGame: 0,
        joinedAt: now,
        updatedAt: now,
      };

  const saved = await convexMutation<TournamentEntry>(api.tournaments.putEntry, { entry });

  if (!existing && !waitlisted) {
    await createSuspendedResults(tournament, saved, { tables: bundle.tables, rounds: bundle.rounds });
  }
  await appendFeedItem(tournament.id, {
    kind: "event_state",
    text: waitlisted
      ? `@${user.handle} joined the waitlist.`
      : `@${user.handle} joined the room.`,
    actorHandle: user.handle,
  });
  void sendTournamentJoinedEmail({ user, tournament, waitlisted });
  return { ok: true, entry: saved, waitlisted };
}

function seatHoldingCount(entries: readonly TournamentEntry[]): number {
  return entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  ).length;
}

/**
 * Mid-event entrants (joiners and waitlist promotions) receive the
 * division\u2019s suspended result for every round already played
 * (default void = neutral, nothing written).
 */
async function createSuspendedResults(
  tournament: TournamentRecord,
  entry: TournamentEntry,
  bundle: { tables: TournamentTable[]; rounds: TournamentRound[] },
): Promise<void> {
  if (tournament.currentRound < 1) return;
  const suspendedKind = tournament.divisions.find((d) => d.id === entry.divisionId)?.suspendedResult;
  if (suspendedKind !== "bye" && suspendedKind !== "forfeit") return;
  const now = Date.now();
  const nextTableNumber = new Map<number, number>();
  for (const tbl of bundle.tables) {
    const cur = nextTableNumber.get(tbl.roundNumber) ?? 0;
    if (tbl.tableNumber > cur) nextTableNumber.set(tbl.roundNumber, tbl.tableNumber);
  }
  for (const round of bundle.rounds) {
    const r = round.roundNumber;
    if (r > tournament.currentRound) continue;
    const tableNumber = (nextTableNumber.get(r) ?? 0) + 1;
    nextTableNumber.set(r, tableNumber);
    const lockedSlip: ScoreSlip =
      suspendedKind === "bye"
        ? {
            version: 1,
            status: "recorded",
            p1Score: 0,
            p2Score: 0,
            winnerSeat: "bye",
            winnerUserId: entry.userId,
            spread: 0,
            firstSeat: 0,
            endReason: `Suspended result \u2014 joined after round ${r}`,
            recordedAt: now,
            recordedBy: "engine",
          }
        : {
            version: 1,
            status: "recorded",
            p1Score: 0,
            p2Score: 50,
            winnerSeat: "forfeit",
            spread: -50,
            firstSeat: 0,
            endReason: `Suspended result \u2014 joined after round ${r}`,
            recordedAt: now,
            recordedBy: "engine",
          };
    const seat: TableSeat = {
      seatIndex: 0,
      userId: entry.userId,
      handle: entry.handle,
      name: entry.name,
      avatarUrl: entry.avatarUrl,
      countryCode: entry.countryCode,
      rating: entry.rating,
      highestBadgeId: entry.highestBadgeId,
      isFoundingPlayer: entry.isFoundingPlayer,
    };
    const suspendedTable: TournamentTable = {
      id: `tbl_${tournament.id}_r${r}_susp_${entry.userId}`,
      tournamentId: tournament.id,
      roundNumber: r,
      tableNumber,
      divisionId: entry.divisionId,
      status: "recorded",
      playerOneUserId: entry.userId,
      seats: [seat],
      nudges: [],
      lookers: [],
      isBye: suspendedKind === "bye",
      isSuspended: true,
      byeUserId: entry.userId,
      scoreSlip: lockedSlip,
      slipsHistory: [lockedSlip],
      updatedAt: now,
    };
    await convexMutation(api.tournaments.putTable, { table: suspendedTable });
  }
  await recomputeAndSaveStandings(tournament.id);
}

/**
 * Fill freed seats from the waitlist (oldest first). Fetches a fresh bundle
 * so counts reflect the mutation that freed the seat. Promotions into a
 * live event receive suspended results like mid-event joiners.
 */
async function promoteFromWaitlist(args: {
  tournament: TournamentRecord;
  asStatus: "registered" | "checked_in";
  maxPromotions?: number;
}): Promise<string[]> {
  const promoted: string[] = [];
  const max = args.maxPromotions ?? 1;
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: args.tournament.id,
  }).catch(() => null);
  if (!bundle) return promoted;
  const fresh = bundle.tournament;
  let held = seatHoldingCount(bundle.entries);
  const queue = bundle.entries
    .filter((e) => e.status === "waitlisted")
    .sort((a, b) => a.joinedAt - b.joinedAt);
  for (const candidate of queue) {
    if (promoted.length >= max) break;
    if (fresh.capacity > 0 && held >= fresh.capacity) break;
    await mutateEntry(candidate.id, (f) =>
      f.status === "waitlisted" ? { ...f, status: args.asStatus } : null,
    ).catch(() => null);
    const after = await convexQuery<TournamentEntry | null>(api.tournaments.getEntryById, {
      id: candidate.id,
    }).catch(() => null);
    if (!after || after.status === "waitlisted") continue;
    promoted.push(after.handle);
    held += 1;
    await createSuspendedResults(fresh, after, { tables: bundle.tables, rounds: bundle.rounds }).catch(
      () => null,
    );
    await appendFeedItem(fresh.id, {
      kind: "event_state",
      text: `@${after.handle} promoted from the waitlist.`,
    }).catch(() => null);
  }
  return promoted;
}

/**
 * Mark entrants who registered but never checked in (and never played) as
 * no-show. Checked-in/active players are present by definition and are
 * never touched. Returns how many entries were marked.
 */
async function markUncheckedNoShows(args: {
  tournament: TournamentRecord;
  entries: TournamentEntry[];
  excludeUserIds?: ReadonlySet<string>;
  actorUserId: string;
  actorHandle: string;
  role: CrewRole | "system";
  reason: string;
  feedText: (marked: number) => string;
  /** When set (clock sweep), only entrants who joined before this instant
   *  can be marked, late joiners entered after the door closed on paper
   *  but the director kept entries open, so they are not instant no-shows. */
  onlyJoinedBefore?: number;
}): Promise<number> {
  let marked = 0;
  for (const e of args.entries) {
    if (e.status !== "registered" || e.gamesPlayed > 0) continue;
    if (args.onlyJoinedBefore !== undefined && e.joinedAt >= args.onlyJoinedBefore) continue;
    if (args.excludeUserIds?.has(e.userId)) continue;
    await mutateEntry(e.id, (f) =>
      f.status === "registered" &&
      f.gamesPlayed === 0 &&
      (args.onlyJoinedBefore === undefined || f.joinedAt < args.onlyJoinedBefore)
        ? { ...f, status: "no_show" }
        : null,
    ).catch(() => null);
    const after = await convexQuery<TournamentEntry | null>(api.tournaments.getEntryById, {
      id: e.id,
    }).catch(() => null);
    if (after?.status === "no_show") marked += 1;
  }
  if (marked > 0) {
    await appendFeedItem(args.tournament.id, {
      kind: "event_state",
      text: args.feedText(marked),
    }).catch(() => null);
    await appendAuditLog(args.tournament.id, {
      actorUserId: args.actorUserId,
      actorHandle: args.actorHandle,
      role: args.role,
      action: "entry.auto_no_show",
      target: args.tournament.id,
      after: { reason: args.reason, marked },
    }).catch(() => null);
  }
  return marked;
}


export async function withdrawFromTournament(
  slug: string,
  user: PublicUser,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found." };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found." };
  const entry = bundle.entries.find((e) => e.userId === user.id);
  if (!entry) return { ok: false, error: "You are not entered in this event." };

  const openTable = bundle.tables.find(
    (t) =>
      t.roundNumber === tournament.currentRound &&
      (t.playerOneUserId === user.id || t.playerTwoUserId === user.id) &&
      t.status !== "recorded",
  );
  if (openTable) {
    return {
      ok: false,
      error:
        "Finish your current round first, or ask a director to forfeit your table.",
    };
  }

  await mutateEntry(entry.id, (fresh) =>
    fresh.status === "removed" ? null : { ...fresh, status: "withdrawn" },
  );
  // A seat just freed: promote the oldest waitlisted player (registered, so
  // the director still decides whether they play the current round).
  await promoteFromWaitlist({ tournament, asStatus: "registered" }).catch(() => []);
  await appendFeedItem(tournament.id, {
    kind: "event_state",
    text: `@${user.handle} withdrew.`,
    actorHandle: user.handle,
  });
  return { ok: true };
}

export async function pairNextRound(
  slug: string,
  actor: PublicUser,
): Promise<
  | { ok: true; round: TournamentRound; tables: TournamentTable[] }
  | { ok: false; error: string; status: number }
> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  if (tournament.kind === "arena") {
    return { ok: false, error: "Arena rounds pair continuously.", status: 400 };
  }
  // One pairing path: the same division-aware, repeat-checked draw the
  // director chooser previews, so the baton can never produce a different round.
  const res = await publishCustomRound(slug, actor, {
    intent: tournament.intent,
    allowRepeat: false,
    earlyPair: false,
  });
  if (!res.ok) return res;
  return { ok: true, round: res.round, tables: res.tables };
}

export async function finishTournament(
  slug: string,
  actor: PublicUser,
): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string }> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return { ok: false, error: "Event not found." };
  const role = getCrewRole(tournament, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can finish this event." };
  }

  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (bundle?.tables.some((t) => t.status === "disputed")) {
    return { ok: false, error: "Resolve open disputes before finishing." };
  }
  if (tournament.status === "final" || tournament.status === "archived") {
    return { ok: false, error: "This event is already finished." };
  }
  const unrecorded =
    bundle?.tables.filter(
      (t) => t.roundNumber === tournament.currentRound && t.status !== "recorded",
    ) ?? [];
  if (unrecorded.length > 0) {
    return {
      ok: false,
      error: `${unrecorded.length} table${unrecorded.length === 1 ? "" : "s"} still unrecorded. Post, forfeit or void them first.`,
    };
  }

  const nextStatus = tournament.rated ? "final" : "archived";
  const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
    tournament: {
      ...tournament,
      status: nextStatus,
      finalizedAt: now,
      ...(tournament.rated
        ? { provisionalUntil: now + RATED_CORRECTION_WINDOW_MS }
        : { archivedAt: now }),
    },
    expectedRevision: tournament.revision,
  });

  await appendFeedItem(updated.id, {
    kind: "event_state",
    text: tournament.rated
      ? "Event finished. Results are provisional for 24 hours."
      : "Event finished and archived.",
    actorHandle: actor.handle,
  });
  await appendAuditLog(updated.id, {
    actorUserId: actor.id,
    actorHandle: actor.handle,
    role,
    action: "tournament.finished",
    target: updated.id,
  });
  void sendTournamentFinalEmails(updated);
  const finalUserIds = (bundle?.entries ?? [])
    .filter((e: any) => e && e.userId && e.status !== "withdrawn" && e.status !== "removed")
    .map((e: any) => String(e.userId));
  void import("./push")
    .then(({ notifyTournamentFinished }) =>
      notifyTournamentFinished({
        tournamentId: updated.id,
        slug: updated.slug,
        name: updated.name,
        userIds: finalUserIds,
      }),
    )
    .catch((err) => console.error("[push] tournament final failed", err));
  return { ok: true, tournament: updated };
}

async function resolveTableForSlug(
  slug: string,
  tableNumber: number,
  now = Date.now(),
): Promise<{
  tournament: TournamentRecord;
  table: TournamentTable;
  feed: TournamentFeedItem[];
  rounds: TournamentRound[];
  chat: TournamentChatItem[];
} | null> {
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return null;
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return null;

  const tables = bundle.tables;

  const matching = tables
    .filter((t) => t.tableNumber === tableNumber)
    .sort((a, b) => b.roundNumber - a.roundNumber);
  const table =
    matching.find((t) => t.roundNumber === tournament.currentRound) ?? matching[0] ?? null;
  if (!table) return null;
  return { tournament, table, feed: bundle.feed ?? [], rounds: bundle.rounds ?? [], chat: bundle.chat ?? [] };
}


/**
 * Write a whole-table change guarded by the snapshot's `updatedAt`. On a
 * conflict, rebuild the same change on the fresh row (so slip versions and
 * history append to current state, never to a stale snapshot) and retry once.
 */
async function putTableWithRetry(
  firstAttempt: TournamentTable,
  rebuild: (fresh: TournamentTable) => TournamentTable,
): Promise<TournamentTable> {
  // Every attempt writes rebuild(base), never the raw base row. (Writing
  // the base row on the happy path silently no-ops the caller's change:
  // walkovers/forfeits appeared to file while the table stayed untouched,
  // re-firing every sweep.) Retry on ANY write failure with a fresh read:
  // Convex surfaces OCC conflicts as generic "Server Error"s, so they
  // cannot be reliably detected from the client error. Rebuild stays
  // outside the try so deliberate aborts (WALKOVER_SKIP,
  // QR_ALREADY_RECORDED) propagate immediately.
  let base = firstAttempt;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const candidate = rebuild(base);
    try {
      return await convexMutation<TournamentTable>(api.tournaments.putTable, {
        table: candidate,
        expectedUpdatedAt: base.updatedAt,
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 3) break;
      const fresh = await convexQuery<TournamentTable | null>(api.tournaments.getTableById, {
        id: firstAttempt.id,
      }).catch(() => null);
      if (!fresh) break;
      base = fresh;
      await new Promise((r) => setTimeout(r, 25 * (attempt + 1)));
    }
  }
  throw lastErr ?? new Error("putTableWithRetry exhausted");
}

/**
 * Apply an entry change to the freshest row, retrying on OCC conflicts.
 * `transform` returning null means "no change needed on the fresh row".
 */
async function mutateEntry(
  entryId: string,
  transform: (fresh: TournamentEntry) => TournamentEntry | null,
): Promise<TournamentEntry | null> {
  // Retry on ANY write failure with a fresh read each attempt (see
  // putTableWithRetry: OCC conflicts arrive as generic "Server Error"s).
  // Callers that must know a write landed re-check status afterwards.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const fresh = await convexQuery<TournamentEntry | null>(api.tournaments.getEntryById, {
      id: entryId,
    });
    if (!fresh) return null;
    const next = transform(fresh);
    if (!next) return fresh;
    try {
      return await convexMutation<TournamentEntry>(api.tournaments.putEntry, {
        entry: next,
        expectedUpdatedAt: fresh.updatedAt,
      });
    } catch {
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 25 * (attempt + 1)));
      }
    }
  }
  return await convexQuery<TournamentEntry | null>(api.tournaments.getEntryById, {
    id: entryId,
  });
}

/**
 * Atomically transition a `set` table into a live game when the 3-tile deal
 * countdown hits zero (Flow D8). Uses OCC on `tournamentTables` so concurrent
 * calls from both seats never create duplicate games.
 */
/** Live profile for a seat, falling back to the seat snapshot (deleted accounts, guests). */
async function buildSeatUser(seat: TableSeat): Promise<PublicUser> {
  const live = seat.userId ? await getUserById(seat.userId).catch(() => null) : null;
  return (
    live ?? {
      id: seat.userId,
      handle: seat.handle,
      fullName: seat.name,
      countryCode: seat.countryCode,
      avatarUrl: seat.avatarUrl,
      bio: "",
      ratings: {
        cswRapid: seat.rating,
        cswRegular: seat.rating,
        cswBlitz: seat.rating,
        nwlRapid: seat.rating,
      },
      online: true,
    }
  );
}

async function maybeDealTable(
  tournament: TournamentRecord,
  table: TournamentTable,
  now = Date.now(),
): Promise<TournamentTable> {
  if (table.status !== "set" || table.gameId) return table;
  if (!table.dealCountdownEndsAt || now < table.dealCountdownEndsAt) return table;
  if (table.hold && now < table.hold.expiresAt) return table;
  if (tournament.where === "in_person") return table;

  const s1 = table.seats[0];
  const s2 = table.seats[1];
  if (!s1 || !s2 || !s1.seatedAt || !s2.seatedAt) return table;

  // Claim deal via OCC bump on table first before creating the game record.
  const claimingTable: TournamentTable = {
    ...table,
    status: "live",
    dealCountdownEndsAt: undefined,
  };
  let committed: TournamentTable;
  try {
    committed = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: claimingTable,
      expectedUpdatedAt: table.updatedAt,
    });
  } catch {
    // Another request won the deal race; re-read fresh table.
    const fresh = await convexQuery<TournamentTable | null>(api.tournaments.getTableById, {
      id: table.id,
    });
    return fresh ?? table;
  }

  // Start the game from the players' live ratings, not the rating frozen at
  // signup: a rated event with several games per player would otherwise
  // compute every game from the same pre-event number.
  const [creatorUser, opponentUser] = await Promise.all([
    buildSeatUser(s1),
    buildSeatUser(s2),
  ]);

  const divRules = effectiveRules(tournament, table.divisionId);
  const game = await createGameRecord({
    mode: "tournament",
    creator: creatorUser,
    opponentUser,
    dictionary: divRules.dictionary,
    minutesPerSide: divRules.minutesPerSide,
    overtimeMaxSec: divRules.overtimeMaxSec,
    incrementSec: divRules.incrementSec,
    challengeRule: divRules.challengeRule,
    rated: effectiveRated(tournament, table.divisionId),
    tournamentMeta: {
      tournamentId: tournament.id,
      slug: tournament.slug,
      name: tournament.name,
      roundNumber: table.roundNumber,
      tableNumber: table.tableNumber,
      tableId: table.id,
    },
    ...(divRules.vegasScoring ? { vegasScoring: true } : {}),
  });

  const finalTable = await convexMutation<TournamentTable>(api.tournaments.patchTable, {
    tableId: committed.id,
    patch: { gameId: game.id },
  });

  // Update `firsts` balance for player 1 (`F7`) on the fresh entry row, so a
  // concurrent standings recompute or check-in is never overwritten.
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const p1Entry = bundle?.entries.find((e) => e.userId === s1.userId);
  if (p1Entry) {
    await mutateEntry(p1Entry.id, (fresh) => ({ ...fresh, firsts: fresh.firsts + 1 }));
  }

  await appendFeedItem(tournament.id, {
    kind: "table_set",
    text: `Table ${table.tableNumber} dealt (@${s1.handle} vs @${s2.handle}).`,
    tableNumber: table.tableNumber,
    roundNumber: table.roundNumber,
  });

  return finalTable;
}

export async function getWaitingRoom(
  slug: string,
  tableNumber: number,
  viewerUserId?: string | null,
  sessionKey = "anon",
  now = Date.now(),
): Promise<WaitingRoomSnapshot | null> {
  const resolved = await resolveTableForSlug(slug, tableNumber, now);
  if (!resolved) return null;
  let { tournament, table, feed, rounds, chat } = resolved;

  const isPlayer1 = Boolean(viewerUserId && table.playerOneUserId === viewerUserId);
  const isPlayer2 = Boolean(viewerUserId && table.playerTwoUserId === viewerUserId);
  const mySeatIndex: 0 | 1 | null = isPlayer1 ? 0 : isPlayer2 ? 1 : null;
  const isLooker = mySeatIndex === null;

  // Table lifecycle (hold expiry, stale lookers, my presence) runs inside one
  // Convex transaction on the current row: two players polling at once can
  // no longer overwrite each other's seats with a stylistic whole-table write.
  {
    const mySeat = mySeatIndex !== null ? table.seats[mySeatIndex] : undefined;
    const seatStale =
      mySeatIndex !== null &&
      Boolean(viewerUserId) &&
      mySeat &&
      (!mySeat.lastSeenAt || now - mySeat.lastSeenAt > 10_000);
    const holdExpired = Boolean(table.hold && now >= table.hold.expiresAt);
    const lookersStale = table.lookers.some((l) => now - l.lastSeenAt > PRESENCE_ONLINE_MS);
    if (holdExpired || seatStale || lookersStale) {
      table = await convexMutation<TournamentTable>(api.tournaments.applyTableLifecycle, {
        tableId: table.id,
        now,
        dealMs: DEAL_COUNTDOWN_MS,
        presenceMs: PRESENCE_ONLINE_MS,
        seatIndexToTouch: mySeatIndex ?? undefined,
      });
    }

    table = await maybeDealTable(tournament, table, now);
  }

  const dealRemainingMs =
    table.status === "set" && table.dealCountdownEndsAt
      ? Math.max(0, table.dealCountdownEndsAt - now)
      : null;
  const holdRemainingMs =
    table.status === "held" && table.hold
      ? Math.max(0, table.hold.expiresAt - now)
      : null;
  const lastMyNudge = viewerUserId
    ? table.nudges
        .filter((n) => n.fromUserId === viewerUserId)
        .sort((a, b) => b.sentAt - a.sentAt)[0]
    : undefined;
  const nudgeCooldownMs = lastMyNudge
    ? Math.max(0, lastMyNudge.sentAt + NUDGE_COOLDOWN_MS - now)
    : 0;

  // Avoid unused warning on sessionKey when viewer is player.
  void sessionKey;

  const roundPublishedAt =
    rounds.find((r) => r.roundNumber === table.roundNumber)?.publishedAt ?? null;
  const walkover = walkoverDue({ tournament, table, roundPublishedAt, now });

  return {
    now,
    tournament: {
      ...tournament,
      rules: effectiveRules(tournament, table.divisionId),
      rated: effectiveRated(tournament, table.divisionId),
    },
    table,
    mySeatIndex,
    isLooker,
    dealRemainingMs,
    holdRemainingMs,
    nudgeCooldownMs,
    announcement: latestDirectorAnnouncement(feed),
    chat,
    walkoverDueAt: walkover.dueAt,
    walkoverForMe: walkover.winnerSeat !== null && walkover.winnerSeat === mySeatIndex,
    walkoverAgainstMe:
      walkover.winnerSeat !== null &&
      mySeatIndex !== null &&
      walkover.winnerSeat !== mySeatIndex &&
      !table.seats[mySeatIndex]?.seatedAt,
  };
}

export async function performTableAction(input: {
  slug: string;
  tableNumber: number;
  user: PublicUser | null;
  sessionKey: string;
  action: "seat" | "leave_seat" | "hold" | "nudge" | "escalate" | "look_on" | "heartbeat";
}): Promise<
  | { ok: true; snapshot: WaitingRoomSnapshot }
  | { ok: false; error: string; status: number }
> {
  const now = Date.now();
  const resolved = await resolveTableForSlug(input.slug, input.tableNumber, now);
  if (!resolved) return { ok: false, error: "Table not found.", status: 404 };
  const { tournament } = resolved;
  let { table } = resolved;

  const user = input.user;
  const seatIndex =
    user && table.playerOneUserId === user.id
      ? 0
      : user && table.playerTwoUserId === user.id
        ? 1
        : null;

  if (input.action === "look_on") {
    table = await convexMutation<TournamentTable>(api.tournaments.touchTableLooker, {
      tableId: table.id,
      sessionKey: input.sessionKey,
      userId: user?.id,
      handle: user?.handle,
      name: user?.fullName,
      addLooker: seatIndex === null,
      now,
      presenceMs: PRESENCE_ONLINE_MS,
    });
    const snap = await getWaitingRoom(input.slug, input.tableNumber, user?.id, input.sessionKey, now);
    return { ok: true, snapshot: snap! };
  }

  if (!user) {
    return { ok: false, error: "Sign in to take a seat.", status: 401 };
  }

  if (input.action === "heartbeat") {
    const snap = await getWaitingRoom(input.slug, input.tableNumber, user.id, input.sessionKey, now);
    return { ok: true, snapshot: snap! };
  }

  if (seatIndex === null) {
    return { ok: false, error: "You are not seated at this table.", status: 403 };
  }

  const seats: TableSeat[] = table.seats.map((s) => ({ ...s }));
  const mySeat = seats[seatIndex];
  if (!mySeat) return { ok: false, error: "Seat unavailable.", status: 400 };

  if (table.status === "live" || table.status === "recorded") {
    const snap = await getWaitingRoom(input.slug, input.tableNumber, user.id, input.sessionKey, now);
    return { ok: true, snapshot: snap! };
  }

  if (input.action === "seat" || input.action === "leave_seat") {
    const res = await convexMutation<{
      ok: boolean;
      reason?: string;
      changed: boolean;
      table: TournamentTable;
    }>(api.tournaments.setSeatSeated, {
      tableId: table.id,
      seatIndex,
      seated: input.action === "seat",
      now,
      dealMs: DEAL_COUNTDOWN_MS,
    });
    if (!res.ok) {
      return { ok: false, error: "Seat unavailable.", status: 400 };
    }
    table = res.table;
  } else if (input.action === "hold") {
    if (mySeat.holdUsed) {
      return { ok: false, error: "You have already used your hold this round.", status: 400 };
    }
    const res = await convexMutation<{
      ok: boolean;
      reason?: string;
      changed: boolean;
      table: TournamentTable;
    }>(api.tournaments.placeTableHold, {
      tableId: table.id,
      seatIndex,
      userId: user.id,
      handle: user.handle,
      name: user.fullName,
      now,
      holdMs: HOLD_MAX_MS,
    });
    if (!res.ok) {
      return res.reason === "hold_used"
        ? { ok: false, error: "You have already used your hold this round.", status: 400 }
        : { ok: false, error: "This table can no longer be held.", status: 400 };
    }
    table = res.table;
    await appendFeedItem(tournament.id, {
      kind: "hold",
      text: `Table ${table.tableNumber} · @${user.handle} asked for a minute.`,
      actorHandle: user.handle,
      tableNumber: table.tableNumber,
      roundNumber: table.roundNumber,
    });
  } else if (input.action === "nudge") {
    const opp = seats[seatIndex === 0 ? 1 : 0];
    if (!opp) return { ok: false, error: "No opponent at this table.", status: 400 };
    const lastNudge = table.nudges
      .filter((n) => n.fromUserId === user.id)
      .sort((a, b) => b.sentAt - a.sentAt)[0];
    if (lastNudge && now - lastNudge.sentAt < NUDGE_COOLDOWN_MS) {
      return { ok: false, error: "Wait a moment before nudging again.", status: 429 };
    }
    const nudgeRes = await convexMutation<{
      ok: boolean;
      reason?: string;
      changed: boolean;
      table: TournamentTable;
    }>(api.tournaments.appendTableNudge, {
      tableId: table.id,
      fromUserId: user.id,
      toUserId: opp.userId,
      now,
      cooldownMs: NUDGE_COOLDOWN_MS,
    });
    if (!nudgeRes.ok) {
      return { ok: false, error: "Wait a moment before nudging again.", status: 429 };
    }
    table = nudgeRes.table;
    await appendFeedItem(tournament.id, {
      kind: "nudge",
      text: `@${user.handle} nudged @${opp.handle} for Table ${table.tableNumber}.`,
      actorHandle: user.handle,
      tableNumber: table.tableNumber,
      roundNumber: table.roundNumber,
    });
  } else if (input.action === "escalate") {
    const escRes = await convexMutation<{
      ok: boolean;
      changed: boolean;
      table: TournamentTable;
    }>(api.tournaments.escalateTable, {
      tableId: table.id,
      reason: `Requested by @${user.handle}`,
      now,
    });
    table = escRes.table;
    if (escRes.changed) {
      await appendFeedItem(tournament.id, {
        kind: "director_note",
        text: `Table ${table.tableNumber} asked for a director.`,
        actorHandle: user.handle,
        tableNumber: table.tableNumber,
        roundNumber: table.roundNumber,
      });
    }
  }

  const snap = await getWaitingRoom(input.slug, input.tableNumber, user.id, input.sessionKey, now);
  return { ok: true, snapshot: snap! };
}

/**
 * Automatically file the Score Slip when a tournament game reaches `status === "done"` (Flow E3).
 * Idempotent by `game.id` so duplicate writes or retries never double-count standings.
 */
export async function recordTournamentGameResult(game: StoredGameRecord): Promise<void> {
  if (!game.tournamentMeta || game.status !== "done") return;
  const { tournamentId, tableId } = game.tournamentMeta;
  const now = Date.now();

  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId,
  });
  if (!bundle) return;
  if (bundle.truncated?.tables || bundle.truncated?.entries) {
    console.error(
      "[tournaments] refusing to file a result from a truncated bundle",
      tournamentId,
      bundle.truncated,
    );
    return;
  }

  const table =
    (await convexQuery<TournamentTable | null>(api.tournaments.getTableById, {
      id: tableId,
    })) ?? bundle.tables.find((t) => t.id === tableId || t.gameId === game.id);
  if (!table) return;
  if (table.status === "recorded" && table.scoreSlip?.gameId === game.id) {
    return;
  }
  // A director's manual result (forfeit/void/amended/posted) stands: never
  // overwrite a crew slip with the auto-recorded game outcome.
  if (table.scoreSlip?.recordedBy === "crew") {
    return;
  }

  const p1Score = game.playerOne.score;
  const p2Score = game.playerTwo.score;
  const winnerSeat: ScoreSlip["winnerSeat"] = game.winnerIndex ?? "draw";
  const winnerUserId =
    winnerSeat === 0
      ? game.playerOne.userId
      : winnerSeat === 1
        ? game.playerTwo.userId
        : undefined;

  const bestMove = game.moves
    .filter((m) => m.kind === "play" && !(m.challenged && m.challengeResult === "upheld"))
    .sort((a, b) => b.points - a.points)[0];

  const slip: ScoreSlip = {
    version: (table.scoreSlip?.version ?? 0) + 1,
    status: "recorded",
    p1Score,
    p2Score,
    winnerSeat,
    winnerUserId,
    spread: Math.abs(p1Score - p2Score),
    firstSeat: 0,
    endReason: game.endReason ?? "Game finished",
    gameId: game.id,
    recordedAt: now,
    recordedBy: "engine",
  };

  // Table + round move together in one Convex transaction, idempotent per
  // game, so a retry or a concurrent finalize cannot double-file or leave the
  // round stuck open.
  const filed = await convexMutation<{
    ok: boolean;
    duplicate?: boolean;
    roundComplete?: boolean;
    reason?: string;
  }>(api.tournaments.recordTableResult, {
    tableId: table.id,
    gameId: game.id,
    slip,
    now,
  });
  if (!filed.ok || filed.duplicate) return;

  // Best word is per-player colour the canonical recompute does not derive;
  // standings stats themselves are recomputed from the filed slips below, so
  // there is a single source of truth and no snapshot-increment drift.
  const players: Array<{ userId?: string; idx: 0 | 1 }> = [
    { userId: game.playerOne.userId, idx: 0 },
    { userId: game.playerTwo.userId, idx: 1 },
  ];
  await Promise.all(
    players.map(async (u) => {
      if (!u.userId) return;
      const entry = bundle.entries.find((e) => e.userId === u.userId);
      if (!entry) return;
      const myBestMove = game.moves
        .filter(
          (m) =>
            m.kind === "play" &&
            m.playerIndex === u.idx &&
            !(m.challenged && m.challengeResult === "upheld"),
        )
        .sort((a, b) => b.points - a.points)[0];
      if (!myBestMove) return;
      await mutateEntry(entry.id, (fresh) =>
        !fresh.bestWord || myBestMove.points > fresh.bestWord.points
          ? { ...fresh, bestWord: { word: myBestMove.word, points: myBestMove.points } }
          : null,
      );
    }),
  );
  await recomputeAndSaveStandings(tournamentId);

  await appendFeedItem(tournamentId, {
    kind: "score_slip",
    text: `Table ${table.tableNumber} · @${game.playerOne.handle} ${p1Score}-${p2Score} @${game.playerTwo.handle}`,
    tableNumber: table.tableNumber,
    roundNumber: table.roundNumber,
  });

  await appendAuditLog(tournamentId, {
    actorUserId: "system_engine",
    actorHandle: "engine",
    role: "system",
    action: "result.recorded",
    target: table.id,
    after: {
      p1Score,
      p2Score,
      winnerSeat,
      gameId: game.id,
      bestWord: bestMove ? `${bestMove.word} (${bestMove.points})` : undefined,
    },
  });

  // Only the winner of the round's last table finalizes the event, using the
  // tournament row itself rather than a stale bundle.
  if (filed.roundComplete) {
    const t = await convexQuery<TournamentRecord | null>(api.tournaments.getById, {
      id: tournamentId,
    });
    if (
      t &&
      t.kind !== "arena" &&
      table.roundNumber >= t.totalRounds &&
      t.status !== "final" &&
      t.status !== "archived"
    ) {
      const nextStatus = t.rated ? "final" : "archived";
      const finalized: TournamentRecord = {
        ...t,
        status: nextStatus,
        finalizedAt: now,
        ...(t.rated
          ? { provisionalUntil: now + RATED_CORRECTION_WINDOW_MS }
          : { archivedAt: now }),
      };
      await convexMutation(api.tournaments.putTournament, {
        tournament: finalized,
      });
      await appendFeedItem(tournamentId, {
        kind: "event_state",
        text: t.rated
          ? "All rounds complete. Results are provisional for 24 hours."
          : "All rounds complete. Final standings are archived.",
      });
      void sendTournamentFinalEmails(finalized);
    }
  }
}

export async function getHostHouseRules(userId?: string | null): Promise<HostHouseRules> {
  if (!userId) return { ...KOALA_DEFAULT_HOUSE_RULES };
  const stored = await convexQuery<HostHouseRules | null>(api.tournaments.getHostRules, {
    userId,
  });
  if (!stored) return { ...KOALA_DEFAULT_HOUSE_RULES, userId };
  return { ...KOALA_DEFAULT_HOUSE_RULES, ...stored, isDefault: false };
}

export async function saveHostHouseRules(
  user: PublicUser,
  input: Partial<HostHouseRules>,
): Promise<{ ok: true; rules: HostHouseRules } | { ok: false; error: string }> {
  if (user.isGuest) {
    return { ok: false, error: "Create an account to save house rules." };
  }
  const current = await getHostHouseRules(user.id);
  const next: HostHouseRules = {
    userId: user.id,
    dictionary: input.dictionary === "NWL23" ? "NWL23" : input.dictionary === "CSW24" ? "CSW24" : current.dictionary,
    minutesPerSide:
      typeof input.minutesPerSide === "number" && Number.isFinite(input.minutesPerSide)
        ? Math.max(3, Math.min(45, Math.round(input.minutesPerSide)))
        : current.minutesPerSide,
    incrementSec:
      typeof input.incrementSec === "number" && Number.isFinite(input.incrementSec)
        ? Math.max(0, Math.min(60, Math.round(input.incrementSec)))
        : current.incrementSec,
    overtimeMaxSec:
      typeof input.overtimeMaxSec === "number" && Number.isFinite(input.overtimeMaxSec)
        ? Math.max(60, Math.min(1800, Math.round(input.overtimeMaxSec)))
        : current.overtimeMaxSec,
    challengeRule: isChallengeRule(input.challengeRule)
      ? input.challengeRule
      : current.challengeRule,
    defaultIntent: input.defaultIntent ?? current.defaultIntent,
    defaultWhere: input.defaultWhere ?? current.defaultWhere,
    allowLookers: input.allowLookers ?? current.allowLookers,
    allowTableTalk: input.allowTableTalk ?? current.allowTableTalk,
    vegasScoring: input.vegasScoring ?? current.vegasScoring,
    isDefault: false,
  };
  const saved = await convexMutation<HostHouseRules>(api.tournaments.putHostRules, {
    userId: user.id,
    rules: next,
  });
  return { ok: true, rules: saved };
}

export async function listHostPastTournaments(userId: string): Promise<TournamentRecord[]> {
  const all = await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, { limit: 80 });
  return all.filter((t) => t.hostUserId === userId && !t.canopyEventId).slice(0, 12);
}

export async function cloneTournamentFromPast(
  host: PublicUser,
  sourceSlug: string,
): Promise<
  | { ok: true; tournament: TournamentRecord; diffLine: string }
  | { ok: false; error: string }
> {
  if (host.isGuest) return { ok: false, error: "Create an account to host." };
  const source = await resolveTournamentBySlug(sourceSlug);
  if (!source) return { ok: false, error: "Source event not found." };
  const now = Date.now();
  const oneWeekMs = 7 * 24 * 60 * 60_000;
  const nextStart = source.startsAt > now ? source.startsAt + oneWeekMs : now + oneWeekMs;
  const res = await createTournament(host, {
    name: source.name,
    description: source.description,
    startsAt: nextStart,
    where: source.where,
    visibility: source.visibility,
    kind: source.kind,
    intent: source.intent,
    totalRounds: source.totalRounds,
    rated: source.rated,
    capacity: source.capacity,
    dictionary: source.rules.dictionary,
    minutesPerSide: source.rules.minutesPerSide,
    overtimeMaxSec: source.rules.overtimeMaxSec,
    challengeRule: source.rules.challengeRule,
    allowLookers: source.rules.allowLookers,
    vegasScoring: source.rules.vegasScoring,
    allowTableTalk: source.rules.allowTableTalk,
    publishNow: false,
  });
  if (!res.ok) return res;
  return {
    ok: true,
    tournament: res.tournament,
    diffLine: "Same format and rules. New date. 0 players.",
  };
}

export async function previewRoundForDirector(
  slug: string,
  actor: PublicUser,
  options: {
    intent?: PairingIntent;
    allowRepeat?: boolean;
    advanced?: AdvancedPairingOptions;
  } = {},
): Promise<
  | {
      ok: true;
      roundNumber: number;
      pendingTablesCount: number;
      chooserOptions: RoundChooserOption[];
      preview: PairingPreviewResult;
      activeEntries: TournamentEntry[];
    }
  | { ok: false; error: string; status: number }
> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can preview pairings.", status: 403 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  const activeEntries = bundle.entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  );
  const nextRoundNumber = tournament.currentRound + 1;
  const pendingTablesCount = bundle.tables.filter(
    (tbl) => tbl.roundNumber === tournament.currentRound && tbl.status !== "recorded",
  ).length;
  const intent = options.intent ?? tournament.intent;

  const chooserOptions = buildChooserOptions({
    entries: activeEntries,
    previousTables: bundle.tables,
    roundNumber: nextRoundNumber,
    currentIntent: intent,
    divisions: tournament.divisions,
    roundControls: tournament.roundControls,
  });

  const preview = buildPairingPreview({
    entries: activeEntries,
    previousTables: bundle.tables,
    roundNumber: nextRoundNumber,
    intent,
    allowRepeat: options.allowRepeat,
    advanced: {
      ...options.advanced,
      totalRounds: tournament.totalRounds,
    },
    divisions: tournament.divisions,
    roundControls: tournament.roundControls,
  });

  return {
    ok: true,
    roundNumber: nextRoundNumber,
    pendingTablesCount,
    chooserOptions,
    preview,
    activeEntries,
  };
}

export async function publishCustomRound(
  slug: string,
  actor: PublicUser,
  input: {
    intent: PairingIntent;
    allowRepeat?: boolean;
    earlyPair?: boolean;
    advanced?: AdvancedPairingOptions;
    manualPairs?: Array<{ p1UserId: string; p2UserId: string }>;
    byeUserId?: string | null;
    /** One bye per odd division; `byeUserId` kept for older callers. */
    byeUserIds?: string[];
  },
): Promise<
  | { ok: true; round: TournamentRound; tables: TournamentTable[] }
  | { ok: false; error: string; status: number }
> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can pair rounds.", status: 403 };
  }
  if (tournament.status === "paused") {
    return { ok: false, error: "Resume the event before pairing.", status: 409 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };
  if (bundle.tables.some((t) => t.status === "disputed")) {
    return { ok: false, error: "Resolve open table disputes first.", status: 409 };
  }

  const pendingCurrent = bundle.tables.filter(
    (tbl) => tbl.roundNumber === tournament.currentRound && tbl.status !== "recorded",
  );
  if (pendingCurrent.length > 0 && !input.earlyPair) {
    return {
      ok: false,
      error: `${pendingCurrent.length} table${pendingCurrent.length === 1 ? "" : "s"} still playing. Confirm early pairing to proceed.`,
      status: 409,
    };
  }

  const nextRoundNumber = tournament.currentRound + 1;
  if (nextRoundNumber > tournament.totalRounds) {
    return { ok: false, error: "All scheduled rounds have been paired.", status: 400 };
  }

  const activeEntries: TournamentEntry[] = [];
  for (const e of bundle.entries) {
    if (e.status === "registered" || e.status === "checked_in" || e.status === "active") {
      const promoted = e.status === "active" ? e : { ...e, status: "active" as const };
      if (promoted !== e) {
        await convexMutation(api.tournaments.patchEntry, {
          entryId: e.id,
          patch: { status: "active" },
        });
      }
      activeEntries.push(promoted);
    }
  }
  if (activeEntries.length < 2) {
    return { ok: false, error: "Need at least 2 active players to pair.", status: 400 };
  }

  const entryMap = new Map(activeEntries.map((e) => [e.userId, e]));
  const priorRoundMap = new Map<string, number>();
  for (const t of bundle.tables) {
    if (t.playerOneUserId && t.playerTwoUserId) {
      const k =
        t.playerOneUserId < t.playerTwoUserId
          ? `${t.playerOneUserId}::${t.playerTwoUserId}`
          : `${t.playerTwoUserId}::${t.playerOneUserId}`;
      if (!priorRoundMap.has(k)) priorRoundMap.set(k, t.roundNumber);
    }
  }

  let resolvedPairs: Array<{ p1: TournamentEntry; p2: TournamentEntry; divisionId: string }> = [];
  const byeEntries: TournamentEntry[] = [];

  if (input.manualPairs && input.manualPairs.length > 0) {
    const seen = new Set<string>();
    for (const pair of input.manualPairs) {
      const p1 = entryMap.get(pair.p1UserId);
      const p2 = entryMap.get(pair.p2UserId);
      if (!p1 || !p2 || p1.userId === p2.userId) {
        return { ok: false, error: "Invalid manual pairing.", status: 400 };
      }
      if (seen.has(p1.userId) || seen.has(p2.userId)) {
        return { ok: false, error: "A player appears in two tables.", status: 400 };
      }
      seen.add(p1.userId);
      seen.add(p2.userId);
      resolvedPairs.push({ p1, p2, divisionId: p1.divisionId });
    }
    const manualByeIds = [
      ...new Set([
        ...(input.byeUserIds ?? []),
        ...(input.byeUserId ? [input.byeUserId] : []),
      ]),
    ];
    for (const byeId of manualByeIds) {
      if (seen.has(byeId)) {
        return { ok: false, error: "Bye player is already paired.", status: 400 };
      }
      const b = entryMap.get(byeId);
      if (!b) {
        return { ok: false, error: "Bye player is not in this event.", status: 400 };
      }
      seen.add(b.userId);
      byeEntries.push(b);
    }
    if (seen.size !== activeEntries.length) {
      return { ok: false, error: "Place every active player at a table or bye.", status: 400 };
    }
  } else {
    // Same division-aware draw the preview shows, so what the director saw
    // is exactly what gets published.
    const auto = pairRoundDivisionAware({
      entries: activeEntries,
      previousTables: bundle.tables,
      roundNumber: nextRoundNumber,
      intent: input.intent,
      advanced: {
        ...input.advanced,
        totalRounds: tournament.totalRounds,
      },
      divisions:
        tournament.divisions.length > 0
          ? tournament.divisions
          : [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }],
      roundControls: tournament.roundControls,
    });
    if (auto.error) {
      return { ok: false, error: auto.error, status: 400 };
    }
    resolvedPairs.push(...auto.pairings);
    byeEntries.push(...auto.byeEntries);
  }

  const repeatFound = resolvedPairs.find((p) => {
    const k =
      p.p1.userId < p.p2.userId
        ? `${p.p1.userId}::${p.p2.userId}`
        : `${p.p2.userId}::${p.p1.userId}`;
    return priorRoundMap.has(k);
  });
  if (repeatFound && !input.allowRepeat) {
    return {
      ok: false,
      error: `@${repeatFound.p1.handle} and @${repeatFound.p2.handle} have already met. Allow repeat to confirm.`,
      status: 409,
    };
  }

  const createdTables: TournamentTable[] = [];
  const pairTables: TournamentTable[] = [];
  let tableNumber = 1;
  for (const pair of resolvedPairs) {
    const k =
      pair.p1.userId < pair.p2.userId
        ? `${pair.p1.userId}::${pair.p2.userId}`
        : `${pair.p2.userId}::${pair.p1.userId}`;
    const repeatRound = priorRoundMap.get(k);
    const tbl: TournamentTable = {
      id: `tbl_${tournament.id}_r${nextRoundNumber}_${tableNumber}`,
      tournamentId: tournament.id,
      roundNumber: nextRoundNumber,
      tableNumber,
      divisionId: pair.divisionId,
      status: "waiting",
      playerOneUserId: pair.p1.userId,
      playerTwoUserId: pair.p2.userId,
      ...(repeatRound !== undefined ? { isRepeat: true, repeatRound } : {}),
      seats: [
        {
          seatIndex: 0,
          userId: pair.p1.userId,
          handle: pair.p1.handle,
          name: pair.p1.name,
          avatarUrl: pair.p1.avatarUrl,
          countryCode: pair.p1.countryCode,
          rating: pair.p1.rating,
          highestBadgeId: pair.p1.highestBadgeId,
          isFoundingPlayer: pair.p1.isFoundingPlayer,
        },
        {
          seatIndex: 1,
          userId: pair.p2.userId,
          handle: pair.p2.handle,
          name: pair.p2.name,
          avatarUrl: pair.p2.avatarUrl,
          countryCode: pair.p2.countryCode,
          rating: pair.p2.rating,
          highestBadgeId: pair.p2.highestBadgeId,
          isFoundingPlayer: pair.p2.isFoundingPlayer,
        },
      ],
      nudges: [],
      lookers: [],
      updatedAt: now,
    };
    pairTables.push(tbl);
    tableNumber += 1;
  }
  // Independent rows: write them concurrently instead of one Convex
  // round-trip per table (the sequential version made Publish feel hung).
  createdTables.push(
    ...(await Promise.all(
      pairTables.map((tbl) =>
        convexMutation<TournamentTable>(api.tournaments.putTable, { table: tbl }),
      ),
    )),
  );

  const byeTables: TournamentTable[] = [];
  for (const byeEntry of byeEntries) {
    const byeSlip: ScoreSlip = {
      version: 1,
      status: "recorded",
      p1Score: 0,
      p2Score: 0,
      winnerSeat: "bye",
      winnerUserId: byeEntry.userId,
      spread: 0,
      firstSeat: 0,
      endReason: "Sitting out this round",
      recordedAt: now,
      recordedBy: "engine",
    };
    const byeTable: TournamentTable = {
      id: `tbl_${tournament.id}_r${nextRoundNumber}_${tableNumber}`,
      tournamentId: tournament.id,
      roundNumber: nextRoundNumber,
      tableNumber,
      divisionId: byeEntry.divisionId,
      status: "recorded",
      playerOneUserId: byeEntry.userId,
      seats: [
        {
          seatIndex: 0,
          userId: byeEntry.userId,
          handle: byeEntry.handle,
          name: byeEntry.name,
          avatarUrl: byeEntry.avatarUrl,
          countryCode: byeEntry.countryCode,
          rating: byeEntry.rating,
          highestBadgeId: byeEntry.highestBadgeId,
          isFoundingPlayer: byeEntry.isFoundingPlayer,
        },
      ],
      nudges: [],
      lookers: [],
      isBye: true,
      byeUserId: byeEntry.userId,
      scoreSlip: byeSlip,
      slipsHistory: [byeSlip],
      updatedAt: now,
    };
    byeTables.push(byeTable);
    tableNumber += 1;
  }
  createdTables.push(
    ...(await Promise.all(
      byeTables.map((tbl) =>
        convexMutation<TournamentTable>(api.tournaments.putTable, { table: tbl }),
      ),
    )),
  );

  await recomputeAndSaveStandings(tournament.id);

  const allComplete = createdTables.every((t) => t.status === "recorded");
  const round: TournamentRound = {
    id: `rnd_${tournament.id}_${nextRoundNumber}`,
    tournamentId: tournament.id,
    roundNumber: nextRoundNumber,
    status: allComplete ? "complete" : "open",
    intent: input.intent,
    totalTables: createdTables.length,
    completedTables: createdTables.filter((t) => t.status === "recorded").length,
    pairedAt: now,
    publishedAt: now,
    ...(allComplete ? { completedAt: now } : {}),
    updatedAt: now,
  };
  const savedRound = await convexMutation<TournamentRound>(api.tournaments.putRound, { round });

  await convexMutation(api.tournaments.putTournament, {
    tournament: {
      ...tournament,
      status: "live",
      currentRound: nextRoundNumber,
    },
  });

  await appendFeedItem(tournament.id, {
    kind: "round_paired",
    text: `Round ${nextRoundNumber} paired (${createdTables.length} table${createdTables.length === 1 ? "" : "s"})${repeatFound ? " · repeat allowed" : ""}.`,
    actorHandle: actor.handle,
    roundNumber: nextRoundNumber,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: actor.id,
    actorHandle: actor.handle,
    role,
    action: "round.paired",
    target: savedRound.id,
    after: { roundNumber: nextRoundNumber, intent: input.intent, allowRepeat: Boolean(input.allowRepeat) },
  });

  void sendTournamentRoundReadyEmails({
    tournament: { ...tournament, status: "live", currentRound: nextRoundNumber },
    roundNumber: nextRoundNumber,
    tables: createdTables,
  });
  void import("./push")
    .then(({ notifyTournamentRoundPaired }) =>
      notifyTournamentRoundPaired({
        tournamentId: tournament.id,
        slug: tournament.slug,
        name: tournament.name,
        roundNumber: nextRoundNumber,
        tables: createdTables,
      }),
    )
    .catch((err) => console.error("[push] tournament pairing failed", err));

  // Publishing Round 1 closes the door: entrants who registered but never
  // checked in (and were not paired) are marked no-show automatically.
  if (nextRoundNumber === 1 && autoNoShowAfterMs(tournament) > 0) {
    const pairedIds = new Set<string>();
    for (const tbl of createdTables) {
      if (tbl.playerOneUserId) pairedIds.add(tbl.playerOneUserId);
      if (tbl.playerTwoUserId) pairedIds.add(tbl.playerTwoUserId);
      for (const s of tbl.seats) pairedIds.add(s.userId);
    }
    const freshBundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
      tournamentId: tournament.id,
    }).catch(() => null);
    if (freshBundle) {
      await markUncheckedNoShows({
        tournament,
        entries: freshBundle.entries,
        excludeUserIds: pairedIds,
        actorUserId: actor.id,
        actorHandle: actor.handle,
        role,
        reason: "auto_no_show_round1",
        feedText: (n) =>
          `Round 1 paired \u2014 ${n} entrant${n === 1 ? "" : "s"} who never checked in marked no-show.`,
      }).catch(() => 0);
    }
  }

  return { ok: true, round: savedRound, tables: createdTables };
}

export async function repairUnstartedRound(
  slug: string,
  actor: PublicUser,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can re-pair a round.", status: 403 };
  }
  if (tournament.currentRound < 1) {
    return { ok: false, error: "No round is paired yet.", status: 400 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };
  const roundTables = bundle.tables.filter((t) => t.roundNumber === tournament.currentRound);
  if (
    roundTables.some(
      (t) =>
        t.status === "live" ||
        t.status === "disputed" ||
        (t.status === "recorded" && !t.isBye),
    )
  ) {
    return {
      ok: false,
      error: "Cannot re-pair after a game has started, recorded or been disputed.",
      status: 409,
    };
  }

  const prevRound = Math.max(0, tournament.currentRound - 1);
  await convexMutation(api.tournaments.deleteRoundTables, {
    tournamentId: tournament.id,
    roundNumber: tournament.currentRound,
  });
  await recomputeAndSaveStandings(tournament.id);
  await convexMutation(api.tournaments.putTournament, {
    tournament: {
      ...tournament,
      currentRound: prevRound,
      status: prevRound === 0 ? "registration" : "live",
    },
  });
  await appendFeedItem(tournament.id, {
    kind: "round_paired",
    text: `Round ${tournament.currentRound} cleared for re-pairing by @${actor.handle}.`,
    actorHandle: actor.handle,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: actor.id,
    actorHandle: actor.handle,
    role,
    action: "round.repaired",
    target: `round_${tournament.currentRound}`,
    reason: reason.trim() || "Re-pair requested",
  });
  return { ok: true };
}

const recomputeChains = new Map<string, Promise<void>>();

async function recomputeAndSaveStandings(
  tournamentId: string,
  opts?: { repair?: boolean },
): Promise<void> {
  const prev = recomputeChains.get(tournamentId) ?? Promise.resolve();
  const next: Promise<void> = prev
    .catch(() => undefined)
    .then(() => recomputeAndSaveStandingsOnce(tournamentId, opts?.repair ?? false));
  const tracked = next.catch(() => undefined);
  recomputeChains.set(tournamentId, tracked);
  void tracked.then(() => {
    if (recomputeChains.get(tournamentId) === tracked) recomputeChains.delete(tournamentId);
  });
  return next;
}

async function recomputeAndSaveStandingsOnce(
  tournamentId: string,
  isRepairPass = false,
): Promise<void> {
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId,
  });
  if (!bundle) return;
  if (bundle.truncated?.tables || bundle.truncated?.entries || bundle.truncated?.rounds) {
    // Never rewrite entries from a partial view: that would zero wins/spread
    // for every round the cap hid.
    console.error(
      "[tournaments] refusing to recompute standings from a truncated bundle",
      tournamentId,
      bundle.truncated,
    );
    return;
  }
  const recomputed = recomputeEntriesFromTables(bundle.entries, bundle.tables, bundle.tournament.divisions);

  // Keep the signup rating for seeding, but carry the live rating alongside it
  // so a rated event's room never shows a stale number after games.
  let liveRatings: Record<string, Record<string, number>> = {};
  try {
    liveRatings = await convexQuery<Record<string, Record<string, number>>>(
      api.tournaments.getEntryRatings,
      { tournamentId },
    );
  } catch {
    // Rating refresh is cosmetic; never block standings on it.
  }
  const bucket = getRatingBucket(
    bundle.tournament.rules.dictionary,
    bundle.tournament.rules.minutesPerSide,
  );

  // Patch only the recomputed stats onto each fresh entry row. A concurrent
  // check-in, withdrawal or division move between the bundle read and this
  // loop must survive the recompute instead of being overwritten by it.
  // Entries are independent rows: patch concurrently instead of queueing
  // a dozen sequential round-trips ahead of live player actions.
  // Diff-first: a single finished game changes exactly two entries, so the
  // usual recompute writes 2 patches instead of storming every entry (each
  // patch also touches the tournament row, which fired a room refresh per
  // patch, the mid-storm partial-standings symptom). Failed patches retry
  // a few times and then queue one repair pass (below) instead of being
  // silently dropped until some later result happens to re-trigger us.
  const beforeById = new Map(bundle.entries.map((e) => [e.id, e]));
  let patchFailures = 0;
  await Promise.all(
    recomputed.map(async (e) => {
      const before = beforeById.get(e.id);
      const patch: Record<string, number> = {};
      const statFields = [
        "wins",
        "losses",
        "draws",
        "points",
        "spread",
        "firsts",
        "byes",
        "gamesPlayed",
        "highGame",
      ] as const;
      for (const f of statFields) {
        if (!before || before[f] !== e[f]) patch[f] = e[f];
      }
      const live = liveRatings[e.userId]?.[bucket];
      if (
        typeof live === "number" &&
        Number.isFinite(live) &&
        (!before || before.currentRating !== live)
      ) {
        patch.currentRating = live;
      }
      if (Object.keys(patch).length === 0) return;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await convexMutation(api.tournaments.patchEntry, {
            entryId: e.id,
            patch,
          });
          return;
        } catch (err) {
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
          } else {
            patchFailures += 1;
            console.error("[tournaments] standings patch failed for entry", e.id, err);
          }
        }
      }
    }),
  );
  await Promise.all(
    bundle.rounds.map(async (round) => {
      const rTables = bundle.tables.filter((t) => t.roundNumber === round.roundNumber);
      const doneCount = rTables.filter((t) => t.status === "recorded").length;
      const allDone = rTables.length > 0 && doneCount === rTables.length;
      const nextStatus = allDone ? "complete" : "open";
      if (
        round.totalTables === rTables.length &&
        round.completedTables === doneCount &&
        round.status === nextStatus
      ) {
        return;
      }
      try {
        await convexMutation(api.tournaments.putRound, {
          round: {
            ...round,
            totalTables: rTables.length,
            completedTables: doneCount,
            status: allDone ? "complete" : "open",
          },
          expectedUpdatedAt: round.updatedAt,
        });
      } catch (err) {
        // A live round write raced us (OCC arrives as a generic Convex
        // "Server Error", so it cannot be reliably distinguished here);
        // the next recompute will reconcile. Never fail the caller, the
        // slip that triggered this recompute has already been recorded.
        console.error("[tournaments] round reconcile failed", round.id, err);
      }
    }),
  );

  // Self-heal: if any entry patch still failed after retries, queue exactly
  // one repair pass through the same per-tournament chain (fresh bundle, so
  // it re-derives and re-patches only what is still stale). Fire-and-forget:
  // awaiting a chained recompute from inside the chain would deadlock.
  if (patchFailures > 0 && !isRepairPass) {
    console.error(
      "[tournaments] queueing standings repair pass",
      tournamentId,
      `${patchFailures} patch(es) failed`,
    );
    void recomputeAndSaveStandings(tournamentId, { repair: true }).catch((err) => {
      console.error("[tournaments] standings repair pass failed", tournamentId, err);
    });
  }
}

/**
 * Automatic walkover: a seated player whose opponent never arrived is
 * awarded the table (forfeit 50-0) once the wait threshold runs out.
 * Crew can still amend the slip afterwards like any forfeit.
 */
async function applyWalkover(input: {
  tournament: TournamentRecord;
  table: TournamentTable;
  winnerSeat: 0 | 1;
  now: number;
  evidence?: { dueAt: number | null; absenceStart?: number; thresholdMs: number };
}): Promise<boolean> {
  const { tournament, table, winnerSeat, now } = input;
  const winner = table.seats[winnerSeat];
  const loser = table.seats[winnerSeat === 0 ? 1 : 0];
  if (!winner || !loser) return false;
  if (table.scoreSlip || table.status === "recorded") return false;
  const thresholdMin = Math.round(walkoverAfterMs(tournament) / 60_000);
  const buildSlip = (base: TournamentTable): ScoreSlip => ({
    version: (base.scoreSlip?.version ?? 0) + 1,
    status: "recorded",
    p1Score: winnerSeat === 0 ? 50 : 0,
    p2Score: winnerSeat === 1 ? 50 : 0,
    winnerSeat: "forfeit",
    winnerUserId: winner.userId,
    spread: 50,
    gameId: base.gameId,
    firstSeat: 0,
    endReason: `Walkover, @${loser.handle} did not arrive within ${thresholdMin} minutes`,
    recordedAt: now,
    recordedBy: "engine",
    actorHandle: "engine",
  });
  try {
    await putTableWithRetry(table, (fresh) => {
      if (fresh.status === "recorded" || fresh.scoreSlip || fresh.status === "live" || fresh.gameId) {
        throw new Error("WALKOVER_SKIP");
      }
      const s = buildSlip(fresh);
      return {
        ...fresh,
        status: "recorded",
        scoreSlip: s,
        slipsHistory: [...(fresh.slipsHistory ?? []), s],
      };
    });
  } catch (err) {
    if (String((err as Error)?.message ?? err).includes("WALKOVER_SKIP")) return false;
    throw err;
  }
  await recomputeAndSaveStandings(tournament.id);
  await appendFeedItem(tournament.id, {
    kind: "score_slip",
    text: `Table ${table.tableNumber} · walkover win to @${winner.handle} (@${loser.handle} did not arrive).`,
    actorHandle: "engine",
    tableNumber: table.tableNumber,
    roundNumber: table.roundNumber,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: "system_engine",
    actorHandle: "engine",
    role: "system",
    action: "result.walkover",
    target: table.id,
    after: {
      winnerUserId: winner.userId,
      loserUserId: loser.userId,
      dueAt: input.evidence?.dueAt ?? null,
      absenceStart: input.evidence?.absenceStart ?? null,
      thresholdMs: input.evidence?.thresholdMs ?? walkoverAfterMs(tournament),
      loserLastSeenAt: loser.lastSeenAt ?? null,
      winnerSeatedAt: winner.seatedAt ?? null,
    },
  });
  return true;
}

async function sweepOneTournament(
  tournament: TournamentRecord,
  now: number,
): Promise<{ walkovers: number; autoPairs: number }> {
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { walkovers: 0, autoPairs: 0 };
  if (bundle.truncated?.tables || bundle.truncated?.entries || bundle.truncated?.rounds) {
    console.error("[tournaments] sweep skipped: truncated bundle", tournament.id, bundle.truncated);
    return { walkovers: 0, autoPairs: 0 };
  }
  const t = bundle.tournament;
  if (t.status !== "live") return { walkovers: 0, autoPairs: 0 };

  let walkovers = 0;
  // Boot grace: never file walkovers in the first 2 minutes after a process
  // (re)start - players locked out by the restart itself get time to return.
  if (walkoverAfterMs(t) > 0 && now - PROCESS_BOOTED_AT >= 120_000) {
    const roundPublishedAt =
      bundle.rounds.find((r) => r.roundNumber === t.currentRound)?.publishedAt ?? null;
    for (const table of bundle.tables) {
      if (table.roundNumber !== t.currentRound) continue;
      const decision = walkoverDue({ tournament: t, table, roundPublishedAt, now });
      if (decision.due && decision.winnerSeat !== null) {
        const applied = await applyWalkover({
          tournament: t,
          table,
          winnerSeat: decision.winnerSeat,
          now,
          evidence: {
            dueAt: decision.dueAt,
            absenceStart: decision.absenceStart,
            thresholdMs: walkoverAfterMs(t),
          },
        }).catch((err) => {
          console.error("[tournaments] walkover failed", table.id, err);
          return false;
        });
        if (applied) {
          walkovers += 1;
          // Repeated unattended absences eject the player to no-show so
          // they stop consuming pairings every round.
          const ejectLimit = autoEjectWalkoverLimit(t);
          const loserSeat = table.seats[decision.winnerSeat === 0 ? 1 : 0];
          if (ejectLimit > 0 && loserSeat) {
            const losses = countAutoWalkoverLosses(bundle.tables, loserSeat.userId) + 1;
            if (losses >= ejectLimit) {
              const loserEntry = bundle.entries.find((e) => e.userId === loserSeat.userId);
              if (loserEntry) {
                await mutateEntry(loserEntry.id, (fresh) =>
                  fresh.status === "registered" ||
                  fresh.status === "checked_in" ||
                  fresh.status === "active"
                    ? { ...fresh, status: "no_show" }
                    : null,
                ).catch(() => null);
                const after = await convexQuery<TournamentEntry | null>(
                  api.tournaments.getEntryById,
                  { id: loserEntry.id },
                ).catch(() => null);
                if (after?.status === "no_show") {
                  await appendFeedItem(t.id, {
                    kind: "event_state",
                    text: `@${loserEntry.handle} marked no-show after ${losses} walkovers.`,
                  }).catch(() => null);
                  await appendAuditLog(t.id, {
                    actorUserId: "system_engine",
                    actorHandle: "engine",
                    role: "system",
                    action: "entry.auto_no_show",
                    target: loserEntry.userId,
                    after: { reason: "repeated_walkovers", walkovers: losses },
                  }).catch(() => null);
                  await promoteFromWaitlist({ tournament: t, asStatus: "registered" }).catch(
                    () => [],
                  );
                }
              }
            }
          }
        }
      }
    }
  }

  let autoPairs = 0;
  if (t.autoPair && t.currentRound >= 1 && t.currentRound < t.totalRounds) {
    const lag = t.pairingLag === 1 ? 1 : 0;
    const basisRound = t.currentRound - lag;
    const freshBundle =
      walkovers > 0
        ? await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
            tournamentId: t.id,
          })
        : bundle;
    if (freshBundle && basisRound >= 1) {
      const basisTables = freshBundle.tables.filter((tbl) => tbl.roundNumber === basisRound);
      const basisComplete =
        basisTables.length > 0 && basisTables.every((tbl) => tbl.status === "recorded");
      const hasDispute = freshBundle.tables.some((tbl) => tbl.status === "disputed");
      if (basisComplete && !hasDispute) {
        const host = await getUserById(t.hostUserId).catch(() => null);
        if (host) {
          const res = await publishCustomRound(freshBundle.tournament.slug, host, {
            intent: freshBundle.tournament.intent,
            allowRepeat: false,
            earlyPair: lag === 1,
            advanced: { totalRounds: freshBundle.tournament.totalRounds },
          });
          if (res.ok) autoPairs += 1;
          else {
            console.warn(
              "[tournaments] auto-pair did not publish round",
              freshBundle.tournament.slug,
              res.error,
            );
          }
        }
      }
    }
  }

  return { walkovers, autoPairs };
}

/**
 * Periodic sweep for live tournaments: automatic walkovers for players left
 * waiting alone, and auto-pairing of the next round when its basis round is
 * complete. Started once from instrumentation; OCC/narrow writes make
 * concurrent director actions safe.
 */
/**
 * Pre-start auto-no-show sweep: once the grace after `startsAt` passes,
 * entrants who never checked in are marked no-show and freed seats are
 * filled from the waitlist. Directors can undo any mark via the door list.
 */
async function sweepAutoNoShows(
  now: number,
  prefetchedCandidates?: TournamentRecord[],
): Promise<number> {
  if (process.env.KOALA_TOURNAMENT_AUTO_NO_SHOW === "0") return 0;
  const candidates =
    prefetchedCandidates ??
    (await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, {
      limit: 120,
    }).catch(() => [] as TournamentRecord[]));
  let total = 0;
  for (const t of candidates) {
    if (!autoNoShowDue(t, now)) continue;
    // The clock door-close is an in-person concept. Online entrants are
    // checked in at join, and online absence is handled per-round by the
    // walkover auto-eject, never by branding present players no-show here.
    if (t.where === "online") continue;
    const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
      tournamentId: t.id,
    }).catch(() => null);
    if (!bundle) continue;
    const marked = await markUncheckedNoShows({
      tournament: bundle.tournament,
      entries: bundle.entries,
      onlyJoinedBefore: t.startsAt + autoNoShowAfterMs(t),
      actorUserId: "system_engine",
      actorHandle: "engine",
      role: "system",
      reason: "auto_no_show_clock",
      feedText: (n) =>
        `Door closed \u2014 ${n} entrant${n === 1 ? "" : "s"} who never checked in marked no-show.`,
    }).catch(() => 0);
    if (marked > 0) {
      total += marked;
      await promoteFromWaitlist({
        tournament: bundle.tournament,
        asStatus: "checked_in",
        maxPromotions: Number.POSITIVE_INFINITY,
      }).catch(() => []);
    }
  }
  return total;
}

export async function sweepTournamentTimers(
  now = Date.now(),
): Promise<{
  walkovers: number;
  autoPairs: number;
  scanned: number;
  reminders: number;
  autoNoShows: number;
}> {
  tournamentSweepTick += 1;
  const runPeriodic = tournamentSweepTick % 10 === 1;
  const live = await convexQuery<TournamentRecord[]>(api.tournaments.listLiveForSweep, {});
  let walkovers = 0;
  let autoPairs = 0;
  for (const tournament of live) {
    // Retired Canopy records were never finished and sit at "live" forever;
    // long-idle live events need no walkover/auto-pair attention either.
    // Any table activity bumps updatedAt (touchTournament), and walkover
    // thresholds are minutes-scale, so a 30-minute-stale event has nothing
    // pending that this sweep would act on.
    if (tournament.slug.startsWith("canopy")) continue;
    if (now - (tournament.updatedAt ?? 0) > 30 * 60_000) continue;
    try {
      const result = await sweepOneTournament(tournament, now);
      walkovers += result.walkovers;
      autoPairs += result.autoPairs;
    } catch (err) {
      console.error("[tournaments] timer sweep failed for", tournament.id, err);
    }
  }
  try {
    const podium = await awardSantaPodiumTrophies(now);
    if (podium.locked && podium.awarded > 0) {
      console.log(`[koala] Santa podium trophies ensured for ${podium.awarded} player(s)`);
    }
  } catch (err) {
    console.error("[tournaments] Santa podium trophy sweep failed", err);
  }
  let reminders = 0;
  let autoNoShows = 0;
  if (runPeriodic) {
    const candidates = await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, {
      limit: 120,
    }).catch(() => [] as TournamentRecord[]);
    try {
      reminders = await sweepStartReminders(now, candidates);
    } catch (err) {
      console.error("[koala] tournament start-reminder sweep failed", err);
    }
    try {
      autoNoShows = await sweepAutoNoShows(now, candidates);
    } catch (err) {
      console.error("[koala] tournament auto-no-show sweep failed", err);
    }
  }
  return { walkovers, autoPairs, scanned: live.length, reminders, autoNoShows };
}

const PROCESS_BOOTED_AT = Date.now();
let tournamentSweepTick = 0;
let tournamentSweepTimer: ReturnType<typeof setInterval> | null = null;
let tournamentSweepInFlight = false;

export function startTournamentSweeper(intervalMs = 30_000): void {
  if (tournamentSweepTimer) return;
  if (process.env.KOALA_TOURNAMENT_SWEEP === "0") return;
  const tick = async () => {
    if (tournamentSweepInFlight) return;
    tournamentSweepInFlight = true;
    try {
      const { walkovers, autoPairs, scanned, reminders, autoNoShows } =
        await sweepTournamentTimers();
      if (walkovers > 0 || autoPairs > 0 || reminders > 0 || autoNoShows > 0) {
        console.log(
          `[koala] tournament sweep: ${walkovers} walkover(s), ${autoPairs} auto-paired round(s), ${reminders} start reminder(s), ${autoNoShows} auto-no-show(s) (${scanned} live scanned)`,
        );
      }
    } catch (err) {
      console.error("[koala] tournament sweep failed", err);
    } finally {
      tournamentSweepInFlight = false;
    }
  };
  tournamentSweepTimer = setInterval(() => {
    void tick();
  }, intervalMs);
  (tournamentSweepTimer as unknown as { unref?: () => void }).unref?.();
  void tick();
}

export function stopTournamentSweeper(): void {
  if (tournamentSweepTimer) {
    clearInterval(tournamentSweepTimer);
    tournamentSweepTimer = null;
  }
}

/**
 * Update a chat row in place. There is no patch mutation for chat yet, so
 * this deletes + reinserts the same id/data (the row is briefly absent
 * acceptable for reactions/edits/votes). Swap for a patch mutation when a
 * Convex deploy is next available.
 */
async function appendChatItem(item: TournamentChatItem): Promise<void> {
  try {
    await convexMutation(api.tournaments.appendChat, { item });
  } catch {
    // One retry for transient Convex hiccups (the insert is transactional
    // a failed call means nothing landed, so a retry cannot duplicate).
    await new Promise((r) => setTimeout(r, 250));
    await convexMutation(api.tournaments.appendChat, { item });
  }
}

async function updateChatItem(
  next: TournamentChatItem,
  original?: TournamentChatItem,
): Promise<void> {
  await convexMutation(api.tournaments.deleteChat, { id: next.id });
  try {
    await appendChatItem(next);
  } catch (err) {
    // Never lose the message: put the original back before propagating.
    if (original) {
      await appendChatItem(original).catch((rollbackErr) => {
        console.error("[chat] rollback re-insert failed", original.id, rollbackErr);
      });
    }
    throw err;
  }
}

export async function postTournamentChat(input: {
  slug: string;
  user: PublicUser;
  text: string;
  parentId?: string;
}): Promise<{ ok: true; item: TournamentChatItem } | { ok: false; error: string; status: number }> {
  if (input.user.isGuest) {
    return { ok: false, error: "Create an account to use the room chat.", status: 401 };
  }
  const text = input.text.trim().slice(0, 300);
  if (!text) return { ok: false, error: "Write a message first.", status: 400 };
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const now = Date.now();

  const slowSec = tournament.slowModeSec ?? 0;
  if (slowSec > 0) {
    const lastOwn = [...(bundle?.chat ?? [])]
      .reverse()
      .find((c) => c.userId === input.user.id && c.kind !== "poll");
    if (lastOwn && now - lastOwn.createdAt < slowSec * 1000) {
      const waitSec = Math.ceil((slowSec * 1000 - (now - lastOwn.createdAt)) / 1000);
      return {
        ok: false,
        error: `Slow mode is on, you can chat again in ${waitSec}s.`,
        status: 429,
      };
    }
  }

  let replyTo: TournamentChatItem["replyTo"];
  if (input.parentId) {
    const parent = (bundle?.chat ?? []).find((c) => c.id === input.parentId);
    if (!parent) {
      return { ok: false, error: "Original message unavailable.", status: 404 };
    }
    replyTo = { handle: parent.handle, text: parent.text.slice(0, 120) };
  }

  const role = getCrewRole(tournament, input.user.id);
  const mentions = parseChatMentions(text, bundle?.entries ?? []);
  const item: TournamentChatItem = {
    id: `chat_${now}_${crypto.randomBytes(3).toString("hex")}`,
    tournamentId: tournament.id,
    userId: input.user.id,
    handle: input.user.handle,
    name: input.user.fullName,
    avatarUrl: input.user.avatarUrl,
    countryCode: input.user.countryCode,
    text,
    createdAt: now,
    isCrew: role !== null,
    ...(mentions.length > 0 ? { mentions } : {}),
    ...(input.parentId ? { parentId: input.parentId, replyTo } : {}),
  };
  await appendChatItem(item);
  return { ok: true, item };
}

/**
 * Post a voice note (WhatsApp-style, max 1 minute). The audio is stored on
 * server disk behind the voiceStore adapter; the chat row only keeps a
 * reference (fileId + duration).
 */
export async function postTournamentVoice(input: {
  slug: string;
  user: PublicUser;
  /** Base64 audio (no data: URI prefix). */
  audio: string;
  durationSec: number;
}): Promise<{ ok: true; item: TournamentChatItem } | { ok: false; error: string; status: number }> {
  if (input.user.isGuest) {
    return { ok: false, error: "Create an account to use voice chat.", status: 401 };
  }
  if (typeof input.audio !== "string" || input.audio.length === 0) {
    return { ok: false, error: "Voice data missing.", status: 400 };
  }
  const durationSec = Math.floor(input.durationSec ?? 0);
  if (!Number.isFinite(durationSec) || durationSec < 1 || durationSec > 60) {
    return { ok: false, error: "Voice notes are limited to 1 minute.", status: 400 };
  }
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const bytes = Buffer.from(input.audio, "base64");
  if (bytes.length === 0) return { ok: false, error: "Voice data missing.", status: 400 };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const slowSec = tournament.slowModeSec ?? 0;
  if (slowSec > 0) {
    const lastOwn = [...(bundle?.chat ?? [])]
      .reverse()
      .find((c) => c.userId === input.user.id && c.kind !== "poll");
    if (lastOwn && Date.now() - lastOwn.createdAt < slowSec * 1000) {
      const waitSec = Math.ceil((slowSec * 1000 - (Date.now() - lastOwn.createdAt)) / 1000);
      return {
        ok: false,
        error: `Slow mode is on, you can chat again in ${waitSec}s.`,
        status: 429,
      };
    }
  }
  const fileId = `voice_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  await saveVoiceNote(fileId, bytes);
  const now = Date.now();
  const item: TournamentChatItem = {
    id: `chat_${now}_${crypto.randomBytes(3).toString("hex")}`,
    tournamentId: tournament.id,
    userId: input.user.id,
    handle: input.user.handle,
    name: input.user.fullName,
    avatarUrl: input.user.avatarUrl,
    countryCode: input.user.countryCode,
    text: "",
    createdAt: now,
    isCrew: false,
    voice: { fileId, durationSec, createdAt: now },
  };
  await appendChatItem(item);
  return { ok: true, item };
}

async function loadChatMessage(
  slug: string,
  chatId: string,
): Promise<
  | { tournament: TournamentRecord; bundle: RawRoomBundle | null; message: TournamentChatItem }
  | { error: string; status: number }
> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { error: "Event not found.", status: 404 };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const message = (bundle?.chat ?? []).find((c) => c.id === chatId);
  if (!message) return { error: "Message not found.", status: 404 };
  return { tournament, bundle, message };
}

export async function reactTournamentChat(input: {
  slug: string;
  user: PublicUser;
  chatId: string;
  emoji: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (!(CHAT_REACTIONS as readonly string[]).includes(input.emoji)) {
    return { ok: false, error: "Unsupported reaction.", status: 400 };
  }
  const loaded = await loadChatMessage(input.slug, input.chatId);
  if ("error" in loaded) return { ok: false, error: loaded.error, status: loaded.status };
  const { message } = loaded;
  const reactions = (message.reactions ?? []).map((r) => ({
    emoji: r.emoji,
    userIds: [...r.userIds],
  }));
  const entry = reactions.find((r) => r.emoji === input.emoji);
  if (entry) {
    entry.userIds = entry.userIds.includes(input.user.id)
      ? entry.userIds.filter((id) => id !== input.user.id)
      : [...entry.userIds, input.user.id];
    if (entry.userIds.length === 0) {
      reactions.splice(reactions.indexOf(entry), 1);
    }
  } else {
    reactions.push({ emoji: input.emoji, userIds: [input.user.id] });
  }
  await updateChatItem({ ...message, reactions }, message);
  return { ok: true };
}

export async function editTournamentChat(input: {
  slug: string;
  user: PublicUser;
  chatId: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const text = input.text.trim().slice(0, 300);
  if (!text) return { ok: false, error: "Write a message first.", status: 400 };
  const loaded = await loadChatMessage(input.slug, input.chatId);
  if ("error" in loaded) return { ok: false, error: loaded.error, status: loaded.status };
  const { bundle, message } = loaded;
  if (message.kind === "poll") {
    return { ok: false, error: "Polls can't be edited.", status: 400 };
  }
  if (message.voice) {
    return { ok: false, error: "Voice messages can't be edited.", status: 400 };
  }
  if (message.userId !== input.user.id) {
    return { ok: false, error: "Only the author can edit this message.", status: 403 };
  }
  const now = Date.now();
  if (now - message.createdAt > CHAT_EDIT_WINDOW_MS) {
    return { ok: false, error: "The 5-minute edit window has closed.", status: 400 };
  }
  const mentions = parseChatMentions(text, bundle?.entries ?? []);
  await updateChatItem(
    {
      ...message,
      text,
      editedAt: now,
      ...(mentions.length > 0 ? { mentions } : { mentions: undefined }),
    },
    message,
  );
  return { ok: true };
}

export async function reportTournamentChat(input: {
  slug: string;
  user: PublicUser;
  chatId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const loaded = await loadChatMessage(input.slug, input.chatId);
  if ("error" in loaded) return { ok: false, error: loaded.error, status: loaded.status };
  const { tournament, message } = loaded;
  if (message.userId === input.user.id) {
    return { ok: false, error: "You can't report your own message.", status: 400 };
  }
  const reportedBy = [...new Set([...(message.reportedBy ?? []), input.user.id])];
  if (reportedBy.length !== (message.reportedBy ?? []).length) {
    await updateChatItem({ ...message, reportedBy }, message);
    await appendAuditLog(tournament.id, {
      actorUserId: input.user.id,
      actorHandle: input.user.handle,
      role: "player",
      action: "chat.reported",
      target: message.id,
      after: { handle: message.handle, excerpt: message.text.slice(0, 120) },
    }).catch(() => null);
  }
  return { ok: true };
}

export async function createTournamentPoll(input: {
  slug: string;
  actor: PublicUser;
  question: string;
  options: string[];
}): Promise<{ ok: true; item: TournamentChatItem } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can post a poll.", status: 403 };
  }
  const question = input.question.trim().slice(0, 120);
  const options = input.options
    .map((o) => o.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 4);
  if (!question || options.length < 2) {
    return { ok: false, error: "A poll needs a question and at least two options.", status: 400 };
  }
  const now = Date.now();
  const item: TournamentChatItem = {
    id: `chat_${now}_${crypto.randomBytes(3).toString("hex")}`,
    tournamentId: tournament.id,
    userId: input.actor.id,
    handle: input.actor.handle,
    name: input.actor.fullName,
    avatarUrl: input.actor.avatarUrl,
    countryCode: input.actor.countryCode,
    text: question,
    createdAt: now,
    isCrew: true,
    kind: "poll",
    poll: {
      options: options.map((text, i) => ({ id: `o${i + 1}`, text })),
      votes: {},
    },
  };
  await appendChatItem(item);
  return { ok: true, item };
}

export async function voteTournamentPoll(input: {
  slug: string;
  user: PublicUser;
  chatId: string;
  optionId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const loaded = await loadChatMessage(input.slug, input.chatId);
  if ("error" in loaded) return { ok: false, error: loaded.error, status: loaded.status };
  const { message } = loaded;
  if (message.kind !== "poll" || !message.poll) {
    return { ok: false, error: "That message is not a poll.", status: 400 };
  }
  if (message.poll.closed) {
    return { ok: false, error: "This poll is closed.", status: 409 };
  }
  if (!message.poll.options.some((o) => o.id === input.optionId)) {
    return { ok: false, error: "Unknown option.", status: 400 };
  }
  await updateChatItem(
    {
      ...message,
      poll: {
        ...message.poll,
        votes: { ...message.poll.votes, [input.user.id]: input.optionId },
      },
    },
    message,
  );
  return { ok: true };
}

export async function closeTournamentPoll(input: {
  slug: string;
  actor: PublicUser;
  chatId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const loaded = await loadChatMessage(input.slug, input.chatId);
  if ("error" in loaded) return { ok: false, error: loaded.error, status: loaded.status };
  const { tournament, message } = loaded;
  const role = getCrewRole(tournament, input.actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can close a poll.", status: 403 };
  }
  if (message.kind !== "poll" || !message.poll) {
    return { ok: false, error: "That message is not a poll.", status: 400 };
  }
  await updateChatItem({ ...message, poll: { ...message.poll, closed: true } }, message);
  return { ok: true };
}

export async function deleteTournamentChat(input: {
  slug: string;
  actor: PublicUser;
  chatId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const message = (bundle?.chat ?? []).find((c) => c.id === input.chatId);
  if (!message) return { ok: false, error: "Message not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  const isAuthor = message.userId !== undefined && message.userId === input.actor.id;
  if (!isAuthor && role !== "host" && role !== "director") {
    return { ok: false, error: "Only the author or a director can delete this message.", status: 403 };
  }
  await convexMutation(api.tournaments.deleteChat, { id: input.chatId });
  // Voice notes live on server disk: remove the audio with the message.
  if (message.voice?.fileId) {
    await deleteVoiceNote(message.voice.fileId).catch(() => null);
  }
  // Scrub reply snapshots pointing at the deleted message (bounded to the
  // loaded chat window; older snapshots keep only a neutral placeholder).
  const children = (bundle?.chat ?? []).filter((c) => c.parentId === input.chatId && c.replyTo);
  for (const child of children) {
    await updateChatItem(
      {
        ...child,
        replyTo: { handle: child.replyTo!.handle, text: "Message deleted" },
      },
      child,
    ).catch(() => null);
  }
  return { ok: true };
}

export async function flagTableDispute(input: {
  slug: string;
  tableNumber: number;
  user: PublicUser;
  category: TableDispute["category"];
  note?: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const now = Date.now();
  const resolved = await resolveTableForSlug(input.slug, input.tableNumber, now);
  if (!resolved) return { ok: false, error: "Table not found.", status: 404 };
  const { tournament, table } = resolved;
  const isPlayer =
    table.playerOneUserId === input.user.id || table.playerTwoUserId === input.user.id;
  if (!isPlayer) {
    return { ok: false, error: "Only players at this table can flag a result.", status: 403 };
  }
  if (tournament.status === "archived") {
    return { ok: false, error: "Archived events require an official correction.", status: 409 };
  }

  await putTableWithRetry(table, (fresh) => ({
    ...fresh,
    status: "disputed",
    dispute: {
      category: input.category,
      note: input.note?.trim().slice(0, 200) || undefined,
      byUserId: input.user.id,
      byHandle: input.user.handle,
      createdAt: now,
    },
  }));
  await appendFeedItem(tournament.id, {
    kind: "amendment",
    text: `Table ${table.tableNumber} flagged by @${input.user.handle} (${input.category.replace("_", " ")}).`,
    actorHandle: input.user.handle,
    tableNumber: table.tableNumber,
    roundNumber: table.roundNumber,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: input.user.id,
    actorHandle: input.user.handle,
    role: "player",
    action: "table.disputed",
    target: table.id,
    reason: input.note?.trim() || input.category,
  });
  return { ok: true };
}

/**
 * Keep live Elo in step with crew corrections to an engine-filed rated game.
 * Filing applied a delta immediately; amending, voiding or forfeiting that
 * slip must replace the recorded delta with the corrected outcome's delta
 * (zero for void/forfeit), netted per player so repeated corrections stay
 * correct. The corrected deltas are written back onto the game record.
 * Manual slips with no engine game never applied Elo and are untouched.
 */
async function correctGameRatingsForTableCorrection(input: {
  tournament: TournamentRecord;
  tableBefore: TournamentTable;
  actor: PublicUser;
  role: CrewRole;
  target: { kind: "void" | "forfeit" } | { kind: "amend"; winnerSeat: 0 | 1 | "draw" };
  now: number;
}): Promise<void> {
  const prev = input.tableBefore.scoreSlip;
  if (!prev?.gameId) return;
  if (prev.status !== "recorded" && prev.status !== "amended") return;
  const game = await convexQuery<StoredGameRecord | null>(api.games.getRaw, {
    id: prev.gameId,
  }).catch(() => null);
  if (!game || !game.rated || !game.ratedFinalized) return;

  const p1Before = game.p1RatingBefore ?? game.playerOne.rating - (game.p1RatingDelta ?? 0);
  const p2Before = game.p2RatingBefore ?? game.playerTwo.rating - (game.p2RatingDelta ?? 0);
  const { targetDelta1: target1, targetDelta2: target2, net1, net2 } = correctedGameEloDeltas({
    p1Before,
    p2Before,
    currentDelta1: game.p1RatingDelta ?? 0,
    currentDelta2: game.p2RatingDelta ?? 0,
    hasPlays: game.moves.some((m) => m.kind === "play"),
    outcome: input.target,
  });
  if (net1 !== 0 && game.playerOne.userId) {
    await adjustUserRatingBy(
      game.playerOne.userId,
      game.dictionary,
      game.minutesPerSide,
      net1,
    );
  }
  if (net2 !== 0 && game.playerTwo.userId) {
    await adjustUserRatingBy(
      game.playerTwo.userId,
      game.dictionary,
      game.minutesPerSide,
      net2,
    );
  }

  const corrected: StoredGameRecord = {
    ...game,
    p1RatingDelta: target1,
    p2RatingDelta: target2,
    p1RatingAfter: p1Before + target1,
    p2RatingAfter: p2Before + target2,
    ratingsCorrectedAt: input.now,
    updatedAt: input.now,
  };
  try {
    await convexMutation(api.games.put, {
      game: corrected,
      expectedUpdatedAt: game.updatedAt,
    });
  } catch (err) {
    console.error(
      "[tournaments] ratings corrected but game record update failed",
      game.id,
      err,
    );
  }

  if (net1 !== 0 || net2 !== 0) {
    await appendAuditLog(input.tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role: input.role,
      action: "result.ratings_corrected",
      target: input.tableBefore.id,
      after: { gameId: game.id, kind: input.target.kind, net: [net1, net2], deltas: [target1, target2] },
    });
  }
}

/* ------------------------------------------------------------------ */
/* QR scorecard self-entry (IRL): a per-player signed link resolves   */
/* to that player's earliest unplayed pairing. Submission is final    */
/* for players; crew amend afterwards through the usual sheet.        */
/* ------------------------------------------------------------------ */

export function qrTokenFor(tournamentId: string, userId: string): string {
  const secret = process.env.KOALA_SERVER_KEY ?? "";
  return crypto
    .createHmac("sha256", secret)
    .update(`qr:${tournamentId}:${userId}`)
    .digest("hex")
    .slice(0, 40);
}

function qrTokenMatches(expected: string, supplied: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface QrEntryContext {
  tournamentName: string;
  slug: string;
  myHandle: string;
  myName: string;
  mySeatIndex: 0 | 1 | null;
  tableId: string | null;
  tableNumber: number | null;
  roundNumber: number | null;
  divisionName: string | null;
  opponentHandle: string | null;
  opponentName: string | null;
  alreadyRecorded: boolean;
  recordedScore: { p1Score: number; p2Score: number } | null;
  gameInProgress: boolean;
  message: string;
}

async function resolveQrContext(
  slug: string,
  token: string,
): Promise<
  | { ok: true; context: QrEntryContext; entry: TournamentEntry; table: TournamentTable | null; tournament: TournamentRecord }
  | { ok: false; error: string; status: number }
> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  if (!token) return { ok: false, error: "This scorecard link is incomplete.", status: 400 };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };
  const entry = bundle.entries.find((e) => qrTokenMatches(qrTokenFor(tournament.id, e.userId), token));
  if (!entry) return { ok: false, error: "This scorecard link is not valid for this event.", status: 403 };

  const myTables = bundle.tables
    .filter((t) => t.playerOneUserId === entry.userId || t.playerTwoUserId === entry.userId)
    .sort((a, b) => a.roundNumber - b.roundNumber);
  const openTable = myTables.find((t) => !t.scoreSlip && t.status !== "recorded") ?? null;
  const table = openTable ?? myTables[myTables.length - 1] ?? null;
  const mySeatIndex: 0 | 1 | null = table
    ? table.playerOneUserId === entry.userId
      ? 0
      : table.playerTwoUserId === entry.userId
        ? 1
        : null
    : null;
  const oppSeat = table && mySeatIndex !== null ? table.seats[mySeatIndex === 0 ? 1 : 0] : undefined;
  const alreadyRecorded = Boolean(table?.scoreSlip && table.status === "recorded");
  const context: QrEntryContext = {
    tournamentName: tournament.name,
    slug: tournament.slug,
    myHandle: entry.handle,
    myName: entry.name,
    mySeatIndex,
    tableId: table?.id ?? null,
    tableNumber: table?.tableNumber ?? null,
    roundNumber: table?.roundNumber ?? null,
    divisionName: tournament.divisions.find((d) => d.id === table?.divisionId)?.name ?? null,
    opponentHandle: oppSeat?.handle ?? null,
    opponentName: oppSeat?.name ?? null,
    alreadyRecorded,
    recordedScore: table?.scoreSlip
      ? { p1Score: table.scoreSlip.p1Score, p2Score: table.scoreSlip.p2Score }
      : null,
    gameInProgress: Boolean(table?.gameId && table.status === "live"),
    message: !table
      ? "No pairing for you yet. Check back after the round is paired."
      : alreadyRecorded
        ? "This result is already recorded."
        : "Enter both scores exactly as they finished.",
  };
  return { ok: true, context, entry, table, tournament };
}

export async function getQrEntryContext(
  slug: string,
  token: string,
): Promise<{ ok: true; context: QrEntryContext } | { ok: false; error: string; status: number }> {
  const res = await resolveQrContext(slug, token);
  if (!res.ok) return res;
  return { ok: true, context: res.context };
}

export async function submitQrResult(input: {
  slug: string;
  token: string;
  tableId?: string;
  p1Score?: number;
  p2Score?: number;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const resolved = await resolveQrContext(input.slug, input.token);
  if (!resolved.ok) return resolved;
  const { tournament, table, entry } = resolved;
  if (!table) return { ok: false, error: "No pairing for you yet.", status: 409 };
  if (input.tableId && input.tableId !== table.id) {
    return { ok: false, error: "Your pairing changed. Reload this page before entering scores.", status: 409 };
  }
  if (table.isBye || !table.playerOneUserId || !table.playerTwoUserId) {
    return { ok: false, error: "There is no opponent result to enter for this table.", status: 409 };
  }
  if (table.gameId && table.status === "live") {
    return { ok: false, error: "This game is still being played online.", status: 409 };
  }
  const p1Score = Math.round(Number(input.p1Score));
  const p2Score = Math.round(Number(input.p2Score));
  if (!Number.isFinite(p1Score) || !Number.isFinite(p2Score) || p1Score < 0 || p2Score < 0 || p1Score > 999 || p2Score > 999) {
    return { ok: false, error: "Enter both scores as whole numbers from 0 to 999.", status: 400 };
  }
  const now = Date.now();
  const winnerSeat: 0 | 1 | "draw" = p1Score === p2Score ? "draw" : p1Score > p2Score ? 0 : 1;
  const buildSlip = (base: TournamentTable): ScoreSlip => ({
    version: (base.scoreSlip?.version ?? 0) + 1,
    status: "recorded",
    p1Score,
    p2Score,
    winnerSeat,
    winnerUserId:
      winnerSeat === 0 ? base.playerOneUserId : winnerSeat === 1 ? base.playerTwoUserId : undefined,
    spread: Math.abs(p1Score - p2Score),
    firstSeat: 0,
    endReason: "Entered by player (QR scorecard)",
    recordedAt: now,
    recordedBy: "player-qr",
    actorHandle: entry.handle,
  });
  try {
    await putTableWithRetry(table, (fresh) => {
      if (fresh.scoreSlip || fresh.status === "recorded") {
        throw new Error("QR_ALREADY_RECORDED");
      }
      const s = buildSlip(fresh);
      return {
        ...fresh,
        status: "recorded",
        scoreSlip: s,
        slipsHistory: [...(fresh.slipsHistory ?? []), s],
      };
    });
  } catch (err) {
    if (String((err as Error)?.message ?? err).includes("QR_ALREADY_RECORDED")) {
      return { ok: false, error: "This result was already recorded. Ask a director if it needs fixing.", status: 409 };
    }
    throw err;
  }
  await recomputeAndSaveStandings(tournament.id);
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  await appendFeedItem(tournament.id, {
    kind: "score_slip",
    text: `Table ${table.tableNumber} · @${s1?.handle ?? "p1"} ${p1Score}-${p2Score} @${s2?.handle ?? "p2"} (entered by @${entry.handle})`,
    actorHandle: entry.handle,
    tableNumber: table.tableNumber,
    roundNumber: table.roundNumber,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: entry.userId,
    actorHandle: entry.handle,
    role: "player",
    action: "result.player_entered",
    target: table.id,
    after: { p1Score, p2Score, via: "qr" },
  });
  return { ok: true };
}

export interface QrScorecard {
  userId: string;
  handle: string;
  name: string;
  divisionName: string;
  url: string;
}

export async function listQrScorecards(
  slug: string,
  actor: PublicUser,
  origin: string,
): Promise<{ ok: true; cards: QrScorecard[] } | { ok: false; error: string; status: number }> {
  const room = await getTournamentRoom(slug, actor.id);
  if (!room) return { ok: false, error: "Event not found.", status: 404 };
  if (!room.isCrew || room.myRole === "steward") {
    return { ok: false, error: "Crew permission required.", status: 403 };
  }
  const t = room.tournament;
  const cards = room.entries
    .filter(
      (e) =>
        e.status !== "waitlisted" &&
        e.status !== "withdrawn" &&
        e.status !== "removed" &&
        e.status !== "disqualified",
    )
    .sort((a, b) => a.seed - b.seed)
    .map((e) => ({
      userId: e.userId,
      handle: e.handle,
      name: e.realName ?? e.name,
      divisionName: t.divisions.find((d) => d.id === e.divisionId)?.name ?? e.divisionId,
      url: `${origin}/tournaments/${t.slug}/qr?t=${qrTokenFor(t.id, e.userId)}`,
    }));
  return { ok: true, cards };
}

export async function directorTableControl(input: {
  slug: string;
  tableNumber: number;
  actor: PublicUser;
  action:
    | "seat_player"
    | "post_result"
    | "amend_result"
    | "forfeit"
    | "void"
    | "resolve_dispute";
  targetUserId?: string;
  p1Score?: number;
  p2Score?: number;
  firstSeat?: 0 | 1;
  winnerSeat?: 0 | 1;
  reason?: string;
}): Promise<{ ok: true; table: TournamentTable } | { ok: false; error: string; status: number }> {
  const now = Date.now();
  const resolved = await resolveTableForSlug(input.slug, input.tableNumber, now);
  if (!resolved) return { ok: false, error: "Table not found.", status: 404 };
  const { tournament, table } = resolved;
  const role = getCrewRole(tournament, input.actor.id);
  if (!role || role === "steward") {
    return { ok: false, error: "Only Host, Director, or Scorekeeper can change table state.", status: 403 };
  }

  if (input.action === "seat_player") {
    if (role === "scorekeeper") {
      return { ok: false, error: "Scorekeepers cannot seat players.", status: 403 };
    }
    if (table.status === "recorded" || table.scoreSlip) {
      return {
        ok: false,
        error:
          "This table already has a recorded result. Void or amend it instead of seating players.",
        status: 409,
      };
    }
    if (table.status === "live" || table.gameId) {
      return { ok: false, error: "This table is already in play.", status: 409 };
    }
    const updated = await convexMutation<TournamentTable>(api.tournaments.seatTableByCrew, {
      tableId: table.id,
      targetUserId: input.targetUserId,
      now,
      dealMs: DEAL_COUNTDOWN_MS,
    });
    await appendFeedItem(tournament.id, {
      kind: "table_set",
      text: `Table ${table.tableNumber} seated by @${input.actor.handle}.`,
      actorHandle: input.actor.handle,
      tableNumber: table.tableNumber,
      roundNumber: table.roundNumber,
    });
    return { ok: true, table: updated };
  }

  // Self-table lock for manual result actions on your own table. The host
  // (event owner) may override it, but must give a reason (audit + feed).
  const isSelfTable =
    table.playerOneUserId === input.actor.id || table.playerTwoUserId === input.actor.id;
  if (!canCrewEditTable(tournament, table, input.actor.id) && role !== "host") {
    return {
      ok: false,
      error: "Self-table lock: ask another crew member or an official to adjust your own table.",
      status: 403,
    };
  }
  if (isSelfTable && !(input.reason ?? "").trim()) {
    return {
      ok: false,
      error: "A reason is required when adjusting a result on your own table.",
      status: 400,
    };
  }

  if (input.action === "void") {
    if (role === "scorekeeper") {
      return { ok: false, error: "Scorekeepers cannot void games.", status: 403 };
    }
    const reason = (input.reason ?? "").trim();
    if (!reason) {
      return { ok: false, error: "A reason is required to void a game.", status: 400 };
    }
    const buildSlip = (base: TournamentTable): ScoreSlip => ({
      version: (base.scoreSlip?.version ?? 0) + 1,
      status: "voided",
      p1Score: 0,
      p2Score: 0,
      winnerSeat: "void",
      spread: 0,
      firstSeat: base.scoreSlip?.firstSeat ?? 0,
      endReason: `Cancelled game · ${reason}`,
      gameId: base.gameId,
      recordedAt: now,
      recordedBy: "crew",
      actorHandle: input.actor.handle,
      reason,
    });
    const slip = buildSlip(table);
    const updated = await putTableWithRetry(table, (fresh) => {
      const s = buildSlip(fresh);
      return {
        ...fresh,
        status: "recorded",
        scoreSlip: s,
        slipsHistory: [...(fresh.slipsHistory ?? []), s],
        dispute: fresh.dispute
          ? { ...fresh.dispute, resolvedAt: now, resolvedByHandle: input.actor.handle, resolutionNote: reason }
          : undefined,
      };
    });
    await settleLiveGameForDirectorDecision(table.gameId ?? "", null, `Voided by director: ${reason}`);
    await correctGameRatingsForTableCorrection({
      tournament,
      tableBefore: table,
      actor: input.actor,
      role,
      target: { kind: "void" },
      now,
    });
    await recomputeAndSaveStandings(tournament.id);
    await appendFeedItem(tournament.id, {
      kind: "amendment",
      text: `Table ${table.tableNumber} voided by @${input.actor.handle} · ${reason}`,
      actorHandle: input.actor.handle,
      tableNumber: table.tableNumber,
      roundNumber: table.roundNumber,
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "result.voided",
      target: table.id,
      before: table.scoreSlip,
      after: updated.scoreSlip ?? slip,
      reason,
    });
    return { ok: true, table: updated };
  }

  if (input.action === "forfeit") {
    if (role === "scorekeeper") {
      return { ok: false, error: "Scorekeepers cannot award forfeits.", status: 403 };
    }
    const winnerSeat = input.winnerSeat === 1 ? 1 : 0;
    const reason = (input.reason ?? "").trim() || "Forfeit";
    const winner = table.seats[winnerSeat];
    const buildSlip = (base: TournamentTable): ScoreSlip => {
      const w = base.seats[winnerSeat] ?? winner;
      return {
        version: (base.scoreSlip?.version ?? 0) + 1,
        status: "recorded",
        p1Score: winnerSeat === 0 ? 50 : 0,
        p2Score: winnerSeat === 1 ? 50 : 0,
        winnerSeat: "forfeit",
        winnerUserId: w?.userId,
        spread: 50,
        gameId: base.gameId,
        firstSeat: 0,
        endReason: `Forfeit win for @${w?.handle ?? "player"}`,
        recordedAt: now,
        recordedBy: "crew",
        actorHandle: input.actor.handle,
        reason,
      };
    };
    const slip = buildSlip(table);
    const updated = await putTableWithRetry(table, (fresh) => {
      const s = buildSlip(fresh);
      return {
        ...fresh,
        status: "recorded",
        scoreSlip: s,
        slipsHistory: [...(fresh.slipsHistory ?? []), s],
      };
    });
    await settleLiveGameForDirectorDecision(table.gameId ?? "", winnerSeat, `Forfeit by director: ${reason}`);
    await correctGameRatingsForTableCorrection({
      tournament,
      tableBefore: table,
      actor: input.actor,
      role,
      target: { kind: "forfeit" },
      now,
    });
    await recomputeAndSaveStandings(tournament.id);
    await appendFeedItem(tournament.id, {
      kind: "score_slip",
      text: `Table ${table.tableNumber} · forfeit win to @${winner?.handle ?? "player"} (${reason}).`,
      actorHandle: input.actor.handle,
      tableNumber: table.tableNumber,
      roundNumber: table.roundNumber,
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "result.forfeit",
      target: table.id,
      before: table.scoreSlip,
      after: updated.scoreSlip ?? slip,
      reason,
    });
    return { ok: true, table: updated };
  }

  // `post_result` (IRL / manual), `amend_result`, or `resolve_dispute`:
  const p1Score = Math.round(Number(input.p1Score));
  const p2Score = Math.round(Number(input.p2Score));
  if (!Number.isFinite(p1Score) || !Number.isFinite(p2Score) || p1Score < 0 || p2Score < 0) {
    return { ok: false, error: "Enter valid non-negative scores for both players.", status: 400 };
  }
  const isEdit = input.action === "amend_result" || input.action === "resolve_dispute" || Boolean(table.scoreSlip);
  const reason = (input.reason ?? "").trim();
  if (isEdit && !reason) {
    return { ok: false, error: "Enter a one-line reason when editing or resolving a result.", status: 400 };
  }

  const firstSeat: 0 | 1 = input.firstSeat === 1 ? 1 : 0;
  const winnerSeat: 0 | 1 | "draw" =
    p1Score === p2Score ? "draw" : p1Score > p2Score ? 0 : 1;

  const buildSlip = (base: TournamentTable): ScoreSlip => ({
    version: (base.scoreSlip?.version ?? 0) + 1,
    status: isEdit ? "amended" : "recorded",
    p1Score,
    p2Score,
    winnerSeat,
    winnerUserId:
      winnerSeat === 0
        ? base.playerOneUserId
        : winnerSeat === 1
          ? base.playerTwoUserId
          : undefined,
    spread: Math.abs(p1Score - p2Score),
    firstSeat,
    endReason: isEdit ? `Edited · ${reason}` : "Recorded by crew",
    gameId: base.gameId,
    recordedAt: now,
    recordedBy: "crew",
    actorHandle: input.actor.handle,
    reason: reason || undefined,
  });
  const slip = buildSlip(table);

  const updated = await putTableWithRetry(table, (fresh) => {
    const s = buildSlip(fresh);
    return {
      ...fresh,
      status: "recorded",
      scoreSlip: s,
      slipsHistory: [...(fresh.slipsHistory ?? []), s],
      dispute: fresh.dispute
        ? {
            ...fresh.dispute,
            resolvedAt: now,
            resolvedByHandle: input.actor.handle,
            resolutionNote: reason || "Resolved",
          }
        : undefined,
    };
  });

    await settleLiveGameForDirectorDecision(table.gameId ?? "", winnerSeat === "draw" ? null : winnerSeat, "Result entered by director");
  await correctGameRatingsForTableCorrection({
    tournament,
    tableBefore: table,
    actor: input.actor,
    role,
    target: { kind: "amend", winnerSeat },
    now,
  });
  await recomputeAndSaveStandings(tournament.id);
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  await appendFeedItem(tournament.id, {
    kind: isEdit ? "amendment" : "score_slip",
    text: isEdit
      ? `Table ${table.tableNumber} edited by @${input.actor.handle} (${p1Score}-${p2Score}) · ${reason}`
      : `Table ${table.tableNumber} · @${s1?.handle ?? "p1"} ${p1Score}-${p2Score} @${s2?.handle ?? "p2"}`,
    actorHandle: input.actor.handle,
    tableNumber: table.tableNumber,
    roundNumber: table.roundNumber,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: input.actor.id,
    actorHandle: input.actor.handle,
    role,
    action: isEdit ? "result.amended" : "result.crew_recorded",
    target: table.id,
    before: table.scoreSlip,
    after: updated.scoreSlip ?? slip,
    reason: reason || undefined,
  });

  return { ok: true, table: updated };
}

export async function directorEventControl(input: {
  slug: string;
  actor: PublicUser;
  action:
    | "pause"
    | "resume"
    | "announce"
    | "add_player"
    | "remove_entry"
    | "update_settings"
    | "set_vegas_scoring"
    | "cancel"
    | "return_to_draft"
    | "delete_draft";
  message?: string;
  enabled?: boolean;
  handle?: string;
  targetUserId?: string;
  reason?: string;
  confirmName?: string;
  settings?: Partial<{
    name: string;
    description: string;
    startsAt: number;
    where: WhereMode;
    visibility: VisibilityMode;
    intent: PairingIntent;
    totalRounds: number;
    capacity: number;
    rated: boolean;
    dictionary: DictionaryName;
    minutesPerSide: number;
    incrementSec: number;
    overtimeMaxSec: number;
    challengeRule: ChallengeRule;
    divisions: unknown;
    roundControls: unknown;
    autoPair: boolean;
    pairingLag: 0 | 1;
    walkoverAfterSec: number;
    autoNoShowAfterSec: number;
    autoEjectAfterWalkovers: number;
    slowModeSec?: number;
    prizes?: unknown;
  }>;
}): Promise<
  | { ok: true; tournament?: TournamentRecord; deleted?: boolean }
  | { ok: false; error: string; status: number }
> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(input.slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (!role || role === "steward" || role === "scorekeeper") {
    return { ok: false, error: "Only the host or a director can manage the event.", status: 403 };
  }

  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  if (input.action === "pause") {
    if (tournament.status !== "live") {
      return { ok: false, error: "Only live events can be paused.", status: 400 };
    }
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, status: "paused" },
      expectedRevision: tournament.revision,
    });
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `Paused by @${input.actor.handle}${input.reason ? ` · ${input.reason}` : ""}.`,
      actorHandle: input.actor.handle,
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "tournament.paused",
      target: tournament.id,
      reason: input.reason,
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "resume") {
    if (tournament.status !== "paused") {
      return { ok: false, error: "Event is not paused.", status: 400 };
    }
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, status: "live" },
      expectedRevision: tournament.revision,
    });
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `Resumed by @${input.actor.handle}.`,
      actorHandle: input.actor.handle,
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "announce") {
    const text = (input.message ?? "").trim().slice(0, 240);
    if (!text) return { ok: false, error: "Enter a message to post.", status: 400 };
    await appendFeedItem(tournament.id, {
      kind: "director_note",
      text: `@${input.actor.handle}: "${text}"`,
      actorHandle: input.actor.handle,
    });
    return { ok: true, tournament };
  }

  if (input.action === "add_player") {
    const rawHandle = (input.handle ?? "").trim().replace(/^@/, "");
    if (!rawHandle) return { ok: false, error: "Enter a player handle.", status: 400 };
    const foundUser = await getUserByHandle(rawHandle);
    if (!foundUser) {
      return { ok: false, error: `Player @${rawHandle} not found.`, status: 404 };
    }
    const joinRes = await joinTournament(tournament.slug, foundUser, { midEvent: true });
    if (!joinRes.ok) return { ok: false, error: joinRes.error, status: joinRes.status };
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "entry.added",
      target: foundUser.id,
      after: { handle: foundUser.handle },
    });
    return { ok: true, tournament };
  }

  if (input.action === "remove_entry") {
    const target = bundle.entries.find((e) => e.userId === input.targetUserId);
    if (!target) return { ok: false, error: "Entry not found.", status: 404 };
    if (target.userId === tournament.hostUserId) {
      return { ok: false, error: "The host cannot be removed from their own event.", status: 409 };
    }
    const liveTable = bundle.tables.find(
      (t) =>
        t.roundNumber === tournament.currentRound &&
        t.status === "live" &&
        (t.playerOneUserId === target.userId || t.playerTwoUserId === target.userId),
    );
    if (liveTable) {
      return {
        ok: false,
        error: "Finish or forfeit their live table before removing them.",
        status: 409,
      };
    }
    const reason = (input.reason ?? "").trim() || "Removed by director";
    await mutateEntry(target.id, (fresh) =>
      fresh.status === "removed" ? null : { ...fresh, status: "removed" },
    );
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `@${target.handle} removed by @${input.actor.handle}.`,
      actorHandle: input.actor.handle,
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "entry.removed",
      target: target.userId,
      reason,
    });
    await promoteFromWaitlist({ tournament, asStatus: "registered" }).catch(() => []);
    return { ok: true, tournament };
  }

  if (input.action === "set_vegas_scoring") {
    const enabled = input.enabled === true;
    if (tournament.status === "cancelled" || tournament.status === "voided") {
      return { ok: false, error: "This event can no longer be changed.", status: 409 };
    }
    if (!enabled) {
      const hasLiveTable = bundle.tables.some(
        (t) =>
          (t.status === "live" || t.status === "waiting" || t.status === "half_seated" || t.status === "set" || t.status === "held") &&
          Boolean(t.gameId ?? t.scoreSlip?.gameId),
      );
      if (hasLiveTable) {
        return { ok: false, error: "Finish live tables before turning Vegas scoring off.", status: 409 };
      }
    }
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, rules: { ...tournament.rules, vegasScoring: enabled } },
      expectedRevision: tournament.revision,
    });
    // Backfill the flag onto every table game so labels, sealed racks, the
    // in-game panel, and post-game export match the tournament setting.
    let gamesBackfilled = 0;
    const seenGames = new Set<string>();
    for (const tbl of bundle.tables) {
      const gameId = tbl.gameId ?? tbl.scoreSlip?.gameId;
      if (!gameId || seenGames.has(gameId)) continue;
      seenGames.add(gameId);
      const changed = await setStoredGameVegasScoring(gameId, enabled).catch(() => false);
      if (changed) gamesBackfilled += 1;
    }
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "tournament.vegas_scoring_updated",
      target: tournament.id,
      after: { enabled, gamesBackfilled },
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "update_settings") {
    const locks = getFieldLocks(tournament, bundle.tables.length > 0);
    const s = input.settings ?? {};
    const next: TournamentRecord = { ...tournament, rules: { ...tournament.rules } };

    if (s.name !== undefined && !locks.name.locked && s.name.trim()) {
      next.name = s.name.trim().slice(0, 64);
    }
    if (s.description !== undefined) {
      next.description = s.description.trim().slice(0, 280) || undefined;
    }
    if (s.startsAt !== undefined && !locks.startsAt.locked && Number.isFinite(s.startsAt)) {
      next.startsAt = s.startsAt;
    }
    if (s.where !== undefined && !locks.where.locked) {
      next.where = s.where;
    }
    if (s.visibility !== undefined && !locks.visibility.locked) {
      next.visibility = s.visibility;
    }
    if (s.rated !== undefined && !locks.rated.locked) {
      next.rated = s.rated;
    }
    if (s.capacity !== undefined && !locks.capacity.locked) {
      if (s.capacity === 0) {
        next.capacity = 0;
      } else {
        const minCap = Math.max(4, bundle.entries.length);
        next.capacity = Math.max(minCap, Math.min(256, Math.round(s.capacity)));
      }
    }
    if (!locks.format.locked) {
      if (s.intent) next.intent = s.intent;
      if (s.totalRounds !== undefined) {
        next.totalRounds = Math.max(2, Math.min(15, Math.round(s.totalRounds)));
      }
    }
    if (!locks.rules.locked) {
      if (s.dictionary === "CSW24" || s.dictionary === "NWL23") {
        next.rules.dictionary = s.dictionary;
      }
      if (s.minutesPerSide !== undefined) {
        next.rules.minutesPerSide = Math.max(1, Math.min(60, Math.round(s.minutesPerSide)));
      }
      if (s.overtimeMaxSec !== undefined && Number.isFinite(s.overtimeMaxSec)) {
        next.rules.overtimeMaxSec = Math.max(60, Math.min(1800, Math.round(s.overtimeMaxSec)));
      }
      if (s.challengeRule && isChallengeRule(s.challengeRule)) {
        next.rules.challengeRule = s.challengeRule;
      }
      if (s.incrementSec !== undefined && Number.isFinite(s.incrementSec)) {
        next.rules.incrementSec = Math.max(0, Math.min(60, Math.round(s.incrementSec)));
      }
      if (s.divisions !== undefined && bundle.tables.length === 0) {
        const cleanDivisions = sanitizeDivisions(s.divisions);
        if (cleanDivisions) next.divisions = cleanDivisions;
      }
    }
    if (s.roundControls !== undefined) {
      const cleanControls = sanitizeRoundControls(s.roundControls);
      if (cleanControls) next.roundControls = cleanControls;
      else if (Array.isArray(s.roundControls) && s.roundControls.length === 0) {
        next.roundControls = undefined;
      }
    }
    if (s.autoPair !== undefined) {
      next.autoPair = Boolean(s.autoPair) || undefined;
    }
    if (s.pairingLag !== undefined) {
      next.pairingLag = s.pairingLag === 1 ? 1 : 0;
      if (next.pairingLag === 0) delete next.pairingLag;
    }
    if (s.walkoverAfterSec !== undefined && Number.isFinite(s.walkoverAfterSec)) {
      next.walkoverAfterSec = Math.max(0, Math.min(1800, Math.round(s.walkoverAfterSec)));
    }
    if (s.autoNoShowAfterSec !== undefined && Number.isFinite(s.autoNoShowAfterSec)) {
      next.autoNoShowAfterSec = Math.max(0, Math.min(7200, Math.round(s.autoNoShowAfterSec)));
    }
    if (s.autoEjectAfterWalkovers !== undefined && Number.isFinite(s.autoEjectAfterWalkovers)) {
      next.autoEjectAfterWalkovers = Math.max(0, Math.min(10, Math.round(s.autoEjectAfterWalkovers)));
    }
    if (s.slowModeSec !== undefined && Number.isFinite(s.slowModeSec)) {
      next.slowModeSec = Math.max(0, Math.min(3600, Math.round(s.slowModeSec)));
    }
    if (s.prizes !== undefined) {
      if (tournament.status === "final" || tournament.status === "archived") {
        return { ok: false, error: "Prizes are locked once the event has finished.", status: 409 };
      }
      const cleanPrizes = sanitizePrizeConfig(s.prizes);
      if (!cleanPrizes) {
        return { ok: false, error: "Invalid prize configuration.", status: 400 };
      }
      next.prizes = cleanPrizes;
    }

    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: next,
      expectedRevision: tournament.revision,
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "tournament.settings_updated",
      target: tournament.id,
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "return_to_draft") {
    if (role !== "host") {
      return { ok: false, error: "Only the host can return an event to draft.", status: 403 };
    }
    if (bundle.tables.some((t) => t.status === "live" || t.status === "recorded")) {
      return { ok: false, error: "Cannot return to draft after games have been played.", status: 409 };
    }
    if ((input.confirmName ?? "").trim() !== tournament.name.trim()) {
      return { ok: false, error: "Type the exact event name to confirm.", status: 400 };
    }
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, status: "draft", currentRound: 0 },
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "tournament.returned_to_draft",
      target: tournament.id,
      reason: input.reason || "Returned to draft",
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "cancel") {
    if (tournament.status === "live" || tournament.status === "final" || tournament.status === "archived") {
      return { ok: false, error: "Started events cannot be cancelled here.", status: 409 };
    }
    const reason = (input.reason ?? "").trim() || "Cancelled by host";
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, status: "cancelled" },
    });
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `Event cancelled by @${input.actor.handle} · ${reason}`,
      actorHandle: input.actor.handle,
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "tournament.cancelled",
      target: tournament.id,
      reason,
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "delete_draft") {
    if (role !== "host") {
      return { ok: false, error: "Only the host can delete a draft.", status: 403 };
    }
    if (tournament.status !== "draft") {
      return { ok: false, error: "Published events cannot be deleted; cancel instead.", status: 409 };
    }
    if ((input.confirmName ?? "").trim() !== tournament.name.trim()) {
      return { ok: false, error: "Type the exact event name to delete this draft.", status: 400 };
    }
    await convexMutation(api.tournaments.deleteDraft, { tournamentId: tournament.id });
    return { ok: true, deleted: true };
  }

  return { ok: false, error: "Unknown director action.", status: 400 };
}

export async function listTournamentAuditForCrew(
  slug: string,
  actor: PublicUser,
): Promise<{ ok: true; audit: TournamentAuditEntry[] } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  if (!getCrewRole(tournament, actor.id)) {
    return { ok: false, error: "Crew access required.", status: 403 };
  }
  const audit = await convexQuery<TournamentAuditEntry[]>(api.tournaments.listAudit, {
    tournamentId: tournament.id,
  });
  return { ok: true, audit };
}

export { computePublishChecklist };

export async function setEntryTeam(input: {
  slug: string;
  actor: PublicUser;
  targetUserId?: string;
  team?: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can assign teams.", status: 403 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };
  const entry = bundle.entries.find((e) => e.userId === input.targetUserId);
  if (!entry) return { ok: false, error: "Player not found.", status: 404 };
  const team = (input.team ?? "").trim().slice(0, 40) || undefined;
  await mutateEntry(entry.id, (fresh) => ({ ...fresh, team }));
  return { ok: true };
}

export async function manageDivisions(input: {
  slug: string;
  actor: PublicUser;
  action: "split" | "rename" | "move_entry";
  splitCount?: 2 | 3;
  divisionId?: string;
  name?: string;
  targetUserId?: string;
  targetDivisionId?: string;
}): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only host or director can manage divisions.", status: 403 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  if (input.action === "split") {
    if (bundle.tables.length > 0) {
      return { ok: false, error: "Divisions are locked after pairing begins.", status: 409 };
    }
    const { divisions, assignments } = suggestDivisionSplit(
      bundle.entries,
      input.splitCount === 3 ? 3 : 2,
    );
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, divisions },
      expectedRevision: tournament.revision,
    });
    for (const e of bundle.entries) {
      const nextDiv = assignments[e.userId];
      if (nextDiv && nextDiv !== e.divisionId) {
        await convexMutation(api.tournaments.patchEntry, {
          entryId: e.id,
          patch: { divisionId: nextDiv },
        });
      }
    }
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "divisions.split",
      target: tournament.id,
      after: divisions,
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "rename") {
    const cleanName = (input.name ?? "").trim().slice(0, 48);
    if (!cleanName || !input.divisionId) {
      return { ok: false, error: "Provide a division name.", status: 400 };
    }
    const nextDivs = tournament.divisions.map((d) =>
      d.id === input.divisionId ? { ...d, name: cleanName } : d,
    );
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: { ...tournament, divisions: nextDivs },
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "move_entry") {
    const entry = bundle.entries.find((e) => e.userId === input.targetUserId);
    const targetDiv = tournament.divisions.find((d) => d.id === input.targetDivisionId);
    if (!entry || !targetDiv) {
      return { ok: false, error: "Player or division not found.", status: 404 };
    }
    if (entry.gamesPlayed > 0) {
      return {
        ok: false,
        error: "Cannot move a player after they have played a game in their division.",
        status: 409,
      };
    }
    await convexMutation(api.tournaments.patchEntry, {
      entryId: entry.id,
      patch: { divisionId: targetDiv.id },
    });
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `@${entry.handle} moved to ${targetDiv.name}.`,
      actorHandle: input.actor.handle,
    });
    return { ok: true, tournament };
  }

  return { ok: false, error: "Unknown division action.", status: 400 };
}

export async function manageCrew(input: {
  slug: string;
  actor: PublicUser;
  action: "add" | "remove" | "change_role";
  handle?: string;
  targetUserId?: string;
  role?: CrewRole;
}): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string; status: number }> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(input.slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const actorRole = getCrewRole(tournament, input.actor.id);
  if (actorRole !== "host" && (actorRole !== "director" || input.action !== "add")) {
    return { ok: false, error: "Only the host can manage crew roles.", status: 403 };
  }

  if (input.action === "add") {
    const raw = (input.handle ?? "").trim().replace(/^@/, "");
    if (!raw) return { ok: false, error: "Enter a handle to invite.", status: 400 };
    const found = await getUserByHandle(raw);
    if (!found) return { ok: false, error: `Player @${raw} not found.`, status: 404 };
    const nextRole: CrewRole =
      input.role === "director" || input.role === "steward" || input.role === "scorekeeper"
        ? input.role
        : "steward";
    const filtered = tournament.crew.filter((m) => m.userId !== found.id);
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: {
        ...tournament,
        crew: [
          ...filtered,
          {
            userId: found.id,
            handle: found.handle,
            name: found.fullName,
            avatarUrl: found.avatarUrl,
            role: nextRole,
            addedAt: now,
          },
        ],
      },
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role: actorRole,
      action: "crew.added",
      target: found.id,
      after: { handle: found.handle, role: nextRole },
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "remove") {
    if (!input.targetUserId || input.targetUserId === tournament.hostUserId) {
      return { ok: false, error: "Cannot remove the host.", status: 400 };
    }
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: {
        ...tournament,
        crew: tournament.crew.filter((m) => m.userId !== input.targetUserId),
      },
    });
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role: actorRole,
      action: "crew.removed",
      target: input.targetUserId,
    });
    return { ok: true, tournament: updated };
  }

  if (input.action === "change_role") {
    if (!input.targetUserId || input.targetUserId === tournament.hostUserId) {
      return { ok: false, error: "Cannot change the host role.", status: 400 };
    }
    const nextRole = input.role ?? "steward";
    const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: {
        ...tournament,
        crew: tournament.crew.map((m) =>
          m.userId === input.targetUserId ? { ...m, role: nextRole } : m,
        ),
      },
    });
    return { ok: true, tournament: updated };
  }

  return { ok: false, error: "Unknown crew action.", status: 400 };
}

export async function checkInSelf(
  slug: string,
  user: PublicUser,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const entry = bundle?.entries.find((e) => e.userId === user.id);
  if (!entry) return { ok: false, error: "Join the event first.", status: 400 };
  if (entry.status === "checked_in" || entry.status === "active") return { ok: true };
  await mutateEntry(entry.id, (fresh) =>
    fresh.status === "checked_in" || fresh.status === "active"
      ? null
      : { ...fresh, status: "checked_in" },
  );
  return { ok: true };
}

export async function doorListAction(input: {
  slug: string;
  actor: PublicUser;
  action: "toggle_here" | "walk_in" | "no_show" | "close_door";
  targetUserId?: string;
  handle?: string;
  guestName?: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(input.slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only host or director can manage the door list.", status: 403 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  if (input.action === "toggle_here") {
    const entry = bundle.entries.find((e) => e.userId === input.targetUserId);
    if (!entry) return { ok: false, error: "Entry not found.", status: 404 };
    await mutateEntry(entry.id, (fresh) => ({
      ...fresh,
      status: fresh.status === "checked_in" ? "registered" : "checked_in",
    }));
    return { ok: true };
  }

  if (input.action === "no_show") {
    const entry = bundle.entries.find((e) => e.userId === input.targetUserId);
    if (!entry) return { ok: false, error: "Entry not found.", status: 404 };
    await mutateEntry(entry.id, (fresh) =>
      fresh.status === "withdrawn" || fresh.status === "removed"
        ? null
        : { ...fresh, status: "no_show" },
    );
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `@${entry.handle} marked no-show.`,
      actorHandle: input.actor.handle,
    });
    await promoteFromWaitlist({
      tournament,
      asStatus: tournament.currentRound > 0 ? "registered" : "checked_in",
    }).catch(() => []);
    return { ok: true };
  }

  if (input.action === "close_door") {
    for (const e of bundle.entries) {
      if (e.status === "registered") {
        await mutateEntry(e.id, (fresh) =>
          fresh.status === "registered" ? { ...fresh, status: "no_show" } : null,
        );
      }
    }
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: "Door closed; checked-in players are ready for Round 1.",
      actorHandle: input.actor.handle,
    });
    await promoteFromWaitlist({
      tournament,
      asStatus: tournament.currentRound > 0 ? "registered" : "checked_in",
      maxPromotions: Number.POSITIVE_INFINITY,
    }).catch(() => []);
    return { ok: true };
  }

  if (input.action === "walk_in") {
    const cleanHandle = (input.handle ?? "").trim().replace(/^@/, "");
    if (cleanHandle) {
      const user = await getUserByHandle(cleanHandle);
      if (!user) return { ok: false, error: `Player @${cleanHandle} not found.`, status: 404 };
      const joined = await joinTournament(tournament.slug, user, { midEvent: true });
      if (!joined.ok) return { ok: false, error: joined.error, status: joined.status };
      await convexMutation(api.tournaments.patchEntry, {
        entryId: joined.entry.id,
        patch: { status: tournament.currentRound > 0 ? "active" : "checked_in" },
      });
      return { ok: true };
    }
    const gName = (input.guestName ?? "").trim().slice(0, 40);
    if (!gName) return { ok: false, error: "Enter a handle or walk-in name.", status: 400 };
    if (tournament.rated && tournament.where === "online") {
      return { ok: false, error: "Online rated walk-ins need a player handle.", status: 400 };
    }
    const guestId = `walkin_${now}_${crypto.randomBytes(2).toString("hex")}`;
    const handle = gName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "walkin";
    const walkInEntry: TournamentEntry = {
      id: `ent_${tournament.id}_${guestId}`,
      tournamentId: tournament.id,
      userId: guestId,
      handle,
      handleLower: handle,
      name: gName,
      realName: gName,
      avatarUrl: "",
      countryCode: "NG",
      rating: 1200,
      status: tournament.currentRound > 0 ? "active" : "checked_in",
      divisionId: tournament.divisions[0]?.id ?? DIVISION_DEFAULT_ID,
      seed: bundle.entries.length + 1,
      wins: 0,
      losses: 0,
      draws: 0,
      points: 0,
      spread: 0,
      firsts: 0,
      byes: 0,
      gamesPlayed: 0,
      highGame: 0,
      joinedAt: now,
      updatedAt: now,
    };
    await convexMutation(api.tournaments.putEntry, { entry: walkInEntry });
    return { ok: true };
  }

  return { ok: false, error: "Unknown door list action.", status: 400 };
}

export async function createNextSeriesOccurrence(
  slug: string,
  actor: PublicUser,
): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string; status: number }> {
  const source = await resolveTournamentBySlug(slug);
  if (!source) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(source, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only host or director can create the next occurrence.", status: 403 };
  }
  const intervalDays =
    source.recurrence === "biweekly" ? 14 : source.recurrence === "monthly" ? 28 : 7;
  const nextStart = source.startsAt + intervalDays * 24 * 60 * 60_000;
  const res = await createTournament(actor, {
    name: source.name,
    description: source.description,
    startsAt: nextStart,
    where: source.where,
    visibility: source.visibility,
    kind: source.kind,
    intent: source.intent,
    totalRounds: source.totalRounds,
    rated: source.rated,
    capacity: source.capacity,
    dictionary: source.rules.dictionary,
    minutesPerSide: source.rules.minutesPerSide,
    overtimeMaxSec: source.rules.overtimeMaxSec,
    challengeRule: source.rules.challengeRule,
    allowLookers: source.rules.allowLookers,
    vegasScoring: source.rules.vegasScoring,
    allowTableTalk: source.rules.allowTableTalk,
    publishNow: false,
    recurrence: source.recurrence ?? "weekly",
    seriesId: source.seriesId,
  });
  if (!res.ok) return { ok: false, error: res.error, status: 400 };
  return { ok: true, tournament: res.tournament };
}

export async function getExportBundle(
  slug: string,
  actor: PublicUser,
): Promise<
  | {
      ok: true;
      preflight: ExportPreflight;
      /** Legacy single download: the lone division's `.t`, or the full archive when several divisions exist. */
      tsh: string;
      /** One `.t` per division, in declared flight order. */
      tshFiles: TshDivisionFile[];
      /** Archive envelope embedding every division file. */
      tshArchive: string;
      tou: string;
      csv: string;
    }
  | { ok: false; error: string; status: number }
> {
  const room = await getTournamentRoom(slug, actor.id);
  if (!room) return { ok: false, error: "Event not found.", status: 404 };
  if (!room.isCrew || room.myRole === "steward") {
    return { ok: false, error: "Crew permission required to export results.", status: 403 };
  }
  if (room.truncated) {
    return {
      ok: false,
      error: "This event is too large to export safely right now. Ask the team to page the data.",
      status: 409,
    };
  }
  const t = room.tournament;
  const preflight = buildExportPreflight(t, room.entries, room.tables);
  const { archive: tshArchive, files: tshFiles } = generateTshArchiveExport(
    t,
    room.entries,
    room.tables,
  );
  const tsh =
    tshFiles.length === 1
      ? tshFiles[0].content
      : tshArchive ||
        generateTshExport(t, room.entries, room.tables, t.divisions[0]?.id ?? DIVISION_DEFAULT_ID);
  const tou = generateTouExport(t, room.entries, room.tables);
  const csv = generateStandingsCsv(t, room.entries);
  return { ok: true, preflight, tsh, tshFiles, tshArchive, tou, csv };
}

export async function saveExportNamesAndMark(input: {
  slug: string;
  actor: PublicUser;
  realNames?: Record<string, string>;
  format?: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (!role || role === "steward") {
    return { ok: false, error: "Crew permission required.", status: 403 };
  }
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  if (input.realNames) {
    for (const [uid, raw] of Object.entries(input.realNames)) {
      const entry = bundle.entries.find((e) => e.userId === uid);
      const clean = raw.trim().slice(0, 64);
      if (entry && clean) {
        await convexMutation(api.tournaments.patchEntry, {
          entryId: entry.id,
          patch: { realName: clean },
        });
      }
    }
  }

  if (input.format) {
    await appendAuditLog(tournament.id, {
      actorUserId: input.actor.id,
      actorHandle: input.actor.handle,
      role,
      action: "results.exported",
      target: tournament.id,
      after: { format: input.format },
    });
    const latest = (await resolveTournamentBySlug(input.slug)) ?? tournament;
    await convexMutation(api.tournaments.putTournament, {
      tournament: { ...latest, lastExportedRevision: latest.revision + 1 },
    });
  }
  return { ok: true };
}

export interface DirectorPublicRecord {
  handle: string;
  name: string;
  avatarUrl: string;
  eventsRun: number;
  completedCount: number;
  completionRatePct: number;
  averageFillPct: number;
  correctionsCount: number;
  disputesCount: number;
  pastEvents: Array<{
    id: string;
    slug: string;
    name: string;
    status: TournamentRecord["status"];
    startsAt: number;
    playerCount: number;
    rated: boolean;
  }>;
}

export async function getDirectorPublicRecord(
  handle: string,
): Promise<DirectorPublicRecord | null> {
  const user = await getUserByHandle(handle);
  if (!user) return null;

  const all = await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, { limit: 120 });
  const directed = all.filter(
    (t) =>
      !t.canopyEventId &&
      t.status !== "draft" &&
      t.visibility === "public" &&
      (t.hostUserId === user.id || t.crew.some((m) => m.userId === user.id && m.role === "director")),
  );

  let completedCount = 0;
  let fillRatioSum = 0;
  let correctionsCount = 0;
  let disputesCount = 0;
  const pastEvents: DirectorPublicRecord["pastEvents"] = [];

  await Promise.all(
    directed.slice(0, 24).map(async (t) => {
      if (t.status === "final" || t.status === "archived") completedCount += 1;
      const [bundle, audit] = await Promise.all([
        convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
          tournamentId: t.id,
        }),
        convexQuery<TournamentAuditEntry[]>(api.tournaments.listAudit, {
          tournamentId: t.id,
        }),
      ]);
      const playerCount =
        bundle?.entries.filter(
          (e) => e.status !== "withdrawn" && e.status !== "removed" && e.status !== "waitlisted",
        ).length ?? 0;
      fillRatioSum += t.capacity > 0 ? Math.min(1, playerCount / t.capacity) : 0;
      correctionsCount += audit.filter(
        (a) => a.action === "result.amended" || a.action === "result.voided",
      ).length;
      disputesCount += audit.filter((a) => a.action === "table.disputed").length;

      pastEvents.push({
        id: t.id,
        slug: t.slug,
        name: t.name,
        status: t.status,
        startsAt: t.startsAt,
        playerCount,
        rated: t.rated,
      });
    }),
  );

  pastEvents.sort((a, b) => b.startsAt - a.startsAt);
  const eventsRun = directed.length;

  return {
    handle: user.handle,
    name: user.fullName,
    avatarUrl: user.avatarUrl,
    eventsRun,
    completedCount,
    completionRatePct: eventsRun > 0 ? Math.round((completedCount / eventsRun) * 100) : 0,
    averageFillPct: eventsRun > 0 ? Math.round((fillRatioSum / eventsRun) * 100) : 0,
    correctionsCount,
    disputesCount,
    pastEvents,
  };
}

export async function reopenTournament(input: {
  slug: string;
  actor: PublicUser;
  reason: string;
}): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string; status: number }> {
  const tournament = await resolveTournamentBySlug(input.slug);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, input.actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only host or director can reopen this event.", status: 403 };
  }
  if (tournament.status === "archived") {
    return {
      ok: false,
      error: "Archived events are immutable except via an official correction.",
      status: 409,
    };
  }
  if (tournament.status !== "final") {
    return { ok: false, error: "Only finished provisional events can be reopened.", status: 400 };
  }
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    return { ok: false, error: "Select or enter a reason to reopen.", status: 400 };
  }

  const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
    tournament: {
      ...tournament,
      status: "live",
      provisionalUntil: undefined,
    },
    expectedRevision: tournament.revision,
  });
  await appendFeedItem(tournament.id, {
    kind: "event_state",
    text: `Reopened by @${input.actor.handle} · ${cleanReason}`,
    actorHandle: input.actor.handle,
  });
  await appendAuditLog(tournament.id, {
    actorUserId: input.actor.id,
    actorHandle: input.actor.handle,
    role,
    action: "tournament.reopened",
    target: tournament.id,
    reason: cleanReason,
  });
  return { ok: true, tournament: updated };
}

export async function getPublicTournamentsList() {
  const all = await convexQuery<TournamentRecord[]>(api.tournaments.listNoticeboard, { limit: 60 });
  return all
    .filter(
      (t) =>
        t.visibility === "public" &&
        t.status !== "draft" &&
        t.status !== "cancelled" &&
        t.status !== "voided",
    )
    .map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      kind: t.kind,
      intent: t.intent,
      where: t.where,
      status: t.status,
      rated: t.rated,
      hostHandle: t.hostHandle,
      startsAt: t.startsAt,
      endsAt: t.endsAt ?? null,
      currentRound: t.currentRound,
      totalRounds: t.totalRounds,
      rules: t.rules,
      divisions: t.divisions,
    }));
}

export async function getPublicTournamentSnapshot(slug: string) {
  const room = await getTournamentRoom(slug, null);
  if (!room) return null;
  const t = room.tournament;
  if (t.visibility !== "public" || t.status === "draft") return null;

  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    kind: t.kind,
    intent: t.intent,
    where: t.where,
    status: t.status,
    rated: t.rated,
    hostHandle: t.hostHandle,
    startsAt: t.startsAt,
    currentRound: t.currentRound,
    totalRounds: t.totalRounds,
    provisionalUntil: t.provisionalUntil ?? null,
    rules: t.rules,
    divisions: t.divisions,
    standings: room.standings.map((r) => ({
      rank: r.rank,
      tied: r.tied,
      handle: r.entry.handle,
      name: r.entry.name,
      divisionId: r.entry.divisionId,
      wins: r.entry.wins,
      losses: r.entry.losses,
      draws: r.entry.draws,
      points: r.entry.points,
      spread: r.entry.spread,
      firsts: r.entry.firsts,
    })),
    tables: room.tables.map((tbl) => ({
      roundNumber: tbl.roundNumber,
      tableNumber: tbl.tableNumber,
      divisionId: tbl.divisionId,
      status: tbl.status,
      players: tbl.seats.map((s) => ({ handle: s.handle, name: s.name })),
      scoreSlip: tbl.scoreSlip
        ? {
            p1Score: tbl.scoreSlip.p1Score,
            p2Score: tbl.scoreSlip.p2Score,
            endReason: tbl.scoreSlip.endReason,
            recordedAt: tbl.scoreSlip.recordedAt,
          }
        : null,
    })),
  };
}

export async function exportPlayerTournamentData(user: PublicUser) {
  const entries = await convexQuery<TournamentEntry[]>(api.tournaments.listUserEntries, {
    userId: user.id,
  });
  const directorRecord = await getDirectorPublicRecord(user.handle);
  return {
    exportedAt: new Date().toISOString(),
    player: {
      id: user.id,
      handle: user.handle,
      name: user.fullName,
    },
    entries: entries.map((e) => ({
      tournamentId: e.tournamentId,
      status: e.status,
      divisionId: e.divisionId,
      wins: e.wins,
      losses: e.losses,
      draws: e.draws,
      points: e.points,
      spread: e.spread,
      firsts: e.firsts,
      highGame: e.highGame,
      joinedAt: e.joinedAt,
    })),
    directorRecord,
  };
}


export async function listTournamentsByClub(clubId: string, limit = 40): Promise<TournamentRecord[]> {
  return await convexQuery<TournamentRecord[]>((api as any).tournaments.listByClub, { clubId, limit });
}
