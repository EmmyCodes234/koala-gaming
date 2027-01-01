// Ported from src/lib/tournaments.ts + src/server/tournamentStore.ts snapshot types (web).

export type CrewRole = 'host' | 'director' | 'steward' | 'scorekeeper';
export type PairingIntent = 'similar_records' | 'everyone_plays_everyone' | 'top_seeds_late' | 'arena';
export type WhereMode = 'online' | 'in_person' | 'hybrid';
export type VisibilityMode = 'public' | 'link_only';
export type EventStatus =
  | 'draft' | 'scheduled' | 'registration' | 'checkin' | 'live' | 'paused' | 'final' | 'archived' | 'cancelled' | 'voided';
export type EntryStatus =
  | 'invited' | 'registered' | 'checked_in' | 'active' | 'finished' | 'no_show' | 'withdrawn' | 'removed' | 'disqualified' | 'waitlisted';
export type TableStatus = 'waiting' | 'half_seated' | 'set' | 'live' | 'held' | 'recorded' | 'disputed' | 'abandoned';

export const DIVISION_DEFAULT_ID = 'div_1';
export const DIVISION_DEFAULT_NAME = 'Division 1 · Open';
export const WALKOVER_DEFAULT_SEC = 300;
export const DEAL_COUNTDOWN_MS = 4_000;
export const PRESENCE_ONLINE_MS = 45_000;
export const AUTO_NO_SHOW_DEFAULT_SEC = 900;
export const AUTO_EJECT_DEFAULT_WALKOVERS = 2;

export function isSeatOnline(seat: TableSeat | undefined, now = Date.now()): boolean {
  if (!seat) return false;
  if (seat.seatedAt) return true;
  if (!seat.lastSeenAt) return false;
  return now - seat.lastSeenAt <= PRESENCE_ONLINE_MS;
}

/** Naija sticker ids shipped from the "Naija reality" pack (public/stickers/naija). */
export const NAIJA_STICKER_IDS: readonly string[] = Array.from(
  { length: 90 },
  (_, i) => `naija-${String(i).padStart(2, '0')}`,
);

export interface DivisionConfig {
  id: string; name: string; minRating?: number; maxRating?: number; totalRounds?: number;
  dictionary?: string; minutesPerSide?: number; incrementSec?: number; overtimeMaxSec?: number;
  challengeRule?: string; rated?: boolean; spreadCap?: number;
  suspendedResult?: 'void' | 'bye' | 'forfeit';
}

export interface DivisionRoundRange {
  fromRound: number; toRound: number; method: PairingMethod; factor?: number; fontesSize?: number;
}
export interface DivisionRoundControls {
  divisionId: string; ranges: DivisionRoundRange[];
}
export interface TournamentFieldLock { locked: boolean; reason: string }
export interface TournamentFieldLocks {
  name: TournamentFieldLock; startsAt: TournamentFieldLock; where: TournamentFieldLock;
  visibility: TournamentFieldLock; format: TournamentFieldLock; capacity: TournamentFieldLock;
  rules: TournamentFieldLock; rated: TournamentFieldLock;
}

export interface CrewMember { userId: string; handle: string; name: string; avatarUrl: string; role: CrewRole; addedAt: number }

export interface TournamentRulesSnapshot {
  dictionary: string; minutesPerSide: number; incrementSec: number; overtimeMaxSec: number;
  challengeRule: string; allowLookers: boolean; allowTableTalk: boolean; vegasScoring?: boolean;
}

export interface PrizePlace { place: number; percent: number }
export interface PrizeConfig { baseAmountNgn: number; perPlayerAmountNgn: number; places: PrizePlace[]; roundToNgn: number; currency: 'NGN' }

