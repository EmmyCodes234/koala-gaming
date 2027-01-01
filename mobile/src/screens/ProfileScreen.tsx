import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, Alert, Modal, FlatList, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, ApiUser, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { StarIcon, CheckIcon } from '@/components/UiIcons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { KoalaIcon, XIcon, EyeTileIcon } from '@/components/TileIcons';
import { BadgeArt } from '@/components/BadgeArt';
import { COUNTRIES, getCountryName } from '@/lib/countries';
import {
  BADGES, BADGE_FAMILIES, BACKFILL_DETAIL, sanitizeAchievements, highestAchievement,
  achievementSignals, achievementProgress, familyLabel, type BadgeDef, type UserAchievement,
} from '@/lib/badgeCatalog';
import {
  formatChallengeBadge, formatCompactFormatTag, formatRatingDelta, formatRelativeTime, formatShortDate, DEFAULT_RATING,
} from '@/lib/gameFormat';

type Props = NativeStackScreenProps<RootStackParamList, 'Profile'>;

type BucketStats = { gamesPlayed: number; averageGame: number; averagePlay: number; highGame: number; bestPlay: number; bingos: number; lastUpdatedAt?: number };
type Stats = {
  gamesPlayed: number; activeGames: number; gamesWon: number; pointsScored: number;
  bingosPlayed: number; phoniesPlayed: number; challengesWon: number; highGame: number; bestPlay: number; averageGame: number;
  bucketStats: Record<string, BucketStats>;
};
type ProfileUser = ApiUser;
type MeResponse = { user: ProfileUser | null; stats: Stats | null };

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

const RATING_BUCKETS: Array<{ key: string; title: string }> = [
  { key: 'cswRapid', title: 'CSW24 (Rapid)' },
  { key: 'cswRegular', title: 'CSW24 (Regular)' },
  { key: 'cswBlitz', title: 'CSW24 (Blitz)' },
  { key: 'nwlRapid', title: 'NWL23 (Rapid)' },
];

const DICEBEAR_STYLES = [
  { id: 'thumbs', label: 'Thumbs' },
  { id: 'bottts-neutral', label: 'Bots' },
  { id: 'fun-emoji', label: 'Classic' },
  { id: 'notionists-neutral', label: 'Sketch' },
];

const RARITY_LABEL: Record<string, string> = { legendary: 'Legendary', epic: 'Epic', rare: 'Rare', uncommon: 'Uncommon', common: 'Common' };
const RARITY_TONE: Record<string, string> = {
  legendary: '#f5c642', epic: '#87b3d1', rare: '#c98b5a', uncommon: '#87b3d1', common: '#4ee2a4',
};

function MedalToken({ badgeId, size, dim = false }: { badgeId: string; size: number; dim?: boolean }) {
  return (
    <View style={{ opacity: dim ? 0.45 : 1 }}>
      <BadgeArt badgeId={badgeId} size={size} />
    </View>
  );
}

export function FoundingToken({ size = 22 }: { size?: number }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.medalToken, { width: size, height: size, borderRadius: size / 2, borderColor: colors.goldEdge, backgroundColor: colors.gold }]}>
      <StarIcon size={Math.round(size * 0.5)} color="#181715" />
    </View>
  );
}

