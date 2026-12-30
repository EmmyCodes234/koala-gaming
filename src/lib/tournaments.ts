import { formatSigned } from "./gameFormat";
import type { ChallengeRule } from "./gameFormat";
import type { DictionaryName } from "@/server/ackeePool";

export type EventStatus =
  | "draft"
  | "scheduled"
  | "registration"
  | "checkin"
  | "live"
  | "paused"
  | "final"
  | "archived"
  | "cancelled"
  | "voided";

export type EntryStatus =
  | "invited"
  | "registered"
  | "checked_in"
  | "active"
  | "waitlisted"
  | "withdrawn"
  | "no_show"
  | "removed"
  | "disqualified"
  | "finished";

export type RoundStatus = "unpaired" | "pairing" | "paired" | "open" | "complete";

export type TableStatus =
  | "waiting"
  | "half_seated"
  | "set"
  | "live"
  | "held"
  | "recorded"
  | "disputed"
  | "abandoned";

export type ResultStatus = "pending" | "recorded" | "confirmed" | "amended" | "disputed" | "voided";

export type CrewRole = "host" | "director" | "steward" | "scorekeeper";

export type PairingIntent =
  | "similar_records"
  | "everyone_plays_everyone"
  | "top_seeds_late"
  | "arena";

export type WhereMode = "online" | "in_person" | "hybrid";
export type VisibilityMode = "public" | "link_only";

export const DIVISION_DEFAULT_ID = "div_1";
export const DIVISION_DEFAULT_NAME = "Division 1 · Open";
export const RATED_CORRECTION_WINDOW_MS = 24 * 60 * 60 * 1000;
export const DEAL_COUNTDOWN_MS = 4_000;
export const HOLD_MAX_MS = 2 * 60 * 1000;
export const NUDGE_COOLDOWN_MS = 60 * 1000;
export const GRACE_ESCALATION_MS = 2 * 60 * 1000;
export const PRESENCE_ONLINE_MS = 45_000;

export interface DivisionConfig {
  id: string;
  name: string;
  minRating?: number;
  maxRating?: number;
  totalRounds?: number;
  /** Per-division game settings; unset fields inherit the event rules. */
  dictionary?: DictionaryName;
  minutesPerSide?: number;
  incrementSec?: number;
  overtimeMaxSec?: number;
  challengeRule?: ChallengeRule;
  rated?: boolean;
  /** Standings: clamp each game's spread contribution to ±this (0/unset = uncapped). */
  spreadCap?: number;
  /** Result auto-assigned to mid-event joiners for rounds already played. */
  suspendedResult?: "void" | "bye" | "forfeit";
}

export interface CrewMember {
  userId: string;
  handle: string;
  name: string;
  avatarUrl: string;
  role: CrewRole;
  addedAt: number;
}

export interface TournamentRulesSnapshot {
  dictionary: DictionaryName;
  minutesPerSide: number;
  incrementSec: number;
  overtimeMaxSec: number;
  challengeRule: ChallengeRule;
  allowLookers: boolean;
  allowTableTalk: boolean;
  vegasScoring?: boolean;
}

export interface TournamentRecord {
  id: string;
  slug: string;
  name: string;
  description?: string;
  kind: "arena" | "swiss" | "round_robin";
  intent: PairingIntent;
  where: WhereMode;
  visibility: VisibilityMode;
  status: EventStatus;
  rated: boolean;
  hostUserId: string;
  hostHandle: string;
  hostName: string;
  crew: CrewMember[];
  startsAt: number;
  endsAt?: number;
  doorsOpenAt?: number;
  timezone: string;
  capacity: number;
  currentRound: number;
  totalRounds: number;
  rules: TournamentRulesSnapshot;
  divisions: DivisionConfig[];
  provisionalUntil?: number;
  archivedAt?: number;
  finalizedAt?: number;
  /** Pre-configured pairing methods per division per round range. */
  roundControls?: DivisionRoundControls[];
  /** Automatically pair the next round when its basis round completes. */
  autoPair?: boolean;
  /** 1 = pair the next round from results through two rounds back (early open). */
  pairingLag?: 0 | 1;
  /**
   * Seconds a seated player may wait alone before an automatic walkover
   * (forfeit win) is awarded. Default 300 (5 min); 0 disables walkovers.
   */
  walkoverAfterSec?: number;
  /**
   * Seconds after `startsAt` before entrants who never checked in are
   * automatically marked no-show (also applied when Round 1 is published).
   * Default 900 (15 min); 0 disables automatic no-shows.
   */
  autoNoShowAfterSec?: number;
  /**
   * Automatic walkover losses after which an absent player is marked
   * no-show and stops being paired. Default 2; 0 disables.
   */
  autoEjectAfterWalkovers?: number;
  /** Room-chat slow mode: minimum seconds between a user's messages. 0/absent = off. */
  slowModeSec?: number;
  /** Optional prize pool configuration (director-editable until final). */
  prizes?: PrizeConfig;
  /** Legacy marker for retired Canopy records; never written again. */
  canopyEventId?: string;
  seriesId?: string;
  recurrence?: "none" | "weekly" | "biweekly" | "monthly";
  /** Start-reminder keys already claimed by the email sweeper ("24h" | "1h"). */
  startRemindersSent?: string[];
  lastExportedRevision?: number;
  /** Optional owning club (club night / club event). */
  clubId?: string;
  clubSlug?: string;
  clubName?: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export interface TournamentEntry {
  id: string;
  tournamentId: string;
  userId: string;
  handle: string;
  handleLower: string;
  name: string;
  /** Optional real name entered by crew solely for official TSH/TOU export. */
  realName?: string;
  avatarUrl: string;
  countryCode: string;
  /** Rating at signup. Used for divisions and seeding, so it stays fixed. */
  rating: number;
  /** Optional team label for team-format events (exactly two teams). */
  team?: string;
  /** Latest rating from the player's profile, refreshed as rated games finish. */
  currentRating?: number;
  /** Badge snapshot at join: shown beside the name in tables/standings. */
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  status: EntryStatus;
  divisionId: string;
  seed: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  spread: number;
  firsts: number;
  byes: number;
  gamesPlayed: number;
  highGame: number;
  bestWord?: { word: string; points: number };
  joinedAt: number;
  updatedAt: number;
}

export interface TournamentRound {
  id: string;
  tournamentId: string;
  roundNumber: number;
  status: RoundStatus;
  intent: PairingIntent;
  totalTables: number;
  completedTables: number;
  pairedAt?: number;
  publishedAt?: number;
  completedAt?: number;
  updatedAt: number;
}

export interface TableSeat {
  seatIndex: 0 | 1;
  userId: string;
  handle: string;
  name: string;
  avatarUrl: string;
  countryCode: string;
  rating: number;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  seatedAt?: number;
  lastSeenAt?: number;
  holdUsed?: boolean;
}

export interface TableLooker {
  userId?: string;
  handle?: string;
  name?: string;
  sessionKey: string;
  lastSeenAt: number;
}

export interface ScoreSlip {
  version: number;
  status: ResultStatus;
  p1Score: number;
  p2Score: number;
  winnerSeat: 0 | 1 | "draw" | "bye" | "forfeit" | "void";
  winnerUserId?: string;
  spread: number;
  firstSeat: 0 | 1;
  endReason: string;
  gameId?: string;
  recordedAt: number;
  recordedBy: "engine" | "crew" | "player-qr";
  actorHandle?: string;
  reason?: string;
}

export interface TableHold {
  byUserId: string;
  byHandle: string;
  byName: string;
  startedAt: number;
  expiresAt: number;
}

export interface TableNudge {
  fromUserId: string;
  toUserId: string;
  sentAt: number;
}

export interface TableDispute {
  category: "score" | "first_player" | "wrong_opponent" | "other";
  note?: string;
  byUserId: string;
  byHandle: string;
  createdAt: number;
  resolvedAt?: number;
  resolvedByHandle?: string;
  resolutionNote?: string;
}

export interface HostHouseRules {
  userId?: string;
  dictionary: DictionaryName;
  minutesPerSide: number;
  incrementSec: number;
  overtimeMaxSec: number;
  challengeRule: ChallengeRule;
  defaultIntent: PairingIntent;
  defaultWhere: WhereMode;
  allowLookers: boolean;
  allowTableTalk: boolean;
  vegasScoring?: boolean;
  isDefault?: boolean;
  updatedAt?: number;
}

export const KOALA_DEFAULT_HOUSE_RULES: HostHouseRules = {
  dictionary: "CSW24",
  minutesPerSide: 10,
  incrementSec: 0,
  overtimeMaxSec: 300,
  challengeRule: "double",
  defaultIntent: "similar_records",
  defaultWhere: "online",
  allowLookers: true,
  allowTableTalk: false,
  isDefault: true,
};

export interface PublishChecklistItem {
  id: string;
  label: string;
  ok: boolean;
  href: string;
}

export interface FieldLockState {
  locked: boolean;
  reason?: string;
}

export interface TournamentFieldLocks {
  name: FieldLockState;
  startsAt: FieldLockState;
  where: FieldLockState;
  format: FieldLockState;
  rules: FieldLockState;
  rated: FieldLockState;
  visibility: FieldLockState;
  capacity: FieldLockState;
}

export interface PairingPreviewTable {
  tableNumber: number;
  divisionId: string;
  p1UserId: string;
  p1Handle: string;
  p1Name: string;
  p1Firsts: number;
  p2UserId: string;
  p2Handle: string;
  p2Name: string;
  p2Firsts: number;
  isRepeat: boolean;
  repeatRound?: number;
}

export interface PairingMatrixCell {
  roundNumber: number;
  opponentHandle: string | null;
  opponentName: string | null;
  opponentSeed: number | null;
  isFirst: boolean;
  isBye: boolean;
  isRepeat: boolean;
}

export interface PairingMatrixRow {
  userId: string;
  handle: string;
  name: string;
  seed: number;
  cells: PairingMatrixCell[];
}

export interface PairingPreviewResult {
  intent: PairingIntent;
  roundNumber: number;
  tables: PairingPreviewTable[];
  /** First bye, kept for older callers. Multi-division draws can have several. */
  byeUser: { userId: string; handle: string; name: string } | null;
  /** Every bye in this draw (one per odd-sized division). */
  byeUsers: Array<{ userId: string; handle: string; name: string; divisionId: string }>;
  repeats: Array<{ p1Handle: string; p2Handle: string; priorRound: number }>;
  nextRoundPreview: string[];
  /** Remaining-rounds schedule matrix (simulated; higher seed wins each game). */
  scheduleRounds: number[];
  scheduleMatrix: PairingMatrixRow[];
  hasBlocker: boolean;
  blockerMessage?: string;
}

export interface RoundChooserOption {
  intent: PairingIntent;
  title: string;
  recommended: boolean;
  tradeoff: string;
  disabled: boolean;
  disabledReason?: string;
  twoRoundLines: string[];
}

export interface TournamentTable {
  id: string;
  tournamentId: string;
  roundNumber: number;
  tableNumber: number;
  divisionId: string;
  status: TableStatus;
  playerOneUserId?: string;
  playerTwoUserId?: string;
  seats: TableSeat[];
  gameId?: string;
  dealCountdownEndsAt?: number;
  hold?: TableHold;
  nudges: TableNudge[];
  escalatedAt?: number;
  escalatedReason?: string;
  dispute?: TableDispute;
  isRepeat?: boolean;
  repeatRound?: number;
  lookers: TableLooker[];
  scoreSlip?: ScoreSlip;
  slipsHistory?: ScoreSlip[];
  isBye?: boolean;
  byeUserId?: string;
  /** Auto-assigned result for a mid-event joiner for an already-played round. */
  isSuspended?: boolean;
  /** Annotator recording a physical (in-person) game move by move. */
  annotatorUserId?: string;
  annotatorHandle?: string;
  annotatorClaimedAt?: number;
  updatedAt: number;
}

export interface TournamentFeedItem {
  id: string;
  tournamentId: string;
  kind:
    | "round_paired"
    | "table_set"
    | "score_slip"
    | "director_note"
    | "nudge"
    | "hold"
    | "amendment"
    | "event_state";
  text: string;
  actorHandle?: string;
  tableNumber?: number;
  roundNumber?: number;
  createdAt: number;
}

export interface TournamentChatPollOption {
  id: string;
  text: string;
}

export interface TournamentChatItem {
  id: string;
  tournamentId: string;
  userId?: string;
  handle: string;
  name?: string;
  avatarUrl?: string;
  countryCode?: string;
  text: string;
  createdAt: number;
  isCrew?: boolean;
  /**
   * Reactions as a list — NOT a map keyed by emoji: Convex rejects emoji
   * (non-identifier) object keys inside stored documents.
   */
  reactions?: Array<{ emoji: string; userIds: string[] }>;
  /** Entrant userIds @-mentioned in the text (server-resolved). */
  mentions?: string[];
  /** Reply threading: parent id + snapshot taken at post time. */
  parentId?: string;
  replyTo?: { handle: string; text: string };
  editedAt?: number;
  reportedBy?: string[];
  kind?: "poll";
  poll?: {
    options: TournamentChatPollOption[];
    votes: Record<string, string>;
    closed?: boolean;
  };
  /**
   * Voice message (WhatsApp-style): audio stored server-side; the chat row
   * only keeps a reference (fileId, duration, createdAt).
   */
  voice?: {
    fileId: string;
    durationSec: number;
    createdAt: number;
  };
}

/** Naija sticker ids shipped from the "Naija reality" pack (public/stickers/naija). */
export const NAIJA_STICKER_IDS: readonly string[] = Array.from(
  { length: 90 },
  (_, i) => `naija-${String(i).padStart(2, "0")}`,
);

/** How long after posting the author may edit a room-chat message. */
export const CHAT_EDIT_WINDOW_MS = 5 * 60_000;

/** Reactions offered in room chat (toggle per user). */
export const CHAT_REACTIONS = ["❤️", "🔥", "👏", "😂", "🎉", "👀"] as const;

/** One-tap quick chats shown above the room-chat composer. */
export const QUICK_CHATS = ["gl hf!", "gg", "Nice play!", "Good luck all", "Well played!"] as const;

/** Resolve @handle mentions in chat text to entrant userIds. */
export function parseChatMentions(
  text: string,
  entries: readonly { userId: string; handle: string }[],
): string[] {
  const byHandle = new Map(entries.map((e) => [e.handle.toLowerCase(), e.userId]));
  const found = new Set<string>();
  for (const m of text.matchAll(/@([A-Za-z0-9_]{2,20})/g)) {
    const userId = byHandle.get(m[1].toLowerCase());
    if (userId) found.add(userId);
  }
  return [...found];
}

export interface TournamentAuditEntry {
  id: string;
  tournamentId: string;
  actorUserId: string;
  actorHandle: string;
  role: CrewRole | "system" | "player";
  action: string;
  target: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  createdAt: number;
}

export interface StandingRow {
  rank: number;
  tied: boolean;
  tiebreakNote: string;
  entry: TournamentEntry;
}

export interface NextUpItem {
  tournamentId: string;
  slug: string;
  tournamentName: string;
  /** Short context label for the strip eyebrow (e.g. "Table set", "Game live"). */
  eyebrow?: string;
  line: string;
  ctaLabel: string;
  href: string;
  urgency: number;
  moreCount: number;
}

export function formatStandingRank(rank: number, tied: boolean): string {
  return tied ? `${rank}=` : String(rank);
}

export function intentLabel(intent: PairingIntent): string {
  switch (intent) {
    case "similar_records":
      return "Similar records meet";
    case "everyone_plays_everyone":
      return "Everyone plays everyone";
    case "top_seeds_late":
      return "Top seeds meet late";
    case "arena":
      return "Open floor (Arena)";
  }
}

export function formatEventStateWord(status: EventStatus): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "scheduled":
      return "Scheduled";
    case "registration":
      return "Open";
    case "checkin":
      return "Check-in";
    case "live":
      return "On now";
    case "paused":
      return "Paused";
    case "final":
      return "Provisional";
    case "archived":
      return "Final";
    case "cancelled":
      return "Cancelled";
    case "voided":
      return "Voided";
  }
}