export interface TournamentRecord {
  id: string; slug: string; name: string; description?: string;
  kind: 'arena' | 'swiss' | 'round_robin'; intent: PairingIntent;
  where: WhereMode; visibility: VisibilityMode; status: EventStatus;
  rated: boolean; hostUserId: string; hostHandle: string; hostName: string;
  crew: CrewMember[]; startsAt: number; endsAt?: number; doorsOpenAt?: number; timezone: string;
  capacity: number; currentRound: number; totalRounds: number;
  rules: TournamentRulesSnapshot; divisions: DivisionConfig[];
  provisionalUntil?: number; archivedAt?: number; finalizedAt?: number;
  walkoverAfterSec?: number; slowModeSec?: number; prizes?: PrizeConfig;
  autoNoShowAfterSec?: number; autoEjectAfterWalkovers?: number;
  autoPair?: boolean; pairingLag?: 0 | 1; roundControls?: DivisionRoundControls[];
  clubId?: string; clubSlug?: string; clubName?: string;
  recurrence?: 'none' | 'weekly' | 'biweekly' | 'monthly';
  revision: number; createdAt: number; updatedAt: number;
}

export interface TournamentEntry {
  id: string; tournamentId: string; userId: string; handle: string; handleLower: string; name: string;
  realName?: string; avatarUrl: string; countryCode: string; rating: number; team?: string;
  currentRating?: number; highestBadgeId?: string; isFoundingPlayer?: boolean;
  status: EntryStatus; divisionId: string; seed: number;
  wins: number; losses: number; draws: number; points: number; spread: number;
  firsts: number; byes: number; gamesPlayed: number; highGame: number;
  bestWord?: { word: string; points: number };
  joinedAt: number; updatedAt: number;
}

export interface TournamentRound {
  id: string; tournamentId: string; roundNumber: number; status: string; intent: PairingIntent;
  totalTables: number; completedTables: number; pairedAt?: number; publishedAt?: number; completedAt?: number; updatedAt: number;
}

export interface TableSeat {
  seatIndex: 0 | 1; userId: string; handle: string; name: string; avatarUrl: string; countryCode: string;
  rating: number; highestBadgeId?: string; isFoundingPlayer?: boolean; seatedAt?: number; lastSeenAt?: number; holdUsed?: boolean;
}

export interface TableLooker { userId?: string; handle?: string; name?: string; sessionKey: string; lastSeenAt: number }

export interface ScoreSlip {
  version: number; status: string; p1Score: number; p2Score: number;
  winnerSeat: 0 | 1 | 'draw' | 'bye' | 'forfeit' | 'void'; winnerUserId?: string;
  spread: number; firstSeat: 0 | 1; endReason: string; gameId?: string;
  recordedAt: number; recordedBy: 'engine' | 'crew' | 'player-qr'; actorHandle?: string; reason?: string;
}

export interface TableDispute {
  category: 'score' | 'first_player' | 'wrong_opponent' | 'other'; note?: string;
  byUserId: string; byHandle: string; createdAt: number;
  resolvedAt?: number; resolvedByHandle?: string; resolutionNote?: string;
}

export interface TournamentTable {
  id: string; tournamentId: string; roundNumber: number; tableNumber: number; divisionId: string;
  status: TableStatus; playerOneUserId?: string; playerTwoUserId?: string; seats: TableSeat[];
  gameId?: string; dealCountdownEndsAt?: number;
  hold?: { byUserId: string; byHandle: string; byName: string; startedAt: number; expiresAt: number };
  nudges: Array<{ fromUserId: string; toUserId: string; sentAt: number }>;
  escalatedAt?: number; escalatedReason?: string; dispute?: TableDispute;
  isRepeat?: boolean; repeatRound?: number; lookers: TableLooker[]; scoreSlip?: ScoreSlip;
  slipsHistory?: ScoreSlip[]; isBye?: boolean; byeUserId?: string; isSuspended?: boolean;
  annotatorUserId?: string; annotatorHandle?: string; annotatorClaimedAt?: number; updatedAt: number;
}

export interface TournamentFeedItem {
  id: string; tournamentId: string;
  kind: 'round_paired' | 'table_set' | 'score_slip' | 'director_note' | 'nudge' | 'hold' | 'amendment' | 'event_state';
  text: string; actorHandle?: string; tableNumber?: number; roundNumber?: number; createdAt: number;
}

export interface TournamentChatPollOption { id: string; text: string }

