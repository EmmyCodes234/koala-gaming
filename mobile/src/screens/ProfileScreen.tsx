import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Image, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, ApiUser } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Profile'>;

type BucketStats = {
  gamesPlayed: number; averageGame: number; averagePlay: number; highGame: number; bestPlay: number; bingos: number;
};
type Stats = {
  gamesPlayed: number; activeGames: number; gamesWon: number; pointsScored: number;
  bingosPlayed: number; phoniesPlayed: number; challengesWon: number; highGame: number; bestPlay: number; averageGame: number;
  bucketStats: Record<string, BucketStats>;
};
type ProfileUser = ApiUser & {
  email?: string; isFoundingPlayer?: boolean;
  achievements?: Array<{ badgeId: string; earnedAt: number }>;
};
type MeResponse = {
  user: ProfileUser | null;
  stats: Stats | null;
};

const BUCKETS: Array<{ key: string; label: string }> = [
  { key: 'cswRapid', label: 'CSW Rapid' },
  { key: 'cswRegular', label: 'CSW Regular' },
  { key: 'cswBlitz', label: 'CSW Blitz' },
  { key: 'nwlRapid', label: 'NWL Rapid' },
];

function resolveAvatar(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

export function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { user: authUser, signOut, refresh } = useAuth();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<MeResponse>('/api/auth/me?players=0');
      setMe(data);
    } catch {
      // keep context user as fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  async function doSignOut() {
    Alert.alert('Sign out?', 'You will need to sign in again to play.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          const root = (navigation as any).getParent?.()?.getParent?.();
          if (root?.reset) {
            root.reset({ index: 0, routes: [{ name: 'Login' }] });
          } else {
            navigation.reset({ index: 0, routes: [{ name: 'Splash' as any }] });
          }
        },
      },
    ]);
  }

  const user = (me?.user ?? authUser) as ProfileUser | null;
  const stats = me?.stats ?? null;
  const avatar = resolveAvatar(user?.avatarUrl);

  if (loading && !user) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }
  if (!user) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.muted}>Not signed in.</Text>
      </View>
    );
  }

  const winPct = stats && stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.backLink}>← Back</Text></Pressable>

          <View style={styles.identityCard}>
            {avatar ? (
              <Image source={{ uri: avatar }} style={styles.bigAvatar} />
            ) : (
              <View style={[styles.bigAvatar, styles.avatarFallback]}><Text style={styles.bigAvatarText}>{user.handle.slice(0, 1).toUpperCase()}</Text></View>
            )}
            <Text style={styles.fullName}>{user.fullName}</Text>
            <Text style={styles.handle}>@{user.handle}{user.isFoundingPlayer ? ' · Founding Player' : ''}</Text>
            {user.bio ? <Text style={styles.bio}>{user.bio}</Text> : null}
            <View style={styles.identityBtns}>
              <Pressable style={styles.editBtn} onPress={() => navigation.navigate('Settings')}>
                <Text style={styles.editBtnText}>Edit profile</Text>
              </Pressable>
              <Pressable style={styles.ranksBtn} onPress={() => navigation.navigate('Ranks')}>
                <Text style={styles.ranksBtnText}>Rankings</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ratings</Text>
            <View style={styles.ratingsGrid}>
              {BUCKETS.map((b) => (
                <View key={b.key} style={styles.ratingTile}>
                  <Text style={styles.ratingValue}>{user.ratings?.[b.key as keyof typeof user.ratings] ?? '—'}</Text>
                  <Text style={styles.ratingLabel}>{b.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {stats ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Career</Text>
              <View style={styles.statsGrid}>
                {[
                  ['Games', String(stats.gamesPlayed)],
                  ['Won', `${stats.gamesWon} (${winPct}%)`],
                  ['High game', String(stats.highGame)],
                  ['Best play', String(stats.bestPlay)],
                  ['Bingos', String(stats.bingosPlayed)],
                  ['Avg game', String(stats.averageGame)],
                  ['Challenges won', String(stats.challengesWon)],
                  ['Active', String(stats.activeGames)],
                ].map(([label, value]) => (
                  <View key={label} style={styles.statTile}>
                    <Text style={styles.statValue}>{value}</Text>
                    <Text style={styles.statLabel}>{label}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.bucketCard}>
                {BUCKETS.map((b) => {
                  const bs = stats.bucketStats?.[b.key];
                  return (
                    <View key={b.key} style={styles.bucketRow}>
                      <Text style={styles.bucketName}>{b.label}</Text>
                      <Text style={styles.bucketDetail}>
                        {bs ? `${bs.gamesPlayed} games · avg ${bs.averageGame} · high ${bs.highGame} · ${bs.bingos} bingos` : 'No games yet'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {user.achievements && user.achievements.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Badges</Text>
              <View style={styles.chipRow}>
                {user.achievements.map((a) => (
                  <View key={a.badgeId} style={styles.badgeChip}>
                    <Text style={styles.badgeChipText}>
                      {a.badgeId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <Pressable style={styles.signOutBtn} onPress={() => void doSignOut()}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
          <Pressable style={styles.refreshBtn} onPress={() => { void load(); void refresh(); }}>
            <Text style={styles.refreshText}>Refresh profile</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
  backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },

  identityCard: {
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    padding: 20, alignItems: 'center',
  },
  bigAvatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  bigAvatarText: { color: colors.goldInk, fontSize: 28, fontFamily: fonts.extraBold },
  fullName: { color: colors.ink, fontSize: 22, fontFamily: fonts.extraBold, marginTop: 12, textAlign: 'center' },
  handle: { color: colors.goldInk, fontSize: 14, fontFamily: fonts.medium, marginTop: 3 },
  bio: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  identityBtns: { flexDirection: 'row', gap: 8, marginTop: 16 },
  editBtn: {
    backgroundColor: colors.gold, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
  },
  editBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },
  ranksBtn: {
    backgroundColor: colors.surface3, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
  },
  ranksBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },

  section: { marginTop: 20 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginBottom: 10 },
  ratingsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ratingTile: {
    width: '48.5%', borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 14, alignItems: 'center',
  },
  ratingValue: { color: colors.goldInk, fontSize: 24, fontFamily: fonts.extraBold },
  ratingLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, marginTop: 4 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statTile: {
    width: '48.5%', borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 12, alignItems: 'center',
  },
  statValue: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold },
  statLabel: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.bold, marginTop: 3 },
  bucketCard: {
    marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 6,
  },
  bucketRow: { paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  bucketName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  bucketDetail: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2 },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badgeChip: { borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.14)', paddingHorizontal: 10, paddingVertical: 5 },
  badgeChipText: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold },

  signOutBtn: {
    marginTop: 28, borderRadius: 11, backgroundColor: 'rgba(224,62,82,0.12)', borderWidth: 1,
    borderColor: 'rgba(224,62,82,0.35)', paddingVertical: 13, alignItems: 'center',
  },
  signOutText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold },
  refreshBtn: { marginTop: 10, paddingVertical: 10, alignItems: 'center' },
  refreshText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
});