export function formatTournamentSummaryLine(t: TournamentRecord): string {
  const parts: string[] = [];
  if (t.kind === "arena") {
    const mins = t.endsAt ? Math.max(15, Math.round((t.endsAt - t.startsAt) / 60_000)) : 60;
    parts.push(`${mins} min`);
  } else {
    parts.push(`${t.totalRounds} round${t.totalRounds === 1 ? "" : "s"}`);
  }
  parts.push(intentLabel(t.intent));
  parts.push(`${t.rules.minutesPerSide} min`);
  parts.push(t.rules.dictionary);
  parts.push(t.rated ? "Rated" : "Casual");
  return parts.join(" · ");
}

export function formatSpread(spread: number): string {
  return formatSigned(spread);
}

export function formatRelativeAge(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatCountdownClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${s}s`;
}

export function isSeatOnline(seat: TableSeat | undefined, now = Date.now()): boolean {
  if (!seat) return false;
  if (seat.seatedAt) return true;
  if (!seat.lastSeenAt) return false;
  return now - seat.lastSeenAt <= PRESENCE_ONLINE_MS;
}

/**
 * Standings sorted deterministically:
 * 1. Points (wins + 0.5*draws) desc
 * 2. Spread desc
 * 3. Wins desc
 * 4. Seed asc
 * 5. Handle asc
 *
 * Rows with identical points and spread display as `N=` and include a
 * clear tiebreak explanation line for the tap-to-expand player card.
 */
export function computeStandings(
  entries: readonly TournamentEntry[],
  divisionId?: string,
): StandingRow[] {
  const filtered = entries.filter(
    (e) =>
      (!divisionId || e.divisionId === divisionId) &&
      e.status !== "withdrawn" &&
      e.status !== "removed" &&
      e.status !== "disqualified" &&
      e.status !== "waitlisted" &&
      e.status !== "invited",
  );

  const sorted = [...filtered].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.spread !== a.spread) return b.spread - a.spread;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (a.seed !== b.seed) return a.seed - b.seed;
    return a.handleLower.localeCompare(b.handleLower);
  });

  const rows: StandingRow[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i];
    const prev = sorted[i - 1];
    const next = sorted[i + 1];

    const sameScoreAsPrev =
      prev !== undefined &&
      prev.points === entry.points &&
      prev.spread === entry.spread &&
      prev.wins === entry.wins;
    const sameScoreAsNext =
      next !== undefined &&
      next.points === entry.points &&
      next.spread === entry.spread &&
      next.wins === entry.wins;

    const rank = sameScoreAsPrev ? rows[i - 1].rank : i + 1;
    const tied = sameScoreAsPrev || sameScoreAsNext;

    let tiebreakNote = `${entry.wins}W–${entry.losses}L`;
    if (entry.draws > 0) tiebreakNote += `–${entry.draws}D`;
    tiebreakNote += ` · spread ${formatSpread(entry.spread)} · seed #${entry.seed}`;
    if (tied) {
      tiebreakNote = `Tied on points & spread · ${tiebreakNote}`;
    } else if (
      (prev && prev.points === entry.points) ||
      (next && next.points === entry.points)
    ) {
      tiebreakNote = `Broken on spread (${formatSpread(entry.spread)}) · ${tiebreakNote}`;
    }

    rows.push({ rank, tied, tiebreakNote, entry });
  }

  return rows;
}

export type PlayerScorecardKind =
  | "game"
  | "bye"
  | "forfeit-win"
  | "forfeit-loss"
  | "suspended-bye"
  | "suspended-loss"
  | "void"
  | "unplayed";

export interface PlayerScorecardRound {
  roundNumber: number;
  opponentHandle: string | null;
  kind: PlayerScorecardKind;
  result: "W" | "L" | "D" | null;
  myScore: number | null;
  oppScore: number | null;
  spreadDelta: number;
  pointsDelta: number;
  pointsAfter: number;
  spreadAfter: number;
  label: string;
}

/**
 * Per-round scorecard for one entrant, derived from the canonical tables
 * and slips with the same scoring as recomputeEntriesFromTables (including
 * spread caps and suspended-result forms), so cumulative totals reconcile
 * with the standings row.
 */
export function buildPlayerScorecard(input: {
  entry: TournamentEntry;
  tables: readonly TournamentTable[];
  totalRounds: number;
  divisions?: readonly DivisionConfig[];
}): { rounds: PlayerScorecardRound[]; played: number } {
  const { entry, totalRounds } = input;
  const capFor = (divisionId: string): number | null => {
    const cap = input.divisions?.find((d) => d.id === divisionId)?.spreadCap;
    return cap && cap > 0 ? cap : null;
  };
  const clamp = (divisionId: string, diff: number): number => {
    const cap = capFor(divisionId);
    return cap === null ? diff : Math.max(-cap, Math.min(cap, diff));
  };

  let points = 0;
  let spread = 0;
  let played = 0;
  const rounds: PlayerScorecardRound[] = [];

  for (let r = 1; r <= totalRounds; r += 1) {
    const tbl = input.tables.find(
      (t) =>
        t.roundNumber === r &&
        (t.playerOneUserId === entry.userId || t.playerTwoUserId === entry.userId),
    );
    const base: Omit<PlayerScorecardRound, "pointsAfter" | "spreadAfter"> = {
      roundNumber: r,
      opponentHandle: null,
      kind: "unplayed",
      result: null,
      myScore: null,
      oppScore: null,
      spreadDelta: 0,
      pointsDelta: 0,
      label: "Not yet played",
    };
    if (!tbl) {
      rounds.push({ ...base, pointsAfter: points, spreadAfter: spread });
      continue;
    }
    const mySeatIdx = tbl.playerOneUserId === entry.userId ? 0 : 1;
    const oppSeat = tbl.seats[mySeatIdx === 0 ? 1 : 0];
    base.opponentHandle = oppSeat?.handle ?? null;
    const slip = tbl.scoreSlip;

    if (tbl.isSuspended && tbl.byeUserId === entry.userId) {
      if (slip?.winnerSeat === "forfeit") {
        const delta = clamp(tbl.divisionId, -50);
        spread += delta;
        played += 1;
        rounds.push({
          ...base,
          kind: "suspended-loss",
          result: "L",
          spreadDelta: delta,
          pointsAfter: points,
          spreadAfter: spread,
          label: "Suspended result",
        });
      } else {
        points += 1;
        played += 1;
        rounds.push({
          ...base,
          kind: "suspended-bye",
          result: "W",
          pointsDelta: 1,
          pointsAfter: points,
          spreadAfter: spread,
          label: "Suspended result",
        });
      }
      continue;
    }

    if (tbl.isBye && tbl.byeUserId === entry.userId) {
      if (slip?.status === "voided") {
        rounds.push({ ...base, kind: "void", label: "Voided", pointsAfter: points, spreadAfter: spread });
      } else {
        points += 1;
        played += 1;
        rounds.push({
          ...base,
          kind: "bye",
          result: "W",
          pointsDelta: 1,
          pointsAfter: points,
          spreadAfter: spread,
          label: "Bye",
        });
      }
      continue;
    }

    if (!slip || slip.status === "voided" || slip.winnerSeat === "void") {
      const label =
        slip?.status === "voided"
          ? "Voided"
          : tbl.status === "live"
            ? "In play"
            : tbl.status === "disputed"
              ? "Disputed"
              : "Not yet played";
      rounds.push({
        ...base,
        kind: slip?.status === "voided" ? "void" : "unplayed",
        label,
        pointsAfter: points,
        spreadAfter: spread,
      });
      continue;
    }

    const myScore = mySeatIdx === 0 ? slip.p1Score : slip.p2Score;
    const oppScore = mySeatIdx === 0 ? slip.p2Score : slip.p1Score;
    const delta = clamp(tbl.divisionId, myScore - oppScore);
    spread += delta;
    played += 1;

    if (slip.winnerSeat === "forfeit") {
      const won = slip.winnerUserId === entry.userId;
      const isWalkover = slip.recordedBy === "engine";
      if (won) points += 1;
      rounds.push({
        ...base,
        kind: won ? "forfeit-win" : "forfeit-loss",
        result: won ? "W" : "L",
        myScore,
        oppScore,
        spreadDelta: delta,
        pointsDelta: won ? 1 : 0,
        pointsAfter: points,
        spreadAfter: spread,
        label: isWalkover
          ? won
            ? "Walkover win"
            : "Walkover loss"
          : won
            ? "Forfeit win"
            : "Forfeit loss",
      });
      continue;
    }

    if (slip.winnerSeat === "draw") {
      points += 0.5;
      rounds.push({
        ...base,
        kind: "game",
        result: "D",
        myScore,
        oppScore,
        spreadDelta: delta,
        pointsDelta: 0.5,
        pointsAfter: points,
        spreadAfter: spread,
        label: "Draw",
      });
      continue;
    }

    const won =
      (slip.winnerSeat === 0 && mySeatIdx === 0) ||
      (slip.winnerSeat === 1 && mySeatIdx === 1);
    if (won) points += 1;
    rounds.push({
      ...base,
      kind: "game",
      result: won ? "W" : "L",
      myScore,
      oppScore,
      spreadDelta: delta,
      pointsDelta: won ? 1 : 0,
      pointsAfter: points,
      spreadAfter: spread,
      label: won ? "Win" : "Loss",
    });
  }

  return { rounds, played };
}

export interface PrizePlace {
  place: number;
  percent: number;
}

export interface PrizeConfig {
  baseAmountNgn: number;
  perPlayerAmountNgn: number;
  places: PrizePlace[];
  /** Round each place amount to the nearest multiple; 0 = no rounding. */
  roundToNgn: number;
  currency: "NGN";
}

/** Validate/normalize director-supplied prize config; undefined when unusable. */
export function sanitizePrizeConfig(input: unknown): PrizeConfig | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number): number | undefined => {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : undefined;
  };
  const baseAmountNgn = num(raw.baseAmountNgn, 0, 10_000_000);
  const perPlayerAmountNgn = num(raw.perPlayerAmountNgn, 0, 1_000_000);
  if (baseAmountNgn === undefined || perPlayerAmountNgn === undefined) return undefined;
  if (!Array.isArray(raw.places) || raw.places.length === 0 || raw.places.length > 20) {
    return undefined;
  }
  const places: PrizePlace[] = [];
  for (let i = 0; i < raw.places.length; i += 1) {
    const entry = raw.places[i] as { percent?: unknown } | null;
    const pct = num(entry?.percent, 0, 100);
    if (pct === undefined) return undefined;
    places.push({ place: i + 1, percent: Math.round(pct * 10) / 10 });
  }
  const roundRaw = num(raw.roundToNgn, 0, 1000) ?? 0;
  const roundToNgn = [0, 100, 500, 1000].includes(roundRaw) ? roundRaw : 500;
  return {
    baseAmountNgn: Math.round(baseAmountNgn),
    perPlayerAmountNgn: Math.round(perPlayerAmountNgn),
    places,
    roundToNgn,
    currency: "NGN",
  };
}

export function prizePoolForPlayers(config: PrizeConfig, playerCount: number): number {
  const n = Math.max(0, Math.floor(playerCount));
  return Math.round(config.baseAmountNgn + config.perPlayerAmountNgn * n);
}

