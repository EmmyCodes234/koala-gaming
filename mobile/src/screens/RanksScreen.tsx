import React, { useCallback, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { RatingIcon } from '@/components/UiIcons';

type Props = NativeStackScreenProps<RootStackParamList, 'Ranks'>;

type RankedPlayer = {
  id: string;
  rank: number;
  handle: string;
  fullName: string;
  avatarUrl: string;
  countryCode: string;
  rating: number;
  online?: boolean;
};

type RanksResponse = {
  scope: string;
  category: string;
  players: RankedPlayer[];
  you?: RankedPlayer | null;
  updatedAt?: number;
  error?: string;
};

type CategoryKey = 'cswRapid' | 'cswRegular' | 'cswBlitz' | 'nwlRapid';

// Mirrors RATING_BUCKETS from src/lib/gameFormat.ts (rankLabel + region).
const CATEGORY_LABELS: Array<{ id: CategoryKey; label: string; short: string }> = [
  { id: 'cswRapid', label: 'CSW Rapid', short: 'International' },
  { id: 'cswRegular', label: 'CSW Regular', short: 'International' },
  { id: 'cswBlitz', label: 'CSW Blitz', short: 'International' },
  { id: 'nwlRapid', label: 'NWL Rapid', short: 'North America' },
];

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    // Outer screen wrapper (kept from the existing mobile screen).
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingBottom: 48 },
    // Web container: mx-auto w-full max-w-[1080px] px-5 pt-6 pb-12.
    content: { maxWidth: 1080, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 24 },
    backRow: { marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
    // Web PageHeader: title + description.
    pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.bold, letterSpacing: -0.5 },
    pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 10, maxWidth: 560 },
    // Category chips row: mb-5 flex items-center gap-1 overflow-x-auto rounded-[11px] border border-line bg-rail p-1.
    chipScroll: { marginBottom: 20 },
    chipScrollContent: {
      flexDirection: 'row',
      gap: 4,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 11,
      backgroundColor: colors.rail,
    },
    chip: {
      minHeight: 38,
      flexShrink: 0,
      borderRadius: 8,
      paddingHorizontal: 12,
      justifyContent: 'center',
      alignItems: 'center',
    },
    chipText: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.muted },
    chipOn: { backgroundColor: colors.wash },
    chipTextOn: { color: colors.ink },
    // Main grid: grid grid-cols-1 gap-5.
    contentColumn: { flexDirection: 'column', gap: 20 },
    panel: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      padding: 32,
      alignItems: 'center',
    },
    panelText: { color: colors.muted2, fontSize: 12 },
    errorPanel: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)',
      backgroundColor: colors.surface,
      padding: 24,
      alignItems: 'center',
    },
    errorText: { color: colors.crimsonInk, fontSize: 14, fontFamily: fonts.bold },
    tryAgainBtn: {
      marginTop: 12,
      height: 36,
      borderRadius: 9,
      paddingHorizontal: 16,
      backgroundColor: colors.surface3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tryAgainBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    emptyPanel: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      padding: 24,
      alignItems: 'center',
    },
    emptyText: { color: colors.muted2, fontSize: 12 },
    // Podium grid: grid grid-cols-3 gap-2.
    podiumGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    // Table card: overflow-hidden rounded-[16px] border border-line bg-surface.
    tableCard: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    tableHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
      paddingHorizontal: 20,
      paddingVertical: 16,
    },
    tableHeaderLeft: { fontSize: 12, fontFamily: fonts.medium, color: colors.muted },
    tableHeaderRight: { fontSize: 11.5, color: colors.muted2 },
    // PodiumCard.
    podiumCard: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      padding: 14,
      alignItems: 'center',
    },
    podiumCardYou: { borderWidth: 2, borderColor: 'rgba(34,153,104,0.45)' },
    podiumMedal: { fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1 },
    podiumAvatarWrap: { marginTop: 6, justifyContent: 'center' },
    podiumHandle: { marginTop: 8, fontSize: 11.5, fontFamily: fonts.bold, color: colors.ink },
    podiumNameRow: { marginTop: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
    podiumName: { fontSize: 10, color: colors.muted2 },
    podiumRating: { marginTop: 6, fontSize: 18, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    podiumYou: { marginTop: 2, fontSize: 8.5, fontFamily: fonts.extraBold, color: colors.emeraldInk, textTransform: 'uppercase' },
    // RankRow.
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, minHeight: 60 },
    rowDivided: { borderTopWidth: 1, borderTopColor: colors.line },
    rowYou: { backgroundColor: 'rgba(34,153,104,0.08)' },
    rowRank: { width: 24, flexShrink: 0, textAlign: 'right', fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], color: colors.faint },
    rowMiddle: { flex: 1, minWidth: 0 },
    rowLink: { flexDirection: 'row', alignItems: 'center', minWidth: 0, gap: 6, color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    rowHandle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flexShrink: 1 },
    rowFullName: { color: colors.muted2, fontSize: 11.5 },
    rowRating: { flexShrink: 0, fontSize: 15, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], color: colors.goldInk },
    youBadge: { borderRadius: 5, backgroundColor: 'rgba(34,153,104,0.18)', paddingHorizontal: 4, paddingVertical: 1, fontSize: 8, fontFamily: fonts.extraBold, color: colors.emeraldInk, textTransform: 'uppercase' },
  });
}

