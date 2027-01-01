import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, ApiUser, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { BadgeArt } from '@/components/BadgeArt';
import { RatingIcon } from '@/components/UiIcons';
import {
  BADGES, sanitizeAchievements, achievementSignals, type UserAchievement,
} from '@/lib/badgeCatalog';
import {
  formatChallengeBadge, formatCompactFormatTag, formatRatingDelta, formatRelativeTime, formatShortDate, DEFAULT_RATING,
} from '@/lib/gameFormat';
import { BadgesPanelMobile, FoundingToken, TrophyCaseMobile } from '@/screens/ProfileScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'PublicProfile'>;

type BucketStats = { gamesPlayed: number; averageGame: number; averagePlay: number; highGame: number; bestPlay: number; bingos: number; lastUpdatedAt?: number };
type Stats = {
  gamesPlayed: number; activeGames: number; gamesWon: number; pointsScored: number;
  bingosPlayed: number; phoniesPlayed: number; challengesWon: number; highGame: number; bestPlay: number; averageGame: number;
  bucketStats: Record<string, BucketStats>;
};
type ActivitySeat = { name: string; handle: string; avatarUrl: string; countryCode: string; rating: number; score: number; isBot: boolean };
type ActivityGame = {
  id: string; dictionary: string; minutesPerSide: number; status: 'waiting' | 'live';
  turnIndex: 0 | 1; moveCount: number; viewerCount: number; updatedAt: number;
  playerOne: ActivitySeat; playerTwo: ActivitySeat;
};
type ActivitySnapshot = {
  online: boolean;
  activity: { kind: 'playing'; game: ActivityGame } | { kind: 'watching'; game: ActivityGame } | { kind: 'idle' };
};
type ActivityTone = 'playing' | 'watching' | 'idle' | 'offline';

const ACTIVITY_TONE: Record<ActivityTone, { dot: string; text: string; ring: string; wash: string }> = {
  playing: { dot: '#229968', text: '#4ee2a4', ring: 'rgba(34,153,104,0.35)', wash: 'rgba(34,153,104,0.1)' },
  watching: { dot: '#3b78a8', text: '#87b3d1', ring: 'rgba(59,120,168,0.35)', wash: 'rgba(59,120,168,0.1)' },
  idle: { dot: '#f5b800', text: '#f5c642', ring: 'rgba(245,184,0,0.3)', wash: 'rgba(245,184,0,0.08)' },
  offline: { dot: '#8c877d', text: '#9e998e', ring: 'rgba(255,255,255,0.05)', wash: 'rgba(255,255,255,0.06)' },
};

function describeActivity(snapshot: ActivitySnapshot | null, online?: boolean): { tone: ActivityTone; label: string; detail: string; game: ActivityGame | null } {
  if (!snapshot) {
    return online
      ? { tone: 'idle', label: 'Online', detail: '', game: null }
      : { tone: 'offline', label: 'Offline', detail: '', game: null };
  }
  const { activity } = snapshot;
  if (activity.kind === 'playing') {
    return {
      tone: 'playing',
      label: activity.game.status === 'waiting' ? 'Waiting at a table' : 'Playing now',
      detail: activity.game.status === 'waiting' ? 'The board is open for an opponent.' : `${activity.game.moveCount} move${activity.game.moveCount === 1 ? '' : 's'} played.`,
      game: activity.game,
    };
  }
  if (activity.kind === 'watching') {
    return {
      tone: 'watching',
      label: 'Watching live',
      detail: `${activity.game.playerOne.name} vs ${activity.game.playerTwo.name}.`,
      game: activity.game,
    };
  }
  if (snapshot.online) return { tone: 'idle', label: 'Online · idle', detail: 'Not in a match right now.', game: null };
  return { tone: 'offline', label: 'Offline', detail: 'Not online right now.', game: null };
}

type HistoryItem = {
  id: string; dictionary: string; minutesPerSide: number; overtimeMaxSec: number; incrementSec: number;
  challengeRule: string; rated: boolean; result: 'win' | 'loss' | 'draw';
  myScore: number; opponentScore: number; viewerWentFirst: boolean; ratingDelta?: number;
  seriesGameNumber?: number; moveCount: number; endReason?: string; endedAt: number;
  opponent: { name: string; handle: string; avatarUrl: string; countryCode: string; rating: number };
};