export interface PrizePlaceAmount {
  place: number;
  percent: number;
  amountNgn: number;
}

/**
 * Per-place amounts for a given field size. Each amount rounds to the
 * nearest `roundToNgn` and any rounding remainder lands on 1st place, so
 * the table always sums exactly to the pool.
 */
export function prizeTableForFieldSize(
  config: PrizeConfig,
  playerCount: number,
): PrizePlaceAmount[] {
  const pool = prizePoolForPlayers(config, playerCount);
  const unit = config.roundToNgn;
  const rows = config.places.map((p) => {
    const rawAmt = (pool * p.percent) / 100;
    const amountNgn = unit > 0 ? Math.round(rawAmt / unit) * unit : Math.round(rawAmt);
    return { place: p.place, percent: p.percent, amountNgn };
  });
  const summed = rows.reduce((s, r) => s + r.amountNgn, 0);
  const diff = pool - summed;
  if (rows.length > 0 && diff !== 0) {
    rows[0] = { ...rows[0], amountNgn: Math.max(0, rows[0].amountNgn + diff) };
  }
  return rows;
}

export interface PrizeAward {
  userId: string;
  handle: string;
  rank: number;
  tied: boolean;
  placesCovered: number[];
  amountNgn: number;
}

/**
 * Resolve final payouts from standings. Players sharing a rank split the
 * combined money for the places they cover equally (to the naira, dust to
 * the first name in the group).
 */
export function computePrizeAwards(
  config: PrizeConfig,
  standings: readonly StandingRow[],
  playerCount: number,
): PrizeAward[] {
  if (standings.length === 0) return [];
  const table = prizeTableForFieldSize(config, playerCount);
  const amountByPlace = new Map(table.map((r) => [r.place, r.amountNgn]));
  const awards: PrizeAward[] = [];
  let i = 0;
  while (i < standings.length) {
    const row = standings[i];
    let j = i + 1;
    while (j < standings.length && standings[j].rank === row.rank) j += 1;
    const placesCovered: number[] = [];
    let total = 0;
    for (let p = row.rank; p < row.rank + (j - i); p += 1) {
      placesCovered.push(p);
      total += amountByPlace.get(p) ?? 0;
    }
    if (total > 0) {
      const share = Math.floor(total / (j - i));
      let remainder = total - share * (j - i);
      for (let k = i; k < j; k += 1) {
        const extra = remainder > 0 ? 1 : 0;
        if (extra) remainder -= 1;
        awards.push({
          userId: standings[k].entry.userId,
          handle: standings[k].entry.handle,
          rank: row.rank,
          tied: j - i > 1,
          placesCovered,
          amountNgn: share + extra,
        });
      }
    }
    i = j;
  }
  return awards;
}

export type PairingMethod =
  | "auto"
  | "swiss"
  | "round_robin"
  | "king_of_the_hill"
  | "factor"
  | "initial_fontes"
  | "australian"
  | "win_groups"
  | "random"
  | "team_round_robin"
  | "shirts_skins"
  | "snaked"
  | "cop";

export const PAIRING_METHODS: readonly PairingMethod[] = [
  "auto",
  "swiss",
  "round_robin",
  "king_of_the_hill",
  "factor",
  "initial_fontes",
  "australian",
  "win_groups",
  "random",
  "team_round_robin",
  "shirts_skins",
  "snaked",
  "cop",
];

/** Validate/narrow untrusted division configs (creation + settings writes). */
export function sanitizeDivisions(input: unknown): DivisionConfig[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 8) return null;
  const out: DivisionConfig[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const d = raw as Record<string, unknown>;
    const name = typeof d.name === "string" ? d.name.trim().slice(0, 60) : "";
    if (!name) return null;
    let id = typeof d.id === "string" ? d.id.trim().slice(0, 32) : "";
    if (!/^[A-Za-z0-9_-]+$/.test(id)) id = `div_${out.length + 1}`;
    if (seen.has(id)) return null;
    seen.add(id);
    const num = (v: unknown, min: number, max: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : undefined;
    out.push({
      id,
      name,
      minRating: num(d.minRating, 0, 4000),
      maxRating: num(d.maxRating, 0, 4000),
      totalRounds: num(d.totalRounds, 1, 20),
      dictionary: d.dictionary === "NWL23" || d.dictionary === "CSW24" ? d.dictionary : undefined,
      minutesPerSide: num(d.minutesPerSide, 1, 60),
      incrementSec: num(d.incrementSec, 0, 60),
      overtimeMaxSec: num(d.overtimeMaxSec, 0, 1800),
      challengeRule:
        d.challengeRule === "void" || d.challengeRule === "single" || d.challengeRule === "double" ||
        d.challengeRule === "five" || d.challengeRule === "ten" || d.challengeRule === "triple"
          ? d.challengeRule
          : undefined,
      rated: typeof d.rated === "boolean" ? d.rated : undefined,
      spreadCap: num(d.spreadCap, 0, 100000),
      suspendedResult:
        d.suspendedResult === "bye" || d.suspendedResult === "forfeit" || d.suspendedResult === "void"
          ? d.suspendedResult
          : undefined,
    });
  }
  return out;
}

/** Validate/narrow untrusted round-range controls. */
export function sanitizeRoundControls(input: unknown): DivisionRoundControls[] | null {
  if (input === undefined || input === null) return null;
  if (!Array.isArray(input) || input.length > 16) return null;
  const out: DivisionRoundControls[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const c = raw as Record<string, unknown>;
    if (typeof c.divisionId !== "string" || !c.divisionId) return null;
    if (!Array.isArray(c.ranges) || c.ranges.length === 0 || c.ranges.length > 12) return null;
    const ranges: RoundControlRange[] = [];
    for (const r of c.ranges) {
      if (!r || typeof r !== "object") return null;
      const range = r as Record<string, unknown>;
      const fromRound = typeof range.fromRound === "number" ? Math.round(range.fromRound) : NaN;
      const toRound = typeof range.toRound === "number" ? Math.round(range.toRound) : NaN;
      const method = range.method;
      if (
        !Number.isFinite(fromRound) || !Number.isFinite(toRound) ||
        fromRound < 1 || toRound < fromRound || toRound > 30 ||
        typeof method !== "string" || !(PAIRING_METHODS as readonly string[]).includes(method)
      ) {
        return null;
      }
      ranges.push({
        fromRound,
        toRound,
        method: method as PairingMethod,
        ...(typeof range.factor === "number" && Number.isFinite(range.factor)
          ? { factor: Math.max(1, Math.min(8, Math.round(range.factor))) }
          : {}),
        ...(typeof range.fontesSize === "number" && Number.isFinite(range.fontesSize)
          ? { fontesSize: Math.max(3, Math.min(16, Math.round(range.fontesSize))) }
          : {}),
      });
    }
    out.push({ divisionId: c.divisionId, ranges });
  }
  return out;
}

/** One contiguous round range with a pre-configured pairing method. */
export interface RoundControlRange {
  fromRound: number;
  toRound: number;
  method: PairingMethod;
  /** Factor method: size of the top group is 2×factor. */
  factor?: number;
  /** Initial Fontes: group size (default 6). */
  fontesSize?: number;
}

export interface DivisionRoundControls {
  divisionId: string;
  ranges: RoundControlRange[];
}

/** Resolve the pre-configured method for a division+round, if any. */
export function resolveRoundControl(
  controls: readonly DivisionRoundControls[] | undefined,
  divisionId: string,
  roundNumber: number,
): RoundControlRange | undefined {
  const perDivision = controls?.find((c) => c.divisionId === divisionId);
  return perDivision?.ranges.find(
    (r) => roundNumber >= r.fromRound && roundNumber <= r.toRound,
  );
}

/** Event rules with any per-division overrides applied. */
export function effectiveRules(
  t: TournamentRecord,
  divisionId?: string,
): TournamentRulesSnapshot {
  const div = divisionId ? t.divisions.find((d) => d.id === divisionId) : undefined;
  if (!div) return t.rules;
  return {
    dictionary: div.dictionary ?? t.rules.dictionary,
    minutesPerSide: div.minutesPerSide ?? t.rules.minutesPerSide,
    incrementSec: div.incrementSec ?? t.rules.incrementSec,
    overtimeMaxSec: div.overtimeMaxSec ?? t.rules.overtimeMaxSec,
    challengeRule: div.challengeRule ?? t.rules.challengeRule,
    allowLookers: t.rules.allowLookers,
    allowTableTalk: t.rules.allowTableTalk,
  };
}

export function effectiveRated(t: TournamentRecord, divisionId?: string): boolean {
  const div = divisionId ? t.divisions.find((d) => d.id === divisionId) : undefined;
  return div?.rated ?? t.rated;
}

export const WALKOVER_DEFAULT_SEC = 300;

/** Milliseconds a lone seated player waits before a walkover; 0 = disabled. */
export function walkoverAfterMs(t: Pick<TournamentRecord, "walkoverAfterSec">): number {
  const sec = t.walkoverAfterSec ?? WALKOVER_DEFAULT_SEC;
  return sec > 0 ? sec * 1000 : 0;
}

export const AUTO_NO_SHOW_DEFAULT_SEC = 900;
export const AUTO_EJECT_DEFAULT_WALKOVERS = 2;

/** Grace after start before unchecked entrants auto-no-show; 0 = disabled. */
export function autoNoShowAfterMs(t: Pick<TournamentRecord, "autoNoShowAfterSec">): number {
  const sec = t.autoNoShowAfterSec ?? AUTO_NO_SHOW_DEFAULT_SEC;
  return sec > 0 ? sec * 1000 : 0;
}

/** Automatic walkover losses that eject a player to no-show; 0 = disabled. */
export function autoEjectWalkoverLimit(t: Pick<TournamentRecord, "autoEjectAfterWalkovers">): number {
  const n = t.autoEjectAfterWalkovers ?? AUTO_EJECT_DEFAULT_WALKOVERS;
  return n > 0 ? Math.floor(n) : 0;
}

/** Clock trigger for the pre-start auto-no-show sweep. */
export function autoNoShowDue(
  t: Pick<TournamentRecord, "status" | "startsAt" | "autoNoShowAfterSec">,
  now: number,
): boolean {
  const grace = autoNoShowAfterMs(t);
  if (grace <= 0) return false;
  if (t.status !== "registration" && t.status !== "scheduled" && t.status !== "checkin") {
    return false;
  }
  return Number.isFinite(t.startsAt) && now >= t.startsAt + grace;
}

/** Count of engine-filed walkover losses for a player (crew forfeits excluded). */
export function countAutoWalkoverLosses(
  tables: readonly TournamentTable[],
  userId: string,
): number {
  let n = 0;
  for (const tbl of tables) {
    const slip = tbl.scoreSlip;
    if (!slip || slip.winnerSeat !== "forfeit" || slip.recordedBy !== "engine") continue;
    if (slip.winnerUserId === userId) continue;
    if (tbl.playerOneUserId === userId || tbl.playerTwoUserId === userId) n += 1;
  }
  return n;
}

/**
 * Automatic walkover decision: exactly one seat is taken, the other player
 * has not arrived, no hold is running, and the wait (measured from the later
 * of round publication and the waiting player's seating) has run out.
 */
export function walkoverDue(input: {
  tournament: Pick<TournamentRecord, "status" | "walkoverAfterSec">;
  table: TournamentTable;
  roundPublishedAt?: number | null;
  now: number;
}): { due: boolean; winnerSeat: 0 | 1 | null; dueAt: number | null; absenceStart?: number } {
  const noDue = { due: false, winnerSeat: null, dueAt: null } as const;
  const threshold = walkoverAfterMs(input.tournament);
  if (threshold <= 0) return noDue;
  if (input.tournament.status !== "live") return noDue;
  const tbl = input.table;
  if (tbl.status !== "waiting" && tbl.status !== "half_seated") return noDue;
  if (tbl.isBye) return noDue;
  if (tbl.hold && input.now < tbl.hold.expiresAt) return noDue;
  const s0 = tbl.seats[0];
  const s1 = tbl.seats[1];
  if (!s0 || !s1) return noDue;
  const seated0 = Boolean(s0.seatedAt);
  const seated1 = Boolean(s1.seatedAt);
  if (seated0 === seated1) return noDue;
  const winnerSeat: 0 | 1 = seated0 ? 0 : 1;
  const seatedAt = (winnerSeat === 0 ? s0 : s1).seatedAt ?? 0;
  // The clock runs from the later of round publication and the waiting
  // player's seating. Presence evidence (looker sessions, heartbeats) does
  // NOT extend it: peeking at the table is not taking your seat. Seating
  // before the deadline always beats the walkover; directors can void a
  // mistaken walkover from the result sheet.
  const start = Math.max(input.roundPublishedAt ?? 0, seatedAt);
  if (!start) return noDue;
  const dueAt = start + threshold;
  return { due: input.now >= dueAt, winnerSeat, dueAt, absenceStart: start };
}

export interface AdvancedPairingOptions {
  byePlacement?: "lowest_no_bye" | "top_down";
  resetRound?: number;
  /** Pairing-time cap on the spread-difference cost term. */
  spreadCap?: number;
  gibsonize?: boolean;
  totalRounds?: number;
  /** Explicit method for this round; overrides round controls and intent. */
  method?: PairingMethod;
  /** Factor method parameter (default 2). */
  factor?: number;
  /** Initial Fontes group size (default 6). */
  fontesSize?: number;
  /** Byes only go to players ranked at or below this rank (1 = anyone, default). */
  maximumByePlacement?: number;
  /** Swiss/Factor: repeats are priced instead of hard-blocked. */
  allowRepeat?: boolean;
  /** Round Robin seed order (default true: seeds fixed, cycles end 1v2, 3v4…). */
  seedOrder?: boolean;
  /** Random method reseed input. */
  seed?: number;
  /** COP: number of prize places contenders are computed for (default 3). */
  copPlaces?: number;
  /** COP: Monte Carlo simulations (default 800). */
  copSims?: number;
  /** Team methods: schedule inside each team instead of across teams. */
  playWithinTeam?: boolean;
}

