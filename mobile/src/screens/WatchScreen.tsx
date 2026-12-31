import React, { useCallback, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { MiniBoard } from '@/components/MiniBoard';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { EyeTileIcon, PlusTileIcon, KoalaIcon } from '@/components/TileIcons';

type Props = NativeStackScreenProps<RootStackParamList, 'WatchList'>;

type BoardTile = { letter: string; points: number; isBlank?: boolean };
type WatchCard = {
  id: string; mode: string; arenaSlot: number | null; dictionary: string; minutesPerSide: number;
  playerOne: { name: string; handle: string; avatarUrl: string; countryCode: string; rating: number; score: number };
  playerTwo: { name: string; handle: string; avatarUrl: string; countryCode: string; rating: number; score: number };
  lastMoveWord?: string; lastMovePoints?: number; viewerCount: number;
  board: Record<string, BoardTile>; lastWordKeys: string[];
};

type Filter = 'all' | 'human' | 'arena';

export function WatchScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const [games, setGames] = useState<WatchCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');

  const contentWidth = Math.min(width - 40, 640);
  const boardSize = contentWidth - 2;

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
      const t = setInterval(() => { void load(); }, 5000);
      return () => clearInterval(t);
    }, [load]),
  );

  const humanGames = games.filter((g) => g.mode !== 'arena');
  const arenaGames = games.filter((g) => g.mode === 'arena');
  const shown = filter === 'human' ? humanGames : filter === 'arena' ? arenaGames : games;

  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'all', label: 'All boards', count: games.length },
    { id: 'human', label: 'Human tables', count: humanGames.length },
    { id: 'arena', label: 'Arena bots', count: arenaGames.length },
  ];

  function goPlay() {
    (navigation as any).getParent?.()?.navigate('Play');
  }
  function goBots() {
    (navigation as any).getParent?.()?.navigate('Bots');
  }

  const playerLine = (p: WatchCard['playerOne'], score: number, key: string) => (
    <View key={key} style={styles.playerLine}>
      <View style={styles.playerLeft}>
        <PlayerAvatar src={p.avatarUrl} name={p.name} size={22} />
        <Text numberOfLines={1} style={styles.playerName}>{p.name}</Text>
        <CountryFlag code={p.countryCode} size={12} />
      </View>
      <Text style={styles.playerScore}>{score}</Text>
    </View>
  );

  const skeletonCard = (key: number) => (
    <View key={key} style={styles.skeletonCard}>
      <View style={[styles.skeletonBoard, { height: boardSize }]} />
      <View style={styles.skeletonBody}>
        {[0, 1].map((i) => (
          <View key={i} style={styles.skeletonRow}>
            <View style={styles.skeletonAvatar} />
            <View style={styles.skeletonBar} />
          </View>
        ))}
        <View style={styles.skeletonBtn} />
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>

          {/* PageHeader (web WatchClient) */}
          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>Watch live</Text>
            <Text style={styles.pageSub}>Open any board to follow every move in real time.</Text>
            <View style={styles.headerActions}>
              <Pressable onPress={() => navigation.navigate('Arena')} hitSlop={8} style={styles.headerTextLink}>
                <Text style={styles.headerTextLinkText}>Arena record</Text>
              </Pressable>
              <Pressable onPress={() => navigation.navigate('ImportAnalyze')} hitSlop={8} style={styles.headerTextLink}>
                <Text style={styles.headerTextLinkText}>Import .gcg</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.playGameBtn, pressed && styles.btnPressed2]}
                onPress={goPlay}
              >
                <PlusTileIcon size={14} color="#181715" />
                <Text style={styles.playGameBtnText}>Play a game</Text>
              </Pressable>
            </View>
          </View>

          {/* Filter segment + auto-updating note */}
          <View style={styles.filterBar}>
            <View style={styles.segment}>
              {filters.map((item) => {
                const active = filter === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setFilter(item.id)}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    accessibilityState={active ? { selected: true } : {}}
                  >
                    <Text style={[styles.segmentText, active ? styles.segmentTextActive : styles.segmentTextMuted]}>{item.label}</Text>
                    <Text style={[styles.segmentCount, active ? styles.segmentCountActive : styles.segmentCountMuted]}>{item.count}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.autoUpdate}>
              <View style={styles.autoDot} />
              <Text style={styles.autoText}>Auto-updating live boards</Text>
            </View>
          </View>

          {loading && games.length === 0 ? (
            <View style={styles.cardsStack}>
              {[0, 1, 2].map(skeletonCard)}
            </View>
          ) : shown.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconBox}>
                <EyeTileIcon size={24} color={colors.crimson} />
              </View>
              <Text style={styles.emptyTitle}>
                {filter === 'arena'
                  ? 'Arena is resetting the next board'
                  : filter === 'human'
                    ? 'No human tables are live'
                    : 'No live games right now'}
              </Text>
              <Text style={styles.emptySub}>
                Start a match and this page will pick it up automatically — no refresh needed.
              </Text>
              <View style={styles.emptyBtns}>
                <Pressable style={({ pressed }) => [styles.emptyAmber, pressed && styles.btnPressed2]} onPress={goPlay}>
                  <Text style={styles.emptyAmberText}>Start a game</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.emptySlate, pressed && styles.btnPressed1]}
                  onPress={goBots}
                >
                  <KoalaIcon size={14} color={colors.ink} />
                  <Text style={styles.emptySlateText}>Play a Koala</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.cardsStack}>
              {shown.map((g) => {
                const isArena = g.mode === 'arena';
                const badgeLabel = isArena && g.arenaSlot === 1 ? 'Championship' : 'Live';
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => navigation.navigate('WatchGame', { gameId: g.id })}
                    style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                  >
                    <View style={styles.boardWrap}>
                      <MiniBoard board={g.board} lastWordKeys={g.lastWordKeys} size={boardSize} />
                      <View style={styles.overlayRow} pointerEvents="none">
                        <View style={styles.liveBadge}>
                          <View style={styles.liveDot} />
                          <Text style={styles.liveBadgeText}>{badgeLabel}</Text>
                        </View>
                        <View style={styles.viewerBadge}>
                          <EyeTileIcon size={11} color="rgba(255,255,255,0.7)" />
                          <Text style={styles.viewerBadgeText}>{g.viewerCount}</Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.cardBody}>
                      <View style={styles.playersStack}>
                        {playerLine(g.playerOne, g.playerOne.score, 'one')}
                        {playerLine(g.playerTwo, g.playerTwo.score, 'two')}
                      </View>
                      <Text style={styles.cardMeta}>
                        {g.dictionary} · {g.minutesPerSide}m ·{' '}
                        {g.lastMoveWord ? `${g.lastMoveWord} +${g.lastMovePoints ?? 0}` : 'Opening rack'}
                      </Text>
                      <View style={styles.watchCta}>
                        <EyeTileIcon size={13} color={colors.ink2} />
                        <Text style={styles.watchCtaText}>Watch live</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  btnPressed2: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  btnPressed1: { transform: [{ translateY: 1 }], borderBottomWidth: 2 },

  pageHeader: { marginBottom: 24 },
  pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.bold, letterSpacing: -0.6, lineHeight: 30 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 10, maxWidth: 560 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 16 },
  headerTextLink: { minHeight: 42, justifyContent: 'center', marginRight: 16 },
  headerTextLinkText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },
  playGameBtn: {
    minHeight: 42, borderRadius: 10, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16,
  },
  playGameBtnText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },

  filterBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 },
  segment: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 10, backgroundColor: colors.rail, padding: 4 },
  segmentBtn: {
    minHeight: 36, borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  segmentBtnActive: { backgroundColor: colors.wash },
  segmentText: { fontSize: 11.5, fontFamily: fonts.bold },
  segmentTextActive: { color: colors.ink },
  segmentTextMuted: { color: colors.muted },
  segmentCount: { fontSize: 10.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  segmentCountActive: { color: 'rgba(245,243,238,0.6)' },
  segmentCountMuted: { color: colors.faint },
  autoUpdate: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  autoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emerald },
  autoText: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium },

  cardsStack: { gap: 20 },

  card: {
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 9, shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  cardPressed: { borderColor: colors.lineStrong },
  boardWrap: { position: 'relative' },
  overlayRow: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', padding: 8,
  },
  liveBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 7,
    backgroundColor: 'rgba(24,23,21,0.85)', paddingHorizontal: 8, paddingVertical: 4,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.crimson },
  liveBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontFamily: fonts.extraBold, letterSpacing: 0.5, textTransform: 'uppercase' },
  viewerBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 7,
    backgroundColor: 'rgba(24,23,21,0.85)', paddingHorizontal: 6, paddingVertical: 4,
  },
  viewerBadgeText: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  cardBody: { padding: 16 },
  playersStack: { gap: 8 },
  playerLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  playerLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  playerName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flexShrink: 1 },
  playerScore: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], flexShrink: 0 },
  cardMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16, marginTop: 8, fontVariant: ['tabular-nums'] },
  watchCta: {
    marginTop: 12, minHeight: 38, width: '100%', borderRadius: 10, backgroundColor: colors.wash,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8,
  },
  watchCtaText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },

  emptyCard: {
    alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, paddingHorizontal: 24, paddingVertical: 64,
  },
  emptyIconBox: {
    width: 48, height: 48, borderRadius: 14, backgroundColor: colors.surface3,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, marginTop: 16, textAlign: 'center' },
  emptySub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 8, maxWidth: 384, textAlign: 'center' },
  emptyBtns: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 },
  emptyAmber: {
    minHeight: 40, borderRadius: 10, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 16, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
  },
  emptyAmberText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  emptySlate: {
    minHeight: 40, borderRadius: 10, backgroundColor: colors.surface3,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8,
  },
  emptySlateText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

  skeletonCard: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  skeletonBoard: { width: '100%', backgroundColor: colors.surface3 },
  skeletonBody: { padding: 14, gap: 12 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skeletonAvatar: { width: 22, height: 22, borderRadius: 8, backgroundColor: colors.surface3 },
  skeletonBar: { flex: 1, height: 10, borderRadius: 6, backgroundColor: colors.surface3 },
  skeletonBtn: { height: 36, borderRadius: 10, backgroundColor: colors.surface3 },
  });
}
