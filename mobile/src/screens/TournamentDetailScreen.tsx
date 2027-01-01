import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert, Image, RefreshControl,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { sharePlainText } from '@/lib/shareFile';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { CloseIcon, ChevronDownIcon } from '@/components/UiIcons';
import { BadgeArt } from '@/components/BadgeArt';
import { PlayerFlair } from '@/components/PlayerFlair';
import { TrophyTileIcon } from '@/components/TileIcons';
import { DirectorPanel } from '@/components/DirectorPanel';
import { TournamentChat } from '@/components/TournamentChat';
import { ResultSheetModal, DisputeModal } from '@/components/ResultSheetModal';
import { PrizePoolCard } from '@/components/PrizePool';
import { VegasLeaderboard, PlayerBiggiesModal, wrapHandle, type VegasPlayer, type LeaderboardData } from '@/components/VegasLeaderboard';
import { playSound } from '@/lib/sounds';
import { formatChallengeRuleShort } from '@/lib/gameFormat';
import {
  buildPlayerScorecard, computeStandings, formatCountdownClock, formatEventStateWord,
  formatRelativeAge, formatSpread, formatStandingRank, formatTournamentSummaryLine,
  latestDirectorAnnouncement, recomputeEntriesFromTables, walkoverDue,
  type StandingRow, type TableSeat, type TournamentEntry, type TournamentRecord,
  type TournamentRoomSnapshot, type TournamentTable,
} from '@/lib/tournaments';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentDetail'>;
type RoomTab = 'tables' | 'standings' | 'biggies' | 'run';
type LeftTab = 'players' | 'room' | 'chat';