/**
 * Pair active entries for a round.
 * Avoids rematches whenever possible (or since `resetRound`), balances
 * first-player starts (F7), optionally supports Gibsonizing leaders on the
 * final round, and assigns a 1-point bye to the lowest-ranked player without a
 * bye (or top-down when configured) if odd.
 */
export function pairRoundEntries(input: {
  entries: readonly TournamentEntry[];
  previousTables: readonly TournamentTable[];
  roundNumber: number;
  intent: PairingIntent;
  advanced?: AdvancedPairingOptions;
}): {
  pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry }>;
  byeEntry: TournamentEntry | null;
  byeEntries: TournamentEntry[];
  error?: string;
} {
  const active = input.entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  );
  if (active.length < 2) {
    const byeEntry = active[0] ?? null;
    return { pairings: [], byeEntry, byeEntries: byeEntry ? [byeEntry] : [] };
  }

  // Method dispatch: an explicit advanced.method always wins. Otherwise the
  // intent maps to a method, except top_seeds_late's early seed-fold, which
  // keeps the legacy greedy path below for rounds 1–2.
  const explicitMethod = input.advanced?.method;
  const legacyFold =
    !explicitMethod && input.intent === "top_seeds_late" && input.roundNumber <= 2;
  if (!legacyFold) {
    const method: PairingMethod =
      explicitMethod ??
      (input.intent === "everyone_plays_everyone" ? "round_robin" : "swiss");
    const resolved =
      method === "auto"
        ? resolveAutoMethod({
            activeCount: active.length,
            roundNumber: input.roundNumber,
            advanced: input.advanced ?? {},
          })
        : method;
    const result = pairByMethod({
      entries: active,
      previousTables: input.previousTables,
      roundNumber: input.roundNumber,
      advanced: input.advanced ?? {},
      method: resolved,
    });
    return {
      pairings: result.pairings,
      byeEntry: result.byeEntries[0] ?? null,
      byeEntries: result.byeEntries,
      ...(result.error ? { error: result.error } : {}),
    };
  }

  const resetAfterRound = input.advanced?.resetRound ?? 0;
  const playedPairs = new Set<string>();
  for (const t of input.previousTables) {
    if (t.roundNumber <= resetAfterRound) continue;
    if (t.playerOneUserId && t.playerTwoUserId) {
      playedPairs.add(pairKey(t.playerOneUserId, t.playerTwoUserId));
    }
  }

  // Order according to pairing intent.
  let pool: TournamentEntry[];
  if (input.roundNumber === 1 && input.intent === "top_seeds_late") {
    // Seed order; folded top-vs-middle or high-vs-low keeps top seeds apart early.
    pool = [...active].sort((a, b) => a.seed - b.seed);
  } else {
    pool = computeStandings(active).map((r) => r.entry);
  }

  let byeEntry: TournamentEntry | null = null;
  if (pool.length % 2 === 1) {
    if (input.advanced?.byePlacement === "top_down") {
      for (let i = 0; i < pool.length; i += 1) {
        if (pool[i].byes === 0) {
          byeEntry = pool[i];
          pool.splice(i, 1);
          break;
        }
      }
    } else {
      // Lowest ranked active player without a bye gets the bye.
      for (let i = pool.length - 1; i >= 0; i -= 1) {
        if (pool[i].byes === 0) {
          byeEntry = pool[i];
          pool.splice(i, 1);
          break;
        }
      }
    }
    if (!byeEntry) {
      byeEntry = pool.pop() ?? null;
    }
  }

  const used = new Set<string>();
  const pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry }> = [];

  // Optional Gibsonize on final round: if #1 leads #2 by > 1 full game point,
  // pair #1 against the highest non-contender (lowest-ranked available) to keep
  // prize race fair.
  const isFinalRound =
    input.advanced?.gibsonize &&
    input.advanced.totalRounds &&
    input.roundNumber >= input.advanced.totalRounds &&
    pool.length >= 4 &&
    pool[0].points - pool[1].points > 1;

  if (isFinalRound) {
    const leader = pool[0];
    let oppIdx = -1;
    for (let j = pool.length - 1; j >= 1; j -= 1) {
      if (!playedPairs.has(pairKey(leader.userId, pool[j].userId))) {
        oppIdx = j;
        break;
      }
    }
    if (oppIdx === -1) oppIdx = pool.length - 1;
    const opp = pool[oppIdx];
    used.add(leader.userId);
    used.add(opp.userId);
    const lFirst = leader.firsts <= opp.firsts;
    pairings.push(lFirst ? { p1: leader, p2: opp } : { p1: opp, p2: leader });
  }

  for (let i = 0; i < pool.length; i += 1) {
    const a = pool[i];
    if (used.has(a.userId)) continue;

    // Pick opponent based on intent, avoiding prior rematches first.
    let opponentIndex = -1;
    if (input.intent === "top_seeds_late" && input.roundNumber <= 2) {
      // Fold half-bracket so top seeds meet bottom half first.
      const remaining = pool.slice(i + 1).filter((c) => !used.has(c.userId));
      const midpoint = Math.floor(remaining.length / 2);
      const preferredOrder = [
        ...remaining.slice(midpoint),
        ...remaining.slice(0, midpoint),
      ];
      const fresh = preferredOrder.find((c) => !playedPairs.has(pairKey(a.userId, c.userId)));
      const pick = fresh ?? preferredOrder[0];
      if (pick) opponentIndex = pool.findIndex((c) => c.userId === pick.userId);
    } else {
      for (let j = i + 1; j < pool.length; j += 1) {
        if (used.has(pool[j].userId)) continue;
        if (!playedPairs.has(pairKey(a.userId, pool[j].userId))) {
          opponentIndex = j;
          break;
        }
      }
      if (opponentIndex === -1) {
        for (let j = i + 1; j < pool.length; j += 1) {
          if (!used.has(pool[j].userId)) {
            opponentIndex = j;
            break;
          }
        }
      }
    }

    if (opponentIndex === -1) continue;
    const b = pool[opponentIndex];
    used.add(a.userId);
    used.add(b.userId);

    // Balance firsts (F7): player with fewer first-player starts goes first.
    const aFirst =
      a.firsts < b.firsts
        ? true
        : b.firsts < a.firsts
          ? false
          : (a.seed + b.seed + input.roundNumber) % 2 === 0;
    pairings.push(aFirst ? { p1: a, p2: b } : { p1: b, p2: a });
  }

  return { pairings, byeEntry, byeEntries: byeEntry ? [byeEntry] : [] };
}

/* ------------------------------------------------------------------ */
/* Pairing methods engine                                              */
/*                                                                     */
/* Pure and deterministic: same snapshot in, same draw out. Methods   */
/* are capability parity with Woogles (Swiss matching, Australian     */
/* Draw, Win Groups, Initial Fontes, Factor, King of the Hill,       */
/* round robin, team formats, COP-style simulation) under Koala's    */
/* preset/intent UX. `pairRoundEntries` above remains the legacy     */
/* greedy path for top_seeds_late's early-round fold.                */
/* ------------------------------------------------------------------ */

interface PairMethodCtx {
  previousTables: readonly TournamentTable[];
  roundNumber: number;
  advanced: AdvancedPairingOptions;
  /** Pair counts since resetRound. */
  counts: Map<string, number>;
}

interface PairMethodResult {
  pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry }>;
  byeEntries: TournamentEntry[];
  error?: string;
}

function activeEntriesOf(entries: readonly TournamentEntry[]): TournamentEntry[] {
  return entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  );
}

function standingsOrder(entries: readonly TournamentEntry[]): TournamentEntry[] {
  return computeStandings(entries).map((r) => r.entry);
}

function seedOrderOf(entries: readonly TournamentEntry[]): TournamentEntry[] {
  return [...entries].sort((a, b) => a.seed - b.seed || a.handleLower.localeCompare(b.handleLower));
}

