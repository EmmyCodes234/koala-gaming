import crypto from "crypto";
import { api } from "../../convex/_generated/api";
import {
  CANOPY_GAME_MINUTES,
  canopyEventWindow,
  getCanopyEvent,
} from "@/lib/canopy";
import { isScoredCanopyGame } from "@/lib/canopyScoring";
import { isChallengeRule, type ChallengeRule } from "@/lib/gameFormat";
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
  NUDGE_COOLDOWN_MS,
  pairRoundEntries,
  pickNextUpItem,
  PRESENCE_ONLINE_MS,
  RATED_CORRECTION_WINDOW_MS,
  recomputeEntriesFromTables,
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
  type TournamentFeedItem,
  type TournamentRecord,
  type TournamentRound,
  type TournamentTable,
  type VisibilityMode,
  type WhereMode,
} from "@/lib/tournaments";
import {
  buildExportPreflight,
  generateStandingsCsv,
  generateTouExport,
  generateTshExport,
  type ExportPreflight,
} from "@/lib/tournamentExport";
import type { DictionaryName } from "./ackeePool";
import { getUserByHandle, type PublicUser } from "./authStore";
import { convexMutation, convexQuery } from "./convex";
import {
  createGameRecord,
  listCanopyGames,
  pickRating,
  type StoredGameRecord,
} from "./gameStore";
import { listActiveSeeks } from "./seekStore";

interface RawRoomBundle {
  tournament: TournamentRecord;
  entries: TournamentEntry[];
  rounds: TournamentRound[];
  tables: TournamentTable[];
  feed: TournamentFeedItem[];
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
  standings: StandingRow[];
  myEntry: TournamentEntry | null;
  myTable: TournamentTable | null;
  isCrew: boolean;
  myRole: CrewRole | null;
  champion: StandingRow | null;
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

/**
 * Ensure the active Canopy Arena window has a TournamentRecord in Convex and
 * return a merged live view over existing Canopy games & queue seeks.
 */
export async function ensureCanopyTournament(now = Date.now()): Promise<TournamentRecord> {
  const canopy = getCanopyEvent(now);
  const existing = await convexQuery<TournamentRecord | null>(api.tournaments.getBySlug, {
    slug: canopy.id,
  });

  const targetStatus: TournamentRecord["status"] = canopy.live ? "live" : "registration";
  if (existing) {
    if (existing.status !== targetStatus && existing.status !== "final" && existing.status !== "archived") {
      const updated = await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
        tournament: { ...existing, status: targetStatus },
      });
      return updated;
    }
    return existing;
  }

  const record: TournamentRecord = {
    id: canopy.id,
    slug: canopy.id,
    name: "The Canopy · Open",
    description: "60-minute, 5-minute rated arena every two hours. Most wins takes first.",
    kind: "arena",
    intent: "arena",
    where: "online",
    visibility: "public",
    status: targetStatus,
    rated: true,
    hostUserId: "system_koala",
    hostHandle: "koala",
    hostName: "Koala Club",
    crew: [],
    startsAt: canopy.startsAt,
    endsAt: canopy.endsAt,
    timezone: "UTC",
    capacity: 128,
    currentRound: 1,
    totalRounds: 1,
    rules: {
      dictionary: "CSW24",
      minutesPerSide: CANOPY_GAME_MINUTES,
      incrementSec: 0,
      overtimeMaxSec: 300,
      challengeRule: "five",
      allowLookers: true,
      allowTableTalk: false,
    },
    divisions: [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }],
    canopyEventId: canopy.id,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };

  return await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
    tournament: record,
  });
}

async function resolveTournamentBySlug(
  slug: string,
  now = Date.now(),
): Promise<TournamentRecord | null> {
  if (slug === "canopy") {
    return await ensureCanopyTournament(now);
  }
  const found = await convexQuery<TournamentRecord | null>(api.tournaments.getBySlug, { slug });
  if (found) return found;
  // Support direct links to past Canopy event IDs even if they predated the tournament table.
  if (slug.startsWith("canopy-")) {
    const win = canopyEventWindow(slug);
    if (!win) return null;
    const isPast = now >= win.end + 15 * 60_000;
    const record: TournamentRecord = {
      id: slug,
      slug,
      name: "The Canopy · Open",
      description: "60-minute, 5-minute rated arena.",
      kind: "arena",
      intent: "arena",
      where: "online",
      visibility: "public",
      status: isPast ? "archived" : now >= win.start ? "live" : "registration",
      rated: true,
      hostUserId: "system_koala",
      hostHandle: "koala",
      hostName: "Koala Club",
      crew: [],
      startsAt: win.start,
      endsAt: win.end,
      timezone: "UTC",
      capacity: 128,
      currentRound: 1,
      totalRounds: 1,
      rules: {
        dictionary: "CSW24",
        minutesPerSide: CANOPY_GAME_MINUTES,
        incrementSec: 0,
        overtimeMaxSec: 300,
        challengeRule: "five",
        allowLookers: true,
        allowTableTalk: false,
      },
      divisions: [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }],
      canopyEventId: slug,
      revision: 1,
      createdAt: win.start,
      updatedAt: now,
    };
    return await convexMutation<TournamentRecord>(api.tournaments.putTournament, {
      tournament: record,
    });
  }
  return null;
}