function fmtWhen(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

function eventStatusDot(status: TournamentRecord['status']): string {
  switch (status) {
    case 'live': return '#4ee2a4';
    case 'registration':
    case 'checkin':
    case 'scheduled':
    case 'paused': return '#f5b800';
    case 'final':
    case 'archived': return '#87b3d1';
    case 'cancelled':
    case 'voided': return '#ff8a98';
    default: return '#cdbf9b';
  }
}

function tableStatusMeta(status: TournamentTable['status'], slip?: TournamentTable['scoreSlip']) {
  switch (status) {
    case 'live': return { label: 'Playing', tone: 'emerald' as const };
    case 'set': return { label: 'Dealing', tone: 'gold' as const };
    case 'held': return { label: 'On hold', tone: 'gold' as const };
    case 'half_seated': return { label: '1 seated', tone: 'gold' as const };
    case 'recorded': return { label: slip?.status === 'amended' ? 'Edited' : 'Final', tone: 'gold' as const };
    case 'disputed': return { label: 'Disputed', tone: 'crimson' as const };
    case 'abandoned': return { label: 'Abandoned', tone: 'crimson' as const };
    default: return { label: 'Waiting', tone: 'muted' as const };
  }
}

function toneColor(tone: 'emerald' | 'gold' | 'crimson' | 'muted', colors: ThemeColors): string {
  if (tone === 'emerald') return colors.emeraldInk;
  if (tone === 'gold') return colors.goldInk;
  if (tone === 'crimson') return colors.crimsonInk;
  return colors.muted;
}

function rankMedalStyle(rank: number, tied: boolean, colors: ThemeColors) {
  if (!tied && rank === 1) return { backgroundColor: colors.gold };
  if (!tied && rank === 2) return { backgroundColor: '#dcdcdc' };
  if (!tied && rank === 3) return { backgroundColor: '#e3a76f' };
  return { backgroundColor: 'transparent' };
}
function rankMedalTextStyle(rank: number, tied: boolean, colors: ThemeColors) {
  if (!tied && rank === 1) return { color: '#201806' };
  if (!tied && rank === 2) return { color: '#333333' };
  if (!tied && rank === 3) return { color: '#3a2110' };
  return { color: colors.ink };
}

function SeatBadges({ seat }: { seat?: TableSeat }) {
  if (!seat) return null;
  return (
    <>
      {seat.isFoundingPlayer ? <BadgeArt badgeId="founding_player" size={16} /> : null}
      {seat.highestBadgeId ? <BadgeArt badgeId={seat.highestBadgeId} size={16} /> : null}
    </>
  );
}

function TableLedgerRow({
  table, isMine, viewerUserId, showDirectorEdit, onOpenScoreSheet, onOpenDispute, entryByUserId, onOpenTable, onAnalyze,
}: {
  table: TournamentTable;
  isMine?: boolean;
  viewerUserId?: string;
  showDirectorEdit?: boolean;
  onOpenScoreSheet?: (table: TournamentTable) => void;
  onOpenDispute?: (table: TournamentTable) => void;
  entryByUserId?: Map<string, TournamentEntry>;
  onOpenTable: (table: TournamentTable) => void;
  onAnalyze: (gameId: string) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const slip = table.scoreSlip;
  const meta = tableStatusMeta(table.status, slip);

  if (table.isBye && s1) {
    return (
      <View style={[styles.ledgerRow, isMine && styles.ledgerRowMine]}>
        <View style={styles.byeRowInner}>
          <Text style={styles.ledgerTableNo}>Table {table.tableNumber}</Text>
          <PlayerAvatar src={s1.avatarUrl} name={s1.name} size={30} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={styles.ledgerSeatWin}>@{s1.handle}</Text>
            <Text style={styles.ledgerSeatSub}>Sitting out (bye) · +1 pt</Text>
          </View>
        </View>
      </View>
    );
  }

  const isPlayerOnTable = Boolean(
    viewerUserId && (table.playerOneUserId === viewerUserId || table.playerTwoUserId === viewerUserId),
  );
  const winnerSeat = slip?.winnerSeat;
  const entry1 = s1 ? entryByUserId?.get(s1.userId) : undefined;
  const entry2 = s2 ? entryByUserId?.get(s2.userId) : undefined;

  return (
    <View style={[styles.ledgerRow, isMine && styles.ledgerRowMine, table.status === 'disputed' && styles.ledgerRowDisputed]}>
      <View style={styles.ledgerHead}>
        <View style={styles.ledgerHeadLeft}>
          <Text style={styles.ledgerTableNo}>Table {table.tableNumber}</Text>
          <View style={styles.ledgerStatusWrap}>
            <View style={[styles.ledgerDot, { backgroundColor: toneColor(meta.tone, colors) }]} />
            <Text style={[styles.ledgerStatusText, { color: toneColor(meta.tone, colors) }]}>{meta.label}</Text>
          </View>
          {table.isRepeat ? (
            <Text style={styles.rematchText}>Rematch · round {table.repeatRound}</Text>
          ) : null}
        </View>
        <View style={styles.ledgerHeadActions}>
          {showDirectorEdit && onOpenScoreSheet ? (
            <Pressable style={styles.ledgerActionBtn} onPress={() => onOpenScoreSheet(table)}>
              <Text style={styles.ledgerActionBtnText}>{slip ? 'Edit result' : 'Post result'}</Text>
            </Pressable>
          ) : null}
          {isPlayerOnTable && slip && table.status === 'recorded' && onOpenDispute ? (
            <Pressable onPress={() => onOpenDispute(table)} hitSlop={6}>
              <Text style={styles.disputeLink}>Something&rsquo;s wrong</Text>
            </Pressable>
          ) : null}
          {slip && table.gameId ? (
            <Pressable style={styles.analyzeBtn} onPress={() => onAnalyze(table.gameId!)}>
              <Text style={styles.analyzeBtnText}>Analyze</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => onOpenTable(table)} hitSlop={6}>
            <Text style={styles.openTableLink}>
              {isPlayerOnTable ? 'Play' : isMine ? 'Open table' : 'Look on'} ›
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={{ marginTop: 6, gap: 4 }}>
        {[s1, s2].map((seat, idx) => {
          const won = idx === 0 ? winnerSeat === 0 : winnerSeat === 1;
          const entry = idx === 0 ? entry1 : entry2;
          const score = idx === 0 ? slip?.p1Score : slip?.p2Score;
          return (
            <View key={idx} style={styles.ledgerSeatRow}>
              <Text
                numberOfLines={1}
                style={[styles.ledgerSeatName, won && styles.ledgerSeatWin, { flex: 1 }]}
              >
                {seat ? `@${seat.handle}` : 'Open seat'}
              </Text>
              {seat?.countryCode ? <CountryFlag code={seat.countryCode} size={11} /> : null}
              <SeatBadges seat={seat} />
              {won ? (
                <View style={styles.wonPill}><Text style={styles.wonPillText}>Won</Text></View>
              ) : null}
              {slip && slip.firstSeat === idx ? (
                <View style={styles.firstPill}><Text style={styles.firstPillText}>1st</Text></View>
              ) : null}
              {entry ? (
                <Text style={styles.ledgerEntryWL}>({entry.wins}-{entry.losses})</Text>
              ) : null}
              {score !== undefined && score !== null ? (
                <Text style={[styles.ledgerScore, won && styles.ledgerScoreWin]}>{score}</Text>
              ) : null}
            </View>
          );
        })}
      </View>
      {!slip && table.lookers.length > 0 ? (
        <Text style={styles.lookersText}>{table.lookers.length} looking on</Text>
      ) : null}
    </View>
  );
}

function SeatInline({
  seat, liveRating, styles,
}: {
  seat?: TableSeat;
  liveRating?: number;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={styles.seatInline}>
      {seat ? (
        <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={32} />
      ) : (
        <View style={styles.seatInlineEmpty}><Text style={styles.seatInlineEmptyText}>?</Text></View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text numberOfLines={1} style={styles.seatInlineHandle}>{seat ? `@${seat.handle}` : 'Open seat'}</Text>
          {seat?.countryCode ? <CountryFlag code={seat.countryCode} size={10} /> : null}
        </View>
        <Text style={styles.seatInlineRating}>
          {seat
            ? liveRating !== undefined && liveRating !== seat.rating
              ? `${liveRating} (${liveRating > seat.rating ? '+' : ''}${liveRating - seat.rating})`
              : seat.rating
            : 'Waiting for a player'}
        </Text>
      </View>
    </View>
  );
}

function StandingsList({
  rows, viewerUserId, isComplete, onOpenScorecard,
}: {
  rows: StandingRow[];
  viewerUserId?: string;
  isComplete?: boolean;
  onOpenScorecard: (row: StandingRow) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  if (rows.length === 0) {
    return (
      <View style={styles.standingsEmpty}>
        <View style={styles.standingsEmptyIcon}><TrophyTileIcon size={22} color={colors.goldInk} /></View>
        <Text style={styles.standingsEmptyTitle}>No standings yet</Text>
        <Text style={styles.standingsEmptySub}>Standings update here once round 1 games finish.</Text>
      </View>
    );
  }

  return (
    <View>
      {!isComplete ? (
        <Text style={styles.provisionalNote}>Standings are provisional until every result is in.</Text>
      ) : null}
      <View style={styles.standingsPanel}>
        <View style={styles.standingsHead}>
          <Text style={[styles.standingsHeadText, { width: 34 }]} />
          <Text style={[styles.standingsHeadText, { flex: 1 }]}>Player</Text>
          <Text style={[styles.standingsHeadText, styles.standingsColBorder, { width: 44, textAlign: 'center' }]}>W</Text>
          <Text style={[styles.standingsHeadText, styles.standingsColBorder, { width: 52, textAlign: 'center' }]}>L</Text>
          <Text style={[styles.standingsHeadText, styles.standingsColBorder, { width: 76, textAlign: 'right' }]}>Spread</Text>
          <Text style={{ width: 20 }} />
        </View>
        {rows.map((row) => {
          const isMe = Boolean(viewerUserId && row.entry.userId === viewerUserId);
          const isOpen = expandedUserId === row.entry.userId;
          const spreadColor =
            row.entry.spread > 0 ? colors.emeraldInk : row.entry.spread < 0 ? colors.crimsonInk : colors.muted;
          const isMedal = !row.tied && (row.rank === 1 || row.rank === 2 || row.rank === 3);
          return (
            <View key={row.entry.userId} style={[isMe && styles.standingsRowMeBg]}>
              <Pressable
                style={styles.standingsRow}
                onPress={() => setExpandedUserId((cur) => (cur === row.entry.userId ? null : row.entry.userId))}
                accessibilityState={isOpen ? { expanded: true } : {}}
              >
                <View style={{ width: 34, alignItems: 'center' }}>
                  {isMedal ? (
                    <View style={[styles.medal, rankMedalStyle(row.rank, row.tied, colors)]}>
                      <Text style={[styles.medalText, rankMedalTextStyle(row.rank, row.tied, colors)]}>
                        {formatStandingRank(row.rank, row.tied)}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.rankPlain}>{formatStandingRank(row.rank, row.tied)}</Text>
                  )}
                </View>
                <View style={styles.standingPlayerCell}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Pressable onPress={() => onOpenScorecard(row)} hitSlop={4}>
                      <Text numberOfLines={2} style={styles.standingHandle}>{wrapHandle(`@${row.entry.handle}`)}</Text>
                    </Pressable>
                    {row.entry.countryCode ? <CountryFlag code={row.entry.countryCode} size={10} /> : null}
                    {row.entry.isFoundingPlayer ? <BadgeArt badgeId="founding_player" size={15} /> : null}
                    {row.entry.highestBadgeId ? <BadgeArt badgeId={row.entry.highestBadgeId} size={15} /> : null}
                  </View>
                </View>
                <Text style={[styles.standingNum, styles.standingsColBorder, { width: 44, textAlign: 'center' }]}>{row.entry.wins}</Text>
                <Text style={[styles.standingNum, styles.standingsColBorder, { width: 52, textAlign: 'center' }]}>
                  {row.entry.losses}
                  {row.entry.draws > 0 ? <Text style={styles.drawsText}> ({row.entry.draws}D)</Text> : null}
                </Text>
                <Text style={[styles.standingSpread, styles.standingsColBorder, { width: 76, textAlign: 'right', color: spreadColor }]}>
                  {formatSpread(row.entry.spread)}
                </Text>
                <View style={[styles.chevron, isOpen && styles.chevronOpen]}><ChevronDownIcon size={15} color={colors.muted2} /></View>
              </Pressable>
              {isOpen ? (
                <View style={styles.standingExpanded}>
                  <Text style={styles.tiebreakText}>{row.tiebreakNote}</Text>
                  <Text style={styles.tiebreakSub}>
                    Firsts: {row.entry.firsts} · High game: {row.entry.highGame || ', '}
                    {row.entry.draws > 0 ? ` · Draws: ${row.entry.draws}` : ''}
                    {row.entry.bestWord ? ` · Best word: ${row.entry.bestWord.word} (+${row.entry.bestWord.points})` : ''}
                  </Text>
                  <Pressable style={styles.fullScorecardBtn} onPress={() => onOpenScorecard(row)}>
                    <Text style={styles.fullScorecardBtnText}>View full scorecard</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function VerticalRoundLedger({
  t, rounds, tablesCount,
}: {
  t: TournamentRecord;
  rounds: TournamentRoomSnapshot['rounds'];
  tablesCount: number;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (t.kind === 'arena') {
    return (
      <View style={styles.ledgerPanel}>
        <View style={styles.ledgerPanelHead}><Text style={styles.ledgerPanelTitle}>Format &amp; pace</Text></View>
        <Text style={styles.ledgerPanelBody}>Continuous arena pairing. New matches pair directly from the arena queue.</Text>
        <Text style={styles.ledgerPanelFoot}>{tablesCount} {tablesCount === 1 ? 'table' : 'tables'} on record</Text>
      </View>
    );
  }
  const total = Math.max(1, t.totalRounds);
  const items = Array.from({ length: total }, (_, idx) => {
    const n = idx + 1;
    const rec = rounds.find((r) => r.roundNumber === n);
    const done =
      t.status === 'final' || t.status === 'archived' || rec?.status === 'complete' ||
      Boolean(rec && rec.totalTables > 0 && rec.completedTables >= rec.totalTables);
    const current = !done && n === t.currentRound && t.status === 'live';
    let stateText = 'Up next';
    let tone = 'muted';
    if (done) { stateText = 'Complete'; tone = 'done'; }
    else if (current) { stateText = rec ? `${rec.completedTables}/${rec.totalTables} done` : 'Playing'; tone = 'current'; }
    else if (rec && rec.totalTables > 0) { stateText = `${rec.totalTables} tables`; tone = 'gold'; }
    return { n, stateText, tone, current };
  });
  return (
    <View style={styles.ledgerPanel}>
      <View style={styles.ledgerPanelHeadRow}>
        <Text style={styles.ledgerPanelTitle}>Rounds</Text>
        <Text style={styles.ledgerPanelCount}>{Math.min(t.currentRound, total)} of {total}</Text>
      </View>
      {items.map((item) => (
        <View key={item.n} style={[styles.ledgerRoundRow, item.current && styles.ledgerRoundRowCurrent]}>
          <Text style={[styles.ledgerRoundName, item.current && { fontFamily: fonts.extraBold }]}>Round {item.n}</Text>
          <Text
            style={[
              styles.ledgerRoundState,
              item.tone === 'done' && { color: colors.ink2, fontFamily: fonts.bold },
              item.tone === 'current' && { color: colors.emeraldInk },
              item.tone === 'gold' && { color: colors.goldInk },
            ]}
          >
            {item.stateText}
          </Text>
        </View>
      ))}
    </View>
  );
}

function ScorecardModal({
  row, tables, totalRounds, divisions, onClose,
}: {
  row: StandingRow;
  tables: TournamentTable[];
  totalRounds: number;
  divisions?: TournamentRecord['divisions'];
  onClose: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const entry = row.entry;
  const { rounds, played } = buildPlayerScorecard({ entry, tables, totalRounds, divisions });
  const scoredRounds = rounds.filter((r) => r.myScore !== null && r.oppScore !== null);
  const avgMine = scoredRounds.length > 0
    ? scoredRounds.reduce((s, r) => s + (r.myScore ?? 0), 0) / scoredRounds.length
    : null;
  const avgOpp = scoredRounds.length > 0
    ? scoredRounds.reduce((s, r) => s + (r.oppScore ?? 0), 0) / scoredRounds.length
    : null;
  const record = `${entry.wins}-${entry.losses}${entry.draws > 0 ? `-${entry.draws}` : ''}`;
  const fmtPoints = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  const stats = [
    { label: 'Rank', value: formatStandingRank(row.rank, row.tied), color: colors.ink },
    { label: 'Record', value: record, color: colors.ink },
    { label: 'Points', value: fmtPoints(entry.points), color: colors.ink },
    {
      label: 'Spread',
      value: formatSpread(entry.spread),
      color: entry.spread > 0 ? colors.emeraldInk : entry.spread < 0 ? colors.crimsonInk : colors.ink,
    },
    { label: 'High game', value: entry.highGame ? String(entry.highGame) : ', ', color: colors.ink },
  ];

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.modalCard}>
        <View style={styles.modalHead}>
          <PlayerAvatar src={entry.avatarUrl} name={entry.name} size={44} />
          <View style={styles.modalTitleArea}>
            <View style={styles.modalTitleRow}>
              <Text numberOfLines={1} style={[styles.modalTitleText, { flexShrink: 1 }]}>{wrapHandle(`@${entry.handle}`)}</Text>
              {entry.countryCode ? <CountryFlag code={entry.countryCode} size={20} /> : null}
              {entry.isFoundingPlayer ? <BadgeArt badgeId="founding_player" size={18} /> : null}
              {entry.highestBadgeId ? <BadgeArt badgeId={entry.highestBadgeId} size={18} /> : null}
            </View>
            <Text numberOfLines={1} style={styles.modalSub}>{wrapHandle(entry.name)} · {played} of {totalRounds} rounds played</Text>
          </View>
          <Pressable onPress={onClose} style={styles.modalClose} hitSlop={6}>
            <CloseIcon size={16} color={colors.muted} />
          </Pressable>
        </View>

        <View style={styles.scoreStatsRow}>
          {stats.map((s) => (
            <View key={s.label} style={styles.scoreStatCell}>
              <Text style={styles.scoreStatLabel}>{s.label}</Text>
              <Text style={[styles.scoreStatValue, { color: s.color }]} numberOfLines={1}>{s.value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.scoreHead}>
          <Text style={[styles.scoreHeadText, { width: 26, textAlign: 'right' }]}>Rnd</Text>
          <Text style={styles.scoreHeadText}>Opponent</Text>
          <Text style={[styles.scoreHeadText, { width: 54, textAlign: 'center' }]}>Result</Text>
          <Text style={[styles.scoreHeadText, { flex: 1, minWidth: 84, textAlign: 'right' }]}>Score</Text>
          <Text style={[styles.scoreHeadText, { width: 46, textAlign: 'right' }]}>Spread</Text>
        </View>

        <ScrollView style={styles.scoreRowsScroll} showsVerticalScrollIndicator={false}>
          {rounds.map((r) => {
            const margin = r.myScore !== null && r.oppScore !== null ? r.myScore - r.oppScore : null;
            const qualifier =
              r.kind === 'forfeit-win' || r.kind === 'forfeit-loss'
                ? r.label.toLowerCase().replace(/\s+(win|loss)$/, '')
                : r.kind === 'suspended-bye' || r.kind === 'suspended-loss'
                  ? 'suspended'
                  : null;
            return (
              <View key={r.roundNumber} style={styles.scoreRow}>
                <Text style={[styles.scoreCellRnd, { width: 26, textAlign: 'right' }]}>{r.roundNumber}</Text>
                <Text numberOfLines={2} style={[styles.scoreCellOpp, { flex: 1, minWidth: 0 }]}>
                  {r.opponentHandle ? wrapHandle(`@${r.opponentHandle}`) : ', '}
                </Text>
                <View style={styles.scoreCellResult}>
                  {r.kind === 'bye' ? (
                    <Text style={styles.resultByeText}>Bye</Text>
                  ) : !r.result ? (
                    <Text style={styles.resultLabelText}>{r.label}</Text>
                  ) : (
                    <>
                      <View
                        style={[
                          styles.resultPill,
                          r.result === 'W' && styles.resultPillWin,
                          r.result === 'L' && styles.resultPillLoss,
                          r.result === 'D' && styles.resultPillDraw,
                        ]}
                      >
                        <Text
                          style={[
                            styles.resultPillText,
                            { color: r.result === 'W' ? colors.emeraldInk : r.result === 'L' ? colors.crimsonInk : colors.muted },
                          ]}
                        >
                          {r.result === 'W' ? 'Win' : r.result === 'L' ? 'Loss' : 'Draw'}
                        </Text>
                      </View>
                      {qualifier ? <Text style={styles.resultQualifier}>{qualifier}</Text> : null}
                    </>
                  )}
                </View>
                <Text style={[styles.scoreCellScore, { flex: 1, minWidth: 84, textAlign: 'right' }]}>
                  {margin !== null ? (
                    <>
                      {r.myScore}-{r.oppScore}{' '}
                      <Text style={{ color: margin > 0 ? colors.emeraldInk : margin < 0 ? colors.crimsonInk : colors.muted, fontFamily: fonts.bold }}>
                        ({formatSpread(margin)})
                      </Text>
                    </>
                  ) : ', '}
                </Text>
                <Text
                  style={[
                    styles.scoreCellSpread,
                    {
                      width: 46,
                      textAlign: 'right',
                      color: r.result
                        ? r.spreadAfter > 0
                          ? colors.emeraldInk
                          : r.spreadAfter < 0
                            ? colors.crimsonInk
                            : colors.muted
                        : colors.muted2,
                    },
                  ]}
                >
                  {r.result ? formatSpread(r.spreadAfter) : ', '}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        {(avgMine !== null && avgOpp !== null) || entry.bestWord ? (
          <View style={[styles.scoreFoot, entry.bestWord ? styles.scoreFootGold : null]}>
            {avgMine !== null && avgOpp !== null ? (
              <Text style={styles.scoreFootText}>
                Average score {avgMine.toFixed(2)}, average opponent score {avgOpp.toFixed(2)}, over {scoredRounds.length} games.
              </Text>
            ) : null}
            {entry.bestWord ? (
              <Text style={styles.bestWordText}>
                Best word: <Text style={styles.bestWordWord}>{entry.bestWord.word}</Text>{' '}
                <Text style={styles.bestWordPts}>+{entry.bestWord.points}</Text>
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function TournamentDetailScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const bootRoom = useMemo(() => getCachedApi<TournamentRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}`), [slug]);
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(() => bootRoom);
  const [loading, setLoading] = useState(() => !bootRoom);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tabChoice, setTabChoice] = useState<RoomTab | null>(null);
  const [directorMode, setDirectorMode] = useState(false);
  const [viewRound, setViewRound] = useState<number | null>(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [scoreRow, setScoreRow] = useState<StandingRow | null>(null);
  const [vegasSel, setVegasSel] = useState<{ player: VegasPlayer; data: LeaderboardData } | null>(null);
  const [resultTable, setResultTable] = useState<TournamentTable | null>(null);
  const [disputeTable, setDisputeTable] = useState<TournamentTable | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('players');
  const [chatMentionCount, setChatMentionCount] = useState(0);
  const [feedExpanded, setFeedExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());

  React.useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    try {
      const data = await apiFetch<TournamentRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}`);
      setRoom(data);
      setLoadFailed(false);
      if (data.tournament.status === 'draft' && data.isCrew) setDirectorMode(true);
      if (!silent) setError(null);
    } catch (e: any) {
      if (!silent) setError(e?.message || 'Could not load tournament.');
      else setLoadFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slug]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => { void load(true); }, 8000);
      return () => clearInterval(t);
    }, [load]),
  );

  const runAction = useCallback(async (action: 'join' | 'withdraw' | 'check_in' | 'publish' | 'pair_next' | 'finish') => {
    if (!user || user.isGuest) {
      (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Signup');
      return;
    }
    setBusy(action);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}`, { method: 'POST', body: JSON.stringify({ action }) });
      void playSound('tile', { force: true });
      await load(true);
    } catch (e: any) {
      if (e?.status === 401) {
        setError('Your session expired. Sign in again to keep playing.');
        (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Login');
      } else {
        setError(e?.message || 'Action failed.');
      }
    } finally { setBusy(null); }
  }, [load, navigation, slug, user]);

  async function confirmAct(action: 'join' | 'withdraw' | 'check_in' | 'publish' | 'pair_next' | 'finish') {
    if (busy) return;
    if (action === 'withdraw') {
      Alert.alert('Withdraw?', 'You will leave this tournament.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Withdraw', style: 'destructive', onPress: () => void runAction(action) },
      ]);
      return;
    }
    if (action === 'finish') {
      Alert.alert('Finish event?', 'This will finalize the event standings.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Finish', style: 'destructive', onPress: () => void runAction(action) },
      ]);
      return;
    }
    if (action === 'pair_next') {
      Alert.alert('Pair next round?', 'This will create pairings for the next round.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Pair round', onPress: () => void runAction(action) },
      ]);
      return;
    }
    void runAction(action);
  }

  async function copyLink() {
    const url = `${API_BASE}/tournaments/${encodeURIComponent(slug)}`;
    await sharePlainText(url, 'Koala tournament', url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1600);
  }

  async function shareCeremony(row: StandingRow | null, trn: TournamentRecord) {
    const line = row
      ? `${trn.name}, finished ${formatStandingRank(row.rank, row.tied)} (${row.entry.wins}W-${row.entry.losses}L, ${formatSpread(row.entry.spread)}) on Koala`
      : `${trn.name} final results on Koala`;
    const url = `${API_BASE}/tournaments/${encodeURIComponent(trn.slug)}`;
    await sharePlainText(`${line}\n${url}`, trn.name, url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  function openTable(tbl: TournamentTable) {
    const isPlayer = Boolean(user && (tbl.playerOneUserId === user.id || tbl.playerTwoUserId === user.id));
    if (tbl.status === 'live' && tbl.gameId) {
      if (isPlayer) navigation.navigate('Game', { gameId: tbl.gameId });
      else navigation.navigate('WatchGame', { gameId: tbl.gameId });
    } else {
      navigation.navigate('TournamentTable', { slug, tableNumber: tbl.tableNumber });
    }
  }

  const t = room?.tournament;
  const myTable = room?.myTable ?? null;
  const myEntry = room?.myEntry ?? null;
  const isCrew = room?.isCrew ?? false;
  const canDirectorControl = isCrew && (room?.myRole === 'host' || room?.myRole === 'director');

  const activeRoundTables = useMemo(() => {
    if (!room || !t) return [];
    return room.tables.filter((tbl) => tbl.roundNumber === t.currentRound);
  }, [room, t]);

  const shownRound = viewRound ?? t?.currentRound ?? 1;
  const maxPairedRound = useMemo(() => {
    if (!room || !t) return 1;
    return Math.max(1, t.currentRound, ...room.tables.map((tbl) => tbl.roundNumber));
  }, [room, t]);

  const shownRoundTables = useMemo(() => {
    if (!room || !t) return [];
    const divId = selectedDivisionId ?? t.divisions[0]?.id;
    return room.tables
      .filter(
        (tbl) =>
          tbl.roundNumber === shownRound &&
          (t.divisions.length <= 1 || !divId || tbl.divisionId === divId),
      )
      .sort((a, b) => a.tableNumber - b.tableNumber);
  }, [room, t, shownRound, selectedDivisionId]);

  const entriesForShownRound = useMemo(() => {
    if (!room) return [];
    const browsingPast = viewRound !== null && t && shownRound < t.currentRound;
    return browsingPast
      ? recomputeEntriesFromTables(room.entries, room.tables.filter((tbl) => tbl.roundNumber <= shownRound), t?.divisions)
      : room.entries;
  }, [room, t, viewRound, shownRound]);

  const entryByUserId = useMemo(
    () => new Map<string, TournamentEntry>((room?.entries ?? []).map((e) => [e.userId, e])),
    [room],
  );

  const currentRoundComplete = useMemo(() => {
    if (!t || activeRoundTables.length === 0) return false;
    return activeRoundTables.every((tbl) => tbl.status === 'recorded');
  }, [activeRoundTables, t]);

  const defaultSurface: RoomTab = useMemo(() => {
    if (!t) return 'tables';
    if (t.status === 'final' || t.status === 'archived') return 'standings';
    if (t.kind === 'arena') return 'tables';
    if (currentRoundComplete) return 'standings';
    return 'tables';
  }, [currentRoundComplete, t]);

  const activeTab: RoomTab = tabChoice ?? (directorMode && isCrew ? 'run' : defaultSurface);

  const myWalkover = useMemo(() => {
    if (!room?.myTable || !t) return null;
    const round = room.rounds.find((r) => r.roundNumber === room.myTable!.roundNumber);
    return walkoverDue({ tournament: t, table: room.myTable, roundPublishedAt: round?.publishedAt ?? null, now: nowTick });
  }, [room, t, nowTick]);

  if (loading && !room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Opening the room…</Text>
      </View>
    );
  }

  if (!room || !t) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.centerTitle}>{loadFailed ? "Can't reach the server" : 'Tournament not found'}</Text>
        <Text style={styles.centerSub}>
          {loadFailed
            ? "The room didn't load. Check your connection and try again."
            : 'This event link may have expired or been removed.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          {loadFailed ? (
            <Pressable style={styles.amberBtn} onPress={() => void load()}>
              <Text style={styles.amberBtnText}>Try again</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.outlineBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.outlineBtnText}>Back to noticeboard</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const finishedCount = activeRoundTables.filter((tbl) => tbl.status === 'recorded').length;
  const activePlayersCount = room.entries.filter(
    (e) => e.status !== 'withdrawn' && e.status !== 'removed' && e.status !== 'waitlisted',
  ).length;
  const hereCount = room.entries.filter((e) => e.status === 'checked_in' || e.status === 'active').length;
  const registeredCount = room.entries.filter(
    (e) => e.status === 'registered' || e.status === 'checked_in' || e.status === 'active' || e.status === 'finished',
  ).length;
  const canCheckIn =
    t.where !== 'online' && room.myEntry?.status === 'registered' && t.currentRound === 0;
  const isChampionState = t.status === 'final' || t.status === 'archived';
  const myStanding = room.standings.find((r) => r.entry.userId === user?.id) ?? null;
  const mySeatIdx =
    room.myTable && user
      ? room.myTable.playerOneUserId === user.id
        ? 0
        : room.myTable.playerTwoUserId === user.id
          ? 1
          : null
      : null;

  const heroNote =
    t.status === 'final'
      ? `Provisional until ${fmtWhen(t.provisionalUntil ?? t.updatedAt)}`
      : t.status === 'archived'
        ? `${room.standings.length} players finished`
        : t.status === 'live' && activeRoundTables.length > 0
          ? t.kind === 'arena'
            ? `${activeRoundTables.length} ${activeRoundTables.length === 1 ? 'table' : 'tables'} played`
            : `Round ${t.currentRound} of ${t.totalRounds} · ${finishedCount}/${activeRoundTables.length} done`
          : t.status === 'checkin'
            ? 'Check-in is open'
            : '';

  const canJoinAsCrew =
    isCrew &&
    (!myEntry || myEntry.status === 'withdrawn' || myEntry.status === 'removed') &&
    (t.status === 'registration' || (t.status === 'live' && t.kind === 'arena'));
  const canWithdraw =
    Boolean(myEntry) && myEntry!.status !== 'withdrawn' && (t.status === 'registration' || t.status === 'live');

  // Single primary baton (web Law 2).
  type Baton = { label: string; action: () => void; tone: 'amber' | 'emerald' | 'slate' };
  let baton: Baton | null = null;
  if (t.status === 'draft' && canDirectorControl) {
    baton = { label: 'Publish event', action: () => void confirmAct('publish'), tone: 'amber' };
  } else if (!(myTable && t.status === 'live' && myTable.status !== 'recorded')) {
    if (
      canDirectorControl &&
      (t.status === 'registration' || (t.status === 'live' && currentRoundComplete && t.currentRound < t.totalRounds))
    ) {
      const nextR = t.currentRound + 1;
      baton = { label: nextR === 1 ? 'Pair round 1' : `Pair round ${nextR}`, action: () => void confirmAct('pair_next'), tone: 'amber' };
    } else if (canDirectorControl && t.status === 'live' && currentRoundComplete && t.currentRound >= t.totalRounds) {
      baton = { label: 'Finish event', action: () => void confirmAct('finish'), tone: 'amber' };
    } else if (
      (!myEntry || myEntry.status === 'withdrawn' || myEntry.status === 'removed') &&
      (t.status === 'registration' || (t.status === 'live' && t.kind === 'arena'))
    ) {
      const full = t.capacity > 0 && room.entries.filter((e) => e.status !== 'withdrawn').length >= t.capacity;
      baton = { label: full ? 'Join waitlist' : 'Join event', action: () => void confirmAct('join'), tone: 'amber' };
    }
  }

  const announcement = latestDirectorAnnouncement(room.feed);
  const standingsRows: StandingRow[] =
    t.divisions.length > 1
      ? computeStandings(entriesForShownRound, selectedDivisionId ?? t.divisions[0].id)
      : viewRound !== null && shownRound < t.currentRound
        ? computeStandings(entriesForShownRound)
        : room.standings;

  const prizePlayerCount = room.entries.filter(
    (e) => e.status !== 'withdrawn' && e.status !== 'removed' && e.status !== 'disqualified' && e.status !== 'invited',
  ).length;

  const tabItems: Array<{ id: RoomTab; label: string }> = [
    { id: 'tables', label: 'Tables' },
    { id: 'standings', label: 'Standings' },
    ...(t.rules?.vegasScoring ? [{ id: 'biggies' as RoomTab, label: 'Biggies' }] : []),
    ...(isCrew ? [{ id: 'run' as RoomTab, label: 'Run sheet' }] : []),
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={colors.gold} />}
        >
          <View style={styles.column}>
            <View style={styles.topRow}>
              <Pressable onPress={() => navigation.goBack()} hitSlop={8}><Text style={styles.backLink}>← Tournaments</Text></Pressable>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                {isCrew ? (
                  <Pressable onPress={() => { setDirectorMode((v) => !v); setTabChoice(null); }} style={[styles.modePill, directorMode && styles.modePillOn]}>
                    <Text style={[styles.modePillText, directorMode && styles.modePillTextOn]}>{directorMode ? 'Director mode' : 'Director'}</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => void copyLink()} hitSlop={8} style={styles.copyBtn}>
                  <Text style={styles.copyBtnText}>{copiedLink ? 'Shared!' : 'Share'}</Text>
                </Pressable>
              </View>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
              </View>
            ) : null}

            {loadFailed ? (
              <View style={styles.reconnectBox}>
                <Text style={styles.reconnectText}>Reconnecting, this room may be out of date.</Text>
                <Pressable onPress={() => void load(true)} hitSlop={6}>
                  <Text style={styles.reconnectBtn}>Retry now</Text>
                </Pressable>
              </View>
            ) : null}

            {announcement ? (
              <View style={styles.announceBanner}>
                <Text style={styles.announceEyebrow}>DIRECTOR ANNOUNCEMENT</Text>
                <Text style={styles.announceTextInline}>{announcement.text}</Text>
                <Text style={styles.announceTime}>{formatRelativeAge(announcement.createdAt, room.now)}</Text>
              </View>
            ) : null}

            {/* State line */}
            {canJoinAsCrew || canWithdraw ? (
              <View style={styles.stateLine}>
                <Text numberOfLines={1} style={styles.stateLineText}>
                  {shownRound !== t.currentRound
                    ? `Viewing round ${shownRound} of ${t.totalRounds}`
                    : heroNote || `${formatEventStateWord(t.status)} · ${formatTournamentSummaryLine(t)}`}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {canJoinAsCrew ? (
                    <Pressable style={[styles.stateLineJoinBtn, !!busy && styles.btnBusy]} disabled={!!busy} onPress={() => void runAction('join')}>
                      <Text style={styles.stateLineJoinText}>Join event</Text>
                    </Pressable>
                  ) : null}
                  {canWithdraw ? (
                    <Pressable disabled={!!busy} onPress={() => void confirmAct('withdraw')}>
                      <Text style={styles.withdrawText}>Withdraw</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Center tabs */}
            {/* Mobile action row (web parity: hero banner retired, actions live here) */}
            {isChampionState || canCheckIn || baton ? (
              <View style={styles.mobileActionRow}>
                {isChampionState ? (
                  <>
                    <Pressable style={[styles.amberBtnInline, styles.flexBtn]} onPress={() => void shareCeremony(myStanding ?? room.champion, t)}>
                      <Text style={styles.amberBtnInlineText}>{copiedShare ? 'Shared!' : 'Share your result'}</Text>
                    </Pressable>
                    <Pressable style={[styles.reportBtnMobile, styles.flexBtn]} onPress={() => navigation.navigate('TournamentReport', { slug })}>
                      <Text style={styles.reportBtnMobileText}>View report</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    {canCheckIn ? (
                      <Pressable style={[styles.emeraldBtn, styles.flexBtn, !!busy && styles.btnBusy]} disabled={!!busy} onPress={() => void runAction('check_in')}>
                        {busy === 'check_in' ? <ActivityIndicator color="#eafff3" /> : <Text style={styles.emeraldBtnText}>I&rsquo;m here</Text>}
                      </Pressable>
                    ) : null}
                    {baton ? (
                      <Pressable
                        style={[
                          styles.bannerCta,
                          styles.flexBtn,
                          baton.tone === 'emerald' ? styles.bannerCtaEmerald : baton.tone === 'slate' ? styles.bannerCtaSlate : styles.bannerCtaAmber,
                          !!busy && styles.btnBusy,
                        ]}
                        disabled={!!busy}
                        onPress={baton.action}
                      >
                        {busy ? (
                          <ActivityIndicator color={baton.tone === 'slate' ? colors.ink : '#181715'} />
                        ) : (
                          <Text style={[styles.bannerCtaText, baton.tone === 'slate' && { color: colors.ink }]}>{baton.label}</Text>
                        )}
                      </Pressable>
                    ) : null}
                  </>
                )}
              </View>
            ) : null}

            <View style={styles.centerPanel}>
              <View style={styles.centerTabs}>
                {tabItems.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setTabChoice(tab.id)}
                      style={styles.centerTabBtn}
                      accessibilityState={active ? { selected: true } : {}}
                    >
                      <Text style={[styles.centerTabText, active && styles.centerTabTextActive]}>{tab.label}</Text>
                      {active ? <View style={styles.centerTabUnderline} /> : null}
                    </Pressable>
                  );
                })}
              </View>

              {t.divisions.length > 1 && activeTab !== 'run' ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
                  {t.divisions.map((div) => {
                    const active = (selectedDivisionId ?? t.divisions[0].id) === div.id;
                    return (
                      <Pressable
                        key={div.id}
                        onPress={() => setSelectedDivisionId(div.id)}
                        style={[styles.divChip, active && styles.divChipActive]}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.divChipText, active && styles.divChipTextActive]}>{div.name}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

            {/* My table strip */}
            {myTable && t.status === 'live' ? (
              myTable.isBye ? (
                <View style={[styles.myTablePanel, styles.myTablePanelBye]}>
                  <TableLedgerRow
                    table={myTable}
                    isMine
                    viewerUserId={user?.id}
                    entryByUserId={entryByUserId}
                    onOpenTable={openTable}
                    onAnalyze={(gameId) => navigation.navigate('Analyzer', { gameId })}
                  />
                </View>
              ) : (
                <View style={styles.myTablePanel}>
                  <View style={styles.myTableHead}>
                    <Text style={styles.myTableEyebrow}>Your table · Round {myTable.roundNumber} · Board {myTable.tableNumber}</Text>
                    <Text style={styles.myTableHeadMeta}>
                      {myTable.status === 'live' ? 'Board live' : myTable.status === 'recorded' ? 'Result filed' : 'Waiting room'}
                      {myTable.lookers.length > 0 ? ` · ${myTable.lookers.length} looking on` : ''}
                    </Text>
                  </View>
                  <View style={styles.myTableSeats}>
                    <SeatInline
                      seat={myTable.seats[0]}
                      liveRating={entryByUserId.get(myTable.seats[0]?.userId ?? '')?.currentRating}
                      styles={styles}
                    />
                    <View style={styles.myTableCenter}>
                      <Text style={styles.myTableCenterLabel}>Table {myTable.tableNumber}</Text>
                      {myTable.scoreSlip ? (
                        <Text style={styles.myTableCenterScore}>{myTable.scoreSlip.p1Score}-{myTable.scoreSlip.p2Score}</Text>
                      ) : null}
                    </View>
                    <SeatInline
                      seat={myTable.seats[1]}
                      liveRating={entryByUserId.get(myTable.seats[1]?.userId ?? '')?.currentRating}
                      styles={styles}
                    />
                  </View>
                  {mySeatIdx !== null &&
                  !myTable.seats[mySeatIdx]?.seatedAt &&
                  myWalkover?.winnerSeat !== null &&
                  myWalkover?.winnerSeat !== undefined &&
                  myWalkover.winnerSeat !== mySeatIdx &&
                  myWalkover.dueAt ? (
                    <View style={styles.walkoverWarn}>
                      <Text style={styles.walkoverWarnText}>
                        Your opponent is seated and waiting. Take your seat within{' '}
                        <Text style={{ fontVariant: ['tabular-nums'] }}>
                          {formatCountdownClock(Math.max(0, myWalkover.dueAt - nowTick))}
                        </Text>{' '}
                        or this table is awarded to them.
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.myTableFoot}>
                    <Text style={styles.myTableFootText}>
                      {myTable.scoreSlip
                        ? `Final · ${formatRelativeAge(myTable.scoreSlip.recordedAt, room.now)}`
                        : myTable.status === 'live'
                          ? 'The board is open. Your clock is running.'
                          : myTable.status === 'set'
                            ? 'Both players seated. Dealing tiles now.'
                            : myTable.status === 'held'
                              ? 'Someone asked for a minute.'
                              : "Take your seat when you're ready."}
                    </Text>
                    <Pressable
                      style={[
                        styles.myTableCta,
                        myTable.status === 'live' ? styles.myTableCtaEmerald : styles.myTableCtaAmber,
                      ]}
                      onPress={() => {
                        void playSound('tile', { force: true });
                        if (myTable.status === 'live' && myTable.gameId) {
                          navigation.navigate('Game', { gameId: myTable.gameId });
                        } else {
                          navigation.navigate('TournamentTable', { slug, tableNumber: myTable.tableNumber });
                        }
                      }}
                    >
                      <Text style={styles.myTableCtaText}>
                        {myTable.status === 'live' ? 'Return to table' : myTable.status === 'recorded' ? 'See table' : 'Take your seat'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )
            ) : null}

              {activeTab === 'run' && isCrew && room.myRole ? (
                <DirectorPanel
                  room={room}
                  myRole={room.myRole}
                  onRefresh={() => load(true)}
                  onOpenScoreSheet={(tbl) => setResultTable(tbl)}
                  onFinish={() => void confirmAct('finish')}
                  onPublish={() => void confirmAct('publish')}
                  navigation={navigation}
                />
              ) : activeTab === 'biggies' ? (
                <VegasLeaderboard
                  slug={slug}
                  viewerUserId={user?.id}
                  onSelectPlayer={(player, data) => setVegasSel({ player, data })}
                />
              ) : activeTab === 'standings' ? (
                <View>
                  {viewRound !== null && shownRound < t.currentRound ? (
                    <View style={styles.viewingNote}>
                      <Text style={styles.viewingNoteText}>Standings after round {shownRound}, from recorded results</Text>
                      <Pressable onPress={() => setViewRound(null)} hitSlop={6}>
                        <Text style={styles.viewingNoteLink}>Back to now</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  <StandingsList
                    rows={standingsRows}
                    viewerUserId={user?.id}
                    isComplete={t.status === 'final' || t.status === 'archived'}
                    onOpenScorecard={setScoreRow}
                  />
                </View>
              ) : (
                <View>
                  {shownRound !== t.currentRound ? (
                    <View style={styles.viewingNote}>
                      <Text style={styles.viewingNoteText}>Looking back at round {shownRound}</Text>
                      <Pressable onPress={() => setViewRound(null)} hitSlop={6}>
                        <Text style={styles.viewingNoteLink}>back to round {t.currentRound}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {shownRoundTables.length === 0 ? (
                    <View style={styles.emptyTablesPanel}>
                      <View style={styles.rowBetweenWrap}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.emptyTablesTitle}>
                            {t.capacity > 0
                              ? `${activePlayersCount} of ${t.capacity} players registered`
                              : `${activePlayersCount} player${activePlayersCount === 1 ? '' : 's'} registered`}
                          </Text>
                          <Text style={styles.emptyTablesSub}>
                            {shownRound !== t.currentRound
                              ? `No tables were paired in round ${shownRound}.`
                              : t.kind === 'arena'
                                ? 'Tables appear here as players match in the arena lobby.'
                                : t.status === 'registration' || t.status === 'draft' || t.status === 'checkin'
                                  ? "Round 1 isn't paired yet. Pairings appear here once the director opens the round."
                                  : 'No active tables in this round yet.'}
                          </Text>
                        </View>
                        <View style={styles.liveRoomPill}>
                          <View style={styles.liveRoomDot} />
                          <Text style={styles.liveRoomText}>Live room</Text>
                        </View>
                      </View>
                      {room.entries.length > 0 ? (
                        <View style={styles.enteredChips}>
                          {room.entries
                            .filter((e) => e.status !== 'withdrawn' && e.status !== 'removed')
                            .map((e) => (
                              <View key={e.id} style={styles.enteredChip}>
                                <PlayerAvatar src={e.avatarUrl} name={e.name} size={22} />
                                <Text style={styles.enteredChipText}>@{e.handle}</Text>
                              </View>
                            ))}
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <View>
                      <View style={styles.tablesHeadRow}>
                        <Text style={[styles.tablesHeadText, { flex: 1 }]}>Players</Text>
                        <Text style={[styles.tablesHeadText, { width: 54, textAlign: 'center' }]}>W/L</Text>
                        <Text style={[styles.tablesHeadText, { width: 50, textAlign: 'right' }]}>Score</Text>
                        <Text style={{ width: 88 }} />
                      </View>
                      {shownRoundTables.map((tbl) => (
                        <TableLedgerRow
                          key={tbl.id}
                          table={tbl}
                          isMine={room.myTable?.id === tbl.id}
                          viewerUserId={user?.id}
                          entryByUserId={entryByUserId}
                          showDirectorEdit={
                            directorMode &&
                            shownRound === t.currentRound &&
                            isCrew &&
                            room.myRole !== 'steward' &&
                            !tbl.isBye
                          }
                          onOpenScoreSheet={(target) => setResultTable(target)}
                          onOpenDispute={(target) => setDisputeTable(target)}
                          onOpenTable={openTable}
                          onAnalyze={(gameId) => navigation.navigate('Analyzer', { gameId })}
                        />
                      ))}
                    </View>
                  )}
                </View>
              )}

              {/* Round bar */}
              {t.totalRounds > 0 ? (
                <View style={styles.roundBar}>
                  <Pressable
                    style={styles.roundBarSide}
                    disabled={shownRound <= 1}
                    onPress={() => setViewRound(shownRound - 1)}
                    accessibilityLabel="Previous round"
                  >
                    <View style={[styles.roundBarCircle, shownRound <= 1 && { opacity: 0.4 }]}>
                      <Text style={styles.roundBarChevron}>‹</Text>
                    </View>
                    {shownRound > 1 ? (
                      <Text style={styles.roundBarSideLabel}>Round {shownRound - 1}</Text>
                    ) : null}
                  </Pressable>
                  <View style={styles.roundBarCenter}>
                    <Text style={styles.roundBarCenterTitle}>Round {shownRound}</Text>
                    <Text style={styles.roundBarCenterSub}>
                      {shownRoundTables.length} table{shownRoundTables.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.roundBarSide, { justifyContent: 'flex-end' }]}
                    disabled={shownRound >= maxPairedRound}
                    onPress={() => setViewRound(shownRound + 1)}
                    accessibilityLabel="Next round"
                  >
                    {shownRound < maxPairedRound ? (
                      <Text style={styles.roundBarNextLabel}>Round {shownRound + 1}</Text>
                    ) : null}
                    <View style={[styles.roundBarCircle, shownRound >= maxPairedRound && { opacity: 0.4 }]}>
                      <Text style={styles.roundBarChevron}>›</Text>
                    </View>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* Players / Room / Chat rail */}
            <View style={styles.railPanel}>
              <Pressable onPress={() => navigation.goBack()} hitSlop={6} style={styles.railBackRow}>
                <Text style={styles.railBackText}>‹ All tournaments</Text>
              </Pressable>
              <View style={styles.railTabs}>
                {([
                  { id: 'players' as LeftTab, label: 'Players' },
                  { id: 'room' as LeftTab, label: 'Room' },
                  { id: 'chat' as LeftTab, label: 'Chat' },
                ]).map((tab) => {
                  const active = leftTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setLeftTab(tab.id)}
                      style={styles.railTabBtn}
                      accessibilityState={active ? { selected: true } : {}}
                    >
                      <Text style={[styles.railTabText, active && styles.railTabTextActive]}>{tab.label}</Text>
                      {tab.id === 'chat' && chatMentionCount > 0 ? (
                        <View style={styles.mentionBadge}>
                          <Text style={styles.mentionBadgeText}>{chatMentionCount > 9 ? '9+' : chatMentionCount}</Text>
                        </View>
                      ) : null}
                      {active ? <View style={styles.railTabUnderline} /> : null}
                    </Pressable>
                  );
                })}
              </View>

              {leftTab === 'players' ? (
                <View>
                  <View style={styles.playersHead}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={styles.playersHeadName}>{t.name}</Text>
                      {t.rules?.vegasScoring ? (
                        <View style={styles.vegasPill}><Text style={styles.vegasPillText}>VEGAS</Text></View>
                      ) : null}
                    </View>
                    <Text style={styles.playersHeadCount}>{activePlayersCount} players</Text>
                  </View>
                  {t.divisions.map((div) => {
                    const members = room.entries.filter(
                      (e) => e.divisionId === div.id && e.status !== 'withdrawn' && e.status !== 'removed',
                    );
                    return (
                      <View key={div.id}>
                        <View style={styles.divisionHead}>
                          <Text style={styles.divisionHeadName}>{div.name}</Text>
                          <Text style={styles.divisionHeadCount}>{members.length}</Text>
                        </View>
                        {members.length === 0 ? (
                          <Text style={styles.emptyPad}>No players yet.</Text>
                        ) : (
                          members.map((e) => {
                            const eventDone = t.status === 'final' || t.status === 'archived';
                            const here = !eventDone && (e.status === 'checked_in' || e.status === 'active');
                            const statusLabel = eventDone
                              ? 'Finished'
                              : e.status === 'finished'
                                ? 'Finished'
                                : e.status === 'no_show'
                                  ? 'No-show'
                                  : e.status === 'waitlisted'
                                    ? 'Waitlist'
                                    : e.status === 'invited'
                                      ? 'Invited'
                                      : here
                                        ? 'Here'
                                        : 'Entered';
                            const statusColor =
                              here
                                ? colors.emeraldInk
                                : e.status === 'no_show'
                                  ? colors.crimsonInk
                                  : colors.muted2;
                            return (
                              <View key={e.id} style={styles.playerRow}>
                                <PlayerAvatar src={e.avatarUrl} name={e.name} size={32} onPress={e.userId && !e.userId.startsWith('walkin_') ? () => navigation.navigate('PublicProfile', { handle: e.handle }) : undefined} />
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                    <Text numberOfLines={2} style={styles.playerHandle} onPress={e.userId && !e.userId.startsWith('walkin_') ? () => navigation.navigate('PublicProfile', { handle: e.handle }) : undefined}>{wrapHandle(`@${e.handle}`)}</Text>
                                    {e.countryCode ? <CountryFlag code={e.countryCode} size={10} /> : null}
                                    <PlayerFlair isFoundingPlayer={e.isFoundingPlayer} highestBadgeId={e.highestBadgeId} badgeSize={15} foundingSize={15} />
                                  </View>
                                  <Text style={styles.playerRating}>
                                    {e.currentRating !== undefined && e.currentRating !== e.rating
                                      ? `${e.currentRating} (${e.currentRating > e.rating ? '+' : ''}${e.currentRating - e.rating})`
                                      : e.rating}
                                  </Text>
                                </View>
                                <Text style={[styles.playerStatus, { color: statusColor }]}>{statusLabel}</Text>
                              </View>
                            );
                          })
                        )}
                      </View>
                    );
                  })}
                </View>
              ) : leftTab === 'chat' ? (
                <View style={{ height: 460 }}>
                  <TournamentChat
                    slug={slug}
                    messages={room.chat ?? []}
                    isCrew={isCrew}
                    canModerate={room.myRole === 'host' || room.myRole === 'director'}
                    onChanged={() => void load(true)}
                    onUnreadChange={setChatMentionCount}
                    onOpenProfile={(handle) => navigation.navigate('PublicProfile', { handle })}
                  />
                </View>
              ) : (
                <View>
                  <View style={styles.feedHead}>
                    <Text style={styles.feedHeadLabel}>Room feed</Text>
                    {room.feed.length > 8 ? (
                      <Pressable onPress={() => setFeedExpanded((v) => !v)} hitSlop={6}>
                        <Text style={styles.feedToggle}>{feedExpanded ? 'Show recent' : `Show all (${room.feed.length})`}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {room.feed.length === 0 ? (
                    <Text style={styles.emptyPad}>Room opened. Score slips and round announcements appear here.</Text>
                  ) : (
                    [...room.feed].slice(feedExpanded ? -30 : -10).reverse().map((item) => (
                      <View key={item.id} style={styles.feedRow}>
                        <Text style={styles.feedText}>{item.text}</Text>
                        <Text style={styles.feedMeta}>{formatRelativeAge(item.createdAt, room.now)}</Text>
                      </View>
                    ))
                  )}
                </View>
              )}

              <View style={styles.railFoot}>
                <Text style={styles.railFootText}>
                  {isChampionState ? `${room.standings.length} finished` : `${hereCount} here · ${activePlayersCount} entered`}
                </Text>
                <Text style={styles.railFootText}>
                  {isChampionState ? formatEventStateWord(t.status) : `Round ${Math.max(1, t.currentRound)} of ${t.totalRounds}`}
                </Text>
              </View>
            </View>

            {/* About rail */}
            <View style={styles.aboutPanel}>
              <View style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
                <View style={styles.aboutTitleRow}>
                  <View style={[styles.aboutDot, { backgroundColor: eventStatusDot(t.status) }]} />
                  <Text style={styles.aboutName}>{t.name}</Text>
                  {t.rules?.vegasScoring ? (
                    <View style={styles.vegasPillBig}><Text style={styles.vegasPillBigText}>VEGAS SCORING</Text></View>
                  ) : null}
                </View>
                <Text style={styles.aboutStateLine}>
                  {formatEventStateWord(t.status)} · {formatTournamentSummaryLine(t)}
                </Text>
                <View style={styles.aboutHostLine}>
                  <Text style={styles.aboutHostText}>Hosted by </Text>
                  <Pressable onPress={() => navigation.navigate('DirectorProfile', { handle: t.hostHandle })} hitSlop={6}>
                    <Text style={styles.aboutLink}>@{t.hostHandle}</Text>
                  </Pressable>
                  {t.clubSlug && t.clubName ? (
                    <>
                      <Text style={styles.aboutHostText}> for </Text>
                      <Pressable onPress={() => navigation.navigate('ClubDetail', { slug: t.clubSlug! })} hitSlop={6}>
                        <Text style={styles.aboutLink}>{t.clubName}</Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
                <Text style={styles.aboutSectionLabel}>About this event</Text>
                {t.description ? (
                  <Text style={styles.aboutDesc}>{t.description}</Text>
                ) : (
                  <Text style={styles.aboutDescEmpty}>No notes from the host yet.</Text>
                )}
              </View>
              <View style={styles.aboutRows}>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutRowLabel}>Lexicon</Text>
                  <View style={styles.lexBadge}><Text style={styles.lexBadgeText}>{t.rules.dictionary === 'NWL23' ? 'NWL23' : 'CSW24'}</Text></View>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutRowLabel}>Clock</Text>
                  <Text style={styles.aboutRowValue}>
                    {t.rules.minutesPerSide} min{t.rules.incrementSec ? ` + ${t.rules.incrementSec}s` : ''}
                  </Text>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutRowLabel}>Challenge</Text>
                  <Text style={styles.aboutRowValue}>{formatChallengeRuleShort(t.rules.challengeRule)}</Text>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutRowLabel}>Players</Text>
                  <Text style={styles.aboutRowValue}>
                    {t.capacity > 0 ? `${activePlayersCount} of ${t.capacity}` : `${activePlayersCount} player${activePlayersCount === 1 ? '' : 's'}`}
                  </Text>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutRowLabel}>Report</Text>
                  <Pressable onPress={() => navigation.navigate('TournamentReport', { slug })} hitSlop={6}>
                    <Text style={styles.aboutLink}>View report</Text>
                  </Pressable>
                </View>
                <View style={styles.aboutRow}>
                  <Text style={styles.aboutRowLabel}>Share</Text>
                  <Pressable onPress={() => void copyLink()} hitSlop={6}>
                    <Text style={styles.aboutRowLink}>{copiedLink ? 'Shared!' : 'Share room link'}</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {t.prizes ? (
              <PrizePoolCard
                prizes={t.prizes}
                playerCount={prizePlayerCount}
                capacity={t.capacity}
                standings={room.standings}
                isFinal={t.status === 'final' || t.status === 'archived'}
              />
            ) : null}

            <VerticalRoundLedger t={t} rounds={room.rounds} tablesCount={room.tables.length} />

            <View style={{ height: 20 }} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {vegasSel ? (
        <PlayerBiggiesModal
          player={vegasSel.player}
          data={vegasSel.data}
          onClose={() => setVegasSel(null)}
        />
      ) : null}
      {scoreRow ? (
        <ScorecardModal
          row={scoreRow}
          tables={room.tables}
          totalRounds={shownRound}
          divisions={t.divisions}
          onClose={() => setScoreRow(null)}
        />
      ) : null}
      {resultTable && user && room.myRole ? (
        <ResultSheetModal
          slug={slug}
          table={resultTable}
          viewerUserId={user.id}
          viewerRole={room.myRole}
          onClose={() => setResultTable(null)}
          onSaved={() => {
            setResultTable(null);
            void load(true);
          }}
        />
      ) : null}
      {disputeTable ? (
        <DisputeModal
          slug={slug}
          table={disputeTable}
          onClose={() => setDisputeTable(null)}
          onSaved={() => {
            setDisputeTable(null);
            void load(true);
          }}
        />
      ) : null}
    </View>
  );
}

function withAlpha(hex: string, alpha: number): string {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
    muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
    centerTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, textAlign: 'center' },
    centerSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 19 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
    backLink: { color: colors.muted, fontSize: 14, fontFamily: fonts.bold },
    copyBtn: { minHeight: 34, paddingHorizontal: 12, borderRadius: 9, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
    copyBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    modePill: { minHeight: 34, paddingHorizontal: 12, borderRadius: 9, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
    modePillOn: { backgroundColor: 'rgba(245,184,0,0.12)', borderColor: 'rgba(245,184,0,0.35)' },
    modePillText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    modePillTextOn: { color: colors.goldInk },
    btnBusy: { opacity: 0.5 },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.35)', backgroundColor: 'rgba(224,62,82,0.08)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    reconnectBox: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      borderRadius: 10, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
      backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 14, paddingVertical: 10,
    },
    reconnectText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, flex: 1 },
    reconnectBtn: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.extraBold, textDecorationLine: 'underline' },
    announceBanner: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8,
      borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)',
      backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 14, paddingVertical: 10,
    },
    announceEyebrow: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.8 },
    announceTextInline: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1, lineHeight: 18 },
    announceTime: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.regular, opacity: 0.8 },
    banner: { borderRadius: 14, borderWidth: 1, padding: 20, overflow: 'hidden' },
    bannerInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    bannerIconWrap: {
      width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.1)',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    },
    bannerIconWrapChampion: { width: 72, height: 72, borderRadius: 0, backgroundColor: 'transparent', borderWidth: 0 },
    bannerIconGlyph: { color: '#f2c14e', fontSize: 22, fontFamily: fonts.extraBold },
    bannerLabel: { fontSize: 11.5, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
    bannerTitle: { fontSize: 24, fontFamily: fonts.extraBold, letterSpacing: -0.3, marginTop: 2, lineHeight: 28 },
    bannerSub: { fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 20, marginTop: 4 },
    bannerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 16 },
    bannerCta: { minHeight: 46, paddingHorizontal: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4 },
    bannerCtaAmber: { backgroundColor: colors.gold, borderBottomColor: colors.goldEdge },
    bannerCtaEmerald: { backgroundColor: '#229968', borderBottomColor: '#187a53' },
    bannerCtaSlate: { backgroundColor: colors.surface3, borderBottomColor: colors.surface4, borderWidth: 1, borderColor: colors.line },
    bannerCtaText: { color: '#181715', fontSize: 13.5, fontFamily: fonts.extraBold },
    mobileActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
    reportBtnMobile: { minHeight: 40, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
    reportBtnMobileText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.bold },
    emeraldBtn: { minHeight: 44, paddingHorizontal: 20, borderRadius: 12, backgroundColor: '#229968', borderBottomWidth: 4, borderBottomColor: '#187a53', alignItems: 'center', justifyContent: 'center' },
    emeraldBtnText: { color: '#eafff3', fontSize: 13.5, fontFamily: fonts.extraBold },
    bannerPillOnDark: { borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 14, paddingVertical: 6 },
    bannerPillOnDarkText: { color: '#f8f4e8', fontSize: 12.5, fontFamily: fonts.bold },
    championPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 14, paddingVertical: 6 },
    championPillText: { color: '#2a1e05', fontSize: 12.5, fontFamily: fonts.extraBold },
    amberBtnInline: { minHeight: 38, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.surface3, borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center' },
    amberBtnInlineText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    flexBtn: { flexGrow: 1 },
    reportBtn: { minHeight: 38, paddingHorizontal: 16, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
    reportBtnText: { color: '#2a1e05', fontSize: 12.5, fontFamily: fonts.bold },
    bannerProgressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 5, backgroundColor: 'rgba(0,0,0,0.15)' },
    bannerProgressFill: { height: '100%', backgroundColor: '#e7c65a' },
    stateLine: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 8,
    },
    stateLineText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold, flex: 1 },
    stateLineJoinBtn: { minHeight: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
    stateLineJoinText: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold },
    withdrawText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.medium, paddingHorizontal: 8 },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    amberBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },
    outlineBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    outlineBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },

    railPanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    railBackRow: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    railBackText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    railTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 8 },
    railTabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', position: 'relative' },
    railTabText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    railTabTextActive: { color: colors.ink },
    railTabUnderline: { position: 'absolute', left: 24, right: 24, bottom: 0, height: 3, borderRadius: 2, backgroundColor: colors.gold },
    mentionBadge: {
      position: 'absolute', top: 4, right: 10, minWidth: 16, height: 16, borderRadius: 8,
      backgroundColor: colors.crimsonInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    },
    mentionBadgeText: { color: '#fff', fontSize: 9, fontFamily: fonts.extraBold },
    playersHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
    playersHeadName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flexShrink: 1 },
    playersHeadCount: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold },
    vegasPill: { borderRadius: 999, backgroundColor: '#F1D100', paddingHorizontal: 8, paddingVertical: 2 },
    vegasPillText: { color: '#000', fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 1.2 },
    divisionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.rail },
    divisionHeadName: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
    divisionHeadCount: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    emptyPad: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, paddingHorizontal: 16, paddingVertical: 14, lineHeight: 18 },
    playerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    playerHandle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, flexShrink: 1 },
    playerRating: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 1, fontVariant: ['tabular-nums'] },
    playerStatus: { fontSize: 11, fontFamily: fonts.bold, flexShrink: 0 },
    feedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
    feedHeadLabel: { color: colors.muted2, fontSize: 12, fontFamily: fonts.extraBold },
    feedToggle: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },
    feedRow: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line },
    feedText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
    feedMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
    railFoot: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.rail,
    },
    railFootText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    myTablePanel: { borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)', backgroundColor: colors.surface, padding: 16 },
    myTablePanelBye: { padding: 0, overflow: 'hidden' },
    myTableHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    myTableEyebrow: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
    myTableHeadMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
    myTableSeats: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
    myTableCenter: { alignItems: 'center', minWidth: 64 },
    myTableCenterLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, textAlign: 'center' },
    myTableCenterScore: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.extraBold, marginTop: 2, fontVariant: ['tabular-nums'] },
    seatInline: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
    seatInlineEmpty: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
    seatInlineEmptyText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
    seatInlineHandle: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.bold, flexShrink: 1 },
    seatInlineRating: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 1, fontVariant: ['tabular-nums'] },
    walkoverWarn: { marginTop: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)', backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 12, paddingVertical: 8 },
    walkoverWarnText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, lineHeight: 17 },
    myTableFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
    myTableFootText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, flex: 1, lineHeight: 18 },
    myTableCta: { minHeight: 42, paddingHorizontal: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4 },
    myTableCtaAmber: { backgroundColor: colors.gold, borderBottomColor: colors.goldEdge },
    myTableCtaEmerald: { backgroundColor: '#229968', borderBottomColor: '#187a53' },
    myTableCtaText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },

    centerPanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    centerTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 8 },
    centerTabBtn: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', position: 'relative', paddingHorizontal: 4 },
    centerTabText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    centerTabTextActive: { color: colors.ink },
    centerTabUnderline: { position: 'absolute', left: 16, right: 16, bottom: 0, height: 3, borderRadius: 2, backgroundColor: colors.gold },
    divChip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 6, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    divChipActive: { borderColor: colors.gold },
    divChipText: { color: colors.ink, fontSize: 14, fontFamily: fonts.regular },
    divChipTextActive: { color: colors.ink, fontFamily: fonts.bold },
    viewingNote: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
    viewingNoteText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.medium },
    viewingNoteLink: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.medium, textDecorationLine: 'underline' },
    emptyTablesPanel: { margin: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
    rowBetweenWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    emptyTablesTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
    emptyTablesSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 4, lineHeight: 19 },
    liveRoomPill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    liveRoomDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.emeraldInk },
    liveRoomText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
    enteredChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16 },
    enteredChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.wash, paddingVertical: 4, paddingLeft: 4, paddingRight: 10 },
    enteredChipText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.medium },
    tablesHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    tablesHeadText: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold },
    ledgerRow: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
    ledgerRowMine: { backgroundColor: 'rgba(245,184,0,0.06)' },
    ledgerRowDisputed: { backgroundColor: 'rgba(224,62,82,0.05)' },
    ledgerHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    ledgerHeadLeft: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    ledgerTableNo: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    ledgerStatusWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ledgerDot: { width: 6, height: 6, borderRadius: 3 },
    ledgerStatusText: { fontSize: 11.5, fontFamily: fonts.medium },
    rematchText: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold },
    ledgerHeadActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    ledgerActionBtn: { borderRadius: 5, borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 10, paddingVertical: 5 },
    ledgerActionBtnText: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.bold },
    disputeLink: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },
    analyzeBtn: { borderRadius: 5, borderWidth: 1, borderColor: colors.goldInk, paddingHorizontal: 10, paddingVertical: 5 },
    analyzeBtnText: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold },
    openTableLink: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold },
    ledgerSeatRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ledgerSeatName: { color: colors.ink2, fontSize: 15, fontFamily: fonts.bold },
    ledgerSeatWin: { color: colors.ink },
    ledgerSeatSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular },
    wonPill: { borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.15)', paddingHorizontal: 6, paddingVertical: 1 },
    wonPillText: { color: colors.goldInk, fontSize: 10, fontFamily: fonts.extraBold },
    firstPill: { borderRadius: 999, backgroundColor: 'rgba(34,153,104,0.15)', paddingHorizontal: 6, paddingVertical: 1 },
    firstPillText: { color: colors.emeraldInk, fontSize: 10, fontFamily: fonts.extraBold },
    ledgerEntryWL: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
    ledgerScore: { color: colors.ink2, fontSize: 15, fontFamily: fonts.medium, width: 36, textAlign: 'right', fontVariant: ['tabular-nums'] },
    ledgerScoreWin: { color: colors.goldInk, fontFamily: fonts.extraBold },
    lookersText: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 4 },
    byeRowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    roundBar: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderTopColor: colors.line, minHeight: 60 },
    roundBarSide: { width: '34%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
    roundBarCircle: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
    roundBarChevron: { color: colors.ink, fontSize: 17, fontFamily: fonts.bold, lineHeight: 19 },
    roundBarSideLabel: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold },
    roundBarNextLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
    roundBarCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.rail, paddingHorizontal: 8 },
    roundBarCenterTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    roundBarCenterSub: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.bold, marginTop: 2 },

    standingsEmpty: { margin: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 24, alignItems: 'center' },
    standingsEmptyIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
    standingsEmptyTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, marginTop: 12 },
    standingsEmptySub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 4, textAlign: 'center' },
    provisionalNote: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, paddingHorizontal: 16, paddingTop: 12 },
    standingsPanel: { margin: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    standingsHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    standingsHeadText: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
    standingsColBorder: { borderLeftWidth: 1, borderLeftColor: colors.line, paddingLeft: 6 },
    standingsRowMeBg: { backgroundColor: 'rgba(245,184,0,0.06)' },
    standingsRow: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line, minHeight: 48 },
    medal: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, alignSelf: 'center' },
    medalText: { fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    rankPlain: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'], textAlign: 'center', minWidth: 24, alignSelf: 'center' },
    standingPlayerCell: { flex: 1, justifyContent: 'center', paddingRight: 8, minWidth: 0 },
    standingHandle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, flexShrink: 1 },
    standingNum: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'], alignSelf: 'center' },
    standingSpread: { fontSize: 13, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], alignSelf: 'center' },
    drawsText: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
    chevron: { color: colors.muted2, fontSize: 13, width: 20, textAlign: 'center', alignSelf: 'center' },
    chevronOpen: { transform: [{ rotate: '180deg' }] },
    standingExpanded: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.rail },
    tiebreakText: { color: colors.ink3, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
    tiebreakSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 4, lineHeight: 18 },
    fullScorecardBtn: { marginTop: 10, minHeight: 36, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.surface3, borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
    fullScorecardBtnText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },

    aboutPanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    aboutTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    aboutDot: { width: 8, height: 8, borderRadius: 4 },
    aboutName: { color: colors.ink, fontSize: 23, fontFamily: fonts.extraBold, lineHeight: 27, flexShrink: 1 },
    vegasPillBig: { borderRadius: 999, backgroundColor: '#F1D100', paddingHorizontal: 10, paddingVertical: 4 },
    vegasPillBigText: { color: '#000', fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.4 },
    aboutStateLine: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 4 },
    aboutHostLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginTop: 8 },
    aboutHostText: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular },
    aboutLink: { color: colors.goldInk, fontSize: 13.5, fontFamily: fonts.bold, textDecorationLine: 'underline' },
    aboutSectionLabel: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold, marginTop: 20 },
    aboutDesc: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 21, marginTop: 8 },
    aboutDescEmpty: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, marginTop: 8 },
    aboutRows: { borderTopWidth: 1, borderTopColor: colors.line },
    aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    aboutRowLabel: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
    aboutRowValue: { color: colors.ink, fontSize: 13, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
    aboutRowLink: { color: colors.ink, fontSize: 13, fontFamily: fonts.medium, textDecorationLine: 'underline' },
    lexBadge: { borderRadius: 5, backgroundColor: colors.wash, paddingHorizontal: 6, paddingVertical: 2 },
    lexBadgeText: { color: colors.ink3, fontSize: 10.5, fontFamily: fonts.bold },

    ledgerPanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    ledgerPanelHead: { paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
    ledgerPanelHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
    ledgerPanelTitle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
    ledgerPanelCount: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
    ledgerPanelBody: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, paddingHorizontal: 20, paddingVertical: 14, lineHeight: 19 },
    ledgerPanelFoot: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, paddingHorizontal: 20, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, fontVariant: ['tabular-nums'] },
    ledgerRoundRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    ledgerRoundRowCurrent: { backgroundColor: 'rgba(34,153,104,0.06)' },
    ledgerRoundName: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular },
    ledgerRoundState: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },

    overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 55, justifyContent: 'flex-end' },
    backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
    modalCard: {
      width: '100%', maxHeight: '92%', borderTopLeftRadius: 20, borderTopRightRadius: 20,
      borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    },
    modalHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
    modalTitle: { color: colors.ink, fontSize: 19, fontFamily: fonts.extraBold },
    modalTitleArea: { flex: 1, minWidth: 0 },
    modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    modalTitleText: { color: colors.ink, fontSize: 19, fontFamily: fonts.extraBold },
    modalSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2 },
    modalClose: { width: 40, height: 40, borderRadius: 999, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    modalCloseText: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
    scoreStatsRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: withAlpha(colors.rail, 0.6), paddingHorizontal: 8, paddingVertical: 12 },
    scoreStatCell: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 4 },
    scoreStatLabel: { color: colors.muted2, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.2, textTransform: 'uppercase' },
    scoreStatValue: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginTop: 2, fontVariant: ['tabular-nums'] },
    scoreHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    scoreHeadText: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
    scoreRowsScroll: { maxHeight: 320 },
    scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
    scoreCellRnd: { width: 26, textAlign: 'right', color: colors.muted, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    scoreCellOpp: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 13.5, fontFamily: fonts.medium },
    scoreCellResult: { width: 54, alignItems: 'center' },
    scoreCellScore: { flex: 1, minWidth: 84, textAlign: 'right', color: colors.ink2, fontSize: 12.5, fontVariant: ['tabular-nums'] },
    scoreCellSpread: { width: 46, textAlign: 'right', color: colors.muted, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    resultByeText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
    resultLabelText: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, textAlign: 'center' },
    resultPill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignItems: 'center', justifyContent: 'center', minWidth: 44 },
    resultPillWin: { backgroundColor: 'rgba(34,153,104,0.2)' },
    resultPillLoss: { backgroundColor: 'rgba(224,62,82,0.15)' },
    resultPillDraw: { backgroundColor: colors.wash },
    resultPillText: { fontSize: 10.5, fontFamily: fonts.extraBold },
    resultQualifier: { color: colors.muted2, fontSize: 9.5, fontFamily: fonts.regular, marginTop: 2 },
    scoreFoot: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line },
    scoreFootGold: { backgroundColor: 'rgba(245,184,0,0.06)' },
    scoreFootText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17 },
    bestWordText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 4 },
    bestWordWord: { fontFamily: fonts.extraBold, letterSpacing: 0.6 },
    bestWordPts: { fontFamily: fonts.extraBold, color: colors.goldInk, fontVariant: ['tabular-nums'] },
  });
}
