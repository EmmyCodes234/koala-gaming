import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { CloseIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { TournamentChat } from '@/components/TournamentChat';
import { playSound } from '@/lib/sounds';
import {
  DEAL_COUNTDOWN_MS, formatCountdownClock, formatRelativeAge, isSeatOnline,
  type TableSeat, type TournamentChatItem, type TournamentFeedItem, type TournamentRecord, type TournamentTable,
} from '@/lib/tournaments';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentTable'>;

interface WaitingRoomSnapshot {
  now: number;
  tournament: TournamentRecord;
  table: TournamentTable;
  mySeatIndex: 0 | 1 | null;
  isLooker: boolean;
  dealRemainingMs: number | null;
  holdRemainingMs: number | null;
  nudgeCooldownMs: number;
  announcement: TournamentFeedItem | null;
  chat: TournamentChatItem[];
  walkoverDueAt: number | null;
  walkoverForMe: boolean;
  walkoverAgainstMe: boolean;
}

type TableAction = 'seat' | 'leave_seat' | 'hold' | 'nudge' | 'escalate' | 'look_on' | 'heartbeat';

function SeatSlot({
  seat, isYou, now, onTakeSeat,
}: {
  seat: TableSeat | undefined;
  isYou: boolean;
  now: number;
  onTakeSeat?: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const seated = Boolean(seat?.seatedAt);
  const online = isSeatOnline(seat, now);
  return (
    <View style={[styles.seatCard, seated ? styles.seatCardSeated : styles.seatCardEmpty]}>
      {seat ? (
        <>
          <View style={[styles.seatAvatarTile, seated && styles.seatAvatarTileSeated]}>
            <PlayerAvatar src={seat.avatarUrl} name={seat.handle} size={38} />
          </View>
          <View style={styles.seatNameRow}>
            <Text numberOfLines={1} style={styles.seatName}>@{seat.handle}{isYou ? ' (you)' : ''}</Text>
            {seat.countryCode ? <CountryFlag code={seat.countryCode} size={11} /> : null}
          </View>
          <Text style={styles.seatRating}>{seat.rating}</Text>
          <View style={styles.seatStatusRow}>
            {seated ? <View style={styles.seatDot} /> : null}
            <Text style={styles.seatStatusText}>
              {seated
                ? 'Seated'
                : online
                  ? 'In the room'
                  : seat.lastSeenAt
                    ? `Last seen ${formatRelativeAge(seat.lastSeenAt, now)}`
                    : 'Not seated yet'}
            </Text>
          </View>
          {isYou && !seated && onTakeSeat ? (
            <Text style={styles.seatHint}>You can take this seat below.</Text>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.openSeatTitle}>Open seat</Text>
          <Text style={styles.openSeatSub}>Waiting for a player</Text>
        </>
      )}
    </View>
  );
}

export function TournamentTableScreen({ navigation, route }: Props) {
  const { slug, tableNumber } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const bootSnap = useMemo(
    () => getCachedApi<WaitingRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}/tables/${tableNumber}`, { maxAgeMs: 60_000 }),
    [slug, tableNumber],
  );
  const [snap, setSnap] = useState<WaitingRoomSnapshot | null>(() => bootSnap);
  const [loading, setLoading] = useState(() => !bootSnap);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const autoSeatedRef = useRef(false);
  const redirectedGameIdRef = useRef<string | null>(null);
  const beatInFlightRef = useRef(false);
  const snapRef = useRef<WaitingRoomSnapshot | null>(null);
  snapRef.current = snap;

  const fetchSnapshot = useCallback(async () => {
    try {
      const data = await apiFetch<WaitingRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}/tables/${tableNumber}`);
      setSnap(data);
      setLoadFailed(false);
      setNow(Date.now());
    } catch (e: any) {
      if (e?.status === 404) setError('Table not found.');
      else if (e?.status === 401) {
        setError('Your session expired. Sign in again to keep playing.');
        setLoadFailed(true);
      } else setLoadFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slug, tableNumber]);

  const sendAction = useCallback(async (action: TableAction) => {
    const periodic = action === 'heartbeat' || action === 'look_on';
    if (periodic) {
      if (beatInFlightRef.current) return;
      beatInFlightRef.current = true;
    } else {
      setBusy(true);
    }
    if (!periodic) setError(null);
    try {
      const data = await apiFetch<WaitingRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}/tables/${tableNumber}`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      if (action === 'seat') void playSound('tile', { force: true });
      setSnap(data);
      setNow(Date.now());
    } catch (e: any) {
      if (action !== 'heartbeat') {
        setError(e?.status === 401 ? 'Your session expired. Sign in again to keep playing.' : e?.message || 'Network error.');
      }
    } finally {
      if (periodic) beatInFlightRef.current = false;
      else setBusy(false);
    }
  }, [slug, tableNumber]);

  useFocusEffect(
    useCallback(() => {
      void fetchSnapshot();
    }, [fetchSnapshot]),
  );

  useEffect(() => {
    if (!loadFailed) return;
    const timer = setInterval(() => { void fetchSnapshot(); }, 10_000);
    return () => clearInterval(timer);
  }, [loadFailed, fetchSnapshot]);

  // Auto-seat when a paired player opens their table, or register looker presence.
  useEffect(() => {
    if (!snap || autoSeatedRef.current) return;
    if (snap.mySeatIndex !== null) {
      const mySeat = snap.table.seats[snap.mySeatIndex];
      autoSeatedRef.current = true;
      if (!mySeat?.seatedAt && snap.table.status !== 'live' && snap.table.status !== 'recorded') {
        void sendAction('seat');
      }
    } else if (snap.isLooker) {
      autoSeatedRef.current = true;
      void sendAction('look_on');
    }
  }, [sendAction, snap]);

  // Redirect into the game/watch board as soon as dealt.
  useEffect(() => {
    if (!snap) return;
    const tbl = snap.table;
    if (tbl.status === 'live' && tbl.gameId && redirectedGameIdRef.current !== tbl.gameId) {
      redirectedGameIdRef.current = tbl.gameId;
      void playSound('start', { force: true });
      if (snap.mySeatIndex !== null) {
        navigation.replace('Game', { gameId: tbl.gameId });
      } else {
        navigation.replace('WatchGame', { gameId: tbl.gameId });
      }
    }
  }, [navigation, snap]);

  // Local tick + heartbeat (trigger deal at 0 when set/held).
  useEffect(() => {
    if (!snap) return;
    const tbl = snap.table;
    if (tbl.status === 'recorded' || tbl.status === 'live') return;
    const tick = setInterval(() => setNow(Date.now()), 250);
    const autoDeal = snap.tournament.where !== 'in_person';
    const beatMs = tbl.status === 'set' && autoDeal ? 800 : 10_000;
    const beat = setInterval(() => {
      const cur = snapRef.current;
      if (!cur) return;
      if (cur.mySeatIndex !== null) void sendAction('heartbeat');
      else void sendAction('look_on');
    }, beatMs);
    void sendAction(snap.mySeatIndex !== null ? 'heartbeat' : 'look_on');
    return () => { clearInterval(tick); clearInterval(beat); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.table.status, snap?.mySeatIndex, snap?.tournament.where]);

  if (loading && !snap) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Opening table…</Text>
      </View>
    );
  }

  if (!snap) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.errTitle}>{loadFailed ? "Can't reach the table" : 'Table not found'}</Text>
        <Text style={styles.errSub}>
          {loadFailed
            ? "The table didn't load. Check your connection and try again."
            : 'This table may have moved or the link is wrong.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          {loadFailed ? (
            <Pressable style={styles.amberBtn} onPress={() => void fetchSnapshot()}>
              <Text style={styles.amberBtnText}>Try again</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.outlineBtn} onPress={() => navigation.navigate('TournamentDetail', { slug })}>
            <Text style={styles.outlineBtnText}>Back to room</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const { tournament, table, mySeatIndex, isLooker } = snap;
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const mySeat = mySeatIndex !== null ? table.seats[mySeatIndex] : undefined;
  const oppSeat = mySeatIndex !== null ? table.seats[mySeatIndex === 0 ? 1 : 0] : undefined;

  const dealMsLeft =
    table.status === 'set' && table.dealCountdownEndsAt
      ? Math.max(0, table.dealCountdownEndsAt - now)
      : null;
  const countdownDigit = dealMsLeft !== null ? Math.max(1, Math.ceil(dealMsLeft / 1000)) : null;
  const holdMsLeft = table.status === 'held' && table.hold ? Math.max(0, table.hold.expiresAt - now) : null;
  const lookerCount = table.lookers.length;
  const isCrew = Boolean(user && tournament.crew.some((c) => c.userId === user.id));

  const statusLine =
    table.status === 'recorded'
      ? 'Result recorded.'
      : table.status === 'live'
        ? 'Game is live. Opening board…'
        : table.status === 'held'
          ? `Hold active${table.hold ? ` (@${table.hold.byHandle})` : ''}.`
          : table.status === 'set'
            ? 'Both seats ready. Starting now.'
            : mySeat?.seatedAt && oppSeat
              ? `You are seated. Waiting for @${oppSeat.handle}${isSeatOnline(oppSeat, now) ? ' (at the table)' : ''}.`
              : mySeat?.seatedAt
                ? 'You are seated. Waiting for an opponent.'
                : 'Take your seat when ready.';

  const statusPillLabel =
    table.status === 'set'
      ? 'Table set'
      : table.status === 'held'
        ? 'On hold'
        : table.status === 'live'
          ? 'Game live'
          : table.status === 'recorded'
            ? 'Recorded'
            : 'Waiting room';
  const statusDotColor =
    table.status === 'live' || table.status === 'set'
      ? colors.emeraldInk
      : table.status === 'held'
        ? colors.goldInk
        : colors.muted2;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void fetchSnapshot(); }} tintColor={colors.gold} />}
      >
        <View style={styles.column}>
          <View style={styles.topRow}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
              <Text style={styles.backLink}>← Back to {tournament.name}</Text>
            </Pressable>
            <Text style={styles.topMeta}>
              Round {table.roundNumber}{lookerCount > 0 ? ` · ${lookerCount} looking on` : ''}
            </Text>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
            </View>
          ) : null}

          {loadFailed ? (
            <View style={styles.reconnectBox}>
              <Text style={styles.reconnectText}>Reconnecting — this table view may be out of date.</Text>
              <Pressable onPress={() => void fetchSnapshot()} hitSlop={6}>
                <Text style={styles.reconnectBtn}>Retry now</Text>
              </Pressable>
            </View>
          ) : null}

          {snap.announcement ? (
            <View style={styles.announceBox}>
              <Text style={styles.announceLabel}>DIRECTOR ANNOUNCEMENT</Text>
              <Text style={styles.announceText}>{snap.announcement.text}</Text>
              <Text style={styles.announceTime}>{formatRelativeAge(snap.announcement.createdAt, now)}</Text>
            </View>
          ) : null}

          <View style={styles.mainCard}>
            <View style={styles.mainHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.metaRow}>
                  <View style={styles.lexBadge}><Text style={styles.lexBadgeText}>{tournament.rules.dictionary === 'NWL23' ? 'NWL23' : 'CSW24'}</Text></View>
                  <Text style={styles.metaText}>{tournament.rules.minutesPerSide} min</Text>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaText}>{tournament.rated ? 'Rated' : 'Casual'}</Text>
                </View>
                <Text style={styles.tableTitle}>
                  Table {table.tableNumber}{oppSeat ? ` · vs @${oppSeat.handle}` : ''}
                </Text>
              </View>
              <View style={styles.statusPill}>
                <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
                <Text style={styles.statusPillText}>{statusPillLabel}</Text>
              </View>
            </View>

            <Text style={styles.statusLine}>{statusLine}</Text>

            {snap.walkoverForMe && snap.walkoverDueAt && mySeatIndex !== null ? (
              <Text style={styles.walkoverText}>
                If your opponent doesn&rsquo;t arrive, this table is yours in{' '}
                {formatCountdownClock(Math.max(0, snap.walkoverDueAt - now))}.
              </Text>
            ) : null}
            {snap.walkoverAgainstMe && snap.walkoverDueAt ? (
              <Text style={[styles.walkoverText, { color: colors.goldInk, fontFamily: fonts.bold }]}>
                Take your seat — if you don&rsquo;t arrive within{' '}
                {formatCountdownClock(Math.max(0, snap.walkoverDueAt - now))}, this table goes to your opponent.
              </Text>
            ) : null}

            <View style={styles.seatsGrid}>
              <SeatSlot seat={s1} isYou={mySeatIndex === 0} now={now} onTakeSeat={mySeatIndex === 0 ? () => void sendAction('seat') : undefined} />
              <SeatSlot seat={s2} isYou={mySeatIndex === 1} now={now} onTakeSeat={mySeatIndex === 1 ? () => void sendAction('seat') : undefined} />
            </View>

            {table.status === 'set' && dealMsLeft !== null ? (
              <View style={styles.dealBox}>
                <Text style={styles.dealText}>
                  Table set · dealing your tiles in <Text style={{ fontVariant: ['tabular-nums'] }}>{countdownDigit}</Text>
                  {countdownDigit === 1 ? ' second' : ' seconds'}
                </Text>
                <View style={styles.dealTrack}>
                  <View style={[styles.dealFill, { width: `${Math.max(0, Math.min(100, (dealMsLeft / DEAL_COUNTDOWN_MS) * 100))}%` }]} />
                </View>
                {mySeat && !mySeat.holdUsed ? (
                  <Pressable style={[styles.holdBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendAction('hold')}>
                    <Text style={styles.holdBtnText}>Hold 2 minutes</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {table.status === 'held' && table.hold ? (
              <View style={styles.holdBox}>
                <Text style={styles.holdTitle}>@{table.hold.byHandle} needs a minute.</Text>
                <Text style={styles.holdSub}>Resuming in {formatCountdownClock(holdMsLeft ?? 0)}</Text>
              </View>
            ) : null}

            {table.status === 'recorded' && table.scoreSlip ? (
              <View style={styles.recordedBox}>
                <Text style={styles.recordedScore}>
                  @{s1?.handle} {table.scoreSlip.p1Score}–{table.scoreSlip.p2Score} @{s2?.handle}
                </Text>
                <Text style={styles.recordedMeta}>
                  {table.scoreSlip.endReason} · recorded {formatRelativeAge(table.scoreSlip.recordedAt, now)}
                </Text>
                {table.scoreSlip.gameId ? (
                  <Pressable style={styles.amberBtn} onPress={() => navigation.navigate('WatchGame', { gameId: table.scoreSlip!.gameId! })}>
                    <Text style={styles.amberBtnText}>Review board</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {mySeatIndex !== null && (table.status === 'waiting' || table.status === 'half_seated') ? (
              <View style={styles.controlsRow}>
                {!mySeat?.seatedAt ? (
                  <Pressable style={[styles.amberBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendAction('seat')}>
                    <Text style={styles.amberBtnText}>Take your seat</Text>
                  </Pressable>
                ) : (
                  <>
                    {oppSeat ? (
                      <Pressable
                        style={[styles.amberBtn, (busy || snap.nudgeCooldownMs > 0) && styles.btnBusy]}
                        disabled={busy || snap.nudgeCooldownMs > 0}
                        onPress={() => void sendAction('nudge')}
                      >
                        <Text style={styles.amberBtnText}>
                          {snap.nudgeCooldownMs > 0 ? `Nudged (${Math.ceil(snap.nudgeCooldownMs / 1000)}s)` : `Nudge @${oppSeat.handle}`}
                        </Text>
                      </Pressable>
                    ) : null}
                    {!mySeat.holdUsed ? (
                      <Pressable style={[styles.outlineBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendAction('hold')}>
                        <Text style={styles.outlineBtnText}>Hold 2 minutes</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      style={[styles.outlineBtn, (busy || Boolean(table.escalatedAt)) && styles.btnBusy]}
                      disabled={busy || Boolean(table.escalatedAt)}
                      onPress={() => void sendAction('escalate')}
                    >
                      <Text style={styles.outlineBtnText}>{table.escalatedAt ? 'Director asked' : 'Ask a director'}</Text>
                    </Pressable>
                    <Pressable style={styles.stepAwayBtn} disabled={busy} onPress={() => void sendAction('leave_seat')}>
                      <Text style={styles.stepAwayText}>Step away</Text>
                    </Pressable>
                  </>
                )}
              </View>
            ) : null}

            {isLooker && table.status !== 'recorded' ? (
              <Text style={styles.lookerNote}>You are looking on. The board opens automatically when both players deal.</Text>
            ) : null}

            {!user && mySeatIndex === null ? (
              <Pressable
                style={{ alignSelf: 'center', marginTop: 12 }}
                onPress={() => (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Login')}
              >
                <Text style={styles.signInLink}>Sign in if one of these seats is yours</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.chatSection}>
            <Text style={styles.chatSectionTitle}>Room chat</Text>
            <View style={{ height: 360 }}>
              <TournamentChat
                slug={slug}
                messages={snap.chat ?? []}
                isCrew={isCrew}
                canModerate={Boolean(user && (tournament.crew.some((c) => c.userId === user.id && (c.role === 'host' || c.role === 'director'))))}
                onChanged={() => void fetchSnapshot()}
              />
            </View>
          </View>

          <View style={{ height: 20 }} />
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
    muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
    errTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, textAlign: 'center' },
    errSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 19 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    topMeta: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
    btnBusy: { opacity: 0.5 },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)', backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    reconnectBox: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
      backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 14, paddingVertical: 10,
    },
    reconnectText: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold, flex: 1 },
    reconnectBtn: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.extraBold, textDecorationLine: 'underline' },
    announceBox: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8, marginBottom: 12,
      borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)',
      backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 14, paddingVertical: 10,
    },
    announceLabel: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.8 },
    announceText: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold, flex: 1, lineHeight: 18 },
    announceTime: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.regular, opacity: 0.8 },
    mainCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
    mainHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    lexBadge: { borderRadius: 5, backgroundColor: colors.wash, paddingHorizontal: 6, paddingVertical: 2 },
    lexBadgeText: { color: colors.ink3, fontSize: 10.5, fontFamily: fonts.bold },
    metaText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
    metaDot: { color: colors.muted2, fontSize: 12, fontFamily: fonts.regular },
    tableTitle: { color: colors.ink, fontSize: 27, fontFamily: fonts.extraBold, letterSpacing: -0.5, marginTop: 8, lineHeight: 32 },
    statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 4 },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    statusPillText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    statusLine: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, marginTop: 14, lineHeight: 20 },
    walkoverText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 6, lineHeight: 18 },
    seatsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 18 },
    seatCard: { flex: 1, minWidth: 150, borderRadius: 14, borderWidth: 1, padding: 18, alignItems: 'center' },
    seatCardSeated: { borderColor: 'rgba(245,184,0,0.6)', backgroundColor: 'rgba(245,184,0,0.06)' },
    seatCardEmpty: { borderStyle: 'dashed', borderColor: colors.lineStrong, backgroundColor: colors.rail },
    seatAvatarTile: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    seatAvatarTileSeated: { backgroundColor: colors.surface3 },
    seatNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, maxWidth: '100%' },
    seatName: { color: colors.ink, fontSize: 14.5, fontFamily: fonts.bold, flexShrink: 1 },
    seatRating: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2, fontVariant: ['tabular-nums'] },
    seatStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
    seatDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emeraldInk },
    seatStatusText: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
    seatHint: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, marginTop: 4 },
    openSeatTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    openSeatSub: { color: colors.muted2, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
    dealBox: { marginTop: 18, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 18, paddingVertical: 16, alignItems: 'center' },
    dealText: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.medium, textAlign: 'center' },
    dealTrack: { marginTop: 12, height: 3, width: '100%', maxWidth: 280, borderRadius: 2, backgroundColor: colors.surface3, overflow: 'hidden' },
    dealFill: { height: '100%', borderRadius: 2, backgroundColor: colors.emeraldInk },
    holdBtn: { marginTop: 14, minHeight: 42, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    holdBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    holdBox: { marginTop: 18, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.5)', backgroundColor: 'rgba(245,184,0,0.1)', padding: 16, alignItems: 'center' },
    holdTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
    holdSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 4, fontVariant: ['tabular-nums'] },
    recordedBox: { marginTop: 18, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 16, alignItems: 'center' },
    recordedScore: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], textAlign: 'center' },
    recordedMeta: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 4 },
    controlsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 22, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 20 },
    amberBtn: { marginTop: 12, minHeight: 44, paddingHorizontal: 20, borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center' },
    amberBtnText: { color: '#201806', fontSize: 13.5, fontFamily: fonts.extraBold },
    outlineBtn: { marginTop: 12, minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    outlineBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    stepAwayBtn: { marginTop: 12, minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
    stepAwayText: { color: colors.muted2, fontSize: 12.5, fontFamily: fonts.medium },
    lookerNote: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', marginTop: 18 },
    signInLink: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold, textDecorationLine: 'underline' },
    chatSection: { marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    chatSectionTitle: { color: colors.muted2, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 0.8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  });
}
