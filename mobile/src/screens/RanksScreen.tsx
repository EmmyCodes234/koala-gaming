import React, { useCallback, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Image, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

type Props = NativeStackScreenProps<RootStackParamList, 'Ranks'>;

type RankedPlayer = {
  id: string; rank: number; handle: string; fullName: string; avatarUrl: string;
  countryCode: string; rating: number;
};
type RanksResponse = { scope: string; category: string; players: RankedPlayer[]; you: RankedPlayer | null };

const CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'cswRapid', label: 'CSW Rapid' },
  { key: 'cswRegular', label: 'CSW Regular' },
  { key: 'cswBlitz', label: 'CSW Blitz' },
  { key: 'nwlRapid', label: 'NWL Rapid' },
];

function resolveAvatar(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

export function RanksScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [category, setCategory] = useState('cswRapid');
  const [scope, setScope] = useState<'club' | 'forge'>('club');
  const [players, setPlayers] = useState<RankedPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<RanksResponse>(`/api/ranks?category=${encodeURIComponent(category)}&scope=${scope}`);
      setPlayers(data.players ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'The clubhouse table is unavailable right now.');
    } finally {
      setLoading(false);
    }
  }, [category, scope]);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  const medalColor = (rank: number) =>
    rank === 1 ? colors.gold : rank === 2 ? '#C0C4CC' : rank === 3 ? colors.bronze : colors.muted;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.backLink}>← Back</Text></Pressable>
          <Text style={styles.pageTitle}>Rankings</Text>
          <Text style={styles.pageSub}>The clubhouse table, updated after every rated game.</Text>

          <View style={styles.segment}>
            <Pressable style={[styles.segmentBtn, scope === 'club' && styles.segmentBtnActive]} onPress={() => setScope('club')}>
              <Text style={[styles.segmentText, scope === 'club' && styles.segmentTextActive]}>Club ratings</Text>
            </Pressable>
            <Pressable style={[styles.segmentBtn, scope === 'forge' && styles.segmentBtnActive]} onPress={() => setScope('forge')}>
              <Text style={[styles.segmentText, scope === 'forge' && styles.segmentTextActive]}>Forge</Text>
            </Pressable>
          </View>

          {scope === 'club' ? (
            <View style={styles.chipRow}>
              {CATEGORIES.map((c) => (
                <Pressable key={c.key} style={[styles.chip, category === c.key && styles.chipOn]} onPress={() => setCategory(c.key)}>
                  <Text style={[styles.chipText, category === c.key && styles.chipTextOn]}>{c.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {loading && players.length === 0 ? (
            <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>
          ) : players.length === 0 ? (
            <Text style={styles.emptyText}>No ranked players yet.</Text>
          ) : (
            <View style={styles.listCard}>
              {players.map((p) => {
                const isMe = user?.id === p.id;
                const av = resolveAvatar(p.avatarUrl);
                return (
                  <View key={p.id} style={[styles.row, isMe && styles.rowMe]}>
                    <Text style={[styles.rankNum, { color: medalColor(p.rank) }]}>{p.rank}</Text>
                    {av ? <Image source={{ uri: av }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{p.handle.slice(0, 1).toUpperCase()}</Text></View>}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={styles.playerName}>{p.fullName}{isMe ? ' (you)' : ''}</Text>
                      <Text style={styles.playerHandle}>@{p.handle}</Text>
                    </View>
                    <Text style={styles.rating}>{p.rating}</Text>
                  </View>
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
  scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { paddingVertical: 48, alignItems: 'center' },
  pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.5 },
  pageSub: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular, marginTop: 4, marginBottom: 14 },
  backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginBottom: 12 },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 12 },

  segment: { flexDirection: 'row', gap: 2, borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginBottom: 12 },
  segmentBtn: { flex: 1, borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: colors.surface4 },
  segmentText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold },
  segmentTextActive: { color: colors.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.lineStrong,
  },
  chipOn: { backgroundColor: 'rgba(245,184,0,0.14)', borderColor: 'rgba(245,184,0,0.55)' },
  chipText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  chipTextOn: { color: colors.goldInk },

  listCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 9 },
  rowMe: { backgroundColor: 'rgba(245,184,0,0.1)' },
  rankNum: { width: 30, textAlign: 'center', fontSize: 15, fontFamily: fonts.extraBold },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  playerName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  playerHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  rating: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.extraBold },
  });
}