function ranksPath(category: CategoryKey): string {
  const params = new URLSearchParams({ scope: 'club', category });
  return `/api/ranks?${params.toString()}`;
}

export function RanksScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const boot = useMemo(() => getCachedApi<RanksResponse>(ranksPath('cswRapid')), []);
  const [category, setCategory] = useState<CategoryKey>('cswRapid');
  const [players, setPlayers] = useState<RankedPlayer[]>(() => boot?.players ?? []);
  const [loading, setLoading] = useState(() => !boot);
  const [error, setError] = useState<string | null>(null);

  // Web: fetch(`/api/ranks?${params}`) with params { scope: 'club', category }.
  const load = useCallback(async () => {
    const path = ranksPath(category);
    const cached = getCachedApi<RanksResponse>(path);
    const hasCached = Boolean(cached && Array.isArray(cached.players));
    if (hasCached) {
      setPlayers(cached!.players);
      setError(null);
      setLoading(false);
    } else {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await apiFetch<RanksResponse>(path);
      if (!data || !Array.isArray(data.players)) {
        if (!hasCached) {
          setError(data?.error ?? 'Could not load the rankings.');
          setPlayers([]);
        }
        return;
      }
      setPlayers(data.players);
      setError(null);
    } catch (e: any) {
      if (!hasCached) {
        setError(e?.message || 'Could not reach the clubhouse. Try again.');
        setPlayers([]);
      }
    } finally {
      setLoading(false);
    }
  }, [category]);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  const pickCategory = (next: CategoryKey) => {
    if (next === category) return;
    const cached = getCachedApi<RanksResponse>(ranksPath(next));
    if (cached && Array.isArray(cached.players)) {
      setPlayers(cached.players);
      setError(null);
      setLoading(false);
    } else {
      setPlayers([]);
      setError(null);
      setLoading(true);
    }
    setCategory(next);
  };

  const podium = players.slice(0, 3);
  const rest = players.slice(3);
  const activeLabel =
    CATEGORY_LABELS.find((item) => item.id === category) ?? CATEGORY_LABELS[0];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>
          <Text style={styles.pageTitle}>Ranks</Text>
          <Text style={styles.pageSub}>
            The clubhouse table, sorted by live ratings. Recently active members only — quiet accounts fall off the board until their next game.
          </Text>

          {/* Category chips row (scope is always "club"). */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipScrollContent}
          >
            {CATEGORY_LABELS.map((item) => {
              const active = item.id === category;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => pickCategory(item.id)}
                  style={[styles.chip, active && styles.chipOn]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <RatingIcon bucket={item.id} size={14} color={active ? colors.ink : colors.muted2} />
                    <Text style={[styles.chipText, active && styles.chipTextOn]}>{item.label}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.contentColumn}>
            {loading ? (
              <View style={styles.panel}>
                <Text style={styles.panelText}>Loading the clubhouse table…</Text>
              </View>
            ) : error ? (
              <View style={styles.errorPanel}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable style={styles.tryAgainBtn} onPress={() => void load()}>
                  <Text style={styles.tryAgainBtnText}>Try again</Text>
                </Pressable>
              </View>
            ) : players.length === 0 ? (
              <View style={styles.emptyPanel}>
                <Text style={styles.emptyText}>
                  No registered players have played recently. Open a seek and put the first name on the board.
                </Text>
              </View>
            ) : (
              <>
                {podium.length > 0 && (
                  <View style={styles.podiumGrid}>
                    {podium.map((player) => (
                      <PodiumCard key={player.id} player={player} isYou={player.id === user?.id} onOpenProfile={(h) => navigation.navigate('PublicProfile', { handle: h })} />
                    ))}
                  </View>
                )}

                <View style={styles.tableCard}>
                  <View style={styles.tableHeader}>
                    <Text style={styles.tableHeaderLeft}>
                      {activeLabel.label} · {activeLabel.short}
                    </Text>
                    <Text style={styles.tableHeaderRight}>
                      {players.length} active {players.length === 1 ? 'member' : 'members'}
                    </Text>
                  </View>
                  {rest.map((player, index) => (
                    <RankRow key={player.id} player={player} isYou={player.id === user?.id} divided={index > 0} onOpenProfile={(h) => navigation.navigate('PublicProfile', { handle: h })} />
                  ))}
                </View>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function PodiumCard({ player, isYou, onOpenProfile }: { player: RankedPlayer; isYou: boolean; onOpenProfile: (handle: string) => void }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const medal =
    player.rank === 1 ? colors.goldInk : player.rank === 2 ? colors.ink3 : colors.bronze;
  return (
    <View style={[styles.podiumCard, isYou && styles.podiumCardYou]}>
      <Text style={[styles.podiumMedal, { color: medal }]}>
        {player.rank === 1 ? '1ST' : player.rank === 2 ? '2ND' : '3RD'}
      </Text>
      <View style={styles.podiumAvatarWrap}>
        <PlayerAvatar
          src={player.avatarUrl}
          name={player.fullName}
          size={38}
          statusDot={player.online ? 'online' : null}
        />
      </View>
      <Pressable onPress={() => onOpenProfile(player.handle)} hitSlop={6}>
        <Text style={styles.podiumHandle}>@{player.handle}</Text>
      </Pressable>
      <View style={styles.podiumNameRow}>
        <CountryFlag code={player.countryCode} size={11} />
        <Text style={styles.podiumName}>{player.fullName}</Text>
      </View>
      <Text style={[styles.podiumRating, { color: medal }]}>{player.rating}</Text>
      {isYou && <Text style={styles.podiumYou}>You</Text>}
    </View>
  );
}

function RankRow({ player, isYou, divided, onOpenProfile }: { player: RankedPlayer; isYou: boolean; divided: boolean; onOpenProfile: (handle: string) => void }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.row, divided && styles.rowDivided, isYou && styles.rowYou]}>
      <Text style={styles.rowRank}>{player.rank}</Text>
      <PlayerAvatar
        src={player.avatarUrl}
        name={player.fullName}
        size={30}
        statusDot={player.online ? 'online' : null}
      />
      <View style={styles.rowMiddle}>
        <View style={styles.rowLink}>
          <Pressable onPress={() => onOpenProfile(player.handle)} hitSlop={6}>
            <Text style={styles.rowHandle}>{`@${player.handle}`}</Text>
          </Pressable>
          <CountryFlag code={player.countryCode} size={12} />
          {isYou && <Text style={styles.youBadge}>You</Text>}
        </View>
        <Text style={styles.rowFullName}>{player.fullName}</Text>
      </View>
      <Text style={styles.rowRating}>{player.rating}</Text>
    </View>
  );
}
