import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { AppHeader } from '@/components/AppHeader';

type Props = NativeStackScreenProps<RootStackParamList, 'Arena'>;

type ArenaSummary = {
  games: number; santaWins: number; dropbearWins: number; draws: number;
  santaPoints: number; dropbearPoints: number; biggestMargin: number;
  biggestMarginWinner: 'santa' | 'dropbear' | null;
  lastResults: Array<{ id: string; santaScore: number; dropbearScore: number; at: number }>;
  updatedAt: number;
};
type ArenaData = {
  summary: ArenaSummary;
  live: { id: string; santaScore: number; dropbearScore: number; turnCount: number; updatedAt: number } | null;
};

function formatWhen(at: number): string {
  if (!at) return '—';
  try {
    return `${new Date(at).toLocaleString('en-GB', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
    })} UTC`;
  } catch {
    const d = new Date(at);
    return `${d.getUTCDate()} ${d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
  }
}

function arenaStreak(summary: ArenaSummary): { winner: 'santa' | 'dropbear' | null; count: number } {
  const winnerOf = (r: ArenaSummary['lastResults'][number]) =>
    r.santaScore > r.dropbearScore ? 'santa' : r.dropbearScore > r.santaScore ? 'dropbear' : 'draw';
  let winner: 'santa' | 'dropbear' | null = null;
  let count = 0;
  for (const result of summary.lastResults) {
    const w = winnerOf(result);
    if (w === 'draw') break;
    if (winner !== null && w !== winner) break;
    winner = w;
    count += 1;
  }
  return { winner, count };
}

export function ArenaScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<ArenaData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<ArenaData>('/api/arena');
      setData(res);
    } catch {
      // keep last known state
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => { void load(); }, 10000);
      return () => clearInterval(t);
    }, [load]),
  );

  const summary = data?.summary;
  const live = data?.live ?? null;
  const games = summary?.games ?? 0;
  const winRate = games > 0 && summary ? Math.round((summary.santaWins / games) * 100) : 0;
  const santaAvg = games > 0 && summary ? Math.round(summary.santaPoints / games) : 0;
  const dropbearAvg = games > 0 && summary ? Math.round(summary.dropbearPoints / games) : 0;
  const streak = summary ? arenaStreak(summary) : { winner: null, count: 0 };
  const biggest = summary?.biggestMarginWinner
    ? `${summary.biggestMarginWinner === 'santa' ? 'Santa' : 'Dropbear'} by ${summary.biggestMargin}`
    : '—';

  const statTile = (label: string, value: React.ReactNode, small = false) => (
    <View style={styles.statTile}>
      <Text style={styles.statLabel}>{label}</Text>
      {typeof value === 'string' ? (
        <Text style={[styles.statValue, small && styles.statValueSmall]}>{value}</Text>
      ) : value}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>The Arena</Text>
            <Text style={styles.pageSub}>One board, two house bots, non-stop. Every finished game is kept in the all-time record.</Text>
            <Pressable
              style={styles.watchLiveLink}
              hitSlop={8}
              onPress={() => {
                if (live) navigation.navigate('WatchGame', { gameId: live.id });
                else (navigation as any).getParent?.()?.navigate('Watch');
              }}
            >
              <Text style={styles.watchLiveLinkText}>Watch live</Text>
            </Pressable>
          </View>

          {loading && !data ? (
            <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>
          ) : summary ? (
            <>
              <View style={styles.panel}>
                <Text style={styles.matchupName}>Santa Koalaus</Text>
                <Text style={styles.matchupMeta}>2600 · House bot</Text>
                <View style={styles.scoreBlock}>
                  <Text style={styles.scoreLine}>
                    {summary.santaWins}
                    <Text style={styles.scoreDash}> – </Text>
                    {summary.dropbearWins}
                  </Text>
                  <Text style={styles.scoreSub}>
                    {games} game{games === 1 ? '' : 's'}{summary.draws > 0 ? ` · ${summary.draws} drawn` : ''}
                  </Text>
                </View>
                <Text style={[styles.matchupName, { textAlign: 'left' }]}>Dropbear</Text>
                <Text style={styles.matchupMeta}>2400 · House bot</Text>

                <View style={styles.liveRow}>
                  {live ? (
                    <>
                      <View style={styles.liveNowRow}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveNowText}>Live now</Text>
                        <Text style={styles.liveScore}>Santa {live.santaScore} – {live.dropbearScore} Dropbear</Text>
                      </View>
                      <Pressable onPress={() => navigation.navigate('WatchGame', { gameId: live.id })} hitSlop={8}>
                        <Text style={styles.openBoardText}>Open the board →</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Text style={styles.nextBoardText}>The next board is being set up.</Text>
                  )}
                </View>
              </View>

              <View style={styles.statsGrid}>
                {statTile('Santa win rate', `${winRate}%`)}
                {statTile('Average score', (
                  <Text style={styles.statValue}>
                    {santaAvg}
                    <Text style={styles.statValueMuted}> – {dropbearAvg}</Text>
                  </Text>
                ))}
                {statTile('Biggest win', biggest, true)}
                {statTile('Current streak', streak.winner ? `${streak.winner === 'santa' ? 'Santa' : 'Dropbear'} ×${streak.count}` : '—', true)}
              </View>

              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>Recent results</Text>
                  <Text style={styles.sectionCount}>Last {summary.lastResults.length || 0}</Text>
                </View>
                <View style={styles.panelFlush}>
                  {summary.lastResults.length === 0 ? (
                    <Text style={styles.emptyText}>
                      No finished games recorded yet. The first result lands here when this board ends.
                    </Text>
                  ) : (
                    summary.lastResults.map((result, i) => {
                      const winner = result.santaScore > result.dropbearScore ? 'santa'
                        : result.dropbearScore > result.santaScore ? 'dropbear' : 'draw';
                      return (
                        <Pressable
                          key={result.id}
                          style={[styles.resultRow, i === summary.lastResults.length - 1 && styles.rowLast]}
                          onPress={() => navigation.navigate('WatchGame', { gameId: result.id })}
                        >
                          <View style={styles.resultLeft}>
                            <View style={[
                              styles.resultDot,
                              { backgroundColor: winner === 'santa' ? colors.gold : winner === 'dropbear' ? colors.sky : colors.muted2 },
                            ]} />
                            <Text style={styles.resultWinner}>
                              {winner === 'santa' ? 'Santa Koalaus' : winner === 'dropbear' ? 'Dropbear' : 'Draw'}
                            </Text>
                          </View>
                          <View style={styles.resultRight}>
                            <Text style={styles.resultScore}>{result.santaScore} – {result.dropbearScore}</Text>
                            <Text style={styles.resultWhen}>{formatWhen(result.at)}</Text>
                            <Text style={styles.resultChev}>›</Text>
                          </View>
                        </Pressable>
                      );
                    })
                  )}
                </View>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 48 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  center: { paddingVertical: 48, alignItems: 'center' },
  rowLast: { borderBottomWidth: 0 },

  pageHeader: { marginBottom: 24 },
  pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.bold, letterSpacing: -0.6, lineHeight: 30 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 10, maxWidth: 560 },
  watchLiveLink: { alignSelf: 'flex-start', marginTop: 12, minHeight: 42, justifyContent: 'center' },
  watchLiveLinkText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },

  panel: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  panelFlush: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  matchupName: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  matchupMeta: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 4 },
  scoreBlock: { alignItems: 'center', paddingVertical: 4 },
  scoreLine: { color: colors.ink, fontSize: 34, fontFamily: fonts.bold, letterSpacing: -0.7, lineHeight: 34, fontVariant: ['tabular-nums'] },
  scoreDash: { color: colors.muted2 },
  scoreSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 4 },
  liveRow: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 20, paddingTop: 16 },
  liveNowRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emerald },
  liveNowText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.medium },
  liveScore: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
  openBoardText: { color: colors.ink3, fontSize: 12, fontFamily: fonts.bold, marginTop: 8 },
  nextBoardText: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 },
  statTile: { width: '48%', borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 14 },
  statLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
  statValue: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, lineHeight: 20, marginTop: 4, fontVariant: ['tabular-nums'] },
  statValueSmall: { fontSize: 14, lineHeight: 18 },
  statValueMuted: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },

  section: { marginTop: 24 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  sectionCount: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
  emptyText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, textAlign: 'center', paddingHorizontal: 16, paddingVertical: 24 },

  resultRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  resultLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultDot: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  resultWinner: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, flexShrink: 1 },
  resultRight: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 0 },
  resultScore: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  resultWhen: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  resultChev: { color: colors.faint, fontSize: 16, fontFamily: fonts.bold },
});
