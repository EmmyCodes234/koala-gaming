import React, { useCallback, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert, Image,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import type { Tournament } from '@/screens/TournamentsScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentDetail'>;

type Entry = {
  id: string; userId: string; name: string; handle: string; avatarUrl: string; rating: number;
  status: string; seed: number; wins: number; losses: number; draws: number;
  points: number; spread: number; gamesPlayed: number;
};
type Standing = { rank: number; tied: boolean; entry: Entry };
type TableSeat = { userId?: string; name: string; handle?: string };
type ScoreSlip = { status?: string; p1Score?: number; p2Score?: number; winnerSeat?: unknown; endReason?: string };
type TTable = {
  id: string; roundNumber: number; tableNumber: number; status: string;
  divisionId?: string; seats: TableSeat[]; gameId?: string; scoreSlip?: ScoreSlip | null;
};
type Room = {
  tournament: Tournament & { description?: string; endsAt?: number };
  entries: Entry[];
  tables: TTable[];
  standings: Standing[];
  myEntry: Entry | null;
  myTable: TTable | null;
  isCrew: boolean;
  champion: Standing | null;
};

function resolveAvatar(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

function fmtWhen(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export function TournamentDetailScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<Room>(`/api/tournaments/${encodeURIComponent(slug)}`);
      setRoom(data);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load tournament.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => { void load(); }, 10000);
      return () => clearInterval(t);
    }, [load]),
  );

  async function act(action: 'join' | 'check_in' | 'withdraw') {
    if (busy) return;
    if (action === 'withdraw') {
      Alert.alert('Withdraw?', 'You will leave this tournament.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Withdraw', style: 'destructive', onPress: () => void doAct(action) },
      ]);
      return;
    }
    void doAct(action);
  }

  async function doAct(action: 'join' | 'check_in' | 'withdraw') {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      void load();
    } catch (e: any) {
      setError(e?.message || 'Action failed.');
    } finally { setBusy(false); }
  }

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
  const canRegister = !me && (t.status === 'registration' || t.status === 'checkin' || t.status === 'published');
  const recentTables = [...room.tables].sort((a, b) => b.roundNumber - a.roundNumber || b.tableNumber - a.tableNumber).slice(0, 12);
  void user;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.backLink}>← Tournaments</Text></Pressable>

          <View style={styles.headerCard}>
            <View style={styles.statusRow}>
              <View style={[styles.statusChip, t.status === 'live' && styles.statusChipLive]}>
                <Text style={[styles.statusChipText, t.status === 'live' && { color: colors.crimsonInk }]}>{t.status}</Text>
              </View>
              <Text style={styles.headerWhen}>{fmtWhen(t.startsAt)}</Text>
            </View>
            <Text style={styles.title}>{t.name}</Text>
            <Text style={styles.hostLine}>
              Hosted by {t.hostName}
              {t.clubName ? ` for ${t.clubName}` : ''}
            </Text>
            {t.description ? <Text style={styles.desc}>{t.description}</Text> : null}
            <View style={styles.chipRow}>
              <View style={styles.chip}><Text style={styles.chipText}>{t.kind === 'round_robin' ? 'Round robin' : t.kind}</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>{t.where === 'in_person' ? 'In person' : t.where === 'hybrid' ? 'Hybrid' : 'Online'}</Text></View>
              {t.rules?.dictionary ? <View style={styles.chip}><Text style={styles.chipText}>{t.rules.dictionary}</Text></View> : null}
              {t.rules?.minutesPerSide ? <View style={styles.chip}><Text style={styles.chipText}>{t.rules.minutesPerSide} min</Text></View> : null}
              <View style={styles.chip}><Text style={styles.chipText}>{t.rated ? 'Rated' : 'Casual'}</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>{room.entries.length} entered{t.capacity > 0 ? ` / ${t.capacity}` : ''}</Text></View>
              {t.currentRound > 0 ? <View style={styles.chip}><Text style={styles.chipText}>Round {t.currentRound} of {t.totalRounds}</Text></View> : null}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {me ? (
              <View style={styles.myEntryBox}>
                <Text style={styles.myEntryTitle}>You&rsquo;re in — seed #{me.seed}</Text>
                <Text style={styles.myEntrySub}>{me.wins}–{me.losses}{me.draws ? `–${me.draws}` : ''} · {me.points} pts · spread {me.spread >= 0 ? '+' : ''}{me.spread} · {me.status}</Text>
                <View style={styles.myEntryActions}>
                  {me.status === 'registered' ? (
                    <Pressable style={[styles.amberBtn, busy && styles.btnDisabled]} onPress={() => act('check_in')} disabled={busy}>
                      <Text style={styles.amberBtnText}>Check in</Text>
                    </Pressable>
                  ) : null}
                  <Pressable style={[styles.slateBtn, busy && styles.btnDisabled]} onPress={() => act('withdraw')} disabled={busy}>
                    <Text style={styles.slateBtnText}>Withdraw</Text>
                  </Pressable>
                </View>
              </View>
            ) : canRegister ? (
              <Pressable style={[styles.amberBtnWide, busy && styles.btnDisabled]} onPress={() => act('join')} disabled={busy}>
                {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.amberBtnText}>REGISTER</Text>}
              </Pressable>
            ) : (
              <Text style={styles.closedText}>Registration is closed for this event.</Text>
            )}

            {myTable ? (
              <Pressable
                style={styles.myTableCard}
                onPress={() => { if (myTable.gameId) navigation.navigate('Game', { gameId: myTable.gameId }); }}
              >
                <Text style={styles.myTableEyebrow}>YOUR TABLE · ROUND {myTable.roundNumber}</Text>
                <Text style={styles.myTableLine}>
                  Table {myTable.tableNumber} vs {(myTable.seats ?? []).map((s) => s.name).filter(Boolean).filter((n) => n !== me?.name).join('') || 'opponent'}
                  {myTable.gameId ? ' — tap to play' : ` — ${myTable.status}`}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {room.champion ? (
            <View style={styles.championCard}>
              <Text style={styles.championEyebrow}>CHAMPION</Text>
              <Text style={styles.championName}>{room.champion.entry.name}</Text>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Standings</Text>
            <View style={styles.standingsCard}>
              <View style={styles.standingsHead}>
                <Text style={[styles.standingsCell, styles.standingsRank]}>#</Text>
                <Text style={[styles.standingsCell, { flex: 1 }]}>Player</Text>
                <Text style={styles.standingsCellWide}>W–L</Text>
                <Text style={styles.standingsCellWide}>Pts</Text>
                <Text style={styles.standingsCellWide}>Spread</Text>
              </View>
              {room.standings.length === 0 ? (
                <Text style={styles.emptyText}>No standings yet.</Text>
              ) : (
                room.standings.map((row) => {
                  const e = row.entry;
                  const isMe = user?.id === e.userId;
                  const av = resolveAvatar(e.avatarUrl);
                  return (
                    <View key={e.id} style={[styles.standingsRow, isMe && styles.standingsRowMe]}>
                      <Text style={[styles.standingsCell, styles.standingsRank]}>{row.rank}{row.tied ? '=' : ''}</Text>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        {av ? <Image source={{ uri: av }} style={styles.standingAvatar} /> : <View style={[styles.standingAvatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{e.name.slice(0, 1)}</Text></View>}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={styles.standingName}>{e.name}</Text>
                          <Text style={styles.standingHandle}>@{e.handle}</Text>
                        </View>
                      </View>
                      <Text style={styles.standingsCellWide}>{e.wins}–{e.losses}</Text>
                      <Text style={styles.standingsCellWide}>{e.points}</Text>
                      <Text style={styles.standingsCellWide}>{e.spread >= 0 ? '+' : ''}{e.spread}</Text>
                    </View>
                  );
                })
              )}
            </View>
          </View>

          {recentTables.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Tables</Text>
              {recentTables.map((tb) => {
                const slip = tb.scoreSlip;
                const names = (tb.seats ?? []).map((s) => s.name).join(' vs ');
                return (
                  <Pressable
                    key={tb.id}
                    style={styles.tableRow}
                    onPress={() => { if (tb.gameId) navigation.navigate('WatchGame', { gameId: tb.gameId }); }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={styles.tableNames}>{names || `Table ${tb.tableNumber}`}</Text>
                      <Text style={styles.tableMeta}>Round {tb.roundNumber} · Table {tb.tableNumber} · {tb.status}</Text>
                    </View>
                    {slip && slip.status === 'recorded' ? (
                      <Text style={styles.tableScore}>{slip.p1Score}–{slip.p2Score}</Text>
                    ) : tb.gameId ? (
                      <Text style={styles.tableWatch}>Watch ›</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
  errText: { color: colors.crimsonInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', paddingHorizontal: 24 },
  linkText: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.bold },
  backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
  btnDisabled: { opacity: 0.45 },
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginTop: 10 },

  headerCard: {
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusChip: { borderRadius: 6, backgroundColor: colors.surface3, paddingHorizontal: 7, paddingVertical: 3 },
  statusChipLive: { backgroundColor: 'rgba(224,62,82,0.15)' },
  statusChipText: { color: colors.ink2, fontSize: 10, fontFamily: fonts.extraBold, textTransform: 'uppercase' },
  headerWhen: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
  title: { color: colors.ink, fontSize: 24, fontFamily: fonts.extraBold, letterSpacing: -0.3, marginTop: 8 },
  hostLine: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  desc: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.bold },
  closedText: { color: colors.muted, fontSize: 13, fontFamily: fonts.medium, marginTop: 14 },

  myEntryBox: {
    marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(34,153,104,0.4)',
    backgroundColor: 'rgba(34,153,104,0.1)', padding: 14,
  },
  myEntryTitle: { color: colors.emeraldInk, fontSize: 14, fontFamily: fonts.extraBold },
  myEntrySub: { color: colors.ink2, fontSize: 12, fontFamily: fonts.medium, marginTop: 4 },
  myEntryActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  amberBtn: {
    flex: 1, backgroundColor: colors.gold, borderRadius: 10, paddingVertical: 11,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  amberBtnWide: {
    marginTop: 16, backgroundColor: colors.gold, borderRadius: 11, paddingVertical: 13,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  amberBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
  slateBtn: {
    flex: 1, backgroundColor: colors.surface3, borderRadius: 10, paddingVertical: 11,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center',
  },
  slateBtnText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold },
  myTableCard: {
    marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)',
    backgroundColor: 'rgba(245,184,0,0.08)', padding: 14,
  },
  myTableEyebrow: { color: colors.gold, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.2 },
  myTableLine: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, marginTop: 4 },

  championCard: {
    marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
    backgroundColor: 'rgba(245,184,0,0.08)', padding: 16, alignItems: 'center',
  },
  championEyebrow: { color: colors.gold, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.6 },
  championName: { color: colors.ink, fontSize: 22, fontFamily: fonts.extraBold, marginTop: 4 },

  section: { marginTop: 20 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginBottom: 10 },
  standingsCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 12,
  },
  standingsHead: {
    flexDirection: 'row', alignItems: 'center', paddingBottom: 8, marginBottom: 4,
    borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  standingsCell: { color: colors.muted2, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.4, textTransform: 'uppercase' },
  standingsCellWide: { width: 58, textAlign: 'right', color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  standingsRank: { width: 34 },
  standingsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderRadius: 8, paddingHorizontal: 4 },
  standingsRowMe: { backgroundColor: 'rgba(245,184,0,0.1)' },
  standingAvatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { color: colors.ink2, fontSize: 10, fontFamily: fonts.bold },
  standingName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  standingHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 10 },

  tableRow: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 12, marginBottom: 8,
  },
  tableNames: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  tableMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  tableScore: { color: colors.goldInk, fontSize: 14, fontFamily: fonts.extraBold },
  tableWatch: { color: colors.skyInk, fontSize: 12, fontFamily: fonts.bold },
  });
}