/** Merge Canopy arena games + queue seeks into the Room snapshot cleanly. */
async function buildCanopyRoomData(
  tournament: TournamentRecord,
  bundle: RawRoomBundle,
  now: number,
): Promise<{
  entries: TournamentEntry[];
  tables: TournamentTable[];
  feed: TournamentFeedItem[];
}> {
  const eventId = tournament.canopyEventId ?? tournament.id;
  const [allCanopyGames, seeks] = await Promise.all([
    listCanopyGames(),
    listActiveSeeks(undefined, { canopyOnly: true }),
  ]);

  const win = canopyEventWindow(eventId);
  const eventGames = allCanopyGames.filter((g) => {
    if (g.canopyEventId !== eventId) return false;
    if (!win) return true;
    return g.createdAt >= win.start - 60_000 && g.createdAt <= win.end + 2 * 60 * 60_000;
  });

  const entriesByUser = new Map<string, TournamentEntry>();
  for (const e of bundle.entries) {
    entriesByUser.set(e.userId, { ...e });
  }

  const ensureEntry = (seat: StoredGameRecord["playerOne"]): TournamentEntry => {
    const uid = seat.userId ?? seat.handle;
    const existing = entriesByUser.get(uid);
    if (existing) return existing;
    const created: TournamentEntry = {
      id: `canopy_entry_${eventId}_${uid}`,
      tournamentId: tournament.id,
      userId: uid,
      handle: seat.handle,
      handleLower: seat.handle.toLowerCase(),
      name: seat.name,
      avatarUrl: seat.avatarUrl,
      countryCode: seat.countryCode,
      rating: seat.rating,
      status: "active",
      divisionId: DIVISION_DEFAULT_ID,
      seed: entriesByUser.size + 1,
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
    entriesByUser.set(uid, created);
    return created;
  };

  for (const seek of seeks) {
    if (seek.canopyEventId !== eventId) continue;
    if (!entriesByUser.has(seek.creatorUserId)) {
      entriesByUser.set(seek.creatorUserId, {
        id: `canopy_q_${eventId}_${seek.creatorUserId}`,
        tournamentId: tournament.id,
        userId: seek.creatorUserId,
        handle: seek.hostHandle,
        handleLower: seek.hostHandle.toLowerCase(),
        name: seek.hostName,
        avatarUrl: seek.avatarUrl,
        countryCode: seek.countryCode,
        rating: seek.rating,
        status: "active",
        divisionId: DIVISION_DEFAULT_ID,
        seed: entriesByUser.size + 1,
        wins: 0,
        losses: 0,
        draws: 0,
        points: 0,
        spread: 0,
        firsts: 0,
        byes: 0,
        gamesPlayed: 0,
        highGame: 0,
        joinedAt: seek.createdAt,
        updatedAt: now,
      });
    }
  }

  const tables: TournamentTable[] = [];
  const feed: TournamentFeedItem[] = [...bundle.feed];

  const sortedGames = [...eventGames].sort((a, b) => a.createdAt - b.createdAt);
  sortedGames.forEach((g, idx) => {
    const p1 = ensureEntry(g.playerOne);
    const p2 = ensureEntry(g.playerTwo);
    const scored = isScoredCanopyGame(g);
    if (scored) {
      p1.gamesPlayed += 1;
      p2.gamesPlayed += 1;
      p1.firsts += 1;
      p1.spread += g.playerOne.score - g.playerTwo.score;
      p2.spread += g.playerTwo.score - g.playerOne.score;
      p1.highGame = Math.max(p1.highGame, g.playerOne.score);
      p2.highGame = Math.max(p2.highGame, g.playerTwo.score);
      if (g.winnerIndex === "draw") {
        p1.draws += 1;
        p2.draws += 1;
        p1.points += 0.5;
        p2.points += 0.5;
      } else if (g.winnerIndex === 0) {
        p1.wins += 1;
        p2.losses += 1;
        p1.points += 1;
      } else if (g.winnerIndex === 1) {
        p2.wins += 1;
        p1.losses += 1;
        p2.points += 1;
      }
    }

    const tableNum = idx + 1;
    const isDone = g.status === "done";
    const slip: ScoreSlip | undefined = isDone
      ? {
          version: 1,
          status: "recorded",
          p1Score: g.playerOne.score,
          p2Score: g.playerTwo.score,
          winnerSeat: g.winnerIndex ?? "draw",
          winnerUserId:
            g.winnerIndex === 0
              ? g.playerOne.userId
              : g.winnerIndex === 1
                ? g.playerTwo.userId
                : undefined,
          spread: Math.abs(g.playerOne.score - g.playerTwo.score),
          firstSeat: 0,
          endReason: g.endReason ?? "Game complete",
          gameId: g.id,
          recordedAt: g.updatedAt,
          recordedBy: "engine",
        }
      : undefined;

    tables.push({
      id: `canopy_tbl_${g.id}`,
      tournamentId: tournament.id,
      roundNumber: 1,
      tableNumber: tableNum,
      divisionId: DIVISION_DEFAULT_ID,
      status: isDone ? "recorded" : "live",
      playerOneUserId: g.playerOne.userId,
      playerTwoUserId: g.playerTwo.userId,
      seats: [
        {
          seatIndex: 0,
          userId: g.playerOne.userId ?? g.playerOne.handle,
          handle: g.playerOne.handle,
          name: g.playerOne.name,
          avatarUrl: g.playerOne.avatarUrl,
          countryCode: g.playerOne.countryCode,
          rating: g.playerOne.rating,
          seatedAt: g.createdAt,
          lastSeenAt: g.updatedAt,
        },
        {
          seatIndex: 1,
          userId: g.playerTwo.userId ?? g.playerTwo.handle,
          handle: g.playerTwo.handle,
          name: g.playerTwo.name,
          avatarUrl: g.playerTwo.avatarUrl,
          countryCode: g.playerTwo.countryCode,
          rating: g.playerTwo.rating,
          seatedAt: g.createdAt,
          lastSeenAt: g.updatedAt,
        },
      ],
      gameId: g.id,
      nudges: [],
      lookers: [],
      scoreSlip: slip,
      updatedAt: g.updatedAt,
    });

    if (scored) {
      feed.push({
        id: `canopy_feed_${g.id}`,
        tournamentId: tournament.id,
        kind: "score_slip",
        text: `Table ${tableNum} · @${g.playerOne.handle} ${g.playerOne.score}–${g.playerTwo.score} @${g.playerTwo.handle}`,
        tableNumber: tableNum,
        roundNumber: 1,
        createdAt: g.updatedAt,
      });
    }
  });

  feed.sort((a, b) => a.createdAt - b.createdAt);
  return {
    entries: [...entriesByUser.values()],
    tables,
    feed: feed.slice(-40),
  };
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
  await ensureCanopyTournament(now);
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

  // Deduplicate past Canopy shells from cluttering noticeboard unless live/upcoming.
  const currentCanopy = getCanopyEvent(now);
  const filtered = visible.filter(
    (t) => !t.canopyEventId || t.canopyEventId === currentCanopy.id,
  );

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
        if (t.canopyEventId) {
          const merged = await buildCanopyRoomData(t, bundle, now);
          entryCounts[t.id] = merged.entries.length;
        } else {
          entryCounts[t.id] = bundle.entries.filter(
            (e) => e.status !== "withdrawn" && e.status !== "removed" && e.status !== "waitlisted",
          ).length;
        }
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
    challengeRule?: ChallengeRule;
    allowLookers?: boolean;
    allowTableTalk?: boolean;
    publishNow?: boolean;
    recurrence?: "none" | "weekly" | "biweekly" | "monthly";
    seriesId?: string;
  },
): Promise<{ ok: true; tournament: TournamentRecord } | { ok: false; error: string }> {
  if (host.isGuest) {
    return { ok: false, error: "Create an account to host a tournament." };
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
      : Math.max(2, Math.min(9, Math.round(Number(input.totalRounds) || 4)));
  const capacity = Math.max(4, Math.min(128, Math.round(Number(input.capacity) || 32)));
  const startsAt =
    typeof input.startsAt === "number" && Number.isFinite(input.startsAt)
      ? input.startsAt
      : now + 15 * 60_000;
  const rated = input.rated ?? true;
  const dictionary: DictionaryName = input.dictionary === "NWL23" ? "NWL23" : "CSW24";
  const minutesPerSide = Math.max(
    3,
    Math.min(45, Math.round(Number(input.minutesPerSide) || 10)),
  );
  const challengeRule: ChallengeRule = isChallengeRule(input.challengeRule)
    ? input.challengeRule
    : "double";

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
      incrementSec: 0,
      overtimeMaxSec: 300,
      challengeRule,
      allowLookers: input.allowLookers ?? true,
      allowTableTalk: input.allowTableTalk ?? false,
    },
    divisions: [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }],
    ...(input.recurrence && input.recurrence !== "none"
      ? {
          recurrence: input.recurrence,
          seriesId: input.seriesId ?? `ser_${now}_${crypto.randomBytes(2).toString("hex")}`,
        }
      : input.seriesId
        ? { seriesId: input.seriesId }
        : {}),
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

  let entries = bundle.entries;
  let tables = bundle.tables;
  let feed = bundle.feed;

  if (tournament.canopyEventId) {
    const merged = await buildCanopyRoomData(tournament, bundle, now);
    entries = merged.entries;
    tables = merged.tables;
    feed = merged.feed;
  }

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
    standings,
    myEntry,
    myTable,
    isCrew: myRole !== null,
    myRole,
    champion,
  };
}