export interface TournamentChatItem {
  id: string; tournamentId: string; userId?: string; handle: string; name?: string;
  avatarUrl?: string; countryCode?: string; text: string; createdAt: number; isCrew?: boolean;
  reactions?: Array<{ emoji: string; userIds: string[] }>;
  mentions?: string[];
  parentId?: string; replyTo?: { handle: string; text: string };
  editedAt?: number; reportedBy?: string[];
  kind?: 'poll';
  poll?: { options: TournamentChatPollOption[]; votes: Record<string, string>; closed?: boolean };
  voice?: { fileId: string; durationSec: number; createdAt: number };
}

export interface StandingRow { rank: number; tied: boolean; tiebreakNote: string; entry: TournamentEntry }

export interface NextUpItem {
  tournamentId: string; slug: string; tournamentName: string; eyebrow?: string;
  line: string; ctaLabel: string; href: string; urgency: number; moreCount: number;
}

export interface NoticeboardSnapshot {
  now: number; nextUp: NextUpItem | null;
  yourEvents: TournamentRecord[]; onNow: TournamentRecord[]; tonight: TournamentRecord[];
  thisWeek: TournamentRecord[]; later: TournamentRecord[]; recentFinished: TournamentRecord[];
  entryCounts: Record<string, number>;
}

export interface TournamentRoomSnapshot {
  now: number; tournament: TournamentRecord; entries: TournamentEntry[]; rounds: TournamentRound[];
  tables: TournamentTable[]; feed: TournamentFeedItem[]; chat: TournamentChatItem[];
  standings: StandingRow[]; myEntry: TournamentEntry | null; myTable: TournamentTable | null;
  isCrew: boolean; myRole: CrewRole | null; champion: StandingRow | null; truncated?: boolean;
}

export interface HostHouseRules {
  userId?: string; dictionary: string; minutesPerSide: number; incrementSec: number;
  overtimeMaxSec: number; challengeRule: string; defaultIntent: PairingIntent;
  defaultWhere: WhereMode; allowLookers: boolean; allowTableTalk: boolean;
  vegasScoring?: boolean; isDefault?: boolean; updatedAt?: number;
}

export interface PublishChecklistItem { id: string; label: string; ok: boolean; href: string }

export interface PairingPreviewTable {
  tableNumber: number; divisionId: string; p1UserId: string; p1Handle: string; p1Name: string; p1Firsts: number;
  p2UserId: string; p2Handle: string; p2Name: string; p2Firsts: number; isRepeat: boolean; repeatRound?: number;
}
export interface PairingMatrixCell {
  roundNumber: number; opponentHandle: string | null; opponentName: string | null;
  opponentSeed: number | null; isFirst: boolean; isBye: boolean; isRepeat: boolean;
}
export interface PairingMatrixRow { userId: string; handle: string; name: string; seed: number; cells: PairingMatrixCell[] }
export interface PairingPreviewResult {
  intent: PairingIntent; roundNumber: number; tables: PairingPreviewTable[];
  byeUser: { userId: string; handle: string; name: string } | null;
  byeUsers: Array<{ userId: string; handle: string; name: string; divisionId: string }>;
  repeats: Array<{ p1Handle: string; p2Handle: string; priorRound: number }>;
  nextRoundPreview: string[]; scheduleRounds: number[]; scheduleMatrix: PairingMatrixRow[];
  hasBlocker: boolean; blockerMessage?: string;
}
export interface RoundChooserOption {
  intent: PairingIntent; title: string; recommended: boolean; tradeoff: string;
  disabled: boolean; disabledReason?: string; twoRoundLines: string[];
}
export interface TournamentAuditEntry {
  id: string; tournamentId: string; actorUserId: string; actorHandle: string;
  role: CrewRole | 'system' | 'player'; action: string; target: string;
  before?: unknown; after?: unknown; reason?: string; createdAt: number;
}

export const PAIRING_METHODS = [
  'auto', 'swiss', 'round_robin', 'king_of_the_hill', 'factor', 'initial_fontes',
  'australian', 'win_groups', 'random', 'team_round_robin', 'shirts_skins', 'snaked', 'cop',
] as const;
export type PairingMethod = (typeof PAIRING_METHODS)[number];