function playedCountsSince(
  previousTables: readonly TournamentTable[],
  resetRound: number,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of previousTables) {
    if (t.roundNumber <= resetRound) continue;
    if (t.playerOneUserId && t.playerTwoUserId) {
      const k = pairKey(t.playerOneUserId, t.playerTwoUserId);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return counts;
}

function pairCountsAll(previousTables: readonly TournamentTable[]): Map<string, number> {
  return playedCountsSince(previousTables, 0);
}

function decideFirst(a: TournamentEntry, b: TournamentEntry, roundNumber: number): [TournamentEntry, TournamentEntry] {
  const aFirst =
    a.firsts < b.firsts
      ? true
      : b.firsts < a.firsts
        ? false
        : (a.seed + b.seed + roundNumber) % 2 === 0;
  return aFirst ? [a, b] : [b, a];
}

function toPairings(
  raw: Array<[TournamentEntry, TournamentEntry]>,
  roundNumber: number,
  flipFirsts = false,
): Array<{ p1: TournamentEntry; p2: TournamentEntry }> {
  return raw.map(([a, b]) => {
    const [p1, p2] = decideFirst(a, b, roundNumber);
    return flipFirsts ? { p1: p2, p2: p1 } : { p1, p2 };
  });
}

/**
 * Remove the bye player from a standings-ordered pool when the field is odd.
 * `maximumByePlacement` bounds eligibility to ranks at or below the cutoff.
 */
function removeBye(
  pool: TournamentEntry[],
  advanced: AdvancedPairingOptions,
): { byeEntry: TournamentEntry | null; rest: TournamentEntry[] } {
  if (pool.length % 2 === 0) return { byeEntry: null, rest: pool };
  const startIdx = Math.min(
    pool.length - 1,
    Math.max(0, (advanced.maximumByePlacement ?? 1) - 1),
  );
  let idx = -1;
  if (advanced.byePlacement === "top_down") {
    for (let i = startIdx; i < pool.length; i += 1) {
      if (pool[i].byes === 0) { idx = i; break; }
    }
    if (idx < 0) idx = pool.length - 1;
  } else {
    for (let i = pool.length - 1; i >= startIdx; i -= 1) {
      if (pool[i].byes === 0) { idx = i; break; }
    }
    if (idx < 0) idx = pool.length - 1;
  }
  const rest = [...pool];
  const [byeEntry] = rest.splice(idx, 1);
  return { byeEntry: byeEntry ?? null, rest };
}

/**
 * Minimum-cost perfect matching over an even-sized pool.
 * Exact DP over subsets up to 20 players; greedy + 2-opt local search above
 * that (deterministic tie-breaking by pool index everywhere).
 */
function minCostPairs(
  players: TournamentEntry[],
  cost: (a: TournamentEntry, b: TournamentEntry) => number,
): Array<[TournamentEntry, TournamentEntry]> {
  const n = players.length;
  if (n < 2) return [];
  const c: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const v = cost(players[i], players[j]);
      c[i][j] = v;
      c[j][i] = v;
    }
  }

  if (n <= 20) {
    const memo = new Map<number, { cost: number; j: number }>();
    const full = (1 << n) - 1;
    const solve = (mask: number): number => {
      if (mask === full) return 0;
      const hit = memo.get(mask);
      if (hit) return hit.cost;
      let i = 0;
      while (mask & (1 << i)) i += 1;
      let best = Infinity;
      let bestJ = -1;
      for (let j = i + 1; j < n; j += 1) {
        if (mask & (1 << j)) continue;
        const total = c[i][j] + solve(mask | (1 << i) | (1 << j));
        if (total < best) { best = total; bestJ = j; }
      }
      memo.set(mask, { cost: best, j: bestJ });
      return best;
    };
    solve(0);
    const out: Array<[TournamentEntry, TournamentEntry]> = [];
    let mask = 0;
    while (mask !== full) {
      let i = 0;
      while (mask & (1 << i)) i += 1;
      const { j } = memo.get(mask)!;
      out.push([players[i], players[j]]);
      mask |= (1 << i) | (1 << j);
    }
    return out;
  }

  // Greedy cheapest-edge first, then partner-swap improvement passes.
  const used = new Array<boolean>(n).fill(false);
  const pairs: Array<[number, number]> = [];
  for (;;) {
    let best = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < n; i += 1) {
      if (used[i]) continue;
      for (let j = i + 1; j < n; j += 1) {
        if (used[j]) continue;
        if (c[i][j] < best) { best = c[i][j]; bi = i; bj = j; }
      }
    }
    if (bi < 0) break;
    used[bi] = true;
    used[bj] = true;
    pairs.push([bi, bj]);
  }
  const pairCost = ([x, y]: [number, number]) => c[x][y];
  for (let pass = 0; pass < 60; pass += 1) {
    let improved = false;
    for (let a = 0; a < pairs.length; a += 1) {
      for (let b = a + 1; b < pairs.length; b += 1) {
        const [x1, y1] = pairs[a];
        const [x2, y2] = pairs[b];
        const current = pairCost(pairs[a]) + pairCost(pairs[b]);
        const swap1 = c[x1][x2] + c[y1][y2];
        const swap2 = c[x1][y2] + c[y1][x2];
        if (swap1 < current && swap1 <= swap2) {
          pairs[a] = [x1, x2];
          pairs[b] = [y1, y2];
          improved = true;
        } else if (swap2 < current) {
          pairs[a] = [x1, y2];
          pairs[b] = [y1, x2];
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return pairs.map(([i, j]) => [players[i], players[j]]);
}

const REPEAT_PROHIBITIVE = 1e12;

function swissCostFactory(ctx: PairMethodCtx, pool: TournamentEntry[]) {
  const advanced = ctx.advanced;
  const remainingRounds = Math.max(1, (advanced.totalRounds ?? ctx.roundNumber + 2) - ctx.roundNumber + 1);
  // Gibsonize: a leader who cannot be caught plays down (never a contender).
  const locked = new Set<string>();
  const contenders = new Set<string>();
  if (advanced.gibsonize && pool.length >= 2) {
    const leader = pool[0];
    if (leader.points - pool[1].points > remainingRounds) locked.add(leader.userId);
    for (const p of pool) {
      if (p.points + remainingRounds >= leader.points) contenders.add(p.userId);
    }
  }
  const spreadCap = advanced.spreadCap && advanced.spreadCap > 0 ? advanced.spreadCap : 100000;
  return (a: TournamentEntry, b: TournamentEntry): number => {
    const winDiff = Math.abs(2 * (a.points - b.points) + (a.draws - b.draws));
    let cost = winDiff * 1_000_000;
    const repeats = ctx.counts.get(pairKey(a.userId, b.userId)) ?? 0;
    if (repeats > 0) {
      cost += advanced.allowRepeat ? repeats * 500_000 : REPEAT_PROHIBITIVE;
    }
    cost += Math.min(Math.abs(a.spread - b.spread), spreadCap);
    cost += Math.abs(a.firsts - b.firsts) * 100;
    cost += Math.abs(a.seed - b.seed);
    if (locked.size > 0) {
      const aLocked = locked.has(a.userId);
      const bLocked = locked.has(b.userId);
      if (aLocked !== bLocked) {
        // Locked leader plays down: cheapest opponent is the lowest scorer,
        // and a contender (who could still catch the leader) costs extra.
        const other = aLocked ? b : a;
        cost += other.points * 1_000_000;
        if (contenders.has(other.userId)) cost += 5_000_000;
      } else if (aLocked && bLocked) {
        cost += REPEAT_PROHIBITIVE;
      }
    }
    return cost;
  };
}

function pairSwiss(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const { byeEntry, rest } = removeBye(pool, ctx.advanced);
  const raw = minCostPairs(rest, swissCostFactory(ctx, rest));
  return {
    pairings: toPairings(raw, ctx.roundNumber),
    byeEntries: byeEntry ? [byeEntry] : [],
  };
}

type MaybePhantom = TournamentEntry | null;

/** Circle-method round robin over an ordered list (phantom added when odd). */
function circleRound(
  order: TournamentEntry[],
  roundNumber: number,
): { pairs: Array<[TournamentEntry, TournamentEntry]>; byeEntry: TournamentEntry | null } {
  const list: MaybePhantom[] = [...order];
  if (list.length % 2 === 1) list.push(null);
  const m = list.length;
  if (m < 2) return { pairs: [], byeEntry: order[0] ?? null };
  const cycle = m - 1;
  const offset = (roundNumber - 1) % cycle;
  const rotating = list.slice(1);
  const rotated = [...rotating.slice(rotating.length - offset), ...rotating.slice(0, rotating.length - offset)];
  if (offset === 0) rotated.splice(0, rotated.length, ...rotating);
  const arranged: MaybePhantom[] = [list[0], ...rotated];
  const pairs: Array<[TournamentEntry, TournamentEntry]> = [];
  let byeEntry: TournamentEntry | null = null;
  for (let i = 0; i < m / 2; i += 1) {
    const a = arranged[i];
    const b = arranged[m - 1 - i];
    if (a === null || b === null) {
      byeEntry = (a ?? b) as TournamentEntry | null;
      continue;
    }
    pairs.push([a, b]);
  }
  return { pairs, byeEntry };
}

function pairRoundRobin(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const order = ctx.advanced.seedOrder === false ? shuffled(pool, ctx) : seedOrderOf(pool);
  const { pairs, byeEntry } = circleRound(order, ctx.roundNumber);
  const m = order.length % 2 === 1 ? order.length + 1 : order.length;
  const cycleIdx = m >= 2 ? Math.floor((ctx.roundNumber - 1) / (m - 1)) : 0;
  return {
    // Firsts are assigned by fewest-firsts-so-far (entries carry live counts);
    // odd cycles flip them so repeat fixtures swap who starts.
    pairings: toPairings(pairs, ctx.roundNumber, cycleIdx % 2 === 1),
    byeEntries: byeEntry ? [byeEntry] : [],
  };
}

/** Deterministic PRNG (mulberry32) seeded from a string. */
function seededRng(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(arr: readonly T[], ctx: PairMethodCtx): T[] {
  const seedText = `${ctx.advanced.seed ?? 1}|${ctx.roundNumber}|${[...arr]
    .map((e) => (e as TournamentEntry).userId)
    .sort()
    .join(",")}`;
  const rng = seededRng(seedText);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pairKingOfTheHill(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const { byeEntry, rest } = removeBye(pool, ctx.advanced);
  const raw: Array<[TournamentEntry, TournamentEntry]> = [];
  for (let i = 0; i + 1 < rest.length; i += 2) raw.push([rest[i], rest[i + 1]]);
  return { pairings: toPairings(raw, ctx.roundNumber), byeEntries: byeEntry ? [byeEntry] : [] };
}

function pairFactor(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const { byeEntry, rest } = removeBye(pool, ctx.advanced);
  const factor = Math.max(1, Math.min(ctx.advanced.factor ?? 2, Math.floor(rest.length / 2)));
  const topCount = factor * 2;
  if (topCount >= rest.length) {
    // Degenerate: the whole field is the factor group.
    const raw: Array<[TournamentEntry, TournamentEntry]> = [];
    for (let i = 0; i < factor && i + factor < rest.length; i += 1) raw.push([rest[i], rest[i + factor]]);
    return { pairings: toPairings(raw, ctx.roundNumber), byeEntries: byeEntry ? [byeEntry] : [] };
  }
  const raw: Array<[TournamentEntry, TournamentEntry]> = [];
  for (let i = 0; i < factor; i += 1) raw.push([rest[i], rest[i + factor]]);
  const remaining = rest.slice(topCount);
  raw.push(...minCostPairs(remaining, swissCostFactory(ctx, remaining)));
  return { pairings: toPairings(raw, ctx.roundNumber), byeEntries: byeEntry ? [byeEntry] : [] };
}

function pairInitialFontes(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const order = seedOrderOf(pool);
  let groupSize = Math.max(4, Math.min(12, ctx.advanced.fontesSize ?? 6));
  if (groupSize % 2 === 1) groupSize += 1;
  const groupCount = Math.max(1, Math.ceil(order.length / groupSize));
  const groups: TournamentEntry[][] = Array.from({ length: groupCount }, () => []);
  order.forEach((p, i) => groups[i % groupCount].push(p));
  // Snake-deal within each band so group averages stay similar: the modulo
  // deal above already spreads seeds evenly; groups keep seed order inside.
  const raw: Array<[TournamentEntry, TournamentEntry]> = [];
  const byeEntries: TournamentEntry[] = [];
  for (const group of groups) {
    if (group.length < 2) {
      if (group[0]) byeEntries.push(group[0]);
      continue;
    }
    const { pairs, byeEntry } = circleRound(group, ctx.roundNumber);
    raw.push(...pairs);
    if (byeEntry) byeEntries.push(byeEntry);
  }
  return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
}

/** Backtracking pairing: top remaining player vs highest legal opponent. */
function backtrackPair(
  ordered: TournamentEntry[],
  legal: (a: TournamentEntry, b: TournamentEntry) => boolean,
  nodeBudget = 200_000,
): Array<[TournamentEntry, TournamentEntry]> | null {
  const n = ordered.length;
  if (n % 2 === 1) return null;
  if (n > 24) {
    // Oversized field: greedy top-down pass (memoised search needs bitmasks).
    const remaining = [...ordered];
    const out: Array<[TournamentEntry, TournamentEntry]> = [];
    while (remaining.length >= 2) {
      const a = remaining[0];
      const idx = remaining.findIndex((b, i) => i > 0 && legal(a, b));
      if (idx < 0) return null;
      out.push([a, remaining[idx]]);
      remaining.splice(idx, 1);
      remaining.shift();
    }
    return out;
  }
  let nodes = 0;
  const dead = new Set<number>();
  const search = (mask: number): Array<[TournamentEntry, TournamentEntry]> | null => {
    if (mask === 0) return [];
    if (dead.has(mask)) return null;
    nodes += 1;
    if (nodes > nodeBudget) return null;
    let a = 0;
    while (!(mask & (1 << a))) a += 1;
    for (let j = a + 1; j < n; j += 1) {
      if (!(mask & (1 << j))) continue;
      if (!legal(ordered[a], ordered[j])) continue;
      const sub = search(mask & ~(1 << a) & ~(1 << j));
      if (sub) return [[ordered[a], ordered[j]], ...sub];
    }
    dead.add(mask);
    return null;
  };
  return search((1 << n) - 1);
}

function pairAustralian(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const { byeEntry, rest } = removeBye(pool, ctx.advanced);
  const byeEntries = byeEntry ? [byeEntry] : [];
  // Round 1 with no results yet: fold top half vs bottom half by seed.
  if (ctx.roundNumber === 1 && rest.every((p) => p.points === 0 && p.spread === 0)) {
    const raw: Array<[TournamentEntry, TournamentEntry]> = [];
    for (let i = 0; i < rest.length / 2; i += 1) raw.push([rest[i], rest[rest.length - 1 - i]]);
    return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
  }
  let limit = Math.max(0, (ctx.advanced.resetRound ?? 1) - 1);
  for (;;) {
    const played = playedCountsSince(ctx.previousTables, limit);
    const raw = backtrackPair(rest, (a, b) => !played.has(pairKey(a.userId, b.userId)));
    if (raw) return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
    if (limit >= ctx.roundNumber) break;
    limit += 1;
  }
  // Last resort: ignore repeats entirely.
  const raw = backtrackPair(rest, () => true);
  return { pairings: toPairings(raw ?? [], ctx.roundNumber), byeEntries };
}

function pairWinGroups(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const { byeEntry, rest } = removeBye(pool, ctx.advanced);
  const byeEntries = byeEntry ? [byeEntry] : [];

  const attemptAll = (resetLimit: number): Array<[TournamentEntry, TournamentEntry]> | null => {
    const played = playedCountsSince(ctx.previousTables, resetLimit);
    const legal = (a: TournamentEntry, b: TournamentEntry) => !played.has(pairKey(a.userId, b.userId));
    let remaining = [...rest];
    const out: Array<[TournamentEntry, TournamentEntry]> = [];

    while (remaining.length > 0) {
      const topPts = remaining[0].points;
      let group = remaining.filter((p) => p.points === topPts);
      const groupIds = new Set(group.map((p) => p.userId));
      if (group.length % 2 === 1) {
        const nextDown = remaining.find((p) => !groupIds.has(p.userId));
        if (nextDown) {
          group = [...group, nextDown];
          groupIds.add(nextDown.userId);
        }
      }

      let committed: Array<[TournamentEntry, TournamentEntry]> | null = null;
      let carry: TournamentEntry | null = null;

      for (;;) {
        const oddGroup = group.length % 2 === 1;
        const half = Math.floor(group.length / 2);
        const topHalf = group.slice(0, half);
        const bottomHalf = oddGroup ? group.slice(half + 1) : group.slice(half);
        const middleCarry = oddGroup ? group[half] : null;
        const usedBottom = new Set<string>();
        const pairs: Array<[TournamentEntry, TournamentEntry]> = [];
        let ok = true;

        for (const a of topHalf) {
          let picked: TournamentEntry | undefined = bottomHalf.find(
            (b) => !usedBottom.has(b.userId) && legal(a, b),
          );
          if (!picked) {
            // Repair by sliding: steal a partner whose owner can take a free bottom player.
            for (let idx = 0; idx < pairs.length && !picked; idx += 1) {
              const [a2, b2] = pairs[idx];
              if (!legal(a, b2)) continue;
              const free = bottomHalf.find((b) => !usedBottom.has(b.userId) && legal(a2, b));
              if (!free) continue;
              pairs[idx] = [a2, free];
              usedBottom.add(free.userId);
              picked = b2;
            }
          }
          if (!picked) { ok = false; break; }
          usedBottom.add(picked.userId);
          pairs.push([a, picked]);
        }

        if (ok) {
          committed = pairs;
          carry = middleCarry;
          break;
        }
        const nextOutside = remaining.filter((p) => !groupIds.has(p.userId));
        if (nextOutside.length === 0) return null;
        const take = nextOutside.slice(0, 2);
        for (const t of take) groupIds.add(t.userId);
        group = [...group, ...take].sort(
          (x, y) => y.points - x.points || y.spread - x.spread || x.seed - y.seed,
        );
      }

      if (!committed) return null;
      out.push(...committed);
      const consumed = new Set([...groupIds].filter((id) => id !== carry?.userId));
      if (consumed.size === 0) return null;
      remaining = remaining.filter((p) => !consumed.has(p.userId));
    }
    return out;
  };

  let limit = Math.max(0, (ctx.advanced.resetRound ?? 1) - 1);
  for (;;) {
    const raw = attemptAll(limit);
    if (raw) return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
    if (limit >= ctx.roundNumber) break;
    limit += 1;
  }
  const all = attemptAll(Number.MAX_SAFE_INTEGER);
  return { pairings: toPairings(all ?? [], ctx.roundNumber), byeEntries };
}

function pairRandom(ctx: PairMethodCtx, pool: TournamentEntry[]): PairMethodResult {
  const { byeEntry, rest } = removeBye(pool, ctx.advanced);
  const mixed = shuffled(rest, ctx);
  const raw: Array<[TournamentEntry, TournamentEntry]> = [];
  for (let i = 0; i + 1 < mixed.length; i += 2) raw.push([mixed[i], mixed[i + 1]]);
  return { pairings: toPairings(raw, ctx.roundNumber), byeEntries: byeEntry ? [byeEntry] : [] };
}

function rotateList<T>(arr: T[], by: number): T[] {
  if (arr.length === 0) return arr;
  const k = ((by % arr.length) + arr.length) % arr.length;
  return [...arr.slice(arr.length - k), ...arr.slice(0, arr.length - k)];
}

/** Cross-team rotation schedule (A vs B every round, surplus rotates byes). */
function crossTeamRound(
  teamA: TournamentEntry[],
  teamB: TournamentEntry[],
  roundNumber: number,
): { pairs: Array<[TournamentEntry, TournamentEntry]>; byes: TournamentEntry[] } {
  const cycle = Math.max(teamA.length, teamB.length);
  if (cycle === 0) return { pairs: [], byes: [] };
  const offset = (roundNumber - 1) % cycle;
  const cycleIdx = Math.floor((roundNumber - 1) / cycle);
  const aRot = rotateList(teamA, offset);
  const pairs: Array<[TournamentEntry, TournamentEntry]> = [];
  const paired = new Set<string>();
  const count = Math.min(aRot.length, teamB.length);
  for (let i = 0; i < count; i += 1) {
    const a = aRot[i];
    const b = teamB[(i + offset) % teamB.length];
    pairs.push(cycleIdx % 2 === 1 ? [b, a] : [a, b]);
    paired.add(a.userId);
    paired.add(b.userId);
  }
  const byes = [...teamA, ...teamB].filter((p) => !paired.has(p.userId));
  return { pairs, byes };
}

function pairTeamMethod(
  ctx: PairMethodCtx,
  pool: TournamentEntry[],
  method: "team_round_robin" | "shirts_skins" | "snaked",
): PairMethodResult {
  const bySeed = seedOrderOf(pool);
  let teamA: TournamentEntry[];
  let teamB: TournamentEntry[];
  if (method === "shirts_skins") {
    teamA = bySeed.filter((_, i) => i % 2 === 0);
    teamB = bySeed.filter((_, i) => i % 2 === 1);
  } else if (method === "snaked") {
    teamA = [];
    teamB = [];
    bySeed.forEach((p, i) => {
      const slot = i % 4;
      if (slot === 0 || slot === 3) teamA.push(p);
      else teamB.push(p);
    });
  } else {
    const teams = new Map<string, TournamentEntry[]>();
    for (const p of bySeed) {
      const team = (p.team ?? "").trim();
      if (!team) {
        return {
          pairings: [],
          byeEntries: [],
          error: "Team Round Robin needs every active player assigned to one of exactly two teams.",
        };
      }
      const arr = teams.get(team) ?? [];
      arr.push(p);
      teams.set(team, arr);
    }
    if (teams.size !== 2) {
      return {
        pairings: [],
        byeEntries: [],
        error: "Team Round Robin needs exactly two teams with every active player assigned.",
      };
    }
    const [first, second] = [...teams.values()];
    teamA = first;
    teamB = second;
  }

  if (ctx.advanced.playWithinTeam) {
    const raw: Array<[TournamentEntry, TournamentEntry]> = [];
    const byeEntries: TournamentEntry[] = [];
    for (const team of [teamA, teamB]) {
      const { pairs, byeEntry } = circleRound(team, ctx.roundNumber);
      raw.push(...pairs);
      if (byeEntry) byeEntries.push(byeEntry);
    }
    return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
  }

  const { pairs, byes } = crossTeamRound(teamA, teamB, ctx.roundNumber);
  return { pairings: toPairings(pairs.map(([a, b]) => [a, b] as [TournamentEntry, TournamentEntry]), ctx.roundNumber), byeEntries: byes };
}

function resolveAutoMethod(input: {
  activeCount: number;
  roundNumber: number;
  advanced: AdvancedPairingOptions;
}): PairingMethod {
  const totalRounds = input.advanced.totalRounds ?? input.roundNumber + 2;
  const remaining = Math.max(1, totalRounds - input.roundNumber + 1);
  const cycle = input.activeCount % 2 === 1 ? input.activeCount : input.activeCount - 1;
  if (input.activeCount >= 2 && cycle <= remaining) return "round_robin";
  if (input.roundNumber <= 3 && input.activeCount >= 8) return "initial_fontes";
  return "swiss";
}

function pairByMethod(input: {
  entries: readonly TournamentEntry[];
  previousTables: readonly TournamentTable[];
  roundNumber: number;
  advanced: AdvancedPairingOptions;
  method: PairingMethod;
}): PairMethodResult {
  const active = activeEntriesOf(input.entries);
  const ctx: PairMethodCtx = {
    previousTables: input.previousTables,
    roundNumber: input.roundNumber,
    advanced: input.advanced,
    counts: playedCountsSince(input.previousTables, input.advanced.resetRound ?? 0),
  };
  if (active.length < 2) {
    return { pairings: [], byeEntries: active[0] ? [active[0]] : [] };
  }
  const standings = standingsOrder(active);
  switch (input.method) {
    case "round_robin":
      return pairRoundRobin(ctx, active);
    case "initial_fontes":
      return pairInitialFontes(ctx, active);
    case "king_of_the_hill":
      return pairKingOfTheHill(ctx, standings);
    case "factor":
      return pairFactor(ctx, standings);
    case "australian":
      return pairAustralian(ctx, standings);
    case "win_groups":
      return pairWinGroups(ctx, standings);
    case "random":
      return pairRandom(ctx, standings);
    case "team_round_robin":
    case "shirts_skins":
    case "snaked":
      return pairTeamMethod(ctx, active, input.method);
    case "cop":
      return pairCop(ctx, standings);
    case "swiss":
    default:
      return pairSwiss(ctx, standings);
  }
}

/**
 * COP-style simulation pairing: Monte Carlo the remaining rounds to find
 * prize contenders and mathematically locked leaders, then pair with
 * min-cost matching that keeps locked players playing down and contenders
 * meeting contenders. Final round: contenders by King of the Hill.
 */
function pairCop(ctx: PairMethodCtx, standings: TournamentEntry[]): PairMethodResult {
  const advanced = ctx.advanced;
  const totalRounds = advanced.totalRounds ?? ctx.roundNumber + 3;
  const remaining = Math.max(1, totalRounds - ctx.roundNumber + 1);
  const places = Math.max(1, advanced.copPlaces ?? 3);
  const sims = Math.max(100, Math.min(20000, advanced.copSims ?? 800));
  const { byeEntry, rest } = removeBye(standings, advanced);
  const byeEntries = byeEntry ? [byeEntry] : [];
  if (rest.length < 2) return { pairings: [], byeEntries };

  const rng = seededRng(
    `cop|${ctx.roundNumber}|${rest.map((p) => p.userId).sort().join(",")}|${rest.map((p) => p.points).join(",")}`,
  );
  const prizeCount = new Map<string, number>();
  const winCount = new Map<string, number>();
  const simsRun = sims;
  for (let s = 0; s < simsRun; s += 1) {
    const pts = new Map(rest.map((p) => [p.userId, p.points]));
    let order = rest.map((p) => p.userId);
    const played = new Set<string>();
    for (let r = 0; r < remaining; r += 1) {
      const byPts = [...order].sort((x, y) => {
        const d = (pts.get(y) ?? 0) - (pts.get(x) ?? 0);
        if (d !== 0) return d;
        return rest.find((p) => p.userId === x)!.seed - rest.find((p) => p.userId === y)!.seed;
      });
      const nextOrder: string[] = [];
      for (let i = 0; i + 1 < byPts.length; i += 2) {
        const aId = byPts[i];
        const bId = byPts[i + 1];
        const key = pairKey(aId, bId);
        nextOrder.push(aId, bId);
        if (played.has(key)) continue;
        played.add(key);
        const pa = rest.find((p) => p.userId === aId)!;
        const pb = rest.find((p) => p.userId === bId)!;
        const expA = 1 / (1 + Math.pow(10, (pb.rating - pa.rating) / 400));
        const aWins = rng() < expA;
        pts.set(aWins ? aId : bId, (pts.get(aWins ? aId : bId) ?? 0) + 1);
      }
      if (byPts.length % 2 === 1) nextOrder.push(byPts[byPts.length - 1]);
      order = nextOrder;
    }
    const finalOrder = [...rest]
      .map((p) => p.userId)
      .sort((x, y) => {
        const d = (pts.get(y) ?? 0) - (pts.get(x) ?? 0);
        if (d !== 0) return d;
        return rest.find((p) => p.userId === x)!.seed - rest.find((p) => p.userId === y)!.seed;
      });
    finalOrder.slice(0, places).forEach((id) => prizeCount.set(id, (prizeCount.get(id) ?? 0) + 1));
  }
  const contender = new Set<string>();
  const locked = new Set<string>();
  for (const p of rest) {
    const prob = (prizeCount.get(p.userId) ?? 0) / simsRun;
    const wins = (winCount.get(p.userId) ?? 0) / simsRun;
    void wins;
    if (prob >= 0.02) contender.add(p.userId);
    if (prob >= 0.99) locked.add(p.userId);
  }

  const isFinalRound = ctx.roundNumber >= totalRounds;
  if (isFinalRound) {
    const contenders = rest.filter((p) => contender.has(p.userId));
    const others = rest.filter((p) => !contender.has(p.userId));
    const raw: Array<[TournamentEntry, TournamentEntry]> = [];
    const pairAdjacent = (list: TournamentEntry[]) => {
      for (let i = 0; i + 1 < list.length; i += 2) raw.push([list[i], list[i + 1]]);
      return list.length % 2 === 1 ? [list[list.length - 1]] : [];
    };
    let leftover = pairAdjacent(contenders);
    leftover = [...leftover, ...pairAdjacent(others)];
    if (leftover.length === 2) raw.push([leftover[0], leftover[1]]);
    else if (leftover.length === 1) byeEntries.push(leftover[0]);
    return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
  }

  const baseCost = swissCostFactory(ctx, rest);
  const cost = (a: TournamentEntry, b: TournamentEntry): number => {
    let v = baseCost(a, b);
    const aLock = locked.has(a.userId);
    const bLock = locked.has(b.userId);
    if (aLock && bLock) v += REPEAT_PROHIBITIVE;
    else if (aLock !== bLock) {
      const other = aLock ? b : a;
      if (contender.has(other.userId)) v += 5_000_000;
    }
    if (contender.has(a.userId) && contender.has(b.userId)) v = Math.max(0, v - 200_000);
    return v;
  };
  const raw = minCostPairs(rest, cost);
  return { pairings: toPairings(raw, ctx.roundNumber), byeEntries };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Compute the single most urgent Next-up strip item for a player across their
 * active/upcoming tournaments (Flow A5).
 */
export function pickNextUpItem(input: {
  userId: string;
  entries: readonly TournamentEntry[];
  tournamentsById: Map<string, TournamentRecord>;
  tablesByTournamentId: Map<string, TournamentTable[]>;
  now?: number;
}): NextUpItem | null {
  const now = input.now ?? Date.now();
  const candidates: NextUpItem[] = [];

  for (const entry of input.entries) {
    if (
      entry.status === "withdrawn" ||
      entry.status === "removed" ||
      entry.status === "disqualified"
    ) {
      continue;
    }
    const t = input.tournamentsById.get(entry.tournamentId);
    if (!t || t.status === "cancelled" || t.status === "voided" || t.status === "draft") {
      continue;
    }

    const tables = (input.tablesByTournamentId.get(t.id) ?? []).filter(
      (tbl) => tbl.playerOneUserId === input.userId || tbl.playerTwoUserId === input.userId,
    );
    const latestTable = tables.sort((a, b) => b.roundNumber - a.roundNumber)[0];

    if (latestTable && latestTable.roundNumber === t.currentRound && t.status === "live") {
      const oppSeat = latestTable.seats.find((s) => s.userId !== input.userId);
      const oppLabel = oppSeat ? `@${oppSeat.handle}` : "opponent";
      const tableHref = `/tournaments/${t.slug}/table/${latestTable.tableNumber}`;

      if (latestTable.status === "set") {
        candidates.push({
          tournamentId: t.id,
          slug: t.slug,
          tournamentName: t.name,
          line: `${t.name} · Table ${latestTable.tableNumber} set · dealing…`,
          ctaLabel: "Open table",
          href: tableHref,
          urgency: 100, eyebrow: "Table set",
          moreCount: 0,
        });
        continue;
      }
      if (latestTable.status === "live" && latestTable.gameId) {
        candidates.push({
          tournamentId: t.id,
          slug: t.slug,
          tournamentName: t.name,
          line: `${t.name} · Round ${latestTable.roundNumber} · playing ${oppLabel}`,
          ctaLabel: "Return to table",
          href: `/game/${latestTable.gameId}`,
          urgency: 95, eyebrow: "Game live",
          moreCount: 0,
        });
        continue;
      }
      if (
        latestTable.status === "waiting" ||
        latestTable.status === "half_seated" ||
        latestTable.status === "held"
      ) {
        const mySeat = latestTable.seats.find((s) => s.userId === input.userId);
        const nudgedByOpp = latestTable.nudges.some(
          (n) => n.toUserId === input.userId && now - n.sentAt < 5 * 60_000,
        );
        candidates.push({
          tournamentId: t.id,
          slug: t.slug,
          tournamentName: t.name,
          line: nudgedByOpp
            ? `${t.name} · ${oppLabel} nudged you for Table ${latestTable.tableNumber}`
            : mySeat?.seatedAt
              ? `${t.name} · Table ${latestTable.tableNumber} waiting for ${oppLabel}`
              : `${t.name} · Round ${latestTable.roundNumber} · Table ${latestTable.tableNumber} vs ${oppLabel}`,
          ctaLabel: mySeat?.seatedAt ? "Open waiting room" : "Take your seat",
          href: tableHref,
          eyebrow: nudgedByOpp ? "Your opponent is waiting" : "Round paired", urgency: nudgedByOpp ? 92 : 90,
          moreCount: 0,
        });
        continue;
      }
      if (latestTable.status === "recorded" && latestTable.scoreSlip) {
        const s = latestTable.scoreSlip;
        const amP1 = latestTable.playerOneUserId === input.userId;
        const myScore = amP1 ? s.p1Score : s.p2Score;
        const oppScore = amP1 ? s.p2Score : s.p1Score;
        candidates.push({
          tournamentId: t.id,
          slug: t.slug,
          tournamentName: t.name,
          line: `${t.name} · Round ${latestTable.roundNumber} recorded · you ${myScore}–${oppScore} ${oppLabel}`,
          ctaLabel: "See slip",
          href: `/tournaments/${t.slug}`,
          urgency: 70, eyebrow: "Result recorded",
          moreCount: 0,
        });
        continue;
      }
    }

    if (t.status === "live") {
      candidates.push({
        tournamentId: t.id,
        slug: t.slug,
        tournamentName: t.name,
        line:
          t.kind === "arena"
            ? `${t.name} · On now · open floor`
            : `${t.name} · Round ${Math.max(1, t.currentRound)} of ${t.totalRounds}`,
        ctaLabel: "Enter room",
        href: `/tournaments/${t.slug}`,
        urgency: 60, eyebrow: "Round in progress",
        moreCount: 0,
      });
    } else if (t.status === "registration" || t.status === "scheduled" || t.status === "checkin") {
      candidates.push({
        tournamentId: t.id,
        slug: t.slug,
        tournamentName: t.name,
        line: `${t.name} · ${entry.status === "waitlisted" ? "Waitlisted" : "You're in"}`,
        ctaLabel: "View",
        href: `/tournaments/${t.slug}`,
        urgency: 40, eyebrow: entry.status === "waitlisted" ? "On the waitlist" : "You're entered",
        moreCount: 0,
      });
    } else if (
      (t.status === "final" || t.status === "archived") &&
      now - (t.finalizedAt ?? t.updatedAt) < 24 * 60 * 60_000
    ) {
      candidates.push({
        tournamentId: t.id,
        slug: t.slug,
        tournamentName: t.name,
        line: `${t.name} · ${entry.wins}W–${entry.losses}L · ${formatSpread(entry.spread)}`,
        ctaLabel: "See report",
        href: `/tournaments/${t.slug}/report`,
        urgency: 20, eyebrow: "Final standings",
        moreCount: 0,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.urgency - a.urgency);
  const top = candidates[0];
  return { ...top, moreCount: Math.max(0, candidates.length - 1) };
}

export type TournamentStartReminderKey = "24h" | "1h";

/**
 * Scheduled start-reminder due logic for the tournament email sweeper.
 * Returns the single most-urgent unsent reminder whose window contains
 * `now`, or null. Windows: "24h" fires while start is (1h, 24h] away,
 * "1h" while start is (0, 1h] away. If the server was down for a whole
 * window that reminder is skipped rather than sent stale, and the next
 * window's reminder still fires. Only pre-live statuses are eligible.
 */
export function dueStartReminder(
  t: Pick<TournamentRecord, "status" | "startsAt" | "startRemindersSent">,
  now: number,
): TournamentStartReminderKey | null {
  if (t.status !== "registration" && t.status !== "scheduled" && t.status !== "checkin") {
    return null;
  }
  if (!Number.isFinite(t.startsAt)) return null;
  const msUntilStart = t.startsAt - now;
  if (msUntilStart <= 0) return null;
  const sent = new Set(t.startRemindersSent ?? []);
  const HOUR_MS = 60 * 60_000;
  if (msUntilStart <= HOUR_MS) return sent.has("1h") ? null : "1h";
  if (msUntilStart <= 24 * HOUR_MS) return sent.has("24h") ? null : "24h";
  return null;
}

/** Flow B7: auto-checked readiness checklist with direct setting anchors. */
export function computePublishChecklist(t: TournamentRecord): PublishChecklistItem[] {
  const base = `/tournaments/${t.slug}/settings`;
  return [
    {
      id: "name_time",
      label: "Name and start time",
      ok: Boolean(t.name.trim()) && Number.isFinite(t.startsAt),
      href: `${base}#when`,
    },
    {
      id: "where",
      label: "Where (Online / In person / Hybrid)",
      ok: t.where === "online" || t.where === "in_person" || t.where === "hybrid",
      href: `${base}#where`,
    },
    {
      id: "format",
      label: "Format chosen",
      ok: Boolean(t.intent) && (t.kind === "arena" || t.totalRounds >= 2),
      href: `${base}#format`,
    },
    {
      id: "rules",
      label: "Rules summary set",
      ok: Boolean(t.rules.dictionary) && t.rules.minutesPerSide >= 3,
      href: `${base}#rules`,
    },
    {
      id: "divisions",
      label: "At least one division",
      ok: t.divisions.length >= 1,
      href: `${base}#divisions`,
    },
    {
      id: "share",
      label: "Share link ready",
      ok: Boolean(t.slug),
      href: `/tournaments/${t.slug}`,
    },
  ];
}

/** Flow 9.3 / B11: exact edit locks by event lifecycle state. */
export function getFieldLocks(
  t: TournamentRecord,
  hasAnyPairing: boolean,
): TournamentFieldLocks {
  const started =
    t.status === "live" ||
    t.status === "paused" ||
    t.status === "final" ||
    t.status === "archived" ||
    t.status === "cancelled" ||
    t.status === "voided";
  const paired = hasAnyPairing || t.currentRound > 0;

  const lockAtStart: FieldLockState = started
    ? { locked: true, reason: "Locked at start" }
    : { locked: false };
  const lockAtPairing: FieldLockState = paired
    ? { locked: true, reason: "Locked after first pairing" }
    : { locked: false };

  return {
    name: lockAtStart,
    startsAt: lockAtStart,
    where: lockAtPairing,
    format: lockAtPairing,
    rules: lockAtPairing,
    rated: lockAtStart,
    visibility: lockAtStart,
    capacity: lockAtStart,
  };
}

/**
 * Division-aware pairing: the one draw used by both the director preview and
 * the published round. Players are paired only inside their own division,
 * repeat history is scoped to that division, and each odd-sized division
 * produces its own bye. Division order follows `divisions` when supplied,
 * otherwise first appearance by seed; an entry whose division is not listed
 * still gets its own group instead of being silently dropped.
 */
export function pairRoundDivisionAware(input: {
  entries: readonly TournamentEntry[];
  previousTables: readonly TournamentTable[];
  roundNumber: number;
  intent: PairingIntent;
  advanced?: AdvancedPairingOptions;
  divisions?: ReadonlyArray<{ id: string }>;
  /** Pre-configured per-division round-range methods (explicit advanced.method wins). */
  roundControls?: readonly DivisionRoundControls[];
}): {
  pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry; divisionId: string }>;
  byeEntries: TournamentEntry[];
  error?: string;
} {
  const active = input.entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  );
  const divisionOf = (e: TournamentEntry) => e.divisionId || DIVISION_DEFAULT_ID;
  const divisionIds: string[] = [];
  for (const d of input.divisions ?? []) {
    if (d.id && !divisionIds.includes(d.id)) divisionIds.push(d.id);
  }
  for (const e of [...active].sort((a, b) => a.seed - b.seed)) {
    const id = divisionOf(e);
    if (!divisionIds.includes(id)) divisionIds.push(id);
  }

  const pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry; divisionId: string }> = [];
  const byeEntries: TournamentEntry[] = [];
  let firstError: string | undefined;
  const singleDivision = divisionIds.length <= 1;
  for (const divisionId of divisionIds) {
    const divEntries = active.filter((e) => divisionOf(e) === divisionId);
    if (divEntries.length === 0) continue;
    if (divEntries.length === 1) {
      byeEntries.push(divEntries[0]);
      continue;
    }
    const control = resolveRoundControl(input.roundControls, divisionId, input.roundNumber);
    const advanced: AdvancedPairingOptions = {
      ...input.advanced,
      ...(control && !input.advanced?.method
        ? {
            method: control.method,
            ...(control.factor !== undefined ? { factor: control.factor } : {}),
            ...(control.fontesSize !== undefined ? { fontesSize: control.fontesSize } : {}),
          }
        : {}),
    };
    const auto = pairRoundEntries({
      entries: divEntries,
      // Scoping matters only with several flights; a lone flight keeps every
      // historical table even if an old row lacks a divisionId.
      previousTables: singleDivision
        ? input.previousTables
        : input.previousTables.filter((t) => t.divisionId === divisionId),
      roundNumber: input.roundNumber,
      intent: input.intent,
      advanced,
    });
    if (auto.error && !firstError) firstError = auto.error;
    for (const pair of auto.pairings) pairings.push({ ...pair, divisionId });
    for (const bye of auto.byeEntries) byeEntries.push(bye);
  }
  return { pairings, byeEntries, ...(firstError ? { error: firstError } : {}) };
}

/**
 * Flow D2–D4: Build a real preview of the next draw (and a 1-round lookahead)
 * without mutating database state, surfacing any repeats explicitly.
 * Division-aware: the preview is exactly what publishing the same intent
 * would create, per division, byes included.
 */
export function buildPairingPreview(input: {
  entries: readonly TournamentEntry[];
  previousTables: readonly TournamentTable[];
  roundNumber: number;
  intent: PairingIntent;
  allowRepeat?: boolean;
  advanced?: AdvancedPairingOptions;
  divisions?: ReadonlyArray<{ id: string; name?: string }>;
  roundControls?: readonly DivisionRoundControls[];
}): PairingPreviewResult {
  const priorRoundMap = new Map<string, number>();
  for (const tbl of input.previousTables) {
    if (tbl.playerOneUserId && tbl.playerTwoUserId) {
      const key = pairKey(tbl.playerOneUserId, tbl.playerTwoUserId);
      if (!priorRoundMap.has(key)) priorRoundMap.set(key, tbl.roundNumber);
    }
  }

  const { pairings, byeEntries, error: pairingError } = pairRoundDivisionAware({
    entries: input.entries,
    previousTables: input.previousTables,
    roundNumber: input.roundNumber,
    intent: input.intent,
    advanced: input.advanced,
    divisions: input.divisions,
    roundControls: input.roundControls,
  });

  const repeats: PairingPreviewResult["repeats"] = [];
  const tables: PairingPreviewTable[] = pairings.map((pair, idx) => {
    const key = pairKey(pair.p1.userId, pair.p2.userId);
    const priorRound = priorRoundMap.get(key);
    if (priorRound !== undefined) {
      repeats.push({
        p1Handle: pair.p1.handle,
        p2Handle: pair.p2.handle,
        priorRound,
      });
    }
    return {
      tableNumber: idx + 1,
      divisionId: pair.divisionId,
      p1UserId: pair.p1.userId,
      p1Handle: pair.p1.handle,
      p1Name: pair.p1.name,
      p1Firsts: pair.p1.firsts,
      p2UserId: pair.p2.userId,
      p2Handle: pair.p2.handle,
      p2Name: pair.p2.name,
      p2Firsts: pair.p2.firsts,
      isRepeat: priorRound !== undefined,
      ...(priorRound !== undefined ? { repeatRound: priorRound } : {}),
    };
  });

  const hasBlocker = pairingError !== undefined || (repeats.length > 0 && !input.allowRepeat);
  const blockerMessage = pairingError
    ? pairingError
    : hasBlocker
      ? `${repeats.length} repeat pairing (${repeats[0].p1Handle} and ${repeats[0].p2Handle} met in round ${repeats[0].priorRound}).`
      : undefined;

  // Simulate the remaining rounds (higher-rated player wins each game) to
  // build the round-by-round schedule matrix and the round N+1 lookahead.
  const simEntries = input.entries.map((e) => ({ ...e }));
  const simMap = new Map(simEntries.map((e) => [e.userId, e]));
  const simTables: TournamentTable[] = [...input.previousTables];
  const totalRounds = Math.max(
    input.roundNumber,
    Math.min(input.advanced?.totalRounds ?? input.roundNumber, input.roundNumber + 11),
  );
  const roundsSim: Array<{
    roundNumber: number;
    pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry; divisionId: string }>;
    byes: TournamentEntry[];
  }> = [{ roundNumber: input.roundNumber, pairings, byes: byeEntries }];

  const applySimRound = (
    roundPairings: Array<{ p1: TournamentEntry; p2: TournamentEntry; divisionId: string }>,
    roundNumber: number,
    byes: TournamentEntry[],
  ) => {
    for (const pair of roundPairings) {
      const e1 = simMap.get(pair.p1.userId);
      const e2 = simMap.get(pair.p2.userId);
      if (e1 && e2) {
        const p1Wins = e1.rating >= e2.rating;
        e1.points += p1Wins ? 1 : 0;
        e2.points += p1Wins ? 0 : 1;
        if (p1Wins) { e1.wins += 1; e2.losses += 1; } else { e2.wins += 1; e1.losses += 1; }
        e1.firsts += 1;
        simTables.push({
          id: `sim_${roundNumber}_${pair.p1.userId}_${pair.p2.userId}`,
          tournamentId: "sim",
          roundNumber,
          tableNumber: simTables.length + 1,
          divisionId: pair.divisionId,
          status: "recorded",
          playerOneUserId: pair.p1.userId,
          playerTwoUserId: pair.p2.userId,
          seats: [],
          nudges: [],
          lookers: [],
          updatedAt: 0,
        });
      }
    }
    for (const bye of byes) {
      const eb = simMap.get(bye.userId);
      if (eb) { eb.byes += 1; eb.points += 1; }
    }
  };

  applySimRound(pairings, input.roundNumber, byeEntries);
  for (let r = input.roundNumber + 1; r <= totalRounds; r += 1) {
    const simulated = pairRoundDivisionAware({
      entries: simEntries,
      previousTables: simTables,
      roundNumber: r,
      intent: input.intent,
      advanced: input.advanced,
      divisions: input.divisions,
      roundControls: input.roundControls,
    });
    roundsSim.push({ roundNumber: r, pairings: simulated.pairings, byes: simulated.byeEntries });
    applySimRound(simulated.pairings, r, simulated.byeEntries);
  }

  const nextRoundPreview = (roundsSim[1]?.pairings ?? [])
    .slice(0, 3)
    .map((p) => `@${p.p1.handle} vs @${p.p2.handle}`);

  const scheduleRounds = roundsSim.map((r) => r.roundNumber);
  const seenPairs = new Map<string, number>(priorRoundMap);
  const cellsByUser = new Map<string, PairingMatrixCell[]>();
  for (const round of roundsSim) {
    const cellByUser = new Map<string, PairingMatrixCell>();
    for (const pair of round.pairings) {
      const isRepeat = seenPairs.has(pairKey(pair.p1.userId, pair.p2.userId));
      cellByUser.set(pair.p1.userId, {
        roundNumber: round.roundNumber,
        opponentHandle: pair.p2.handle,
        opponentName: pair.p2.name,
        opponentSeed: pair.p2.seed,
        isFirst: true,
        isBye: false,
        isRepeat,
      });
      cellByUser.set(pair.p2.userId, {
        roundNumber: round.roundNumber,
        opponentHandle: pair.p1.handle,
        opponentName: pair.p1.name,
        opponentSeed: pair.p1.seed,
        isFirst: false,
        isBye: false,
        isRepeat,
      });
    }
    for (const bye of round.byes) {
      cellByUser.set(bye.userId, {
        roundNumber: round.roundNumber,
        opponentHandle: null,
        opponentName: null,
        opponentSeed: null,
        isFirst: false,
        isBye: true,
        isRepeat: false,
      });
    }
    for (const pair of round.pairings) {
      seenPairs.set(pairKey(pair.p1.userId, pair.p2.userId), round.roundNumber);
    }
    for (const [userId, cell] of cellByUser) {
      const arr = cellsByUser.get(userId) ?? [];
      arr.push(cell);
      cellsByUser.set(userId, arr);
    }
  }
  const activeForMatrix = input.entries
    .filter((e) => e.status === "registered" || e.status === "checked_in" || e.status === "active")
    .slice()
    .sort((a, b) => a.seed - b.seed);
  const scheduleMatrix: PairingMatrixRow[] = activeForMatrix.map((e) => ({
    userId: e.userId,
    handle: e.handle,
    name: e.name,
    seed: e.seed,
    cells: scheduleRounds.map(
      (rn) =>
        (cellsByUser.get(e.userId) ?? []).find((c) => c.roundNumber === rn) ?? {
          roundNumber: rn,
          opponentHandle: null,
          opponentName: null,
          opponentSeed: null,
          isFirst: false,
          isBye: false,
          isRepeat: false,
        },
    ),
  }));

  return {
    intent: input.intent,
    roundNumber: input.roundNumber,
    tables,
    byeUser: byeEntries[0]
      ? { userId: byeEntries[0].userId, handle: byeEntries[0].handle, name: byeEntries[0].name }
      : null,
    byeUsers: byeEntries.map((e) => ({
      userId: e.userId,
      handle: e.handle,
      name: e.name,
      divisionId: e.divisionId || DIVISION_DEFAULT_ID,
    })),
    repeats,
    nextRoundPreview,
    scheduleRounds,
    scheduleMatrix,
    hasBlocker,
    blockerMessage,
  };
}

/** Flow D2: Four pairing intent cards with real field preview lines. */
export function buildChooserOptions(input: {
  entries: readonly TournamentEntry[];
  previousTables: readonly TournamentTable[];
  roundNumber: number;
  currentIntent: PairingIntent;
  divisions?: ReadonlyArray<{ id: string; name?: string }>;
  roundControls?: readonly DivisionRoundControls[];
}): RoundChooserOption[] {
  const active = input.entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  );
  const count = active.length;
  const recommendedId: PairingIntent =
    count <= 8 ? "everyone_plays_everyone" : "similar_records";

  const makeLines = (intent: PairingIntent): string[] => {
    if (count < 2) return ["Add at least 2 players to preview pairings."];
    const p = buildPairingPreview({
      entries: active,
      previousTables: input.previousTables,
      roundNumber: input.roundNumber,
      intent,
      allowRepeat: true,
      divisions: input.divisions,
      roundControls: input.roundControls,
    });
    const r1 = p.tables
      .slice(0, 2)
      .map((t) => `@${t.p1Handle} vs @${t.p2Handle}`)
      .join(" · ");
    const r2 = p.nextRoundPreview.slice(0, 2).join(" · ");
    return [
      `Round ${input.roundNumber}: ${r1}${p.tables.length > 2 ? ` (+${p.tables.length - 2})` : ""}`,
      r2 ? `Round ${input.roundNumber + 1} likely: ${r2}` : "",
    ].filter(Boolean);
  };

  return [
    {
      intent: "similar_records",
      title: "Similar records meet",
      recommended: recommendedId === "similar_records",
      tradeoff: "Leaders face each other immediately as scores separate.",
      disabled: count < 2,
      disabledReason: count < 2 ? "Needs at least 2 players." : undefined,
      twoRoundLines: makeLines("similar_records"),
    },
    {
      intent: "everyone_plays_everyone",
      title: "Everyone plays everyone",
      recommended: recommendedId === "everyone_plays_everyone",
      tradeoff: "Works best for up to 8 players; pairs closest unplayed opponents.",
      disabled: count < 2,
      disabledReason: count < 2 ? "Needs at least 2 players." : undefined,
      twoRoundLines: makeLines("everyone_plays_everyone"),
    },
    {
      intent: "top_seeds_late",
      title: "Top seeds meet late",
      recommended: false,
      tradeoff: "Top seeds stay apart in early rounds and collide late.",
      disabled: count < 4,
      disabledReason:
        count < 4 ? `Needs 4 players. You have ${count}.` : undefined,
      twoRoundLines: count >= 4 ? makeLines("top_seeds_late") : [],
    },
  ];
}

/**
 * The most recent director announcement in a room feed, for pinning where
 * players will actually see it. Escalation notes ("asked for a director")
 * share the director_note kind but are table-specific, not announcements.
 */
export function latestDirectorAnnouncement(
  feed: readonly TournamentFeedItem[],
): TournamentFeedItem | null {
  for (let i = feed.length - 1; i >= 0; i -= 1) {
    const item = feed[i];
    if (item.kind !== "director_note") continue;
    if (/asked for a director/.test(item.text)) continue;
    return item;
  }
  return null;
}

/**
 * Flow F1: Recompute all entry standings stats from canonical recorded score
 * slips + byes + dealt games, never trusting cached increments after edits/voids.
 */
export function recomputeEntriesFromTables(
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
  divisions?: readonly DivisionConfig[],
): TournamentEntry[] {
  const spreadCapFor = (divisionId: string): number | null => {
    const cap = divisions?.find((d) => d.id === divisionId)?.spreadCap;
    return cap && cap > 0 ? cap : null;
  };
  const clampSpread = (divisionId: string, diff: number): number => {
    const cap = spreadCapFor(divisionId);
    return cap === null ? diff : Math.max(-cap, Math.min(cap, diff));
  };
  const byUser = new Map<string, TournamentEntry>();
  for (const e of entries) {
    byUser.set(e.userId, {
      ...e,
      wins: 0,
      losses: 0,
      draws: 0,
      points: 0,
      spread: 0,
      firsts: 0,
      byes: 0,
      gamesPlayed: 0,
      highGame: 0,
    });
  }

  for (const tbl of tables) {
    if (tbl.isBye && tbl.byeUserId) {
      const slip = tbl.scoreSlip;
      if (slip && slip.status === "voided") continue;
      const e = byUser.get(tbl.byeUserId);
      if (e) {
        e.wins += 1;
        e.points += 1;
        e.byes += 1;
      }
      continue;
    }

    const p1 = tbl.playerOneUserId ? byUser.get(tbl.playerOneUserId) : undefined;
    const p2 = tbl.playerTwoUserId ? byUser.get(tbl.playerTwoUserId) : undefined;

    // Suspended result for a mid-event joiner (forfeit-loss form; the bye
    // form rides the isBye branch above).
    if (tbl.isSuspended && tbl.byeUserId) {
      const slip = tbl.scoreSlip;
      if (!slip || slip.status === "voided" || slip.winnerSeat === "void") continue;
      const e = byUser.get(tbl.byeUserId);
      if (!e) continue;
      if (slip.winnerSeat === "forfeit") {
        e.gamesPlayed += 1;
        e.losses += 1;
        e.spread += clampSpread(tbl.divisionId, -50);
      }
      continue;
    }

    if (tbl.status === "live" && p1 && p2) {
      // Track first-player assignment while game is live.
      p1.firsts += 1;
      continue;
    }

    const slip = tbl.scoreSlip;
    if (!slip || slip.status === "voided" || slip.winnerSeat === "void") {
      continue;
    }

    const firstIdx = slip.firstSeat ?? 0;
    if (firstIdx === 0 && p1) p1.firsts += 1;
    else if (firstIdx === 1 && p2) p2.firsts += 1;

    if (p1 && p2) {
      p1.gamesPlayed += 1;
      p2.gamesPlayed += 1;
      const cappedDiff = clampSpread(tbl.divisionId, slip.p1Score - slip.p2Score);
      p1.spread += cappedDiff;
      p2.spread -= cappedDiff;
      p1.highGame = Math.max(p1.highGame, slip.p1Score);
      p2.highGame = Math.max(p2.highGame, slip.p2Score);

      if (slip.winnerSeat === "draw") {
        p1.draws += 1;
        p2.draws += 1;
        p1.points += 0.5;
        p2.points += 0.5;
      } else if (
        slip.winnerSeat === 0 ||
        (slip.winnerSeat === "forfeit" && slip.winnerUserId === p1.userId)
      ) {
        p1.wins += 1;
        p2.losses += 1;
        p1.points += 1;
      } else if (
        slip.winnerSeat === 1 ||
        (slip.winnerSeat === "forfeit" && slip.winnerUserId === p2.userId)
      ) {
        p2.wins += 1;
        p1.losses += 1;
        p2.points += 1;
      }
    }
  }

  return [...byUser.values()];
}

export const CREW_ROLE_CARDS: Array<{
  role: CrewRole;
  title: string;
  summary: string;
}> = [
  {
    role: "host",
    title: "Host",
    summary: "Runs the event, manages crew, and can edit settings or delete drafts.",
  },
  {
    role: "director",
    title: "Director",
    summary: "Pairs rounds, seats players, posts or edits results, pauses, and finishes.",
  },
  {
    role: "steward",
    title: "Steward",
    summary: "Sees the run sheet, nudges, flags tables, and looks on; cannot change results.",
  },
  {
    role: "scorekeeper",
    title: "Scorekeeper",
    summary: "Posts IRL results and edits with a reason; cannot pair or change settings.",
  },
];

/**
 * Flow B5: Suggest balanced rating-based flights (2 or 3 divisions), never
 * named "General" — always "Division 1 · Open", "Division 2 · Under X", etc.
 */
export function suggestDivisionSplit(
  entries: readonly TournamentEntry[],
  count: 2 | 3,
): {
  divisions: DivisionConfig[];
  assignments: Record<string, string>;
} {
  const active = entries
    .filter((e) => e.status !== "withdrawn" && e.status !== "removed")
    .sort((a, b) => b.rating - a.rating || a.seed - b.seed);

  if (active.length < count * 2) {
    return {
      divisions: [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }],
      assignments: Object.fromEntries(active.map((e) => [e.userId, DIVISION_DEFAULT_ID])),
    };
  }

  const divisions: DivisionConfig[] = [];
  const assignments: Record<string, string> = {};
  const chunkSize = Math.ceil(active.length / count);

  for (let i = 0; i < count; i += 1) {
    const slice = active.slice(i * chunkSize, (i + 1) * chunkSize);
    if (slice.length === 0) continue;
    const divId = `div_${i + 1}`;
    const topRating = slice[0].rating;
    const roundedCap = Math.ceil((topRating + 25) / 50) * 50;
    const name =
      i === 0 ? DIVISION_DEFAULT_NAME : `Division ${i + 1} · Under ${roundedCap}`;
    divisions.push({
      id: divId,
      name,
      ...(i > 0 ? { maxRating: roundedCap } : {}),
    });
    for (const e of slice) {
      assignments[e.userId] = divId;
    }
  }

  return { divisions, assignments };
}

export function formatCrewCreditLine(t: TournamentRecord): string {
  const extras = t.crew.filter((m) => m.userId !== t.hostUserId);
  if (extras.length === 0) return `Run by @${t.hostHandle}`;
  const list = extras.map((m) => `@${m.handle} (${m.role})`).join(", ");
  return `Run by @${t.hostHandle}, with ${list}`;
}