export async function joinTournament(
  slug: string,
  user: PublicUser,
): Promise<
  | { ok: true; entry: TournamentEntry; waitlisted: boolean }
  | { ok: false; error: string; status: number }
> {
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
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
  const waitlisted = activeCount >= tournament.capacity;
  const status = waitlisted
    ? "waitlisted"
    : tournament.status === "live"
      ? "active"
      : "registered";

  const rating = pickRating(user, tournament.rules.dictionary, tournament.rules.minutesPerSide);
  const entry: TournamentEntry = existing
    ? {
        ...existing,
        status,
        rating,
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
  await appendFeedItem(tournament.id, {
    kind: "event_state",
    text: waitlisted
      ? `@${user.handle} joined the waitlist.`
      : `@${user.handle} joined the room.`,
    actorHandle: user.handle,
  });
  return { ok: true, entry: saved, waitlisted };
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

  await convexMutation(api.tournaments.putEntry, {
    entry: { ...entry, status: "withdrawn" },
  });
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
  const now = Date.now();
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return { ok: false, error: "Event not found.", status: 404 };
  const role = getCrewRole(tournament, actor.id);
  if (role !== "host" && role !== "director") {
    return { ok: false, error: "Only the host or a director can pair rounds.", status: 403 };
  }
  if (tournament.kind === "arena") {
    return { ok: false, error: "Arena rounds pair continuously.", status: 400 };
  }
  if (tournament.status === "final" || tournament.status === "archived") {
    return { ok: false, error: "This event has already finished.", status: 400 };
  }

  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return { ok: false, error: "Event not found.", status: 404 };

  const currentRoundObj = bundle.rounds.find((r) => r.roundNumber === tournament.currentRound);
  if (currentRoundObj && currentRoundObj.status !== "complete") {
    return {
      ok: false,
      error: `Round ${tournament.currentRound} still has unfinished tables.`,
      status: 409,
    };
  }

  const nextRoundNumber = tournament.currentRound + 1;
  if (nextRoundNumber > tournament.totalRounds) {
    return { ok: false, error: "All scheduled rounds have been paired.", status: 400 };
  }

  // Promote registered/checked_in entries to active on round 1.
  const activeEntries: TournamentEntry[] = [];
  for (const e of bundle.entries) {
    if (e.status === "registered" || e.status === "checked_in" || e.status === "active") {
      const updated = e.status === "active" ? e : { ...e, status: "active" as const };
      if (updated !== e) {
        await convexMutation(api.tournaments.putEntry, { entry: updated });
      }
      activeEntries.push(updated);
    }
  }

  if (activeEntries.length < 2) {
    return { ok: false, error: "Need at least 2 players to pair a round.", status: 400 };
  }

  const { pairings, byeEntry } = pairRoundEntries({
    entries: activeEntries,
    previousTables: bundle.tables,
    roundNumber: nextRoundNumber,
    intent: tournament.intent,
  });

  const createdTables: TournamentTable[] = [];
  let tableNumber = 1;
  for (const pair of pairings) {
    const tbl: TournamentTable = {
      id: `tbl_${tournament.id}_r${nextRoundNumber}_${tableNumber}`,
      tournamentId: tournament.id,
      roundNumber: nextRoundNumber,
      tableNumber,
      divisionId: DIVISION_DEFAULT_ID,
      status: "waiting",
      playerOneUserId: pair.p1.userId,
      playerTwoUserId: pair.p2.userId,
      seats: [
        {
          seatIndex: 0,
          userId: pair.p1.userId,
          handle: pair.p1.handle,
          name: pair.p1.name,
          avatarUrl: pair.p1.avatarUrl,
          countryCode: pair.p1.countryCode,
          rating: pair.p1.rating,
        },
        {
          seatIndex: 1,
          userId: pair.p2.userId,
          handle: pair.p2.handle,
          name: pair.p2.name,
          avatarUrl: pair.p2.avatarUrl,
          countryCode: pair.p2.countryCode,
          rating: pair.p2.rating,
        },
      ],
      nudges: [],
      lookers: [],
      updatedAt: now,
    };
    const saved = await convexMutation<TournamentTable>(api.tournaments.putTable, { table: tbl });
    createdTables.push(saved);
    tableNumber += 1;
  }

  if (byeEntry) {
    const byeSlip: ScoreSlip = {
      version: 1,
      status: "recorded",
      p1Score: 0,
      p2Score: 0,
      winnerSeat: "bye",
      winnerUserId: byeEntry.userId,
      spread: 0,
      firstSeat: 0,
      endReason: "Bye (sitting out this round)",
      recordedAt: now,
      recordedBy: "engine",
    };
    const byeTable: TournamentTable = {
      id: `tbl_${tournament.id}_r${nextRoundNumber}_${tableNumber}`,
      tournamentId: tournament.id,
      roundNumber: nextRoundNumber,
      tableNumber,
      divisionId: DIVISION_DEFAULT_ID,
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
    const savedBye = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: byeTable,
    });
    createdTables.push(savedBye);

    await convexMutation(api.tournaments.putEntry, {
      entry: {
        ...byeEntry,
        wins: byeEntry.wins + 1,
        points: byeEntry.points + 1,
        byes: byeEntry.byes + 1,
      },
    });
  }

  const allComplete = createdTables.every((t) => t.status === "recorded");
  const round: TournamentRound = {
    id: `rnd_${tournament.id}_${nextRoundNumber}`,
    tournamentId: tournament.id,
    roundNumber: nextRoundNumber,
    status: allComplete ? "complete" : "open",
    intent: tournament.intent,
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
    text: `Round ${nextRoundNumber} paired (${createdTables.length} table${createdTables.length === 1 ? "" : "s"}).`,
    actorHandle: actor.handle,
    roundNumber: nextRoundNumber,
  });

  await appendAuditLog(tournament.id, {
    actorUserId: actor.id,
    actorHandle: actor.handle,
    role,
    action: "round.paired",
    target: savedRound.id,
    after: { roundNumber: nextRoundNumber, tables: createdTables.length },
  });

  return { ok: true, round: savedRound, tables: createdTables };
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
  return { ok: true, tournament: updated };
}