const RATING_BUCKETS: Array<{ key: 'cswRapid' | 'cswRegular' | 'cswBlitz' | 'nwlRapid'; title: string }> = [
  { key: 'cswRapid', title: 'CSW24 (Rapid)' },
  { key: 'cswRegular', title: 'CSW24 (Regular)' },
  { key: 'cswBlitz', title: 'CSW24 (Blitz)' },
  { key: 'nwlRapid', title: 'NWL23 (Rapid)' },
];

type ProfilePayload = {
  player: ApiUser;
  stats: Stats | null;
  history: HistoryItem[];
  activity: ActivitySnapshot | null;
};

export function PublicProfileScreen({ navigation, route }: Props) {
  const { handle } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user: authUser } = useAuth();
  const profilePath = `/api/players/${encodeURIComponent(handle)}/profile`;
  const boot = useMemo(() => getCachedApi<ProfilePayload>(profilePath), [profilePath]);
  const [data, setData] = useState<ProfilePayload | null>(() => boot);
  const [loading, setLoading] = useState(() => !boot);

  const load = useCallback(async () => {
    try {
      const payload = await apiFetch<ProfilePayload>(
        `/api/players/${encodeURIComponent(handle)}/profile`,
      );
      setData(payload);
    } catch {
      // leave null -> not-found state
    } finally {
      setLoading(false);
    }
  }, [handle]);

  useEffect(() => { void load(); }, [load]);

  // Live presence refresh (web usePlayerActivity: 30s poll).
  useEffect(() => {
    if (!handle) return;
    let active = true;
    const t = setInterval(() => {
      void apiFetch<{ activity?: ActivitySnapshot; player?: ApiUser }>(
        `/api/players/${encodeURIComponent(handle)}`,
      )
        .then((d) => {
          if (!active || !d.activity) return;
          setData((prev) => (prev ? { ...prev, activity: d.activity!, player: d.player ?? prev.player } : prev));
        })
        .catch(() => { /* keep last known status */ });
    }, 30000);
    return () => { active = false; clearInterval(t); };
  }, [handle]);

  const player = data?.player ?? null;
  const stats = data?.stats ?? null;
  const history = data?.history ?? [];
  const isMe = Boolean(player && authUser?.handle && player.handle.toLowerCase() === authUser.handle.toLowerCase());

  const cleanAchievements = useMemo(
    () => sanitizeAchievements(player?.achievements ?? []),
    [player?.achievements],
  );
  const isFoundingPlayer = Boolean(player?.isFoundingPlayer)
    || cleanAchievements.some((a) => a.badgeId === 'founding_player');
  const patronBadge = cleanAchievements
    .filter((a) => BADGES[a.badgeId]?.family === 'patrons')
    .sort((a, b) => (BADGES[b.badgeId]?.priority ?? 0) - (BADGES[a.badgeId]?.priority ?? 0))[0];
  const patronDef = patronBadge ? BADGES[patronBadge.badgeId] : undefined;
  const trophyCount = cleanAchievements.filter((a) => BADGES[a.badgeId]?.kind === 'trophy').length;

  const activityInfo = describeActivity(data?.activity ?? null, player?.online);
  const activityTone = ACTIVITY_TONE[activityInfo.tone];
  const followGame = activityInfo.game;

  function openChallenge() {
    if (!player) return;
    if (isMe) {
      navigation.navigate('Profile');
      return;
    }
    try {
      (navigation as any).getParent?.()?.navigate('Play', {
        screen: 'PlayHub',
        params: { challenge: player.handle },
      });
    } catch {
      try { navigation.navigate('PlayHub' as any, { challenge: player.handle } as any); } catch { /* noop */ }
    }
  }

  if (loading && !data) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.mutedText}>Loading profile…</Text>
      </View>
    );
  }

  if (!player) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.centerTitle}>Player not found</Text>
        <Text style={styles.mutedText}>@{handle} has no public Koala profile.</Text>
        <Pressable style={styles.amberBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.amberBtnText}>Back</Text>
        </Pressable>
      </View>
    );
  }

  const statBoxes = [
    { label: 'Games played', value: String(stats?.gamesPlayed ?? 0) },
    { label: 'Games won', value: String(stats?.gamesWon ?? 0) },
    { label: 'Points scored', value: (stats?.pointsScored ?? 0).toLocaleString('en-US') },
    { label: 'Bingos played', value: String(stats?.bingosPlayed ?? 0) },
    { label: 'Phonies played', value: String(stats?.phoniesPlayed ?? 0) },
    { label: 'Challenges won', value: String(stats?.challengesWon ?? 0) },
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>

          {/* Identity card */}
          <View style={styles.card}>
            <View style={styles.identityRow}>
              <PlayerAvatar
                src={player.avatarUrl}
                name={player.fullName}
                size={56}
                statusDot={player.online ? 'online' : null}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={[styles.nameRow, { flexWrap: 'wrap' }]}>
                  <Text style={styles.playerName}>{player.fullName}</Text>
                  <CountryFlag code={player.countryCode} size={17} />
                  {isFoundingPlayer ? <FoundingToken size={22} /> : null}
                </View>
                <View style={[styles.handleRow, { flexWrap: 'wrap' }]}>
                  <Text style={styles.handleText}>@{player.handle}</Text>
                  <Text style={styles.handleSep}>·</Text>
                  <View style={[styles.statusDot, { backgroundColor: activityTone.dot }]} />
                  <Text style={[styles.statusText, { color: activityTone.text }]}>
                    {activityInfo.label}{activityInfo.detail ? ` — ${activityInfo.detail}` : ''}
                  </Text>
                </View>
              </View>
            </View>

            <Pressable style={({ pressed }) => [styles.challengeBtn, pressed && styles.btnPressed]} onPress={openChallenge}>
              <Text style={styles.challengeBtnText}>
                {isMe ? 'View your profile' : `Challenge @${player.handle}`}
              </Text>
            </Pressable>

            {player.bio ? (
              <View style={styles.bioWrap}>
                <Text style={styles.bioText}>{player.bio}</Text>
              </View>
            ) : null}

            {patronBadge && patronDef ? (
              <View style={styles.patronCard}>
                <BadgeArt badgeId={patronBadge.badgeId} size={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.patronName}>{patronDef.name}</Text>
                  <Text style={styles.patronDesc}>{patronDef.description}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Career stats */}
          <View style={styles.statsGrid}>
            {statBoxes.map((s, i) => (
              <View
                key={s.label}
                style={[
                  styles.statCell,
                  i % 3 !== 2 && { borderRightWidth: 1, borderRightColor: colors.line },
                  i >= 3 && { borderTopWidth: 1, borderTopColor: colors.line },
                ]}
              >
                <Text style={styles.statValue}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>

          {/* Live follow card */}
          {followGame ? (
            <View style={[styles.followCard, { borderColor: activityTone.ring, backgroundColor: activityTone.wash }]}>
              <View style={styles.followHead}>
                <View style={[styles.statusDot, { backgroundColor: activityTone.dot }]} />
                <Text style={[styles.followStatus, { color: activityTone.text }]}>
                  {activityInfo.label.toUpperCase()}
                </Text>
                <Text style={styles.followSub}>
                  {activityInfo.tone === 'watching'
                    ? 'Spectating live'
                    : followGame.status === 'waiting'
                      ? 'Table open'
                      : 'Follow the board live'}
                </Text>
              </View>
              <View style={styles.followGame}>
                <Text numberOfLines={1} style={styles.followTeams}>
                  {followGame.playerOne.name} vs {followGame.playerTwo.name}
                </Text>
                <Text style={styles.followScore}>
                  {followGame.playerOne.score} – {followGame.playerTwo.score}
                </Text>
              </View>
              <Pressable
                style={({ pressed }) => [styles.watchBtn, pressed && styles.btnPressed]}
                onPress={() => navigation.navigate(
                  isMe && activityInfo.tone === 'playing' ? 'Game' : 'WatchGame',
                  { gameId: followGame.id },
                )}
              >
                <Text style={styles.watchBtnText}>
                  {isMe && activityInfo.tone === 'playing' ? 'Open your board →' : 'Watch match →'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Ratings */}
          <Text style={styles.sectionTitle}>Game ratings</Text>
          <View style={styles.ratingsWrap}>
            {RATING_BUCKETS.map((bucket) => {
              const b = stats?.bucketStats?.[bucket.key];
              const rating = player.ratings?.[bucket.key] ?? DEFAULT_RATING;
              return (
                <View key={bucket.key} style={styles.ratingCard}>
                  <View style={styles.ratingHead}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <RatingIcon bucket={bucket.key} size={16} />
                      <Text style={styles.ratingTitle}>{bucket.title}</Text>
                    </View>
                  </View>
                  <View style={{ padding: 16 }}>
                    <Text style={styles.ratingValue}>{rating}</Text>
                    <Text style={styles.ratingSub}>
                      {b?.lastUpdatedAt ? `on ${formatShortDate(b.lastUpdatedAt)}` : 'Unplayed yet'}
                    </Text>
                    {(b?.gamesPlayed ?? 0) > 0 ? (
                      <View style={styles.bucketRows}>
                        {([
                          { label: 'games played', val: b?.gamesPlayed ?? 0 },
                          { label: 'average game', val: b?.averageGame ?? 0 },
                          { label: 'high game', val: b?.highGame ?? 0 },
                          { label: 'best play', val: b?.bestPlay ?? 0 },
                        ]).map((row) => (
                          <View key={row.label} style={styles.bucketRow}>
                            <Text style={styles.bucketLabel}>{row.label}</Text>
                            <Text style={styles.bucketVal}>{row.val}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>

          {/* Trophies */}
          {trophyCount > 0 ? (
            <View style={styles.plainCard}>
              <View style={styles.plainHead}>
                <View>
                  <Text style={styles.plainTitle}>Trophies</Text>
                  <Text style={styles.plainSub}>
                    Tournament placements. Your highest trophy sits beside your name at the board.
                  </Text>
                </View>
                <Text style={styles.plainCount}>{trophyCount} earned</Text>
              </View>
              <TrophyCaseMobile achievements={cleanAchievements} />
            </View>
          ) : null}

          {/* Badges */}
          <View style={styles.plainCard}>
            <BadgesPanelMobile
              achievements={cleanAchievements}
              signals={achievementSignals({
                stats,
                ratings: player.ratings,
                dailyBestStreak: player.dailyBestStreak,
                forgeBestStreak: player.forgeBestStreak,
              })}
            />
          </View>

          {/* Recent games */}
          <Text style={styles.sectionTitle}>Recent games</Text>
          {history.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Text style={styles.emptyHistoryText}>No finished games yet.</Text>
            </View>
          ) : (
            history.map((game) => {
              const resultTone = game.result === 'win' ? colors.emeraldInk : game.result === 'loss' ? colors.crimsonInk : colors.muted;
              const hasDelta = game.rated && typeof game.ratingDelta === 'number' && game.ratingDelta !== 0;
              return (
                <View key={game.id} style={styles.historyCard}>
                  <View style={styles.historyHead}>
                    <View>
                      <Text style={styles.historyScore}>{game.myScore} – {game.opponentScore}</Text>
                      <Text style={styles.historyTime}>{formatRelativeTime(game.endedAt)}</Text>
                    </View>
                    <Text style={[styles.historyResult, { color: resultTone }]}>{game.result}</Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [styles.historyBody, pressed && styles.btnPressed]}
                    onPress={() => navigation.navigate(isMe ? 'Game' : 'WatchGame', { gameId: game.id })}
                  >
                    <View style={styles.historyOppRow}>
                      <PlayerAvatar src={game.opponent.avatarUrl} name={game.opponent.name} size={30} />
                      <Text numberOfLines={1} style={styles.historyOppText}>{game.opponent.name}</Text>
                      <CountryFlag code={game.opponent.countryCode} size={12} />
                    </View>
                    <Text style={styles.historyFormat}>
                      {formatCompactFormatTag({
                        dictionary: game.dictionary,
                        minutesPerSide: game.minutesPerSide,
                        overtimeMaxSec: game.overtimeMaxSec,
                        incrementSec: game.incrementSec,
                      })}
                    </Text>
                    {game.seriesGameNumber && game.seriesGameNumber > 1 ? (
                      <Text style={styles.historySeries}>Rematch Series · Game {game.seriesGameNumber}</Text>
                    ) : null}
                    <Text style={styles.historyEnds}>{game.endReason || 'Completed'} · {game.moveCount} turns</Text>
                    <View style={styles.historyFooter}>
                      <Text style={styles.historyFooterText}>{formatChallengeBadge(game.challengeRule)}</Text>
                      {hasDelta && game.ratingDelta !== undefined ? (
                        <Text style={[styles.historyFooterText, { color: game.ratingDelta > 0 ? colors.emeraldInk : colors.crimsonInk }]}>
                          {formatRatingDelta(game.ratingDelta)}
                        </Text>
                      ) : null}
                      <Text style={styles.historyFooterText}>{game.viewerWentFirst ? '1st' : '2nd'}</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.analyzeBtn, pressed && styles.btnPressed]}
                    onPress={() => navigation.navigate('Analyzer', { gameId: game.id })}
                  >
                    <Text style={styles.analyzeBtnText}>Analyze</Text>
                  </Pressable>
                </View>
              );
            })
          )}
          <View style={{ height: 24 }} />
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
    centerTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
    mutedText: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, textAlign: 'center' },
    backRow: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    btnPressed: { opacity: 0.75 },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', marginTop: 16,
    },
    amberBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },

    card: {
      borderRadius: 18, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, padding: 20,
    },
    identityRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    playerName: { color: colors.ink, fontSize: 20, fontFamily: fonts.extraBold, flexShrink: 1 },
    handleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
    handleText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular },
    handleSep: { color: colors.muted2, fontSize: 12.5, fontFamily: fonts.regular },
    statusDot: { width: 7, height: 7, borderRadius: 4 },
    statusText: { fontSize: 12, fontFamily: fonts.bold, flexShrink: 1 },
    challengeBtn: {
      marginTop: 16, minHeight: 38, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
    },
    challengeBtnText: { color: '#201806', fontSize: 12, fontFamily: fonts.extraBold },
    bioWrap: { marginTop: 16, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16 },
    bioText: { color: colors.ink3, fontSize: 14, fontFamily: fonts.regular, lineHeight: 20 },
    patronCard: {
      marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 14,
      borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
      backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 14, paddingVertical: 12,
    },
    patronName: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold },
    patronDesc: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 2 },

    statsGrid: {
      marginTop: 16, flexDirection: 'row', flexWrap: 'wrap',
      borderRadius: 16, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, overflow: 'hidden',
    },
    statCell: { width: '33.333%', paddingHorizontal: 16, paddingVertical: 20, alignItems: 'center' },
    statValue: { color: colors.ink, fontSize: 24, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    statLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold, marginTop: 4, textAlign: 'center' },

    followCard: { marginTop: 16, borderRadius: 16, borderWidth: 1, padding: 16 },
    followHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    followStatus: { fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.8 },
    followSub: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.regular },
    followGame: {
      marginTop: 10, borderRadius: 12, backgroundColor: colors.surface, padding: 12,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    },
    followTeams: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flex: 1 },
    followScore: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    watchBtn: {
      marginTop: 12, alignSelf: 'flex-end', minHeight: 40, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, paddingHorizontal: 16,
      alignItems: 'center', justifyContent: 'center',
    },
    watchBtnText: { color: '#201806', fontSize: 12, fontFamily: fonts.extraBold },

    sectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, marginTop: 32, marginBottom: 16 },
    ratingsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    ratingCard: {
      width: '48.5%', borderRadius: 16, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, overflow: 'hidden',
    },
    ratingHead: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 14 },
    ratingTitle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    ratingValue: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    ratingSub: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, marginTop: 4 },
    bucketRows: { marginTop: 14, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 6 },
    bucketRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    bucketLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular },
    bucketVal: { color: colors.ink, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    plainCard: {
      marginTop: 24, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, padding: 20,
    },
    plainHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
    plainTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
    plainSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 16, marginTop: 4, maxWidth: 420 },
    plainCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    emptyHistory: {
      borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
      paddingHorizontal: 24, paddingVertical: 40, alignItems: 'center',
    },
    emptyHistoryText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 19 },
    historyCard: {
      marginBottom: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, overflow: 'hidden',
    },
    historyHead: {
      flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8,
      borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 12,
    },
    historyScore: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    historyTime: { color: colors.ink3, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
    historyResult: { fontSize: 11, fontFamily: fonts.bold, textTransform: 'capitalize' },
    historyBody: { padding: 16 },
    historyOppRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    historyOppText: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, flexShrink: 1 },
    historyFormat: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.bold, marginTop: 10 },
    historySeries: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold, marginTop: 2 },
    historyEnds: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
    historyFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
    historyFooterText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    analyzeBtn: {
      borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.rail,
      paddingVertical: 10, alignItems: 'center',
    },
    analyzeBtnText: { color: colors.ink3, fontSize: 12, fontFamily: fonts.bold },
  });
}
