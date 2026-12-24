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
  /** Legacy marker for retired Canopy records; never written again. */
  canopyEventId?: string;
  seriesId?: string;
  recurrence?: "none" | "weekly" | "biweekly" | "monthly";
  lastExportedRevision?: number;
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
  recordedBy: "engine" | "crew";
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

export interface AdvancedPairingOptions {
  byePlacement?: "lowest_no_bye" | "top_down";
  resetRound?: number;
  spreadCap?: number;
  gibsonize?: boolean;
  totalRounds?: number;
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
} {
  const active = input.entries.filter(
    (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
  );
  if (active.length < 2) {
    return { pairings: [], byeEntry: active[0] ?? null };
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

  return { pairings, byeEntry };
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
          urgency: 100,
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
          urgency: 95,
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
          urgency: nudgedByOpp ? 92 : 90,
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
          urgency: 70,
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
        urgency: 60,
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
        urgency: 40,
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
        urgency: 20,
        moreCount: 0,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.urgency - a.urgency);
  const top = candidates[0];
  return { ...top, moreCount: Math.max(0, candidates.length - 1) };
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
}): {
  pairings: Array<{ p1: TournamentEntry; p2: TournamentEntry; divisionId: string }>;
  byeEntries: TournamentEntry[];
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
  const singleDivision = divisionIds.length <= 1;
  for (const divisionId of divisionIds) {
    const divEntries = active.filter((e) => divisionOf(e) === divisionId);
    if (divEntries.length === 0) continue;
    if (divEntries.length === 1) {
      byeEntries.push(divEntries[0]);
      continue;
    }
    const auto = pairRoundEntries({
      entries: divEntries,
      // Scoping matters only with several flights; a lone flight keeps every
      // historical table even if an old row lacks a divisionId.
      previousTables: singleDivision
        ? input.previousTables
        : input.previousTables.filter((t) => t.divisionId === divisionId),
      roundNumber: input.roundNumber,
      intent: input.intent,
      advanced: input.advanced,
    });
    for (const pair of auto.pairings) pairings.push({ ...pair, divisionId });
    if (auto.byeEntry) byeEntries.push(auto.byeEntry);
  }
  return { pairings, byeEntries };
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
}): PairingPreviewResult {
  const priorRoundMap = new Map<string, number>();
  for (const tbl of input.previousTables) {
    if (tbl.playerOneUserId && tbl.playerTwoUserId) {
      const key = pairKey(tbl.playerOneUserId, tbl.playerTwoUserId);
      if (!priorRoundMap.has(key)) priorRoundMap.set(key, tbl.roundNumber);
    }
  }

  const { pairings, byeEntries } = pairRoundDivisionAware({
    entries: input.entries,
    previousTables: input.previousTables,
    roundNumber: input.roundNumber,
    intent: input.intent,
    advanced: input.advanced,
    divisions: input.divisions,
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

  const hasBlocker = repeats.length > 0 && !input.allowRepeat;
  const blockerMessage = hasBlocker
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
): TournamentEntry[] {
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
      p1.spread += slip.p1Score - slip.p2Score;
      p2.spread += slip.p2Score - slip.p1Score;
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