export const CREW_ROLE_CARDS: Array<{ role: CrewRole; title: string; summary: string }> = [
  { role: 'host', title: 'Host', summary: 'Runs the event, manages crew, and can edit settings or delete drafts.' },
  { role: 'director', title: 'Director', summary: 'Pairs rounds, seats players, posts or edits results, pauses, and finishes.' },
  { role: 'steward', title: 'Steward', summary: 'Sees the run sheet, nudges, flags tables, and looks on; cannot change results.' },
  { role: 'scorekeeper', title: 'Scorekeeper', summary: 'Posts IRL results and edits with a reason; cannot pair or change settings.' },
];

export const CHAT_REACTIONS = ['❤️', '🔥', '👏', '😂', '🎉', '👀'] as const;
export const QUICK_CHATS = ['gl hf!', 'gg', 'Nice play!', 'Good luck all', 'Well played!'] as const;
export const CHAT_EDIT_WINDOW_MS = 5 * 60_000;

export function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}
export function formatSpread(spread: number): string {
  return formatSigned(spread);
}
export function formatStandingRank(rank: number, tied: boolean): string {
  return tied ? `${rank}=` : String(rank);
}
export function intentLabel(intent: PairingIntent): string {
  switch (intent) {
    case 'similar_records': return 'Similar records meet';
    case 'everyone_plays_everyone': return 'Everyone plays everyone';
    case 'top_seeds_late': return 'Top seeds meet late';
    case 'arena': return 'Open floor (Arena)';
  }
}
export function formatEventStateWord(status: EventStatus): string {
  switch (status) {
    case 'draft': return 'Draft';
    case 'scheduled': return 'Scheduled';
    case 'registration': return 'Open';
    case 'checkin': return 'Check-in';
    case 'live': return 'On now';
    case 'paused': return 'Paused';
    case 'final': return 'Provisional';
    case 'archived': return 'Final';
    case 'cancelled': return 'Cancelled';
    case 'voided': return 'Voided';
  }
}
export function formatTournamentSummaryLine(t: TournamentRecord): string {
  const parts: string[] = [];
  if (t.kind === 'arena') {
    const mins = t.endsAt ? Math.max(15, Math.round((t.endsAt - t.startsAt) / 60_000)) : 60;
    parts.push(`${mins} min`);
  } else {
    parts.push(`${t.totalRounds} round${t.totalRounds === 1 ? '' : 's'}`);
  }
  parts.push(intentLabel(t.intent));
  parts.push(`${t.rules.minutesPerSide} min`);
  parts.push(t.rules.dictionary);
  parts.push(t.rated ? 'Rated' : 'Casual');
  return parts.join(' · ');
}
export function formatRelativeAge(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return 'just now';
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
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

export function computeStandings(
  entries: readonly TournamentEntry[],
  divisionId?: string,
): StandingRow[] {
  const filtered = entries.filter(
    (e) =>
      (!divisionId || e.divisionId === divisionId) &&
      e.status !== 'withdrawn' &&
      e.status !== 'removed' &&
      e.status !== 'disqualified' &&
      e.status !== 'waitlisted' &&
      e.status !== 'invited',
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
      prev !== undefined && prev.points === entry.points && prev.spread === entry.spread && prev.wins === entry.wins;
    const sameScoreAsNext =
      next !== undefined && next.points === entry.points && next.spread === entry.spread && next.wins === entry.wins;
    const rank = sameScoreAsPrev ? rows[i - 1].rank : i + 1;
    const tied = sameScoreAsPrev || sameScoreAsNext;
    let tiebreakNote = `${entry.wins}W-${entry.losses}L`;
    if (entry.draws > 0) tiebreakNote += `-${entry.draws}D`;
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
  | 'game' | 'bye' | 'forfeit-win' | 'forfeit-loss' | 'suspended-bye' | 'suspended-loss' | 'void' | 'unplayed';

export interface PlayerScorecardRound {
  roundNumber: number; opponentHandle: string | null; kind: PlayerScorecardKind;
  result: 'W' | 'L' | 'D' | null; myScore: number | null; oppScore: number | null;
  spreadDelta: number; pointsDelta: number; pointsAfter: number; spreadAfter: number; label: string;
}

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
    const base: Omit<PlayerScorecardRound, 'pointsAfter' | 'spreadAfter'> = {
      roundNumber: r, opponentHandle: null, kind: 'unplayed', result: null,
      myScore: null, oppScore: null, spreadDelta: 0, pointsDelta: 0, label: 'Not yet played',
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
      if (slip?.winnerSeat === 'forfeit') {
        const delta = clamp(tbl.divisionId, -50);
        spread += delta;
        played += 1;
        rounds.push({ ...base, kind: 'suspended-loss', result: 'L', spreadDelta: delta, pointsAfter: points, spreadAfter: spread, label: 'Suspended result' });
      } else {
        points += 1;
        played += 1;
        rounds.push({ ...base, kind: 'suspended-bye', result: 'W', pointsDelta: 1, pointsAfter: points, spreadAfter: spread, label: 'Suspended result' });
      }
      continue;
    }

    if (tbl.isBye && tbl.byeUserId === entry.userId) {
      if (slip?.status === 'voided') {
        rounds.push({ ...base, kind: 'void', label: 'Voided', pointsAfter: points, spreadAfter: spread });
      } else {
        points += 1;
        played += 1;
        rounds.push({ ...base, kind: 'bye', result: 'W', pointsDelta: 1, pointsAfter: points, spreadAfter: spread, label: 'Bye' });
      }
      continue;
    }

    if (!slip || slip.status === 'voided' || slip.winnerSeat === 'void') {
      const label =
        slip?.status === 'voided' ? 'Voided' : tbl.status === 'live' ? 'In play' : tbl.status === 'disputed' ? 'Disputed' : 'Not yet played';
      rounds.push({ ...base, kind: slip?.status === 'voided' ? 'void' : 'unplayed', label, pointsAfter: points, spreadAfter: spread });
      continue;
    }

    const myScore = mySeatIdx === 0 ? slip.p1Score : slip.p2Score;
    const oppScore = mySeatIdx === 0 ? slip.p2Score : slip.p1Score;
    const delta = clamp(tbl.divisionId, myScore - oppScore);
    spread += delta;
    played += 1;

    if (slip.winnerSeat === 'forfeit') {
      const won = slip.winnerUserId === entry.userId;
      const isWalkover = slip.recordedBy === 'engine';
      if (won) points += 1;
      rounds.push({
        ...base, kind: won ? 'forfeit-win' : 'forfeit-loss', result: won ? 'W' : 'L',
        myScore, oppScore, spreadDelta: delta, pointsDelta: won ? 1 : 0,
        pointsAfter: points, spreadAfter: spread,
        label: isWalkover ? (won ? 'Walkover win' : 'Walkover loss') : won ? 'Forfeit win' : 'Forfeit loss',
      });
      continue;
    }

    if (slip.winnerSeat === 'draw') {
      points += 0.5;
      rounds.push({
        ...base, kind: 'game', result: 'D', myScore, oppScore,
        spreadDelta: delta, pointsDelta: 0.5, pointsAfter: points, spreadAfter: spread, label: 'Draw',
      });
      continue;
    }

    const won =
      (slip.winnerSeat === 0 && mySeatIdx === 0) ||
      (slip.winnerSeat === 1 && mySeatIdx === 1);
    if (won) points += 1;
    rounds.push({
      ...base, kind: 'game', result: won ? 'W' : 'L', myScore, oppScore,
      spreadDelta: delta, pointsDelta: won ? 1 : 0, pointsAfter: points, spreadAfter: spread,
      label: won ? 'Win' : 'Loss',
    });
  }
  return { rounds, played };
}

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
      ...e, wins: 0, losses: 0, draws: 0, points: 0, spread: 0, firsts: 0, byes: 0, gamesPlayed: 0, highGame: 0,
    });
  }
  for (const tbl of tables) {
    if (tbl.isBye && tbl.byeUserId) {
      const slip = tbl.scoreSlip;
      if (slip && slip.status === 'voided') continue;
      const e = byUser.get(tbl.byeUserId);
      if (e) { e.wins += 1; e.points += 1; e.byes += 1; }
      continue;
    }
    const p1 = tbl.playerOneUserId ? byUser.get(tbl.playerOneUserId) : undefined;
    const p2 = tbl.playerTwoUserId ? byUser.get(tbl.playerTwoUserId) : undefined;
    if (tbl.isSuspended && tbl.byeUserId) {
      const slip = tbl.scoreSlip;
      if (!slip || slip.status === 'voided' || slip.winnerSeat === 'void') continue;
      const e = byUser.get(tbl.byeUserId);
      if (!e) continue;
      if (slip.winnerSeat === 'forfeit') {
        e.gamesPlayed += 1;
        e.losses += 1;
        e.spread += clampSpread(tbl.divisionId, -50);
      }
      continue;
    }
    if (tbl.status === 'live' && p1 && p2) {
      p1.firsts += 1;
      continue;
    }
    const slip = tbl.scoreSlip;
    if (!slip || slip.status === 'voided' || slip.winnerSeat === 'void') continue;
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
      if (slip.winnerSeat === 'draw') {
        p1.draws += 1; p2.draws += 1; p1.points += 0.5; p2.points += 0.5;
      } else if (
        slip.winnerSeat === 0 ||
        (slip.winnerSeat === 'forfeit' && slip.winnerUserId === p1.userId)
      ) {
        p1.wins += 1; p2.losses += 1; p1.points += 1;
      } else if (
        slip.winnerSeat === 1 ||
        (slip.winnerSeat === 'forfeit' && slip.winnerUserId === p2.userId)
      ) {
        p2.wins += 1; p1.losses += 1; p2.points += 1;
      }
    }
  }
  return [...byUser.values()];
}

