import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Image, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { AppHeader } from '@/components/AppHeader';
import { MiniBoard } from '@/components/MiniBoard';

type Props = NativeStackScreenProps<RootStackParamList, 'WatchList'>;

type BoardTile = { letter: string; points: number; isBlank?: boolean };
type WatchCard = {
  id: string; mode: string; dictionary: string; minutesPerSide: number;
  playerOne: { name: string; handle: string; avatarUrl: string; rating: number; score: number };
  playerTwo: { name: string; handle: string; avatarUrl: string; rating: number; score: number };
  lastMoveWord?: string; lastMovePoints?: number; viewerCount: number;
  board: Record<string, BoardTile>; lastWordKeys: string[];
};

function avatarUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

type Filter = 'all' | 'human' | 'arena';

export function WatchScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [games, setGames] = useState<WatchCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ liveWatchGames: WatchCard[] }>('/api/games');
      setGames(data.liveWatchGames ?? []);
    } catch {
      // keep last list; next poll retries
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => { void load(); }, 6000);
      return () => clearInterval(t);
    }, [load]),
  );

  const shown = filter === 'human'
    ? games.filter((g) => g.mode !== 'arena')
    : filter === 'arena'
      ? games.filter((g) => g.mode === 'arena')
      : games;

  const playerRow = (p: WatchCard['playerOne'], score: number) => (
    <View style={styles.playerRow}>
      {avatarUrl(p.avatarUrl) ? (
        <Image source={{ uri: avatarUrl(p.avatarUrl) }} style={styles.playerAvatar} />
      ) : (
        <View style={[styles.playerAvatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{p.name.slice(0, 1)}</Text></View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={styles.playerName}>{p.name}</Text>
        <Text style={styles.playerMeta}>@{p.handle} · {p.rating}</Text>
      </View>
      <Text style={styles.playerScore}>{score}</Text>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Text style={styles.pageTitle}>Watch live</Text>
          <Text style={styles.pageSub}>Spectate live boards as they happen.</Text>

          <View style={styles.filterRow}>
            {([['all', 'All'], ['human', 'Human tables'], ['arena', 'Arena']] as Array<[Filter, string]>).map(([id, label]) => (
              <Pressable key={id} style={[styles.filterChip, filter === id && styles.filterChipOn]} onPress={() => setFilter(id)}>
                <Text style={[styles.filterText, filter === id && styles.filterTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {loading && games.length === 0 ? (
            <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>
          ) : shown.length === 0 ? (
            <Text style={styles.emptyText}>Nothing live right now — check back in a moment.</Text>
          ) : (
            shown.map((g) => (
              <View key={g.id} style={styles.card}>
                <View style={styles.cardBoard}>
                  <MiniBoard board={g.board} lastWordKeys={g.lastWordKeys} size={210} />
                </View>
                <View style={styles.cardBody}>
                  <View style={styles.badgeRow}>
                    <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveBadgeText}>LIVE</Text></View>
                    <Text style={styles.cardMeta}>{g.dictionary} · {g.minutesPerSide} min · {g.viewerCount} watching</Text>
                  </View>
                  {playerRow(g.playerOne, g.playerOne.score)}
                  {playerRow(g.playerTwo, g.playerTwo.score)}
                  {g.lastMoveWord ? (
                    <Text numberOfLines={1} style={styles.lastMove}>
                      Last: <Text style={{ color: colors.goldInk, fontFamily: fonts.bold }}>{g.lastMoveWord}{g.lastMovePoints != null ? ` +${g.lastMovePoints}` : ''}</Text>
                    </Text>
                  ) : null}
                  <Pressable style={styles.watchBtn} onPress={() => navigation.navigate('WatchGame', { gameId: g.id })}>
                    <Text style={styles.watchBtnText}>Watch board</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.5, marginTop: 4 },
  pageSub: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular, marginTop: 4, marginBottom: 14 },
  center: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 12 },

  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  filterChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.lineStrong,
  },
  filterChipOn: { backgroundColor: 'rgba(245,184,0,0.14)', borderColor: 'rgba(245,184,0,0.55)' },
  filterText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  filterTextOn: { color: colors.goldInk },

  card: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    marginBottom: 14, overflow: 'hidden',
  },
  cardBoard: { alignItems: 'center', paddingVertical: 10, backgroundColor: colors.rail },
  cardBody: { padding: 14 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  liveBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6,
    backgroundColor: 'rgba(224,62,82,0.15)', paddingHorizontal: 7, paddingVertical: 3,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.crimson },
  liveBadgeText: { color: colors.crimsonInk, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  cardMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  playerAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  playerName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  playerMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  playerScore: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold },
  lastMove: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 6 },
  watchBtn: {
    marginTop: 12, backgroundColor: colors.gold, borderRadius: 10, paddingVertical: 12,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  watchBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },
});
