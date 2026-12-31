import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert, TextInput, RefreshControl,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { TrophyTileIcon } from '@/components/TileIcons';
import { playSound } from '@/lib/sounds';
import {
  formatEventStateWord, formatTournamentSummaryLine, formatRelativeAge, formatSpread, formatStandingRank,
  latestDirectorAnnouncement,
  type TournamentRoomSnapshot, type TournamentTable,
} from '@/lib/tournaments';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentDetail'>;

function fmtWhen(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

function tableStatusLabel(status: TournamentTable['status'], slipStatus?: string): string {
  switch (status) {
    case 'live': return 'Playing';
    case 'set': return 'Dealing';
    case 'held': return 'On hold';
    case 'half_seated': return '1 seated';
    case 'recorded': return slipStatus === 'amended' ? 'Edited' : 'Final';
    case 'disputed': return 'Disputed';
    case 'abandoned': return 'Abandoned';
    case 'waiting': return 'Waiting';
    default: return status;
  }
}

function statusColor(status: TournamentTable['status'], colors: ThemeColors): string {
  if (status === 'live') return colors.emeraldInk;
  if (status === 'disputed' || status === 'abandoned') return colors.crimsonInk;
  if (status === 'recorded') return colors.goldInk;
  return colors.muted;
}

export function TournamentDetailScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [announceText, setAnnounceText] = useState('');
  const [showAnnounce, setShowAnnounce] = useState(false);
  const [copied, setCopied] = useState(false);
  const chatScrollRef = useRef<any>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    try {
      const data = await apiFetch<TournamentRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}`);
      setRoom(data);
      if (!silent) setError(null);
    } catch (e: any) {
      if (!silent) setError(e?.message || 'Could not load tournament.');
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

  async function doAct(action: 'join' | 'check_in' | 'withdraw' | 'publish' | 'pair_next' | 'finish') {
    setBusy(action);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      if (action === 'join' || action === 'check_in') void playSound('start', { force: true });
      if (action === 'pair_next' || action === 'publish' || action === 'finish') void playSound('tile', { force: true });
      await load(true);
    } catch (e: any) {
      setError(e?.message || 'Action failed.');
    } finally { setBusy(null); }
  }

  async function act(action: 'join' | 'check_in' | 'withdraw' | 'publish' | 'pair_next' | 'finish') {
    if (busy) return;
    if (action === 'withdraw') {
      Alert.alert('Withdraw?', 'You will leave this tournament.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Withdraw', style: 'destructive', onPress: () => void doAct(action) },
      ]);
      return;
    }
    if (action === 'finish') {
      Alert.alert('Finish tournament?', 'This will finalize the event standings.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Finish', style: 'destructive', onPress: () => void doAct(action) },
      ]);
      return;
    }
    if (action === 'pair_next') {
      Alert.alert('Pair next round?', 'This will create pairings for the next round.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Pair round', onPress: () => void doAct(action) },
      ]);
      return;
    }
    void doAct(action);
  }

  async function directorAction(action: 'pause' | 'resume' | 'announce', extra?: Record<string, unknown>) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/director`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      if (action === 'announce') { setAnnounceText(''); setShowAnnounce(false); void playSound('tile', { force: true }); }
      await load(true);
    } catch (e: any) {
      setError(e?.message || 'Director action failed.');
    } finally { setBusy(null); }
  }

  async function sendChat() {
    const text = chatText.trim();
    if (!text || chatSending) return;
    setChatSending(true);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setChatText('');
      await load(true);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 120);
    } catch (e: any) {
      setError(e?.message || 'Could not send message.');
    } finally { setChatSending(false); }
  }

  async function copyLink() {
    const url = `${API_BASE}/tournaments/${encodeURIComponent(slug)}`;
    await Clipboard.setStringAsync(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  const rounds = useMemo(() => {
    if (!room) return [] as Array<{ roundNumber: number; tables: TournamentTable[] }>;
    const byRound = new Map<number, TournamentTable[]>();
    for (const t of room.tables) {
      const arr = byRound.get(t.roundNumber) ?? [];
      arr.push(t);
      byRound.set(t.roundNumber, arr);
    }
    return [...byRound.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([roundNumber, tables]) => ({ roundNumber, tables: tables.sort((a, b) => a.tableNumber - b.tableNumber) }));
  }, [room]);

  if (loading && !room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading tournament…</Text>
      </View>
    );
  }
  if (!room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.errText}>{error || 'Tournament not found.'}</Text>
        <Pressable onPress={() => navigation.goBack()}><Text style={styles.linkText}>Back</Text></Pressable>
      </View>
    );
  }

  const t = room.tournament;
  const me = room.myEntry;
  const myTable = room.myTable;
  const isCrew = room.isCrew;
  const canRegister = !me && (t.status === 'registration' || t.status === 'checkin' || t.status === 'scheduled');
  const canCheckIn = !!me && me.status === 'registered' && (t.status === 'checkin' || t.status === 'registration' || t.status === 'scheduled');
  const canWithdraw = !!me && me.status !== 'withdrawn' && me.status !== 'removed' && me.status !== 'disqualified' && t.status !== 'archived' && t.status !== 'final';
  const announcement = latestDirectorAnnouncement(room.feed);
  const isLive = t.status === 'live';
  const isPaused = t.status === 'paused';
  const canDirectorControl = isCrew && (room.myRole === 'host' || room.myRole === 'director');
  const canPair = canDirectorControl && (t.status === 'live' || t.status === 'checkin' || t.status === 'registration');
  const canPublish = canDirectorControl && (t.status === 'draft' || t.status === 'scheduled');
  const canFinish = canDirectorControl && (t.status === 'live' || t.status === 'paused');
  const canPause = canDirectorControl && t.status === 'live';
  const canResume = canDirectorControl && t.status === 'paused';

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
              <Pressable onPress={() => void copyLink()} hitSlop={8} style={styles.copyBtn}>
                <Text style={styles.copyBtnText}>{copied ? 'Copied' : 'Copy link'}</Text>
              </Pressable>
            </View>

            <View style={styles.headerCard}>
              <View style={styles.statusRow}>
                <View style={[styles.statusChip, isLive && styles.statusChipLive, isPaused && styles.statusChipPaused]}>
                  {isLive ? <View style={styles.liveDot} /> : null}
                  <Text style={[styles.statusChipText, isLive && { color: colors.emeraldInk }, isPaused && { color: colors.goldInk }]}>
                    {formatEventStateWord(t.status)}
                  </Text>
                </View>
                <Text style={styles.headerWhen}>{fmtWhen(t.startsAt)}</Text>
              </View>
              <Text style={styles.title}>{t.name}</Text>
              <Text style={styles.hostLine}>
                Hosted by {t.hostName}{t.clubName ? ` for ${t.clubName}` : ''}
              </Text>
              {t.description ? <Text style={styles.desc}>{t.description}</Text> : null}
              <Text style={styles.summaryLine}>{formatTournamentSummaryLine(t)}</Text>
              <View style={styles.chipRow}>
                <View style={styles.chip}><Text style={styles.chipText}>{t.where === 'in_person' ? 'In person' : t.where === 'hybrid' ? 'Hybrid' : 'Online'}</Text></View>
                <View style={styles.chip}><Text style={styles.chipText}>{room.entries.length} entered{t.capacity > 0 ? ` / ${t.capacity}` : ''}</Text></View>
                {t.currentRound > 0 ? <View style={styles.chip}><Text style={styles.chipText}>Round {t.currentRound} of {t.totalRounds}</Text></View> : null}
                {t.rules?.vegasScoring ? <View style={[styles.chip, styles.vegasChip]}><Text style={styles.vegasChipText}>VEGAS SCORING</Text></View> : null}
              </View>

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              {me ? (
                <View style={styles.myEntryBox}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.myEntryTitle}>You&rsquo;re in — seed #{me.seed}</Text>
                    <Text style={styles.myEntrySub}>
                      {me.wins}–{me.losses}{me.draws ? `–${me.draws}` : ''} · {me.points} pts · spread {formatSpread(me.spread)} · {String(me.status).replace('_', ' ')}
                    </Text>
                  </View>
                  <View style={styles.myEntryActions}>
                    {canCheckIn ? (
                      <Pressable style={[styles.amberBtn, !!busy && styles.btnDisabled]} onPress={() => void act('check_in')} disabled={!!busy}>
                        {busy === 'check_in' ? <ActivityIndicator color="#181715" /> : <Text style={styles.amberBtnText}>Check in</Text>}
                      </Pressable>
                    ) : null}
                    {canWithdraw ? (
                      <Pressable style={[styles.slateBtn, !!busy && styles.btnDisabled]} onPress={() => void act('withdraw')} disabled={!!busy}>
                        <Text style={styles.slateBtnText}>Withdraw</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : canRegister ? (
                <Pressable style={[styles.amberBtnWide, !!busy && styles.btnDisabled]} onPress={() => void act('join')} disabled={!!busy}>
                  {busy === 'join' ? <ActivityIndicator color="#181715" /> : <Text style={styles.amberBtnText}>REGISTER</Text>}
                </Pressable>
              ) : (
                <Text style={styles.closedText}>
                  {t.status === 'archived' || t.status === 'final' ? 'This event has finished.' : 'Registration is closed for this event.'}
                </Text>
              )}
            </View>

            {announcement ? (
              <View style={styles.announceCard}>
                <Text style={styles.announceEyebrow}>DIRECTOR ANNOUNCEMENT</Text>
                <Text style={styles.announceText}>{announcement.text}</Text>
                <Text style={styles.announceMeta}>
                  {announcement.actorHandle ? `@${announcement.actorHandle} · ` : ''}{formatRelativeAge(announcement.createdAt, room.now)}
                </Text>
              </View>
            ) : null}

            {myTable ? (
              <Pressable
                style={styles.myTableCard}
                onPress={() => {
                  if (myTable.gameId) {
                    navigation.navigate('Game', { gameId: myTable.gameId });
                  }
                }}
              >
                <View style={styles.myTableTop}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.myTableEyebrow}>YOUR TABLE · ROUND {myTable.roundNumber}</Text>
                    <Text style={styles.myTableLine}>
                      Table {myTable.tableNumber} vs {(myTable.seats ?? []).map((s) => s.name).filter(Boolean).filter((n) => n !== me?.name).join(' / ') || 'opponent'}
                    </Text>
                    <Text style={styles.myTableSub}>
                      {myTable.gameId ? 'Tap to enter the game' : tableStatusLabel(myTable.status, myTable.scoreSlip?.status)}
                    </Text>
                  </View>
                  <View style={styles.myTableCta}>
                    <Text style={styles.myTableCtaText}>{myTable.gameId ? 'Play' : 'Waiting'}</Text>
                  </View>
                </View>
              </Pressable>
            ) : null}

            {room.champion ? (
              <View style={styles.championCard}>
                <View style={styles.championIcon}><TrophyTileIcon size={20} color="#f5c642" /></View>
                <Text style={styles.championEyebrow}>CHAMPION</Text>
                <Text style={styles.championName}>{room.champion.entry.name}</Text>
                <Text style={styles.championMeta}>@{room.champion.entry.handle} · {room.champion.entry.points} pts · {formatSpread(room.champion.entry.spread)}</Text>
              </View>
            ) : null}

            {canDirectorControl ? (
              <View style={styles.directorCard}>
                <View style={styles.sectionHeadRow}>
                  <Text style={styles.sectionTitle}>Director controls</Text>
                  <Text style={styles.roleBadge}>{room.myRole}</Text>
                </View>
                <View style={styles.directorActions}>
                  {canPublish ? (
                    <Pressable style={[styles.directorBtn, styles.directorBtnGold, !!busy && styles.btnDisabled]} disabled={!!busy} onPress={() => void act('publish')}>
                      <Text style={styles.directorBtnGoldText}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</Text>
                    </Pressable>
                  ) : null}
                  {canPair ? (
                    <Pressable style={[styles.directorBtn, styles.directorBtnGold, !!busy && styles.btnDisabled]} disabled={!!busy} onPress={() => void act('pair_next')}>
                      <Text style={styles.directorBtnGoldText}>{busy === 'pair_next' ? 'Pairing…' : 'Pair next round'}</Text>
                    </Pressable>
                  ) : null}
                  {canPause ? (
                    <Pressable style={[styles.directorBtn, styles.directorBtnSlate, !!busy && styles.btnDisabled]} disabled={!!busy} onPress={() => void directorAction('pause')}>
                      <Text style={styles.directorBtnSlateText}>{busy === 'pause' ? 'Pausing…' : 'Pause'}</Text>
                    </Pressable>
                  ) : null}
                  {canResume ? (
                    <Pressable style={[styles.directorBtn, styles.directorBtnGold, !!busy && styles.btnDisabled]} disabled={!!busy} onPress={() => void directorAction('resume')}>
                      <Text style={styles.directorBtnGoldText}>{busy === 'resume' ? 'Resuming…' : 'Resume'}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable style={[styles.directorBtn, styles.directorBtnSlate, !!busy && styles.btnDisabled]} disabled={!!busy} onPress={() => setShowAnnounce((v) => !v)}>
                    <Text style={styles.directorBtnSlateText}>{showAnnounce ? 'Hide announce' : 'Announce'}</Text>
                  </Pressable>
                  {canFinish ? (
                    <Pressable style={[styles.directorBtn, styles.directorBtnDanger, !!busy && styles.btnDisabled]} disabled={!!busy} onPress={() => void act('finish')}>
                      <Text style={styles.directorBtnDangerText}>{busy === 'finish' ? 'Finishing…' : 'Finish event'}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {showAnnounce ? (
                  <View style={styles.announceComposer}>
                    <TextInput
                      value={announceText}
                      onChangeText={setAnnounceText}
                      placeholder="Write a director announcement…"
                      placeholderTextColor={colors.faint}
                      multiline
                      style={styles.announceInput}
                    />
                    <Pressable
                      style={[styles.amberBtn, (!announceText.trim() || !!busy) && styles.btnDisabled]}
                      disabled={!announceText.trim() || !!busy}
                      onPress={() => void directorAction('announce', { message: announceText.trim() })}
                    >
                      <Text style={styles.amberBtnText}>{busy === 'announce' ? 'Posting…' : 'Post'}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.sectionHeadRow}>
                <Text style={styles.sectionTitle}>Standings</Text>
                <Text style={styles.sectionCount}>{room.standings.length}</Text>
              </View>
              <View style={styles.standingsCard}>
                <View style={styles.standingsHead}>
                  <Text style={[styles.standingsHeadCell, styles.standingsRank]}>#</Text>
                  <Text style={[styles.standingsHeadCell, { flex: 1 }]}>Player</Text>
                  <Text style={styles.standingsHeadNum}>W-L</Text>
                  <Text style={styles.standingsHeadNum}>Pts</Text>
                  <Text style={styles.standingsHeadNum}>Spr</Text>
                </View>
                {room.standings.length === 0 ? (
                  <Text style={styles.emptyText}>No standings yet.</Text>
                ) : (
                  room.standings.map((row) => {
                    const e = row.entry;
                    const isMe = user?.id === e.userId;
                    return (
                      <View key={e.id} style={[styles.standingsRow, isMe && styles.standingsRowMe]}>
                        <Text style={[styles.standingsCell, styles.standingsRank, isMe && styles.standingsCellMe]}>{formatStandingRank(row.rank, row.tied)}</Text>
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <PlayerAvatar src={e.avatarUrl} name={e.name} size={28} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Text numberOfLines={1} style={[styles.standingName, isMe && styles.standingsCellMe]}>{e.name}</Text>
                              {e.countryCode ? <CountryFlag code={e.countryCode} size={10} /> : null}
                            </View>
                            <Text style={styles.standingHandle}>@{e.handle}</Text>
                          </View>
                        </View>
                        <Text style={[styles.standingsNum, isMe && styles.standingsCellMe]}>{e.wins}-{e.losses}{e.draws ? `-${e.draws}` : ''}</Text>
                        <Text style={[styles.standingsNum, isMe && styles.standingsCellMe]}>{e.points}</Text>
                        <Text style={[styles.standingsNum, isMe && styles.standingsCellMe]}>{formatSpread(e.spread)}</Text>
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeadRow}>
                <Text style={styles.sectionTitle}>Pairings & tables</Text>
                <Text style={styles.sectionCount}>{room.tables.length}</Text>
              </View>
              {rounds.length === 0 ? (
                <View style={styles.emptyCard}><Text style={styles.emptyText}>No pairings yet. The director will pair the first round.</Text></View>
              ) : (
                rounds.map((round) => (
                  <View key={round.roundNumber} style={styles.roundBlock}>
                    <View style={styles.roundHead}>
                      <Text style={styles.roundTitle}>Round {round.roundNumber}</Text>
                      <Text style={styles.roundMeta}>{round.tables.length} table{round.tables.length === 1 ? '' : 's'}</Text>
                    </View>
                    {round.tables.map((tbl) => {
                      const s1 = tbl.seats[0];
                      const s2 = tbl.seats[1];
                      const slip = tbl.scoreSlip;
                      const mine = !!me && (tbl.playerOneUserId === me.userId || tbl.playerTwoUserId === me.userId);
                      const p1Won = slip?.status === 'recorded' && (slip.winnerSeat === 0 || (slip.winnerSeat === 'forfeit' && slip.winnerUserId === s1?.userId));
                      const p2Won = slip?.status === 'recorded' && (slip.winnerSeat === 1 || (slip.winnerSeat === 'forfeit' && slip.winnerUserId === s2?.userId));
                      const label = tableStatusLabel(tbl.status, slip?.status);
                      const canOpenMine = mine && !!tbl.gameId;
                      const canWatch = !mine && !!tbl.gameId;
                      return (
                        <Pressable
                          key={tbl.id}
                          style={[styles.tableRow, mine && styles.tableRowMine]}
                          onPress={() => {
                            if (canOpenMine && tbl.gameId) navigation.navigate('Game', { gameId: tbl.gameId });
                            else if (canWatch && tbl.gameId) navigation.navigate('WatchGame', { gameId: tbl.gameId });
                          }}
                          disabled={!tbl.gameId}
                        >
                          <View style={styles.tableRowTop}>
                            <Text style={styles.tableNo}>Table {tbl.tableNumber}</Text>
                            <View style={styles.tableStatusWrap}>
                              <View style={[styles.tableDot, { backgroundColor: statusColor(tbl.status, colors) }]} />
                              <Text style={[styles.tableStatusText, { color: statusColor(tbl.status, colors) }]}>{label}</Text>
                            </View>
                          </View>
                          <View style={styles.tablePlayers}>
                            <View style={styles.tableSide}>
                              {s1 ? <PlayerAvatar src={s1.avatarUrl} name={s1.name} size={28} /> : <View style={[styles.seatEmpty, { backgroundColor: colors.surface3 }]} />}
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text numberOfLines={1} style={[styles.tableName, p1Won && styles.tableNameWin]}>{s1 ? `@${s1.handle}` : 'Open seat'}</Text>
                                <Text style={styles.tableRating}>{s1 ? String(s1.rating) : 'Waiting'}</Text>
                              </View>
                              {slip?.status === 'recorded' ? <Text style={[styles.tableScore, p1Won && styles.tableScoreWin]}>{slip.p1Score}</Text> : null}
                            </View>
                            <Text style={styles.tableVs}>vs</Text>
                            <View style={styles.tableSide}>
                              {slip?.status === 'recorded' ? <Text style={[styles.tableScore, p2Won && styles.tableScoreWin, { textAlign: 'right' }]}>{slip.p2Score}</Text> : null}
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text numberOfLines={1} style={[styles.tableName, p2Won && styles.tableNameWin, { textAlign: 'right' }]}>{s2 ? `@${s2.handle}` : tbl.isBye ? 'Bye' : 'Open seat'}</Text>
                                <Text style={[styles.tableRating, { textAlign: 'right' }]}>{s2 ? String(s2.rating) : tbl.isBye ? '' : 'Waiting'}</Text>
                              </View>
                              {s2 ? <PlayerAvatar src={s2.avatarUrl} name={s2.name} size={28} /> : <View style={[styles.seatEmpty, { backgroundColor: colors.surface3 }]} />}
                            </View>
                          </View>
                          {(canOpenMine || canWatch) ? (
                            <Text style={styles.tableAction}>{canOpenMine ? 'Enter table ›' : 'Watch ›'}</Text>
                          ) : null}
                          {tbl.isSuspended ? <Text style={styles.tableSuspended}>Suspended result</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeadRow}>
                <Text style={styles.sectionTitle}>Room feed</Text>
                <Text style={styles.sectionCount}>{room.feed.length}</Text>
              </View>
              <View style={styles.feedCard}>
                {room.feed.length === 0 ? (
                  <Text style={styles.emptyText}>No updates yet.</Text>
                ) : (
                  [...room.feed].slice(-20).reverse().map((item) => (
                    <View key={item.id} style={styles.feedRow}>
                      <View style={styles.feedDot} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.feedText}>{item.text}</Text>
                        <Text style={styles.feedMeta}>
                          {item.actorHandle ? `@${item.actorHandle} · ` : ''}{formatRelativeAge(item.createdAt, room.now)}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeadRow}>
                <Text style={styles.sectionTitle}>Room chat</Text>
                <Text style={styles.sectionCount}>{room.chat.length}</Text>
              </View>
              <View style={styles.chatCard}>
                <ScrollView ref={chatScrollRef} style={styles.chatList} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                  {room.chat.length === 0 ? (
                    <Text style={styles.emptyText}>No messages yet. Say hello.</Text>
                  ) : (
                    room.chat.slice(-60).map((msg) => {
                      const mine = !!user?.id && msg.userId === user.id;
                      return (
                        <View key={msg.id} style={[styles.chatMsg, mine && styles.chatMsgMine]}>
                          <View style={styles.chatMsgHead}>
                            <Text style={[styles.chatHandle, mine && styles.chatHandleMine]}>@{msg.handle}</Text>
                            {msg.isCrew ? <Text style={styles.chatCrew}>crew</Text> : null}
                            <Text style={styles.chatTime}>{formatRelativeAge(msg.createdAt, room.now)}</Text>
                          </View>
                          {msg.replyTo ? (
                            <Text numberOfLines={1} style={styles.chatReply}>Replying to @{msg.replyTo.handle}: {msg.replyTo.text}</Text>
                          ) : null}
                          <Text style={styles.chatText}>{msg.text || (msg.voice ? 'Voice message' : msg.kind === 'poll' ? 'Poll' : '')}</Text>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
                {user && !user.isGuest ? (
                  <View style={styles.chatComposer}>
                    <TextInput
                      value={chatText}
                      onChangeText={setChatText}
                      placeholder="Message the room…"
                      placeholderTextColor={colors.faint}
                      style={styles.chatInput}
                      multiline
                      maxLength={500}
                    />
                    <Pressable
                      style={[styles.sendBtn, (!chatText.trim() || chatSending) && styles.btnDisabled]}
                      onPress={() => void sendChat()}
                      disabled={!chatText.trim() || chatSending}
                    >
                      {chatSending ? <ActivityIndicator color="#181715" size="small" /> : <Text style={styles.sendBtnText}>Send</Text>}
                    </Pressable>
                  </View>
                ) : (
                  <Pressable onPress={() => (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Signup')} style={styles.chatSignIn}>
                    <Text style={styles.chatSignInText}>Sign in to chat</Text>
                  </Pressable>
                )}
              </View>
            </View>

            <View style={{ height: 20 }} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
    muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
    errText: { color: colors.crimsonInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', paddingHorizontal: 24 },
    linkText: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.bold },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
    copyBtn: { minHeight: 34, paddingHorizontal: 12, borderRadius: 9, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
    copyBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    btnDisabled: { opacity: 0.45 },

    headerCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    statusChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 10, paddingVertical: 4 },
    statusChipLive: { backgroundColor: 'rgba(34,153,104,0.14)' },
    statusChipPaused: { backgroundColor: 'rgba(245,184,0,0.14)' },
    liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emeraldInk },
    statusChipText: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.5 },
    headerWhen: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, flex: 1 },
    title: { color: colors.ink, fontSize: 26, fontFamily: fonts.extraBold, letterSpacing: -0.4, marginTop: 10, lineHeight: 30 },
    hostLine: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
    desc: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 20, marginTop: 10 },
    summaryLine: { color: colors.ink3, fontSize: 12, fontFamily: fonts.medium, marginTop: 10, lineHeight: 18 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
    chip: { borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 8, paddingVertical: 3 },
    chipText: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.bold },
    vegasChip: { backgroundColor: '#F1D100' },
    vegasChipText: { color: '#000', fontSize: 10.5, fontFamily: fonts.extraBold },
    errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginTop: 10 },
    closedText: { color: colors.muted, fontSize: 13, fontFamily: fonts.medium, marginTop: 14 },

    myEntryBox: { marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(34,153,104,0.35)', backgroundColor: 'rgba(34,153,104,0.08)', padding: 14 },
    myEntryTitle: { color: colors.emeraldInk, fontSize: 14, fontFamily: fonts.extraBold },
    myEntrySub: { color: colors.ink2, fontSize: 12, fontFamily: fonts.medium, marginTop: 4, lineHeight: 18 },
    myEntryActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    amberBtn: { flex: 1, backgroundColor: colors.gold, borderRadius: 10, paddingVertical: 11, borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    amberBtnWide: { marginTop: 16, backgroundColor: colors.gold, borderRadius: 11, paddingVertical: 13, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
    amberBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
    slateBtn: { flex: 1, backgroundColor: colors.surface3, borderRadius: 10, paddingVertical: 11, borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    slateBtnText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold },

    announceCard: { marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.35)', backgroundColor: 'rgba(245,184,0,0.07)', padding: 14 },
    announceEyebrow: { color: colors.goldInk, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.1 },
    announceText: { color: colors.ink, fontSize: 14, fontFamily: fonts.medium, lineHeight: 20, marginTop: 6 },
    announceMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 8 },

    myTableCard: { marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)', backgroundColor: 'rgba(245,184,0,0.08)', padding: 14 },
    myTableTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    myTableEyebrow: { color: colors.gold, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.2 },
    myTableLine: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, marginTop: 4 },
    myTableSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginTop: 3 },
    myTableCta: { minHeight: 40, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center' },
    myTableCtaText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },

    championCard: { marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)', backgroundColor: 'rgba(245,184,0,0.08)', padding: 18, alignItems: 'center' },
    championIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(245,184,0,0.12)', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
    championEyebrow: { color: colors.gold, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.6 },
    championName: { color: colors.ink, fontSize: 24, fontFamily: fonts.extraBold, marginTop: 4 },
    championMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginTop: 4 },

    directorCard: { marginTop: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 14 },
    directorActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    directorBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3 },
    directorBtnGold: { backgroundColor: colors.gold, borderBottomColor: colors.goldEdge },
    directorBtnGoldText: { color: '#181715', fontSize: 12.5, fontFamily: fonts.extraBold },
    directorBtnSlate: { backgroundColor: colors.surface3, borderBottomColor: colors.surface4 },
    directorBtnSlateText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    directorBtnDanger: { backgroundColor: 'rgba(224,62,82,0.12)', borderBottomColor: 'rgba(224,62,82,0.22)' },
    directorBtnDangerText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold },
    roleBadge: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, textTransform: 'uppercase' },
    announceComposer: { marginTop: 12, gap: 8 },
    announceInput: { minHeight: 72, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13.5, fontFamily: fonts.regular, textAlignVertical: 'top' },

    section: { marginTop: 20 },
    sectionHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
    sectionTitle: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold },
    sectionCount: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    standingsCard: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 10 },
    standingsHead: { flexDirection: 'row', alignItems: 'center', paddingBottom: 8, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 4 },
    standingsHeadCell: { color: colors.muted2, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.4, textTransform: 'uppercase' },
    standingsHeadNum: { width: 46, textAlign: 'right', color: colors.muted2, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.3, textTransform: 'uppercase' },
    standingsRank: { width: 34 },
    standingsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderRadius: 8, paddingHorizontal: 4 },
    standingsRowMe: { backgroundColor: 'rgba(245,184,0,0.1)' },
    standingsCell: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
    standingsNum: { width: 46, textAlign: 'right', color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    standingsCellMe: { color: colors.goldInk },
    standingName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    standingHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
    emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 10, lineHeight: 19 },
    emptyCard: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 14 },

    roundBlock: { marginBottom: 14 },
    roundHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 },
    roundTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.extraBold },
    roundMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
    tableRow: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 12, marginBottom: 8 },
    tableRowMine: { borderColor: 'rgba(245,184,0,0.45)', backgroundColor: 'rgba(245,184,0,0.05)' },
    tableRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    tableNo: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
    tableStatusWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    tableDot: { width: 6, height: 6, borderRadius: 3 },
    tableStatusText: { fontSize: 11, fontFamily: fonts.bold },
    tablePlayers: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    tableSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
    seatEmpty: { width: 28, height: 28, borderRadius: 14 },
    tableName: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
    tableNameWin: { color: colors.ink },
    tableRating: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.regular, marginTop: 1 },
    tableScore: { color: colors.ink2, fontSize: 18, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], minWidth: 28, textAlign: 'center' },
    tableScoreWin: { color: colors.goldInk },
    tableVs: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
    tableAction: { marginTop: 10, color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
    tableSuspended: { marginTop: 8, color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.medium },

    feedCard: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 12 },
    feedRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
    feedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold, marginTop: 6 },
    feedText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
    feedMeta: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.regular, marginTop: 3 },

    chatCard: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    chatList: { maxHeight: 320, padding: 12 },
    chatMsg: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
    chatMsgMine: {},
    chatMsgHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
    chatHandle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    chatHandleMine: { color: colors.goldInk },
    chatCrew: { color: colors.muted, fontSize: 9.5, fontFamily: fonts.extraBold, textTransform: 'uppercase', backgroundColor: colors.wash, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
    chatTime: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular, marginLeft: 'auto' },
    chatReply: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.regular, marginBottom: 3 },
    chatText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19 },
    chatComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.rail },
    chatInput: { flex: 1, minHeight: 42, maxHeight: 100, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13.5, fontFamily: fonts.regular, textAlignVertical: 'top' },
    sendBtn: { minHeight: 42, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center' },
    sendBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },
    chatSignIn: { padding: 14, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.line },
    chatSignInText: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold },
  });
}