async function resolveTableForSlug(
  slug: string,
  tableNumber: number,
  now = Date.now(),
): Promise<{ tournament: TournamentRecord; table: TournamentTable } | null> {
  const tournament = await resolveTournamentBySlug(slug, now);
  if (!tournament) return null;
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  if (!bundle) return null;

  let tables = bundle.tables;
  if (tournament.canopyEventId) {
    const merged = await buildCanopyRoomData(tournament, bundle, now);
    tables = merged.tables;
  }

  const matching = tables
    .filter((t) => t.tableNumber === tableNumber)
    .sort((a, b) => b.roundNumber - a.roundNumber);
  const table =
    matching.find((t) => t.roundNumber === tournament.currentRound) ?? matching[0] ?? null;
  if (!table) return null;
  return { tournament, table };
}

/**
 * Atomically transition a `set` table into a live game when the 3-tile deal
 * countdown hits zero (Flow D8). Uses OCC on `tournamentTables` so concurrent
 * calls from both seats never create duplicate games.
 */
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

  const creatorUser: PublicUser = {
    id: s1.userId,
    handle: s1.handle,
    fullName: s1.name,
    countryCode: s1.countryCode,
    avatarUrl: s1.avatarUrl,
    bio: "",
    ratings: {
      cswRapid: s1.rating,
      cswRegular: s1.rating,
      cswBlitz: s1.rating,
      nwlRapid: s1.rating,
    },
    online: true,
  };
  const opponentUser: PublicUser = {
    id: s2.userId,
    handle: s2.handle,
    fullName: s2.name,
    countryCode: s2.countryCode,
    avatarUrl: s2.avatarUrl,
    bio: "",
    ratings: {
      cswRapid: s2.rating,
      cswRegular: s2.rating,
      cswBlitz: s2.rating,
      nwlRapid: s2.rating,
    },
    online: true,
  };

  const game = await createGameRecord({
    mode: "tournament",
    creator: creatorUser,
    opponentUser,
    dictionary: tournament.rules.dictionary,
    minutesPerSide: tournament.rules.minutesPerSide,
    overtimeMaxSec: tournament.rules.overtimeMaxSec,
    incrementSec: tournament.rules.incrementSec,
    challengeRule: tournament.rules.challengeRule,
    rated: tournament.rated,
    tournamentMeta: {
      tournamentId: tournament.id,
      slug: tournament.slug,
      name: tournament.name,
      roundNumber: table.roundNumber,
      tableNumber: table.tableNumber,
      tableId: table.id,
    },
  });

  const finalTable = await convexMutation<TournamentTable>(api.tournaments.putTable, {
    table: { ...committed, gameId: game.id },
  });

  // Update `firsts` balance for player 1 (`F7`).
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId: tournament.id,
  });
  const p1Entry = bundle?.entries.find((e) => e.userId === s1.userId);
  if (p1Entry) {
    await convexMutation(api.tournaments.putEntry, {
      entry: { ...p1Entry, firsts: p1Entry.firsts + 1 },
    });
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
  let { tournament, table } = resolved;

  const isPlayer1 = Boolean(viewerUserId && table.playerOneUserId === viewerUserId);
  const isPlayer2 = Boolean(viewerUserId && table.playerTwoUserId === viewerUserId);
  const mySeatIndex: 0 | 1 | null = isPlayer1 ? 0 : isPlayer2 ? 1 : null;
  const isLooker = mySeatIndex === null;

  // Auto-expire finished holds or deal on countdown expiry for non-Canopy persisted tables.
  if (!tournament.canopyEventId) {
    let changed = false;
    let nextTable = { ...table, seats: table.seats.map((s) => ({ ...s })) };

    if (nextTable.hold && now >= nextTable.hold.expiresAt) {
      nextTable.hold = undefined;
      const bothSeated =
        nextTable.seats.length >= 2 &&
        Boolean(nextTable.seats[0]?.seatedAt) &&
        Boolean(nextTable.seats[1]?.seatedAt);
      if (bothSeated) {
        nextTable.status = "set";
        nextTable.dealCountdownEndsAt = now + DEAL_COUNTDOWN_MS;
      } else if (nextTable.seats.some((s) => Boolean(s.seatedAt))) {
        nextTable.status = "half_seated";
      } else {
        nextTable.status = "waiting";
      }
      changed = true;
    }

    if (mySeatIndex !== null && viewerUserId) {
      const seat = nextTable.seats[mySeatIndex];
      if (seat && (!seat.lastSeenAt || now - seat.lastSeenAt > 10_000)) {
        seat.lastSeenAt = now;
        changed = true;
      }
    }

    // Prune stale lookers (> 45s).
    const freshLookers = nextTable.lookers.filter((l) => now - l.lastSeenAt <= PRESENCE_ONLINE_MS);
    if (freshLookers.length !== nextTable.lookers.length) {
      nextTable.lookers = freshLookers;
      changed = true;
    }

    if (changed) {
      table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
        table: nextTable,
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

  return {
    now,
    tournament,
    table,
    mySeatIndex,
    isLooker,
    dealRemainingMs,
    holdRemainingMs,
    nudgeCooldownMs,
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

  if (tournament.canopyEventId) {
    const snap = await getWaitingRoom(input.slug, input.tableNumber, input.user?.id, input.sessionKey, now);
    if (!snap) return { ok: false, error: "Table not found.", status: 404 };
    return { ok: true, snapshot: snap };
  }

  const user = input.user;
  const seatIndex =
    user && table.playerOneUserId === user.id
      ? 0
      : user && table.playerTwoUserId === user.id
        ? 1
        : null;

  if (input.action === "look_on") {
    const lookers = table.lookers.filter(
      (l) => l.sessionKey !== input.sessionKey && now - l.lastSeenAt <= PRESENCE_ONLINE_MS,
    );
    if (seatIndex === null) {
      lookers.push({
        userId: user?.id,
        handle: user?.handle,
        name: user?.fullName,
        sessionKey: input.sessionKey,
        lastSeenAt: now,
      });
    }
    table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: { ...table, lookers },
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

  if (input.action === "seat") {
    mySeat.seatedAt = mySeat.seatedAt ?? now;
    mySeat.lastSeenAt = now;
    const bothSeated = seats.length >= 2 && Boolean(seats[0]?.seatedAt) && Boolean(seats[1]?.seatedAt);
    const nextStatus =
      table.status === "held" && table.hold && now < table.hold.expiresAt
        ? "held"
        : bothSeated
          ? "set"
          : "half_seated";
    const dealCountdownEndsAt =
      nextStatus === "set" ? (table.dealCountdownEndsAt ?? now + DEAL_COUNTDOWN_MS) : undefined;

    table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        seats,
        status: nextStatus,
        dealCountdownEndsAt,
      },
    });
  } else if (input.action === "leave_seat") {
    mySeat.seatedAt = undefined;
    mySeat.lastSeenAt = now;
    const otherSeated = seats.some((s, idx) => idx !== seatIndex && Boolean(s.seatedAt));
    table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        seats,
        status: otherSeated ? "half_seated" : "waiting",
        dealCountdownEndsAt: undefined,
        hold: undefined,
      },
    });
  } else if (input.action === "hold") {
    if (mySeat.holdUsed) {
      return { ok: false, error: "You have already used your hold this round.", status: 400 };
    }
    mySeat.holdUsed = true;
    mySeat.lastSeenAt = now;
    table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        seats,
        status: "held",
        dealCountdownEndsAt: undefined,
        hold: {
          byUserId: user.id,
          byHandle: user.handle,
          byName: user.fullName,
          startedAt: now,
          expiresAt: now + HOLD_MAX_MS,
        },
      },
    });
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
    table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        nudges: [...table.nudges, { fromUserId: user.id, toUserId: opp.userId, sentAt: now }],
      },
    });
    await appendFeedItem(tournament.id, {
      kind: "nudge",
      text: `@${user.handle} nudged @${opp.handle} for Table ${table.tableNumber}.`,
      actorHandle: user.handle,
      tableNumber: table.tableNumber,
      roundNumber: table.roundNumber,
    });
  } else if (input.action === "escalate") {
    if (!table.escalatedAt) {
      table = await convexMutation<TournamentTable>(api.tournaments.putTable, {
        table: {
          ...table,
          escalatedAt: now,
          escalatedReason: `Requested by @${user.handle}`,
        },
      });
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

  const table = bundle.tables.find((t) => t.id === tableId || t.gameId === game.id);
  if (!table) return;
  if (table.status === "recorded" && table.scoreSlip?.gameId === game.id) {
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

  await convexMutation(api.tournaments.putTable, {
    table: {
      ...table,
      status: "recorded",
      gameId: game.id,
      scoreSlip: slip,
      slipsHistory: [...(table.slipsHistory ?? []), slip],
    },
  });

  // Update both players' entries.
  const updates: Array<{ userId?: string; myScore: number; oppScore: number; idx: 0 | 1 }> = [
    { userId: game.playerOne.userId, myScore: p1Score, oppScore: p2Score, idx: 0 },
    { userId: game.playerTwo.userId, myScore: p2Score, oppScore: p1Score, idx: 1 },
  ];

  for (const u of updates) {
    if (!u.userId) continue;
    const entry = bundle.entries.find((e) => e.userId === u.userId);
    if (!entry) continue;
    const won = winnerSeat === u.idx;
    const drew = winnerSeat === "draw";
    const lost = !won && !drew;
    const myBestMove = game.moves
      .filter(
        (m) =>
          m.kind === "play" &&
          m.playerIndex === u.idx &&
          !(m.challenged && m.challengeResult === "upheld"),
      )
      .sort((a, b) => b.points - a.points)[0];

    const nextBestWord =
      myBestMove && (!entry.bestWord || myBestMove.points > entry.bestWord.points)
        ? { word: myBestMove.word, points: myBestMove.points }
        : entry.bestWord;

    await convexMutation(api.tournaments.putEntry, {
      entry: {
        ...entry,
        wins: entry.wins + (won ? 1 : 0),
        losses: entry.losses + (lost ? 1 : 0),
        draws: entry.draws + (drew ? 1 : 0),
        points: entry.points + (won ? 1 : drew ? 0.5 : 0),
        spread: entry.spread + (u.myScore - u.oppScore),
        gamesPlayed: entry.gamesPlayed + 1,
        highGame: Math.max(entry.highGame, u.myScore),
        bestWord: nextBestWord,
      },
    });
  }

  await appendFeedItem(tournamentId, {
    kind: "score_slip",
    text: `Table ${table.tableNumber} · @${game.playerOne.handle} ${p1Score}–${p2Score} @${game.playerTwo.handle}`,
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

  // Check if all tables in this round are recorded.
  const freshBundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId,
  });
  if (!freshBundle) return;

  const roundTables = freshBundle.tables.filter((t) => t.roundNumber === table.roundNumber);
  const completedCount = roundTables.filter((t) => t.status === "recorded").length;
  const round = freshBundle.rounds.find((r) => r.roundNumber === table.roundNumber);
  const allRoundDone = roundTables.length > 0 && completedCount === roundTables.length;

  if (round) {
    await convexMutation(api.tournaments.putRound, {
      round: {
        ...round,
        completedTables: completedCount,
        status: allRoundDone ? "complete" : "open",
        ...(allRoundDone ? { completedAt: now } : {}),
      },
    });
  }

  if (
    allRoundDone &&
    freshBundle.tournament.kind !== "arena" &&
    table.roundNumber >= freshBundle.tournament.totalRounds
  ) {
    const t = freshBundle.tournament;
    const nextStatus = t.rated ? "final" : "archived";
    await convexMutation(api.tournaments.putTournament, {
      tournament: {
        ...t,
        status: nextStatus,
        finalizedAt: now,
        ...(t.rated
          ? { provisionalUntil: now + RATED_CORRECTION_WINDOW_MS }
          : { archivedAt: now }),
      },
    });
    await appendFeedItem(tournamentId, {
      kind: "event_state",
      text: t.rated
        ? "All rounds complete. Results are provisional for 24 hours."
        : "All rounds complete. Final standings are archived.",
    });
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
    challengeRule: source.rules.challengeRule,
    allowLookers: source.rules.allowLookers,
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
      if (promoted !== e) await convexMutation(api.tournaments.putEntry, { entry: promoted });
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
    if (input.byeUserId) {
      if (seen.has(input.byeUserId)) {
        return { ok: false, error: "Bye player is already paired.", status: 400 };
      }
      const b = entryMap.get(input.byeUserId);
      if (b) {
        seen.add(b.userId);
        byeEntries.push(b);
      }
    }
    if (seen.size !== activeEntries.length) {
      return { ok: false, error: "Place every active player at a table or bye.", status: 400 };
    }
  } else {
    const divisions =
      tournament.divisions.length > 0
        ? tournament.divisions
        : [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }];
    for (const div of divisions) {
      const divEntries = activeEntries.filter((e) => e.divisionId === div.id);
      if (divEntries.length === 0) continue;
      if (divEntries.length === 1) {
        byeEntries.push(divEntries[0]);
        continue;
      }
      const auto = pairRoundEntries({
        entries: divEntries,
        previousTables: bundle.tables.filter((t) => t.divisionId === div.id),
        roundNumber: nextRoundNumber,
        intent: input.intent,
        advanced: {
          ...input.advanced,
          totalRounds: tournament.totalRounds,
        },
      });
      for (const pair of auto.pairings) {
        resolvedPairs.push({ ...pair, divisionId: div.id });
      }
      if (auto.byeEntry) byeEntries.push(auto.byeEntry);
    }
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
        },
        {
          seatIndex: 1,
          userId: pair.p2.userId,
          handle: pair.p2.handle,
          name: pair.p2.name,
          avatarUrl: pair.p2.avatarUrl,
          countryCode: pair.p2.countryCode,
          rating: pair.p2.rating,
        },
      ],
      nudges: [],
      lookers: [],
      updatedAt: now,
    };
    createdTables.push(
      await convexMutation<TournamentTable>(api.tournaments.putTable, { table: tbl }),
    );
    tableNumber += 1;
  }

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
    createdTables.push(
      await convexMutation<TournamentTable>(api.tournaments.putTable, { table: byeTable }),
    );
    tableNumber += 1;
  }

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
  if (roundTables.some((t) => t.status === "live" || (t.status === "recorded" && !t.isBye))) {
    return {
      ok: false,
      error: "Cannot re-pair after a game has started or recorded.",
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

async function recomputeAndSaveStandings(tournamentId: string): Promise<void> {
  const bundle = await convexQuery<RawRoomBundle | null>(api.tournaments.getRoomBundle, {
    tournamentId,
  });
  if (!bundle) return;
  const recomputed = recomputeEntriesFromTables(bundle.entries, bundle.tables);
  for (const e of recomputed) {
    await convexMutation(api.tournaments.putEntry, { entry: e });
  }
  for (const round of bundle.rounds) {
    const rTables = bundle.tables.filter((t) => t.roundNumber === round.roundNumber);
    const doneCount = rTables.filter((t) => t.status === "recorded").length;
    const allDone = rTables.length > 0 && doneCount === rTables.length;
    await convexMutation(api.tournaments.putRound, {
      round: {
        ...round,
        totalTables: rTables.length,
        completedTables: doneCount,
        status: allDone ? "complete" : "open",
      },
    });
  }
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

  await convexMutation(api.tournaments.putTable, {
    table: {
      ...table,
      status: "disputed",
      dispute: {
        category: input.category,
        note: input.note?.trim().slice(0, 200) || undefined,
        byUserId: input.user.id,
        byHandle: input.user.handle,
        createdAt: now,
      },
    },
  });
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
    const seats = table.seats.map((s) =>
      !input.targetUserId || s.userId === input.targetUserId
        ? { ...s, seatedAt: s.seatedAt ?? now, lastSeenAt: now }
        : { ...s },
    );
    const bothSeated = seats.length >= 2 && Boolean(seats[0]?.seatedAt) && Boolean(seats[1]?.seatedAt);
    const updated = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        seats,
        status: bothSeated ? "set" : "half_seated",
        ...(bothSeated ? { dealCountdownEndsAt: now + DEAL_COUNTDOWN_MS } : {}),
      },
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

  // Self-table lock for all manual result / forfeit / void / dispute actions!
  if (!canCrewEditTable(tournament, table, input.actor.id)) {
    return {
      ok: false,
      error: "Self-table lock: ask another crew member or an official to adjust your own table.",
      status: 403,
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
    const slip: ScoreSlip = {
      version: (table.scoreSlip?.version ?? 0) + 1,
      status: "voided",
      p1Score: 0,
      p2Score: 0,
      winnerSeat: "void",
      spread: 0,
      firstSeat: table.scoreSlip?.firstSeat ?? 0,
      endReason: `Cancelled game · ${reason}`,
      gameId: table.gameId,
      recordedAt: now,
      recordedBy: "crew",
      actorHandle: input.actor.handle,
      reason,
    };
    const updated = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        status: "recorded",
        scoreSlip: slip,
        slipsHistory: [...(table.slipsHistory ?? []), slip],
        dispute: table.dispute
          ? { ...table.dispute, resolvedAt: now, resolvedByHandle: input.actor.handle, resolutionNote: reason }
          : undefined,
      },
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
      after: slip,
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
    const slip: ScoreSlip = {
      version: (table.scoreSlip?.version ?? 0) + 1,
      status: "recorded",
      p1Score: winnerSeat === 0 ? 50 : 0,
      p2Score: winnerSeat === 1 ? 50 : 0,
      winnerSeat: "forfeit",
      winnerUserId: winner?.userId,
      spread: 50,
      firstSeat: 0,
      endReason: `Forfeit win for @${winner?.handle ?? "player"}`,
      recordedAt: now,
      recordedBy: "crew",
      actorHandle: input.actor.handle,
      reason,
    };
    const updated = await convexMutation<TournamentTable>(api.tournaments.putTable, {
      table: {
        ...table,
        status: "recorded",
        scoreSlip: slip,
        slipsHistory: [...(table.slipsHistory ?? []), slip],
      },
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
      after: slip,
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
  const winnerUserId =
    winnerSeat === 0
      ? table.playerOneUserId
      : winnerSeat === 1
        ? table.playerTwoUserId
        : undefined;

  const slip: ScoreSlip = {
    version: (table.scoreSlip?.version ?? 0) + 1,
    status: isEdit ? "amended" : "recorded",
    p1Score,
    p2Score,
    winnerSeat,
    winnerUserId,
    spread: Math.abs(p1Score - p2Score),
    firstSeat,
    endReason: isEdit ? `Edited · ${reason}` : "Recorded by crew",
    gameId: table.gameId,
    recordedAt: now,
    recordedBy: "crew",
    actorHandle: input.actor.handle,
    reason: reason || undefined,
  };

  const updated = await convexMutation<TournamentTable>(api.tournaments.putTable, {
    table: {
      ...table,
      status: "recorded",
      scoreSlip: slip,
      slipsHistory: [...(table.slipsHistory ?? []), slip],
      dispute: table.dispute
        ? {
            ...table.dispute,
            resolvedAt: now,
            resolvedByHandle: input.actor.handle,
            resolutionNote: reason || "Resolved",
          }
        : undefined,
    },
  });

  await recomputeAndSaveStandings(tournament.id);
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  await appendFeedItem(tournament.id, {
    kind: isEdit ? "amendment" : "score_slip",
    text: isEdit
      ? `Table ${table.tableNumber} edited by @${input.actor.handle} (${p1Score}–${p2Score}) · ${reason}`
      : `Table ${table.tableNumber} · @${s1?.handle ?? "p1"} ${p1Score}–${p2Score} @${s2?.handle ?? "p2"}`,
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
    after: slip,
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
    | "cancel"
    | "return_to_draft"
    | "delete_draft";
  message?: string;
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
    challengeRule: ChallengeRule;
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
    const joinRes = await joinTournament(tournament.slug, foundUser);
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
    await convexMutation(api.tournaments.putEntry, {
      entry: { ...target, status: "removed" },
    });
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
    return { ok: true, tournament };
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
      const minCap = Math.max(4, bundle.entries.length);
      next.capacity = Math.max(minCap, Math.min(128, Math.round(s.capacity)));
    }
    if (!locks.format.locked) {
      if (s.intent) next.intent = s.intent;
      if (s.totalRounds !== undefined) {
        next.totalRounds = Math.max(2, Math.min(9, Math.round(s.totalRounds)));
      }
    }
    if (!locks.rules.locked) {
      if (s.dictionary === "CSW24" || s.dictionary === "NWL23") {
        next.rules.dictionary = s.dictionary;
      }
      if (s.minutesPerSide !== undefined) {
        next.rules.minutesPerSide = Math.max(3, Math.min(45, Math.round(s.minutesPerSide)));
      }
      if (s.challengeRule && isChallengeRule(s.challengeRule)) {
        next.rules.challengeRule = s.challengeRule;
      }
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
        await convexMutation(api.tournaments.putEntry, {
          entry: { ...e, divisionId: nextDiv },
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
    await convexMutation(api.tournaments.putEntry, {
      entry: { ...entry, divisionId: targetDiv.id },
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
  await convexMutation(api.tournaments.putEntry, {
    entry: { ...entry, status: "checked_in" },
  });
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
    const nextStatus = entry.status === "checked_in" ? "registered" : "checked_in";
    await convexMutation(api.tournaments.putEntry, {
      entry: { ...entry, status: nextStatus },
    });
    return { ok: true };
  }

  if (input.action === "no_show") {
    const entry = bundle.entries.find((e) => e.userId === input.targetUserId);
    if (!entry) return { ok: false, error: "Entry not found.", status: 404 };
    await convexMutation(api.tournaments.putEntry, {
      entry: { ...entry, status: "no_show" },
    });
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: `@${entry.handle} marked no-show.`,
      actorHandle: input.actor.handle,
    });
    return { ok: true };
  }

  if (input.action === "close_door") {
    for (const e of bundle.entries) {
      if (e.status === "registered") {
        await convexMutation(api.tournaments.putEntry, {
          entry: { ...e, status: "no_show" },
        });
      }
    }
    await appendFeedItem(tournament.id, {
      kind: "event_state",
      text: "Door closed; checked-in players are ready for Round 1.",
      actorHandle: input.actor.handle,
    });
    return { ok: true };
  }

  if (input.action === "walk_in") {
    const cleanHandle = (input.handle ?? "").trim().replace(/^@/, "");
    if (cleanHandle) {
      const user = await getUserByHandle(cleanHandle);
      if (!user) return { ok: false, error: `Player @${cleanHandle} not found.`, status: 404 };
      const joined = await joinTournament(tournament.slug, user);
      if (!joined.ok) return { ok: false, error: joined.error, status: joined.status };
      await convexMutation(api.tournaments.putEntry, {
        entry: { ...joined.entry, status: tournament.currentRound > 0 ? "active" : "checked_in" },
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
    challengeRule: source.rules.challengeRule,
    allowLookers: source.rules.allowLookers,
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
      tsh: string;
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
  const t = room.tournament;
  const preflight = buildExportPreflight(t, room.entries, room.tables);
  const tsh = generateTshExport(
    t,
    room.entries,
    room.tables,
    t.divisions[0]?.id ?? DIVISION_DEFAULT_ID,
  );
  const tou = generateTouExport(t, room.entries, room.tables);
  const csv = generateStandingsCsv(t, room.entries);
  return { ok: true, preflight, tsh, tou, csv };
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
        await convexMutation(api.tournaments.putEntry, {
          entry: { ...entry, realName: clean },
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