export function walkoverAfterMs(t: Pick<TournamentRecord, 'walkoverAfterSec'>): number {
  const sec = t.walkoverAfterSec ?? WALKOVER_DEFAULT_SEC;
  return sec > 0 ? sec * 1000 : 0;
}

export function walkoverDue(input: {
  tournament: Pick<TournamentRecord, 'status' | 'walkoverAfterSec'>;
  table: TournamentTable;
  roundPublishedAt?: number | null;
  now: number;
}): { due: boolean; winnerSeat: 0 | 1 | null; dueAt: number | null; absenceStart?: number } {
  const noDue = { due: false, winnerSeat: null, dueAt: null } as const;
  const threshold = walkoverAfterMs(input.tournament);
  if (threshold <= 0) return noDue;
  if (input.tournament.status !== 'live') return noDue;
  const tbl = input.table;
  if (tbl.status !== 'waiting' && tbl.status !== 'half_seated') return noDue;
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
  const start = Math.max(input.roundPublishedAt ?? 0, seatedAt);
  if (!start) return noDue;
  const dueAt = start + threshold;
  return { due: input.now >= dueAt, winnerSeat, dueAt, absenceStart: start };
}

export function latestDirectorAnnouncement(
  feed: readonly TournamentFeedItem[],
): TournamentFeedItem | null {
  for (let i = feed.length - 1; i >= 0; i -= 1) {
    const item = feed[i];
    if (item.kind !== 'director_note') continue;
    if (/asked for a director/.test(item.text)) continue;
    return item;
  }
  return null;
}

export function prizePoolForPlayers(config: PrizeConfig, playerCount: number): number {
  const n = Math.max(0, Math.floor(playerCount));
  return Math.round(config.baseAmountNgn + config.perPlayerAmountNgn * n);
}

export interface PrizePlaceAmount { place: number; percent: number; amountNgn: number }

export function prizeTableForFieldSize(config: PrizeConfig, playerCount: number): PrizePlaceAmount[] {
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
  userId: string; handle: string; rank: number; tied: boolean; placesCovered: number[]; amountNgn: number;
}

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