export function ProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user: authUser, signOut, refresh } = useAuth();
  const bootMe = useMemo(() => getCachedApi<MeResponse>('/api/auth/me?players=0'), []);
  const bootHistory = useMemo(() => getCachedApi<{ games?: HistoryItem[] }>('/api/profile/history'), []);
  const historyLoadedRef = useRef(Boolean(bootHistory));
  const [me, setMe] = useState<MeResponse | null>(() => bootMe);
  const [loading, setLoading] = useState(() => !bootMe);
  const [history, setHistory] = useState<HistoryItem[]>(() => bootHistory?.games ?? []);
  const [historyLoading, setHistoryLoading] = useState(() => !bootHistory);
  const [achievements, setAchievements] = useState<UserAchievement[]>(() => bootMe?.user?.achievements ?? []);

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('NG');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [activity, setActivity] = useState<ActivitySnapshot | null>(null);

  const user = (me?.user ?? authUser) as ProfileUser | null;
  const stats = me?.stats ?? null;

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<MeResponse>('/api/auth/me?players=0');
      setMe(data);
      setAchievements(data.user?.achievements ?? []);
    } catch {
      // keep context user as fallback
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    if (!historyLoadedRef.current) setHistoryLoading(true);
    try {
      const data = await apiFetch<{ games?: HistoryItem[] }>('/api/profile/history');
      historyLoadedRef.current = true;
      setHistory(data.games ?? []);
    } catch {
      if (!historyLoadedRef.current) {
        historyLoadedRef.current = true;
        setHistory([]);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => { void load(); void loadHistory(); }, [load, loadHistory]),
  );

  // Owner badge backfill (web PlayerProfileView).
  useEffect(() => {
    let active = true;
    void apiFetch<{ achievements?: UserAchievement[] }>('/api/badges/sync', { method: 'POST', body: '{}' })
      .then((data) => { if (active && data?.achievements) setAchievements(data.achievements); })
      .catch(() => { /* keep existing */ });
    return () => { active = false; };
  }, []);

  // Live presence (web usePlayerActivity: public card, 30s poll on profile).
  useEffect(() => {
    if (!user?.handle) return;
    let active = true;
    const loadActivity = async () => {
      try {
        const data = await apiFetch<{ activity?: ActivitySnapshot }>(`/api/players/${encodeURIComponent(user.handle)}`);
        if (active && data.activity) setActivity(data.activity);
      } catch { /* keep last known status */ }
    };
    void loadActivity();
    const t = setInterval(() => { void loadActivity(); }, 30000);
    return () => { active = false; clearInterval(t); };
  }, [user?.handle]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName ?? '');
      setCountryCode(user.countryCode ?? 'NG');
      setBio(user.bio ?? '');
      setAvatarUrl(user.avatarUrl ?? '');
    }
  }, [user?.id]);

  async function handleSave() {
    setSaving(true);
    setProfileMsg(null);
    try {
      const data = await apiFetch<{ user?: ProfileUser }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, countryCode, bio, avatarUrl }),
      });
      if (data.user) {
        setMe((prev) => (prev ? { ...prev, user: data.user! } : prev));
        void refresh();
        setEditing(false);
        setProfileMsg({ ok: true, text: 'Profile updated.' });
      } else {
        setProfileMsg({ ok: false, text: 'Could not save profile changes.' });
      }
    } catch (e: any) {
      setProfileMsg({ ok: false, text: e?.message || 'Network error saving profile.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleRandomAvatar(styleId = 'thumbs') {
    if (!user) return;
    setProfileMsg(null);
    const seed = `${user.handle}-${Math.random().toString(36).slice(2, 7)}`;
    const nextUrl = styleId === 'thumbs'
      ? `https://api.dicebear.com/9.x/thumbs/png?seed=${encodeURIComponent(seed)}&backgroundColor=f5b800,229968,3b78a8,e03e52`
      : `https://api.dicebear.com/9.x/${styleId}/png?seed=${encodeURIComponent(seed)}`;
    setAvatarUrl(nextUrl);
    if (!editing) {
      try {
        const data = await apiFetch<{ user?: ProfileUser }>('/api/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ avatarUrl: nextUrl }),
        });
        if (data.user) {
          setMe((prev) => (prev ? { ...prev, user: data.user! } : prev));
          void refresh();
        } else {
          setProfileMsg({ ok: false, text: 'Could not update avatar.' });
        }
      } catch (e: any) {
        setProfileMsg({ ok: false, text: e?.message || 'Network error updating avatar.' });
      }
    }
  }

  async function handleUploadPhoto() {
    setProfileMsg(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { setProfileMsg({ ok: false, text: 'Permission to access photos was denied.' }); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const maxDim = 192;
      const scale = Math.min(1, maxDim / Math.max(asset.width || maxDim, asset.height || maxDim));
      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: Math.max(1, Math.round((asset.width || maxDim) * scale)), height: Math.max(1, Math.round((asset.height || maxDim) * scale)) } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      if (!manipulated.base64) { setProfileMsg({ ok: false, text: 'Could not read that image.' }); return; }
      const compressed = `data:image/jpeg;base64,${manipulated.base64}`;
      if (compressed.length > 65000) {
        setProfileMsg({ ok: false, text: 'Compressed image is still too large. Pick a smaller photo.' });
        return;
      }
      setAvatarUrl(compressed);
    } catch {
      setProfileMsg({ ok: false, text: 'Could not read that image.' });
    }
  }

  function doSignOut() {
    Alert.alert('Sign out?', 'You will need to sign in again to play.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          const root = (navigation as any).getParent?.()?.getParent?.();
          if (root?.reset) root.reset({ index: 0, routes: [{ name: 'Login' }] });
        },
      },
    ]);
  }

  function goAuth(route: 'Login' | 'Signup') {
    (navigation as any).getParent?.()?.getParent?.()?.navigate?.(route);
  }
  function goPlay() {
    (navigation as any).getParent?.()?.navigate('Play');
  }
  function openAnalyzer(gameId: string) {
    try {
      navigation.navigate('Analyzer' as any, { gameId } as any);
    } catch {
      (navigation as any).getParent?.()?.navigate('Play', { screen: 'Analyzer', params: { gameId } });
    }
  }

  const cleanAchievements = useMemo(() => sanitizeAchievements(achievements), [achievements]);
  const isFoundingPlayer = Boolean(user?.isFoundingPlayer)
    || cleanAchievements.some((a) => a.badgeId === 'founding_player');
  const patronBadge = cleanAchievements
    .filter((a) => BADGES[a.badgeId]?.family === 'patrons')
    .sort((a, b) => (BADGES[b.badgeId]?.priority ?? 0) - (BADGES[a.badgeId]?.priority ?? 0))[0];
  const patronDef = patronBadge ? BADGES[patronBadge.badgeId] : undefined;
  const trophyEntries = cleanAchievements.filter((a) => BADGES[a.badgeId]?.kind === 'trophy');
  const activityInfo = describeActivity(activity, user?.online);
  const headerStatus = activityInfo;
  const activityTone = ACTIVITY_TONE[activityInfo.tone];
  const followGame = activityInfo.game;

  const statBoxes = [
    { label: 'Games played', value: String(stats?.gamesPlayed ?? 0) },
    { label: 'Games won', value: String(stats?.gamesWon ?? 0) },
    { label: 'Points scored', value: (stats?.pointsScored ?? 0).toLocaleString('en-US') },
    { label: 'Bingos played', value: String(stats?.bingosPlayed ?? 0) },
    { label: 'Phonies played', value: String(stats?.phoniesPlayed ?? 0) },
    { label: 'Challenges won', value: String(stats?.challengesWon ?? 0) },
  ];

  if (loading && !user) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (!user || user.isGuest) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <AppHeader navigation={navigation} />
        <View style={styles.signedOutWrap}>
          <View style={styles.signedOutIconBox}>
            <KoalaIcon size={32} color="#181715" />
          </View>
          <Text style={styles.signedOutTitle}>
            {user?.isGuest ? 'Claim your Koala profile' : 'Sign in to view your profile'}
          </Text>
          <Text style={styles.signedOutSub}>
            {user?.isGuest
              ? 'You are playing as a guest. Create a handle to keep your games, earn ratings, and appear on leaderboards.'
              : 'Create a Koala handle to track ratings, customize your avatar, and challenge open tables.'}
          </Text>
          <View style={styles.signedOutBtns}>
            <Pressable style={({ pressed }) => [styles.amberBtn, pressed && styles.btnPressed2]} onPress={() => goAuth('Signup')}>
              <Text style={styles.amberBtnText}>Create account</Text>
            </Pressable>
            <Pressable onPress={() => goAuth('Login')} hitSlop={8}>
              <Text style={styles.signInText}>Sign in</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  const filteredCountries = COUNTRIES.filter((c) =>
    !countrySearch.trim()
    || c.name.toLowerCase().includes(countrySearch.trim().toLowerCase())
    || c.code.toLowerCase().includes(countrySearch.trim().toLowerCase()),
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.column}>

            {/* Identity card */}
            <View style={styles.identityCard}>
              <View style={styles.identityTop}>
                <PlayerAvatar src={editing ? avatarUrl : user.avatarUrl} name={user.fullName} size={56} statusDot={user.online ? 'online' : null} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.nameRow}>
                    <Text numberOfLines={1} style={styles.fullName}>{user.fullName}</Text>
                    <CountryFlag code={user.countryCode} size={17} />
                    {isFoundingPlayer ? <FoundingToken size={22} /> : null}
                  </View>
                  <View style={styles.statusRow}>
                    <Text style={styles.handle}>@{user.handle}</Text>
                    <Text style={styles.statusDotSep}>·</Text>
                    <View style={[styles.statusDot, { backgroundColor: ACTIVITY_TONE[headerStatus.tone].dot }]} />
                    <Text style={[styles.statusText, { color: ACTIVITY_TONE[headerStatus.tone].text, fontFamily: fonts.bold }]}>
                      {headerStatus.label}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.headerActions}>
                <Pressable style={styles.headerActionBtn} onPress={() => navigation.navigate('ImportAnalyze')}>
                  <Text style={styles.headerActionText}>Study .gcg</Text>
                </Pressable>
                <Pressable style={styles.headerActionBtn} onPress={() => navigation.navigate('Settings')}>
                  <Text style={styles.headerActionText}>Settings</Text>
                </Pressable>
                <Pressable style={styles.headerActionBtn} onPress={doSignOut}>
                  <Text style={styles.headerActionText}>Sign out</Text>
                </Pressable>
              </View>

              {editing ? (
                <View style={styles.avatarStylesRow}>
                  {DICEBEAR_STYLES.map((st) => (
                    <Pressable key={st.id} style={styles.avatarStyleBtn} onPress={() => void handleRandomAvatar(st.id)}>
                      <Text style={styles.avatarStyleText}>New {st.label}</Text>
                    </Pressable>
                  ))}
                  <Pressable style={styles.avatarStyleBtn} onPress={() => void handleUploadPhoto()}>
                    <Text style={styles.avatarStyleText}>Upload photo</Text>
                  </Pressable>
                </View>
              ) : null}

              {profileMsg ? (
                <View style={[styles.msgBox, profileMsg.ok ? styles.msgBoxOk : styles.msgBoxErr]}>
                  <Text style={[styles.msgText, profileMsg.ok ? styles.msgTextOk : styles.msgTextErr]}>{profileMsg.text}</Text>
                </View>
              ) : null}

              {editing ? (
                <View style={styles.editForm}>
                  <View>
                    <Text style={styles.fieldLabel}>Full name</Text>
                    <TextInput value={fullName} onChangeText={setFullName} style={styles.fieldInput} accessibilityLabel="Full name" />
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Country</Text>
                    <Pressable style={styles.countryField} onPress={() => { setCountrySearch(''); setCountryPickerOpen(true); }}>
                      <CountryFlag code={countryCode} size={16} />
                      <Text style={styles.countryFieldText}>{getCountryName(countryCode)}</Text>
                      <Text style={styles.countryFieldCode}>{countryCode}</Text>
                    </Pressable>
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Bio</Text>
                    <TextInput value={bio} onChangeText={setBio} style={styles.fieldInput} accessibilityLabel="Bio" />
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Avatar URL</Text>
                    <TextInput
                      value={avatarUrl}
                      onChangeText={setAvatarUrl}
                      style={styles.fieldInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                      accessibilityLabel="Avatar URL"
                    />
                  </View>
                  <View style={styles.editBtns}>
                    <Pressable
                      style={({ pressed }) => [styles.amberBtnSm, (saving || pressed) && styles.btnDisabled]}
                      onPress={() => void handleSave()}
                      disabled={saving}
                    >
                      <Text style={styles.amberBtnSmText}>{saving ? 'Saving...' : 'Save changes'}</Text>
                    </Pressable>
                    <Pressable style={styles.slateBtnSm} onPress={() => setEditing(false)} disabled={saving}>
                      <Text style={styles.slateBtnSmText}>Cancel</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.bioRow}>
                  <Text style={styles.bioText}>{user.bio ?? ''}</Text>
                  <Pressable onPress={() => setEditing(true)} hitSlop={8}>
                    <Text style={styles.editLink}>Edit profile</Text>
                  </Pressable>
                </View>
              )}

              {patronBadge && patronDef ? (
                <View style={styles.patronBanner}>
                  <MedalToken badgeId={patronBadge.badgeId} size={44} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.patronName}>{patronDef.name}</Text>
                    <Text style={styles.patronDesc}>{patronDef.description}</Text>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Career stats 3x2 (2 per row on phone) */}
            <View style={styles.statsCard}>
              {[0, 2, 4].map((rowStart) => (
                <View key={rowStart} style={[styles.statsRow, rowStart === 4 && styles.rowLast]}>
                  {statBoxes.slice(rowStart, rowStart + 2).map((stat, ci) => (
                    <View key={stat.label} style={[styles.statCell, ci === 0 && styles.statCellLeft]}>
                      <Text style={styles.statValue}>{stat.value}</Text>
                      <Text style={styles.statLabel}>{stat.label}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>

            {followGame ? (
              <View style={[styles.followCard, { borderColor: activityTone.ring, backgroundColor: activityTone.wash }]}>
                <View style={styles.followTopRow}>
                  <View style={[styles.statusDot, { backgroundColor: activityTone.dot }]} />
                  <Text style={[styles.followStatus, { color: activityTone.text }]}>
                    {activityInfo.label.toUpperCase()}
                  </Text>
                  <Text style={styles.followNote}>
                    {activityInfo.tone === 'watching'
                      ? 'Spectating live'
                      : followGame.status === 'waiting'
                        ? 'Table open'
                        : 'Follow the board live'}
                  </Text>
                </View>
                <View style={styles.gameSummaryBox}>
                  {[
                    { seat: followGame.playerOne, index: 0 },
                    { seat: followGame.playerTwo, index: 1 },
                  ].map(({ seat, index }) => {
                    const onTurn = followGame.status === 'live' && followGame.turnIndex === index;
                    const isMe = seat.handle === user.handle;
                    return (
                      <View key={`${seat.handle}-${index}`} style={styles.seatRow}>
                        <View style={styles.seatLeft}>
                          <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={20} />
                          <Text numberOfLines={1} style={[styles.seatName, { color: isMe ? colors.ink : colors.ink2 }]}>{seat.name}</Text>
                          <CountryFlag code={seat.countryCode} size={11} />
                          {seat.isBot ? (
                            <View style={styles.botPill}><Text style={styles.botPillText}>bot</Text></View>
                          ) : null}
                          {onTurn ? <View style={styles.turnDot} /> : null}
                        </View>
                        <Text style={styles.seatScore}>{seat.score}</Text>
                      </View>
                    );
                  })}
                  <View style={styles.summaryFooter}>
                    <Text numberOfLines={1} style={styles.summaryMeta}>
                      {followGame.status === 'waiting'
                        ? 'Waiting for opponent'
                        : formatCompactFormatTag({ dictionary: followGame.dictionary, minutesPerSide: followGame.minutesPerSide })}
                    </Text>
                    {followGame.status === 'live' ? (
                      <View style={styles.viewersRow}>
                        <EyeTileIcon size={11} color={colors.muted2} />
                        <Text style={styles.summaryMeta}>{followGame.viewerCount}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <Pressable
                  style={({ pressed }) => [styles.followCta, pressed && styles.btnPressed2]}
                  onPress={() => {
                    if (activityInfo.tone === 'playing') navigation.navigate('Game', { gameId: followGame.id });
                    else navigation.navigate('WatchGame', { gameId: followGame.id });
                  }}
                >
                  <Text style={styles.followCtaText}>
                    {activityInfo.tone === 'playing' ? 'Open your board' : 'Watch match'} →
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Game ratings */}
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Game ratings</Text>
                <View style={styles.livePill}><Text style={styles.livePillText}>Live</Text></View>
              </View>
              {RATING_BUCKETS.map((bucketMeta) => {
                const bucket = stats?.bucketStats?.[bucketMeta.key];
                const rating = user.ratings?.[bucketMeta.key as keyof typeof user.ratings] ?? DEFAULT_RATING;
                return (
                  <View key={bucketMeta.key} style={styles.ratingCard}>
                    <View style={styles.ratingCardHead}>
                      <Text style={styles.ratingCardTitle}>{bucketMeta.title}</Text>
                    </View>
                    <View style={styles.ratingCardBody}>
                      <Text style={styles.ratingValue}>{rating}</Text>
                      <Text style={styles.ratingSub}>
                        {bucket?.lastUpdatedAt ? `on ${formatShortDate(bucket.lastUpdatedAt)}` : 'Unplayed yet'}
                      </Text>
                      {(bucket?.gamesPlayed ?? 0) > 0 ? (
                        <View style={styles.ratingDetails}>
                          {[
                            { label: 'games played', val: bucket?.gamesPlayed ?? 0 },
                            { label: 'average game', val: bucket?.averageGame ?? 0 },
                            { label: 'high game', val: bucket?.highGame ?? 0 },
                            { label: 'best play', val: bucket?.bestPlay ?? 0 },
                          ].map((row) => (
                            <View key={row.label} style={styles.ratingDetailRow}>
                              <Text style={styles.ratingDetailLabel}>{row.label}</Text>
                              <Text style={styles.ratingDetailVal}>{row.val}</Text>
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
            <View style={[styles.plainCard, { marginTop: 40 }]}>
              <View style={styles.plainCardHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.plainCardTitle}>Trophies</Text>
                  <Text style={styles.plainCardSub}>Tournament placements. Your highest trophy sits beside your name at the board.</Text>
                </View>
                <Text style={styles.plainCardCount}>{trophyEntries.length} earned</Text>
              </View>
              <TrophyCaseMobile achievements={cleanAchievements} />
            </View>

            {/* Badges */}
            <View style={[styles.plainCard, { marginTop: 24 }]}>
              <BadgesPanelMobile
                achievements={cleanAchievements}
                signals={achievementSignals({
                  stats,
                  ratings: user.ratings,
                  dailyBestStreak: user.dailyBestStreak,
                  forgeBestStreak: user.forgeBestStreak,
                })}
              />
            </View>

            {/* Recent games */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Recent games</Text>
              <View style={{ height: 20 }} />
              {historyLoading ? (
                <View style={{ gap: 16 }}>
                  {[0, 1].map((i) => (
                    <View key={i} style={styles.skeletonCard}>
                      <View style={styles.skeletonBarWide} />
                      <View style={styles.skeletonRowAlign}>
                        <View style={styles.skeletonAvatar} />
                        <View style={styles.skeletonBar} />
                      </View>
                      <View style={styles.skeletonBarShort} />
                    </View>
                  ))}
                </View>
              ) : history.length === 0 ? (
                <View style={styles.emptyHistory}>
                  <Text style={styles.emptyHistoryText}>
                    No finished games yet. Once a game ends it will appear here so you can reopen the board and review it move by move.
                  </Text>
                  <Pressable style={({ pressed }) => [styles.amberBtnHistory, pressed && styles.btnPressed2]} onPress={goPlay}>
                    <Text style={styles.amberBtnHistoryText}>Play a game</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ gap: 16 }}>
                  {history.map((game) => {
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
                        <Pressable style={styles.historyBody} onPress={() => navigation.navigate('Game', { gameId: game.id })}>
                          <View style={styles.historyOppRow}>
                            <PlayerAvatar src={game.opponent.avatarUrl} name={game.opponent.name} size={30} />
                            <View style={styles.historyOppName}>
                              <Text numberOfLines={1} style={styles.historyOppText}>{game.opponent.name}</Text>
                              <CountryFlag code={game.opponent.countryCode} size={12} />
                            </View>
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
                        <Pressable style={styles.analyzeBar} onPress={() => openAnalyzer(game.id)}>
                          <Text style={styles.analyzeBarText}>Analyze</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={countryPickerOpen} transparent animationType="fade" onRequestClose={() => setCountryPickerOpen(false)} statusBarTranslucent>
        <View style={styles.pickerRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCountryPickerOpen(false)} accessibilityLabel="Close" />
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHead}>
              <Text style={styles.pickerTitle}>Country</Text>
              <Pressable style={styles.pickerClose} onPress={() => setCountryPickerOpen(false)} accessibilityLabel="Close">
                <XIcon size={14} color={colors.ink} />
              </Pressable>
            </View>
            <TextInput
              value={countrySearch}
              onChangeText={setCountrySearch}
              placeholder="Search countries"
              placeholderTextColor={colors.faint}
              style={styles.pickerSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <FlatList
              data={filteredCountries}
              keyExtractor={(c) => c.code}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.pickerList}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.pickerRow}
                  onPress={() => { setCountryCode(item.code); setCountryPickerOpen(false); }}
                >
                  <CountryFlag code={item.code} size={16} />
                  <Text style={styles.pickerRowName}>{item.name}</Text>
                  <Text style={styles.pickerRowCode}>{item.code}</Text>
                  {item.code === countryCode ? <CheckIcon size={16} color={colors.goldInk} /> : null}
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function TrophyCaseMobile({ achievements }: { achievements: UserAchievement[] }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const clean = achievements.filter((a) => BADGES[a.badgeId]?.kind === 'trophy');
  const counts = new Map<string, { badge: BadgeDef; count: number }>();
  for (const a of clean) {
    const badge = BADGES[a.badgeId];
    if (!badge) continue;
    const cur = counts.get(badge.id);
    if (cur) cur.count += 1;
    else counts.set(badge.id, { badge, count: 1 });
  }
  const items = [...counts.values()].sort((a, b) => b.badge.priority - a.badge.priority);
  if (items.length === 0) {
    return <Text style={styles.trophyEmpty}>No trophies yet. Finish on a tournament podium to earn your first.</Text>;
  }
  const highest = items[0];
  const rest = items.slice(1, 9);
  return (
    <View>
      <View style={styles.trophyHighest}>
        <MedalToken badgeId={highest.badge.id} size={64} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.trophyRarity, { color: RARITY_TONE[highest.badge.rarity] ?? colors.goldInk }]}>
            {RARITY_LABEL[highest.badge.rarity]}
          </Text>
          <Text style={styles.trophyName}>{highest.badge.name}</Text>
          <Text style={styles.trophyDesc}>{highest.badge.description}</Text>
          {highest.count > 1 ? <Text style={styles.trophyCount}>Earned {highest.count} times</Text> : null}
        </View>
      </View>
      {rest.length > 0 ? (
        <View style={styles.trophyRestWrap}>
          {rest.map(({ badge, count }) => (
            <View key={badge.id} style={styles.trophyRestItem}>
              <MedalToken badgeId={badge.id} size={30} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={styles.trophyRestName}>{badge.name}</Text>
                {count > 1 ? <Text style={styles.trophyRestCount}>×{count}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function BadgesPanelMobile({ achievements, signals }: { achievements: UserAchievement[]; signals: ReturnType<typeof achievementSignals> }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [family, setFamily] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const catalog = useMemo(
    () => Object.values(BADGES).filter((b) => b.kind === 'badge').sort((a, b) => b.priority - a.priority),
    [],
  );
  const earned = useMemo(() => {
    const map = new Map<string, UserAchievement>();
    for (const a of achievements) {
      const badge = BADGES[a.badgeId];
      if (badge?.kind !== 'badge' || map.has(a.badgeId)) continue;
      map.set(a.badgeId, a);
    }
    return map;
  }, [achievements]);
  const earnedCount = catalog.filter((b) => earned.has(b.id)).length;

  const visible = useMemo(() => {
    const pool = family === 'all' ? catalog : catalog.filter((b) => b.family === family);
    return pool
      .map((badge) => {
        const record = earned.get(badge.id) ?? null;
        const progress = record ? null : achievementProgress(badge.id, signals);
        return { badge, record, progress, ratio: progress?.ratio ?? 0 };
      })
      .sort((a, b) => {
        if (a.record && !b.record) return -1;
        if (!a.record && b.record) return 1;
        if (a.record && b.record) return b.record.earnedAt - a.record.earnedAt;
        if (b.ratio !== a.ratio) return b.ratio - a.ratio;
        const tA = a.badge.target ?? Number.MAX_SAFE_INTEGER;
        const tB = b.badge.target ?? Number.MAX_SAFE_INTEGER;
        if (tA !== tB) return tA - tB;
        return b.badge.priority - a.badge.priority;
      });
  }, [catalog, earned, family, signals]);

  const selected = selectedId ? (BADGES[selectedId] ?? null) : null;
  const collapsed = family === 'all' && !expanded && visible.length > 8;
  const shown = collapsed ? visible.slice(0, 8) : visible;
  const selectedEarned = selected ? earned.get(selected.id) : undefined;
  const selectedProgress = selected ? achievementProgress(selected.id, signals) : null;
  const familiesPresent = BADGE_FAMILIES.filter((e) => catalog.some((b) => b.family === e.id));
  const fmtNum = (v: number) => v.toLocaleString('en-GB');

  return (
    <View>
      <View style={styles.badgesHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.plainCardTitle}>Badges</Text>
          <Text style={styles.badgesSub}>
            Milestones and habits, from your first bingo to a thousand games. Trophies are placements; badges are everything else.
          </Text>
        </View>
        <Text style={styles.badgesCount}>{earnedCount} of {catalog.length}</Text>
      </View>

      <View style={styles.badgesProgressTrack}>
        <View style={[styles.badgesProgressFill, { width: `${catalog.length ? (earnedCount / catalog.length) * 100 : 0}%` }]} />
      </View>

      <View style={styles.badgesFamilies}>
        <Pressable onPress={() => { setFamily('all'); setExpanded(false); }} hitSlop={6}>
          <Text style={[styles.familyChip, family === 'all' ? styles.familyChipOn : styles.familyChipOff]}>All badges</Text>
        </Pressable>
        {familiesPresent.map((e) => (
          <Pressable key={e.id} onPress={() => { setFamily(e.id); setExpanded(false); }} hitSlop={6}>
            <Text style={[styles.familyChip, family === e.id ? styles.familyChipOn : styles.familyChipOff]}>{e.label}</Text>
          </Pressable>
        ))}
      </View>

      {selected ? (
        <View style={styles.badgeDetail}>
          <MedalToken badgeId={selected.id} size={60} dim={!selectedEarned} />
          <View style={{ flex: 1, minWidth: 0, paddingRight: 28 }}>
            <Text style={styles.badgeDetailMeta}>{RARITY_LABEL[selected.rarity]} · {familyLabel(selected.family)}</Text>
            <Text style={styles.badgeDetailName}>{selected.name}</Text>
            <Text style={styles.badgeDetailDesc}>{selected.description}</Text>
            <Text style={styles.badgeDetailFoot}>
              {selectedEarned
                ? selectedEarned.detail === BACKFILL_DETAIL
                  ? 'Earned earlier — recognised from career stats.'
                  : `Earned ${formatShortDate(selectedEarned.earnedAt)}`
                : selectedProgress
                  ? `${fmtNum(selectedProgress.current)} / ${fmtNum(selectedProgress.target)} ${selectedProgress.unit}`
                  : 'Not earned yet.'}
            </Text>
          </View>
          <Pressable style={styles.badgeDetailClose} onPress={() => setSelectedId(null)} accessibilityLabel="Close badge details">
            <XIcon size={11} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.badgesGrid}>
        {shown.map(({ badge, record, progress }) => {
          const backfilled = record?.detail === BACKFILL_DETAIL;
          const isNew = record ? !backfilled && Date.now() - record.earnedAt < 1000 * 60 * 60 * 24 * 7 : false;
          const selectedNow = selectedId === badge.id;
          return (
            <Pressable
              key={badge.id}
              onPress={() => setSelectedId(selectedNow ? null : badge.id)}
              style={[
                styles.badgeCard,
                selectedNow ? styles.badgeCardSelected : record ? styles.badgeCardEarned : styles.badgeCardLocked,
              ]}
            >
              {isNew ? (
                <View style={styles.badgeNewPill}><Text style={styles.badgeNewText}>New</Text></View>
              ) : null}
              <MedalToken badgeId={badge.id} size={52} dim={!record} />
              <Text numberOfLines={2} style={styles.badgeCardName}>{badge.name}</Text>
              {record ? (
                backfilled ? null : <Text style={styles.badgeCardDate}>{formatShortDate(record.earnedAt)}</Text>
              ) : progress ? (
                <View style={styles.badgeProgressTrack}>
                  <View style={[styles.badgeProgressFill, { width: `${progress.ratio * 100}%` }]} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {family === 'all' && visible.length > 8 ? (
        <Pressable
          style={styles.badgesToggle}
          onPress={() => { setExpanded((v) => !v); setSelectedId(null); }}
        >
          <Text style={styles.badgesToggleText}>{expanded ? 'Show fewer' : `View all ${visible.length} badges`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  btnPressed2: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  btnDisabled: { opacity: 0.5 },

  signedOutWrap: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 64 },
  signedOutIconBox: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  signedOutTitle: { color: colors.ink, fontSize: 24, fontFamily: fonts.bold, marginTop: 20, textAlign: 'center' },
  signedOutSub: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 20, marginTop: 8, maxWidth: 400, textAlign: 'center' },
  signedOutBtns: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 24 },
  amberBtn: {
    borderRadius: 10, backgroundColor: colors.gold, paddingHorizontal: 20, paddingVertical: 10,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
  },
  amberBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },
  signInText: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },

  identityCard: { borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  identityTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fullName: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3, flexShrink: 1 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  handle: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular },
  statusDotSep: { color: colors.muted, fontSize: 12.5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  headerActions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  headerActionBtn: {
    flex: 1, minHeight: 38, borderRadius: 9, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  headerActionText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },

  avatarStylesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
  avatarStyleBtn: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  avatarStyleText: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },

  msgBox: { marginTop: 12, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  msgBoxOk: { borderColor: 'rgba(34,153,104,0.4)', backgroundColor: 'rgba(34,153,104,0.15)' },
  msgBoxErr: { borderColor: 'rgba(224,62,82,0.4)', backgroundColor: 'rgba(224,62,82,0.15)' },
  msgText: { fontSize: 12, fontFamily: fonts.medium },
  msgTextOk: { color: colors.emeraldInk },
  msgTextErr: { color: colors.crimsonInk },

  editForm: { gap: 16, marginTop: 20, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 20 },
  fieldLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },
  fieldInput: {
    marginTop: 6, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  countryField: {
    marginTop: 6, width: '100%', minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  countryFieldText: { color: colors.ink, fontSize: 13, fontFamily: fonts.regular, flex: 1 },
  countryFieldCode: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  editBtns: { flexDirection: 'row', gap: 8 },
  amberBtnSm: {
    borderRadius: 10, backgroundColor: colors.gold, paddingHorizontal: 16, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  amberBtnSmText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  slateBtnSm: {
    borderRadius: 10, backgroundColor: colors.surface3, paddingHorizontal: 16, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center',
  },
  slateBtnSmText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

  bioRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginTop: 16, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16 },
  bioText: { color: colors.ink3, fontSize: 14, fontFamily: fonts.regular, lineHeight: 20, flex: 1 },
  editLink: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, textDecorationLine: 'underline', flexShrink: 0 },

  patronBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)', backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 14, paddingVertical: 12,
  },
  patronName: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, lineHeight: 19 },
  patronDesc: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 2 },

  statsCard: { marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.line, overflow: 'hidden' },
  statsRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  rowLast: { borderBottomWidth: 0 },
  statCell: { width: '50%', backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 20, alignItems: 'center' },
  statCellLeft: { borderRightWidth: 1, borderRightColor: colors.line },
  statValue: { color: colors.ink, fontSize: 24, fontFamily: fonts.extraBold, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 4, textAlign: 'center' },

  followCard: { marginTop: 20, borderRadius: 16, borderWidth: 1, padding: 16 },
  followTopRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  followStatus: { fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.6 },
  followNote: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.medium },
  gameSummaryBox: {
    marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: 'rgba(38,36,33,0.85)', paddingHorizontal: 12, paddingVertical: 8,
  },
  seatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 2 },
  seatLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  seatName: { fontSize: 12, fontFamily: fonts.bold, flexShrink: 1 },
  seatScore: { color: colors.ink, fontSize: 13, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], flexShrink: 0 },
  botPill: { borderRadius: 4, backgroundColor: colors.wash, paddingHorizontal: 4, paddingVertical: 2 },
  botPillText: { color: colors.muted2, fontSize: 8.5, fontFamily: fonts.extraBold, letterSpacing: 0.4, textTransform: 'uppercase' },
  turnDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emerald },
  summaryFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderTopWidth: 1, borderTopColor: colors.line, marginTop: 6, paddingTop: 6,
  },
  summaryMeta: { color: colors.muted2, fontSize: 10, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  viewersRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  followCta: {
    alignSelf: 'flex-start', marginTop: 12, minHeight: 40, borderRadius: 10, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 16, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
  },
  followCtaText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },

  section: { marginTop: 40 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 },
  sectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  livePill: { borderRadius: 999, backgroundColor: 'rgba(34,153,104,0.1)', paddingHorizontal: 8, paddingVertical: 2 },
  livePillText: { color: colors.emeraldInk, fontSize: 10, fontFamily: fonts.bold },

  ratingCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden', marginBottom: 16 },
  ratingCardHead: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 14 },
  ratingCardTitle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  ratingCardBody: { padding: 16 },
  ratingValue: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, lineHeight: 30, fontVariant: ['tabular-nums'] },
  ratingSub: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, marginTop: 4 },
  ratingDetails: { gap: 6, marginTop: 14, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  ratingDetailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', fontVariant: ['tabular-nums'] },
  ratingDetailLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular },
  ratingDetailVal: { color: colors.ink, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  plainCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  plainCardHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  plainCardTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  plainCardSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4, maxWidth: 420 },
  plainCardCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },

  trophyEmpty: { color: colors.muted2, fontSize: 12, fontFamily: fonts.regular, lineHeight: 18, marginTop: 16 },
  trophyHighest: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 12, backgroundColor: colors.rail, padding: 16, marginTop: 16 },
  trophyRarity: { fontSize: 11, fontFamily: fonts.bold },
  trophyName: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, marginTop: 2 },
  trophyDesc: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 2 },
  trophyCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, marginTop: 4 },
  trophyRestWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  trophyRestItem: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, backgroundColor: colors.rail, paddingHorizontal: 10, paddingVertical: 8 },
  trophyRestName: { color: colors.ink, fontSize: 11.5, fontFamily: fonts.bold, lineHeight: 15 },
  trophyRestCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, marginTop: 1 },

  badgesHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  badgesSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4, maxWidth: 420 },
  badgesCount: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  badgesProgressTrack: { height: 6, width: '100%', borderRadius: 3, backgroundColor: colors.wash, overflow: 'hidden', marginTop: 12 },
  badgesProgressFill: { height: '100%', borderRadius: 3, backgroundColor: 'rgba(245,198,66,0.8)' },
  badgesFamilies: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 16 },
  familyChip: { fontSize: 11.5 },
  familyChipOn: { color: colors.ink, fontFamily: fonts.bold },
  familyChipOff: { color: colors.muted, fontFamily: fonts.medium },
  badgeDetail: {
    position: 'relative', flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginTop: 16,
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 16,
  },
  badgeDetailMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  badgeDetailName: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, marginTop: 2 },
  badgeDetailDesc: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4 },
  badgeDetailFoot: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 8 },
  badgeDetailClose: {
    position: 'absolute', right: 10, top: 10, width: 28, height: 28, borderRadius: 14,
    borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center',
  },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  badgeCard: {
    position: 'relative', width: '48.5%', flexDirection: 'column', alignItems: 'center',
    borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingTop: 16, paddingBottom: 12,
  },
  badgeCardSelected: { borderColor: 'rgba(245,198,66,0.5)', backgroundColor: colors.rail },
  badgeCardEarned: { borderColor: colors.line, backgroundColor: colors.rail },
  badgeCardLocked: { borderColor: colors.line, backgroundColor: 'transparent' },
  badgeNewPill: { position: 'absolute', right: 8, top: 8, borderRadius: 999, backgroundColor: colors.gold, paddingHorizontal: 6, paddingVertical: 2 },
  badgeNewText: { color: '#2B1B00', fontSize: 11, fontFamily: fonts.bold },
  badgeCardName: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold, lineHeight: 14, textAlign: 'center', marginTop: 8 },
  badgeCardDate: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 4 },
  badgeProgressTrack: { width: '100%', height: 4, borderRadius: 2, backgroundColor: colors.wash, overflow: 'hidden', marginTop: 8 },
  badgeProgressFill: { height: '100%', borderRadius: 2, backgroundColor: 'rgba(245,198,66,0.6)' },
  badgesToggle: {
    marginTop: 12, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center',
  },
  badgesToggleText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  medalToken: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },

  skeletonCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16 },
  skeletonBarWide: { width: 96, height: 20, borderRadius: 6, backgroundColor: colors.surface3 },
  skeletonRowAlign: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  skeletonAvatar: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface3 },
  skeletonBar: { flex: 1, height: 14, borderRadius: 6, backgroundColor: colors.surface3 },
  skeletonBarShort: { width: 128, height: 12, borderRadius: 6, backgroundColor: colors.surface3, marginTop: 16 },
  emptyHistory: {
    alignItems: 'center', justifyContent: 'center', gap: 16, borderRadius: 16, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 24, paddingVertical: 56,
  },
  emptyHistoryText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, textAlign: 'center', maxWidth: 384 },
  amberBtnHistory: {
    minHeight: 38, borderRadius: 9, backgroundColor: colors.gold, paddingHorizontal: 14, paddingVertical: 6,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  amberBtnHistoryText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },

  historyCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  historyHead: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8,
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 12,
  },
  historyScore: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, lineHeight: 20, fontVariant: ['tabular-nums'] },
  historyTime: { color: colors.ink3, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  historyResult: { fontSize: 11, fontFamily: fonts.bold, paddingTop: 2, textTransform: 'capitalize' },
  historyBody: { padding: 16 },
  historyOppRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyOppName: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyOppText: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, flexShrink: 1 },
  historyFormat: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 10, fontVariant: ['tabular-nums'] },
  historySeries: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  historyEnds: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  historyFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  historyFooterText: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  analyzeBar: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.rail, paddingVertical: 10, alignItems: 'center' },
  analyzeBarText: { color: colors.ink3, fontSize: 12, fontFamily: fonts.bold },

  pickerRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  pickerSheet: {
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 12, maxHeight: '85%',
  },
  pickerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
  pickerClose: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
  pickerSearch: {
    marginTop: 12, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  pickerList: { marginTop: 8 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.line },
  pickerRowName: { color: colors.ink, fontSize: 13, fontFamily: fonts.regular, flex: 1 },
  pickerRowCode: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  pickerCheck: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold },
  });
}
