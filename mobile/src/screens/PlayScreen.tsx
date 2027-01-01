import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, Modal, Linking,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { sharePlainText } from '@/lib/shareFile';
import { apiFetch, API_BASE, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { LinearGradient } from 'expo-linear-gradient';
import { AppHeader } from '@/components/AppHeader';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { PlayerFlair } from '@/components/PlayerFlair';
import { BadgeArt } from '@/components/BadgeArt';
import { HandshakeArt, ChevronDownIcon } from '@/components/UiIcons';
import { KoalaButton } from '@/components/KoalaButton';
import { TrophyGlyph, FriendsGlyph, TableGlyph, AnalyzeGlyph } from '@/components/PlayGlyphs';
import { ClockTileIcon, XIcon, EyeTileIcon, KoalaIcon, ArrowRightIcon } from '@/components/TileIcons';
import { TournamentSpotlightCard } from '@/components/TournamentSpotlightCard';
import { openTournamentHref } from '@/lib/tournamentLinks';
import { SeekSheet, type SeekAudience, type VegasTermsInput } from '@/components/SeekSheet';
import {
  formatChallengeRuleShort, getEloDelta, DEFAULT_RATING, CHALLENGE_RULES, type ChallengeRuleId,
} from '@/lib/gameFormat';

type Props = NativeStackScreenProps<RootStackParamList, 'PlayHub'>;

type WatchCard = { id: string };
type ActiveGame = {
  id: string; dictionary: string; minutesPerSide: number; status: string; turnIndex: number;
  playerOne: { name: string; handle: string; score: number; rating: number };
  playerTwo: { name: string; handle: string; avatarUrl: string; countryCode: string; score: number; rating: number };
};
type Seek = {
  id: string; creatorUserId: string; hostName: string; hostHandle: string; avatarUrl: string; countryCode: string;
  rating: number; dictionary: string; minutesPerSide: number; overtimeMinutes?: number; incrementSec?: number;
  challengeRule: string; rated: boolean; vegasScoring?: boolean;
  vegasTerms?: { stakeKobo: number; biggieValueKobo: number; bestOf: number } | null;
  targetUserId?: string; targetHandle?: string; createdAt: number;
};
type ChatMsg = {
  id: string; sender: string; handle: string; avatarUrl: string; countryCode: string;
  highestBadgeId?: string; isFoundingPlayer?: boolean; text: string; time: string;
};
type Player = {
  id: string; handle: string; fullName: string; avatarUrl: string; countryCode: string;
  ratings?: { cswRapid?: number }; online?: boolean; isFoundingPlayer?: boolean; highestBadgeId?: string;
  achievements?: Array<{ badgeId: string; earnedAt: number; detail?: string }>;
};
type NextUpItem = {
  tournamentId?: string; slug?: string; tournamentName?: string;
  eyebrow?: string; line: string; href: string; ctaLabel: string; urgency: number; moreCount: number;
};

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(kobo / 100)}`;
}

// Web parity flair row: founding token + highest trophy (+ patron on roster).
function Flair({ player, size = 16, showPatron = false }: { player: { isFoundingPlayer?: boolean; highestBadgeId?: string; achievements?: Array<{ badgeId: string; earnedAt: number; detail?: string }> }; size?: number; showPatron?: boolean }) {
  return (
    <PlayerFlair
      isFoundingPlayer={player.isFoundingPlayer}
      highestBadgeId={player.highestBadgeId}
      achievements={player.achievements}
      badgeSize={size}
      foundingSize={size + 1}
      showPatron={showPatron}
    />
  );
}

// Seasonal strip (web SantaCard): only through the Dec 1–25 event window.
function SantaStrip({ navigation }: { navigation: any }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [status, setStatus] = useState<{ today: { liveGameId: string | null; complete: boolean } | null; liveGameId: string | null; canStart: boolean } | null>(null);

  useEffect(() => {
    const day = new Date().toISOString().slice(0, 10);
    if (day < '2026-12-01' || day > '2026-12-25') return;
    let active = true;
    void apiFetch<any>('/api/santa/status')
      .then((data) => { if (active && data) setStatus(data); })
      .catch(() => null);
    return () => { active = false; };
  }, []);

  const day = new Date().toISOString().slice(0, 10);
  if (day < '2026-12-01' || day > '2026-12-25' || !status) return null;

  const live = Boolean(status.today?.liveGameId);
  const taken = Boolean(status.today?.complete);
  const canStart = Boolean(status.canStart);
  const badge = live ? 'Series live' : taken ? 'Door closed' : canStart ? 'Door open' : 'Opens 14 Dec';
  const copy = live
    ? 'Your series is waiting to be resumed.'
    : taken
      ? 'Come back tomorrow for the next door.'
      : 'One series a day. First to three, five minutes a side, unrated.';

  return (
    <Pressable
      style={styles.santaCard}
      onPress={() => {
        if (live && status.today?.liveGameId) navigation.navigate('Game', { gameId: status.today.liveGameId });
        else (navigation as any).getParent?.()?.navigate('Bots');
      }}
    >
      <View style={styles.santaRow}>
        <PlayerAvatar src="/avatars/bot-santa.png" name="Santa Koalaus" size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.santaTitleRow}>
            <Text style={styles.santaTitle}>Santa's Twelve Doors</Text>
            <View style={[
              styles.santaBadge,
              live ? styles.santaBadgeLive : canStart ? styles.santaBadgeOpen : styles.santaBadgeMuted,
            ]}>
              <Text style={[
                styles.santaBadgeText,
                live ? styles.santaBadgeTextLive : canStart ? styles.santaBadgeTextOpen : styles.santaBadgeTextMuted,
              ]}>
                {badge}
              </Text>
            </View>
          </View>
          <Text style={styles.santaCopy}>{copy}</Text>
        </View>
      </View>
      <View style={styles.santaCta}>
        <Text style={styles.santaCtaText}>{live ? 'Resume' : canStart ? 'Face Santa' : 'View doors'} →</Text>
      </View>
    </Pressable>
  );
}

export function PlayScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  // Instant first paint from the hydrated cache; network revalidates silently.
  const boot = useMemo(() => ({
    games: getCachedApi<any>('/api/games'),
    seeks: getCachedApi<any>('/api/seeks'),
    chat: getCachedApi<any>('/api/chat/lobby'),
    me: getCachedApi<any>('/api/auth/me?players=1'),
    nextUp: getCachedApi<any>('/api/tournaments/next-up'),
  }), []);

  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutes, setMinutes] = useState<number>(10);
  const [challengeRule, setChallengeRule] = useState<string>('void');
  const [rated, setRated] = useState(true);
  const [vegasScoring, setVegasScoring] = useState(false);
  const [vegasBestOf, setVegasBestOf] = useState(7);
  const [vegasStakeNaira, setVegasStakeNaira] = useState('50000');
  const [vegasBiggieNaira, setVegasBiggieNaira] = useState('5000');

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [seekNotice, setSeekNotice] = useState<string | null>(null);

  const [liveCount, setLiveCount] = useState(() => boot.games?.liveWatchGames?.length ?? 0);
  const [myGames, setMyGames] = useState<ActiveGame[]>(() => boot.games?.userActiveGames ?? []);
  const [seeks, setSeeks] = useState<Seek[]>(() => boot.seeks?.seeks ?? []);
  const [matchedGameId, setMatchedGameId] = useState<string | null>(() => boot.seeks?.matchedGameId ?? null);
  const [chat, setChat] = useState<ChatMsg[]>(() => boot.chat?.messages ?? []);
  const [chatText, setChatText] = useState('');
  const [socialTab, setSocialTab] = useState<'players' | 'chat'>('chat');
  const [playerSearch, setPlayerSearch] = useState('');
  const [searchingPlayers, setSearchingPlayers] = useState(false);
  const [extraPlayers, setExtraPlayers] = useState<Player[]>([]);
  const [players, setPlayers] = useState<Player[]>(() => (boot.me?.onlinePlayers ?? []) as Player[]);
  const [gamesPlayed, setGamesPlayed] = useState(() => boot.me?.stats?.gamesPlayed ?? 0);
  const [nextUp, setNextUp] = useState<NextUpItem | null>(() => boot.nextUp?.nextUp ?? null);
  const [loaded, setLoaded] = useState(() => Boolean(boot.games && boot.seeks && boot.chat && boot.me));

  const [seekSheetOpen, setSeekSheetOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [fairPlayAgreed, setFairPlayAgreed] = useState(false);
  const [fairPlayLoaded, setFairPlayLoaded] = useState(false);
  const [fairPlayOpen, setFairPlayOpen] = useState(false);
  const fairPlayPendingRef = useRef<(() => void) | null>(null);
  const [patronBannerOff, setPatronBannerOff] = useState(false);
  const [patronModalOpen, setPatronModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const agreed = await SecureStore.getItemAsync('koala-fairplay-agreed-v1');
        const dismissed = await SecureStore.getItemAsync('koala-patron-banner-dismissed-at');
        if (!active) return;
        setFairPlayAgreed(agreed === '1');
        setFairPlayLoaded(true);
        if (dismissed) {
          const at = Number(dismissed);
          if (Number.isFinite(at) && Date.now() - at < 7 * 24 * 60 * 60 * 1000) setPatronBannerOff(true);
        }
      } catch { /* keep defaults */ }
    })();
    return () => { active = false; };
  }, []);
  const [seekAudience, setSeekAudience] = useState<SeekAudience>('anyone');
  const [seekTargetHandle, setSeekTargetHandle] = useState<string | undefined>(undefined);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const prefsAppliedRef = useRef(false);
  const chatScrollRef = useRef<any>(null);

  const setupPayload = useCallback(() => ({
    dictionary,
    minutesPerSide: minutes,
    incrementSec: 0,
    maxOvertimeMin: 5,
    challengeRule,
    rated,
  }), [dictionary, minutes, challengeRule, rated]);

  const loadAll = useCallback(async () => {
    try {
      const [gamesRes, seeksRes, chatRes, meRes, nextUpRes] = await Promise.allSettled([
        apiFetch<any>('/api/games'),
        apiFetch<any>('/api/seeks'),
        apiFetch<any>('/api/chat/lobby'),
        apiFetch<any>('/api/auth/me?players=1'),
        apiFetch<any>('/api/tournaments/next-up'),
      ]);
      if (gamesRes.status === 'fulfilled') {
        setLiveCount((gamesRes.value.liveWatchGames ?? []).length);
        setMyGames(gamesRes.value.userActiveGames ?? []);
      }
      if (seeksRes.status === 'fulfilled') {
        setSeeks(seeksRes.value.seeks ?? []);
        setMatchedGameId(seeksRes.value.matchedGameId ?? null);
      }
      if (chatRes.status === 'fulfilled') {
        setChat(chatRes.value.messages ?? []);
        setTimeout(() => chatScrollRef.current?.scrollToEnd?.({ animated: false }), 60);
      }
      if (meRes.status === 'fulfilled') {
        setPlayers((meRes.value.onlinePlayers ?? []) as Player[]);
        setGamesPlayed(meRes.value.stats?.gamesPlayed ?? 0);
        if (!prefsAppliedRef.current && meRes.value.user?.preferences) {
          prefsAppliedRef.current = true;
          const p = meRes.value.user.preferences;
          if (p.defaultDictionary) setDictionary(p.defaultDictionary);
          if (p.defaultMinutes) setMinutes(p.defaultMinutes);
          if (p.defaultChallengeRule) setChallengeRule(p.defaultChallengeRule);
          if (typeof p.defaultRated === 'boolean') setRated(p.defaultRated);
        }
      }
      if (nextUpRes.status === 'fulfilled') setNextUp(nextUpRes.value.nextUp ?? null);
    } finally {
      setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
      const t = setInterval(() => { void loadAll(); }, 8000);
      return () => clearInterval(t);
    }, [loadAll]),
  );

  // Server player suggestions for the roster search (web usePlayerSearch).
  useEffect(() => {
    const term = playerSearch.trim();
    if (term.length < 2) { setExtraPlayers([]); setSearchingPlayers(false); return; }
    let cancelled = false;
    setSearchingPlayers(true);
    const t = setTimeout(async () => {
      try {
        const data = await apiFetch<{ players: Player[] }>(`/api/players?q=${encodeURIComponent(term)}`);
        if (!cancelled) setExtraPlayers(data.players ?? []);
      } catch {
        if (!cancelled) setExtraPlayers([]);
      }
      if (!cancelled) setSearchingPlayers(false);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [playerSearch]);

  function goAuth(route: 'Login' | 'Signup') {
    (navigation as any).getParent?.()?.getParent?.()?.navigate?.(route);
  }

  function openSeekSetup(audience: SeekAudience, targetHandle?: string) {
    if (!user && audience === 'anyone') { goAuth('Signup'); return; }
    setActionError(null);
    setSheetError(null);
    setSeekAudience(audience);
    setSeekTargetHandle(targetHandle);
    setSeekSheetOpen(true);
  }

  // Web parity: /play?challenge=@handle (public-profile Challenge button).
  useEffect(() => {
    const challenge = (route.params as { challenge?: string } | undefined)?.challenge;
    if (!challenge) return;
    openSeekSetup('direct', challenge.replace(/^@/, ''));
    navigation.setParams({ challenge: undefined });
    // openSeekSetup is stable enough for this one-shot deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.challenge]);

  // Club "Start a table": carry the club's house defaults into the Play setup.
  useEffect(() => {
    const d = (route.params as {
      clubDefaults?: { dictionary?: string; minutesPerSide?: number; challengeRule?: string; rated?: boolean; vegasScoring?: boolean };
    } | undefined)?.clubDefaults;
    if (!d) return;
    if (d.dictionary === 'CSW24' || d.dictionary === 'NWL23') setDictionary(d.dictionary);
    if (typeof d.minutesPerSide === 'number' && d.minutesPerSide > 0) setMinutes(d.minutesPerSide);
    if (typeof d.challengeRule === 'string' && d.challengeRule) setChallengeRule(d.challengeRule);
    if (typeof d.rated === 'boolean') setRated(d.rated);
    if (typeof d.vegasScoring === 'boolean') setVegasScoring(d.vegasScoring);
    navigation.setParams({ clubDefaults: undefined });
  }, [route.params?.clubDefaults, navigation]);

  function needsFairPlay(): boolean {
    return rated && fairPlayLoaded && !fairPlayAgreed;
  }

  function quickStart() {
    if (needsFairPlay()) {
      fairPlayPendingRef.current = () => { void quickStartNow(); };
      setFairPlayOpen(true);
      return;
    }
    void quickStartNow();
  }

  async function quickStartNow() {
    setBusy(true); setActionError(null);
    try {
      const data = await apiFetch<{ gameId: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({ mode: 'quick', ...setupPayload() }),
      });
      navigation.navigate('Game', { gameId: data.gameId });
    } catch (e: any) {
      if (e?.data?.gameId) navigation.navigate('Game', { gameId: e.data.gameId });
      else setActionError(e?.message || 'Could not start a quick match.');
    } finally { setBusy(false); }
  }

  function publishSeek(targetHandle?: string, vegasTerms?: VegasTermsInput | null) {
    if (needsFairPlay()) {
      fairPlayPendingRef.current = () => { void publishSeekNow(targetHandle, vegasTerms); };
      setFairPlayOpen(true);
      return;
    }
    void publishSeekNow(targetHandle, vegasTerms);
  }

  async function publishSeekNow(targetHandle?: string, vegasTerms?: VegasTermsInput | null) {
    if (!user) { setSeekSheetOpen(false); goAuth('Signup'); return; }
    setBusy(true); setSheetError(null);
    try {
      await apiFetch('/api/seeks', {
        method: 'POST',
        body: JSON.stringify({
          ...setupPayload(),
          ...(vegasScoring ? { vegasScoring: true, ...(vegasTerms ? { vegasTerms } : {}) } : {}),
          ...(targetHandle ? { targetHandle } : {}),
        }),
      });
      setSeekSheetOpen(false);
      setSeekNotice(targetHandle
        ? `Direct challenge sent to @${targetHandle.replace(/^@/, '')}.`
        : 'Your seek is live — anyone online can join.');
      void loadAll();
    } catch (e: any) {
      setSheetError(e?.message || 'Could not publish this table.');
    } finally { setBusy(false); }
  }

  async function createInviteLink() {
    setBusy(true); setSheetError(null);
    try {
      const data = await apiFetch<{ gameId: string; inviteToken?: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'friend',
          ...setupPayload(),
          ...(vegasScoring ? { vegasScoring: true } : {}),
        }),
      });
      setSeekSheetOpen(false);
      if (data.gameId) {
        const path = `/game/${data.gameId}?join=1${data.inviteToken ? `&invite=${encodeURIComponent(data.inviteToken)}` : ''}`;
        try { await sharePlainText(`${API_BASE}${path}`, 'Koala game invite', `${API_BASE}${path}`); } catch { /* share dismissed */ }
        navigation.navigate('Game', { gameId: data.gameId });
      }
    } catch (e: any) {
      setSheetError(e?.data?.gameId ? null : (e?.message || 'Could not create a friend table.'));
      if (e?.data?.gameId) navigation.navigate('Game', { gameId: e.data.gameId });
    } finally { setBusy(false); }
  }

  async function acceptSeek(seek: Seek) {
    if (!user) { goAuth('Signup'); return; }
    setBusy(true); setActionError(null);
    try {
      const data = await apiFetch<{ gameId: string }>(`/api/seeks/${encodeURIComponent(seek.id)}/accept`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      navigation.navigate('Game', { gameId: data.gameId });
    } catch (e: any) {
      setActionError(e?.message || 'Could not join that table.');
      void loadAll();
    } finally { setBusy(false); }
  }

  async function cancelSeek(seekId: string) {
    try {
      await apiFetch(`/api/seeks?id=${encodeURIComponent(seekId)}`, { method: 'DELETE' });
      void loadAll();
    } catch (e: any) {
      setActionError(e?.message || 'Could not cancel table.');
    }
  }

  async function sendChat() {
    const text = chatText.trim();
    if (!text || busy) return;
    if (!user) { goAuth('Login'); return; }
    setChatText('');
    try {
      await apiFetch('/api/chat/lobby', { method: 'POST', body: JSON.stringify({ text }) });
      await loadAll();
      setTimeout(() => chatScrollRef.current?.scrollToEnd?.({ animated: true }), 80);
    } catch (e: any) {
      setChatText(text);
      setActionError(e?.message || 'Could not send message.');
    }
  }

  const toggleDict = () => setDictionary((d) => (d === 'CSW24' ? 'NWL23' : 'CSW24'));
  const toggleRule = () => {
    const idx = CHALLENGE_RULES.indexOf(challengeRule as ChallengeRuleId);
    setChallengeRule(CHALLENGE_RULES[(idx + 1) % CHALLENGE_RULES.length] ?? 'void');
  };

  const myRating = user?.ratings?.cswRapid ?? DEFAULT_RATING;
  const onlineCount = players.filter((p) => p.online).length;

  // Web ordering: direct challenges to you pin on top; others' direct seeks hidden.
  const orderedSeeks = useMemo(() => {
    const directToMe = user
      ? seeks.filter((s) => s.targetUserId === user.id && s.creatorUserId !== user.id)
      : [];
    return [
      ...directToMe,
      ...seeks.filter(
        (s) => !directToMe.includes(s) && (!s.targetUserId || s.targetUserId === user?.id || s.creatorUserId === user?.id),
      ),
    ];
  }, [seeks, user?.id]);

  const roster = useMemo(() => {
    const term = playerSearch.trim().toLowerCase();
    return [...players]
      .sort((a, b) => Number(b.online ?? false) - Number(a.online ?? false))
      .filter((p) => !term || p.fullName.toLowerCase().includes(term) || p.handle.toLowerCase().includes(term));
  }, [players, playerSearch]);

  const extras = useMemo(() => {
    const ids = new Set(players.map((p) => p.id));
    return extraPlayers.filter((p) => !ids.has(p.id));
  }, [extraPlayers, players]);

  function openNextUp() {
    if (!nextUp) return;
    if (!openTournamentHref(navigation as any, nextUp.href)) navigation.navigate('Tournaments');
  }

  const rosterRow = (p: Player) => {
    const isSelf = user?.id === p.id;
    const openProfile = () => {
      if (isSelf) navigation.navigate('Profile');
      else navigation.navigate('PublicProfile', { handle: p.handle });
    };
    return (
      <View key={p.id} style={styles.rosterRow}>
        <View style={styles.rosterLeft}>
          <PlayerAvatar src={p.avatarUrl} name={p.fullName} size={32} statusDot={p.online ? 'online' : null} onPress={openProfile} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.rosterNameRow}>
              <Pressable onPress={openProfile} hitSlop={6}>
                <Text numberOfLines={1} style={styles.rosterHandle}>{isSelf ? 'You' : `@${p.handle}`}</Text>
              </Pressable>
              {!isSelf ? <CountryFlag code={p.countryCode} size={13} /> : null}
              <Flair player={p} size={16} showPatron />
            </View>
            <Text numberOfLines={1} style={styles.rosterMeta}>
              {isSelf ? `@${p.handle}` : p.fullName} · {p.ratings?.cswRapid ?? DEFAULT_RATING}
            </Text>
          </View>
        </View>
        {isSelf ? (
          <View style={styles.youPill}><Text style={styles.youPillText}>You</Text></View>
        ) : (
          <Pressable style={styles.challengePill} onPress={() => openSeekSetup('direct', p.handle)}>
            <Text style={styles.challengePillText}>Challenge</Text>
          </Pressable>
        )}
      </View>
    );
  };

  const skeletonRows = (count: number) => (
    <View style={styles.skeletonPad}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.skeletonRow}>
          <View style={styles.skeletonAvatar} />
          <View style={{ flex: 1, gap: 7 }}>
            <View style={styles.skeletonBarWide} />
            <View style={styles.skeletonBarShort} />
          </View>
        </View>
      ))}
    </View>
  );

  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = (user?.fullName || user?.handle || '').trim().split(/\s+/)[0];
  const isRegisteredPlayer = !!user && !user.isGuest;
  const timePresets = [
    { m: 10, speed: 'Rapid' },
    { m: 5, speed: 'Rapid' },
    { m: 3, speed: 'Blitz' },
  ];
  const goParentTab = (tab: string) => {
    const parent = (navigation as any).getParent?.();
    parent?.navigate?.(tab);
  };
  // next-up falls back to a just-finalised event for 24h; never call that "next".
  const nextUpConcluded = !!nextUp && (nextUp.eyebrow === 'Final standings' || nextUp.urgency <= 20);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>

          {/* Masthead — greeting-first header with your rating as a tactile ivory tile */}
          <View style={styles.masthead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {user ? (
                <>
                  <View style={styles.greetRow}>
                    <View style={styles.greetDot} />
                    <Text style={styles.greetKicker}>{timeGreeting}</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.greetName}>{firstName || user.handle}</Text>
                  <Text numberOfLines={1} style={styles.metaLine}>
                    <Text style={styles.metaHandle}>@{user.handle}</Text>
                    {loaded ? `  ·  ${gamesPlayed} game${gamesPlayed === 1 ? '' : 's'} played` : ''}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.greetName}>Welcome to Koala</Text>
                  <Text style={styles.guestSub}>Sign in to keep your games and rating.</Text>
                </>
              )}
            </View>
            {user ? (
              <Pressable
                style={({ pressed }) => [styles.ratingTile, pressed && styles.ratingTilePressed]}
                onPress={() => navigation.navigate('Profile')}
                accessibilityLabel={`Rapid rating ${myRating}. Open profile`}
              >
                <Text style={styles.ratingTileLabel}>RAPID</Text>
                <Text style={styles.ratingTileNum}>{myRating}</Text>
              </Pressable>
            ) : (
              <Pressable style={({ pressed }) => [styles.signInBtn, pressed && styles.pressedSoft]} onPress={() => goAuth('Login')}>
                <Text style={styles.signInBtnText}>Sign in</Text>
              </Pressable>
            )}
          </View>

          {actionError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{actionError}</Text>
              <Pressable onPress={() => setActionError(null)} hitSlop={8} accessibilityLabel="Dismiss error">
                <XIcon size={13} color={colors.crimsonInk} />
              </Pressable>
            </View>
          ) : null}

          {matchedGameId ? (
            <Pressable style={styles.matchedCard} onPress={() => navigation.navigate('Game', { gameId: matchedGameId })}>
              <View style={styles.liveDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.matchedTitle}>Your match is ready</Text>
                <Text style={styles.matchedSub}>Tap to join your table</Text>
              </View>
              <Text style={styles.matchedCta}>Join</Text>
              <ArrowRightIcon size={14} color={colors.emeraldInk} />
            </Pressable>
          ) : null}

          {seekNotice ? (
            <View style={styles.seekNotice}>
              <Text style={styles.seekNoticeText}>{seekNotice}</Text>
              <Pressable onPress={() => setSeekNotice(null)} hitSlop={8}>
                <Text style={styles.seekNoticeDismiss}>Dismiss</Text>
              </Pressable>
            </View>
          ) : null}

          {/* The match desk — our signature: pick a time tile off the rack */}
          <View style={styles.deskCard}>
            <LinearGradient
              colors={[colors.surface2, colors.surface] as unknown as [string, string]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.deskInner}
            >
              <View style={styles.deskTopRow}>
                <View style={styles.deskPill}>
                  <View style={styles.deskPillDot} />
                  <Text style={styles.deskPillText}>Quick match</Text>
                </View>
                <Pressable style={styles.deskLiveLink} onPress={() => goParentTab('Watch')} hitSlop={8}>
                  <EyeTileIcon size={13} color={colors.muted} />
                  <Text style={styles.deskLiveText}>
                    {loaded ? `${liveCount} live board${liveCount === 1 ? '' : 's'}` : 'Live boards'}
                  </Text>
                </Pressable>
              </View>

              {/* Time rack: tactile tiles, selected tile turns ivory */}
              <View style={styles.rack}>
                {timePresets.map((item) => {
                  const active = minutes === item.m;
                  return (
                    <Pressable
                      key={item.m}
                      style={[styles.rackTile, active && styles.rackTileActive]}
                      onPress={() => setMinutes(item.m)}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.m} minutes ${item.speed}`}
                      accessibilityState={active ? { selected: true } : {}}
                    >
                      <Text style={[styles.rackNum, active && styles.rackNumActive]}>
                        {item.m}<Text style={[styles.rackUnit, active && styles.rackUnitActive]}> min</Text>
                      </Text>
                      <Text style={[styles.rackSpeed, active && styles.rackSpeedActive]}>{item.speed}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={({ pressed }) => [styles.deskOptions, pressed && styles.pressedSoft]}
                onPress={() => setQuickSettingsOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Match options: ${dictionary}, ${formatChallengeRuleShort(challengeRule)}`}
              >
                <ClockTileIcon size={15} color={colors.muted} />
                <Text numberOfLines={1} style={styles.deskOptionsText}>
                  {dictionary} · {formatChallengeRuleShort(challengeRule)}{isRegisteredPlayer ? ' · Rated' : ' · Casual'}
                </Text>
                <Text style={styles.deskOptionsLink}>Options</Text>
                <ChevronDownIcon size={13} color={colors.muted2} />
              </Pressable>

              <KoalaButton
                label="Start game"
                onPress={() => void quickStart()}
                loading={busy}
                disabled={busy}
                style={styles.startBtn}
              />
            </LinearGradient>
          </View>

          {/* Ways to play — feature + tile bento in our card language */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Ways to play</Text>
            </View>

            <View style={styles.seatStack}>
              <Pressable
                style={({ pressed }) => [styles.featureSeat, pressed && styles.seatPressed]}
                onPress={() => navigation.navigate('Tournaments')}
              >
                <View style={[styles.seatEmblem, { backgroundColor: 'rgba(245,184,0,0.10)', borderColor: 'rgba(245,184,0,0.26)' }]}>
                  <TrophyGlyph size={24} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.featureSeatTitle}>Tournaments</Text>
                  <Text numberOfLines={1} style={styles.featureSeatSub}>
                    {nextUp?.tournamentName && !nextUpConcluded
                      ? `Next up · ${nextUp.tournamentName}`
                      : 'Club nights, Swiss events & live rooms'}
                  </Text>
                </View>
                <ArrowRightIcon size={14} color={colors.muted2} />
              </Pressable>

              <View style={styles.seatGrid}>
                <Pressable
                  style={({ pressed }) => [styles.seatTile, pressed && styles.seatPressed]}
                  onPress={() => openSeekSetup('direct')}
                  disabled={busy}
                >
                  <View style={[styles.seatEmblem, { backgroundColor: 'rgba(59,120,168,0.14)', borderColor: 'rgba(59,120,168,0.30)' }]}>
                    <FriendsGlyph size={24} />
                  </View>
                  <View style={{ marginTop: 14 }}>
                    <Text style={styles.seatTileTitle}>Play a Friend</Text>
                    <Text style={styles.seatTileSub}>Send a direct challenge</Text>
                  </View>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.seatTile, pressed && styles.seatPressed]}
                  onPress={() => goParentTab('Bots')}
                  disabled={busy}
                >
                  <View style={[styles.seatEmblem, { backgroundColor: 'rgba(34,153,104,0.12)', borderColor: 'rgba(34,153,104,0.30)' }]}>
                    <KoalaIcon size={23} color={colors.emerald} />
                  </View>
                  <View style={{ marginTop: 14 }}>
                    <Text style={styles.seatTileTitle}>Play Bots</Text>
                    <Text style={styles.seatTileSub}>Eight Koalas, one ladder</Text>
                  </View>
                </Pressable>
              </View>

              <Pressable
                style={({ pressed }) => [styles.featureSeat, pressed && styles.seatPressed]}
                onPress={() => openSeekSetup('anyone')}
                disabled={busy}
              >
                <View style={[styles.seatEmblem, { backgroundColor: colors.wash, borderColor: colors.lineStrong }]}>
                  <TableGlyph size={24} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.featureSeatTitle}>Open a Table</Text>
                  <Text numberOfLines={1} style={styles.featureSeatSub}>Publish a seek to the clubroom</Text>
                </View>
                <ArrowRightIcon size={14} color={colors.muted2} />
              </Pressable>
            </View>

            <View style={styles.quietLinks}>
              <Pressable style={styles.quietLink} onPress={() => goParentTab('Watch')} hitSlop={6}>
                <EyeTileIcon size={15} color={colors.muted} />
                <Text style={styles.quietLinkText}>
                  {loaded && liveCount > 0 ? `Watch live · ${liveCount}` : 'Watch live'}
                </Text>
              </Pressable>
              <View style={styles.quietDot} />
              <Pressable style={styles.quietLink} onPress={() => navigation.navigate('ImportAnalyze')} hitSlop={6}>
                <AnalyzeGlyph size={16} />
                <Text style={styles.quietLinkText}>Analyze a game</Text>
              </Pressable>
            </View>
          </View>

          <SantaStrip navigation={navigation} />

          {user && nextUp ? (
            <TournamentSpotlightCard
              item={nextUp}
              onPress={openNextUp}
              sectionTitle={nextUpConcluded ? 'Just wrapped up' : 'Your next event'}
              sectionRightLabel="All events"
              onSectionRight={() => navigation.navigate('Tournaments')}
              style={{ marginTop: 4, marginBottom: 0 }}
            />
          ) : null}

          {/* Your games */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Your games</Text>
              {user && myGames.length > 0 ? (
                <View style={styles.sectionCountPill}><Text style={styles.sectionCount}>{myGames.length}</Text></View>
              ) : null}
            </View>
            {!user ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Keep your games</Text>
                <Text style={styles.emptySub}>Sign in to save games in progress and track your rating.</Text>
                <Pressable onPress={() => goAuth('Login')} hitSlop={8} style={styles.emptyLinkWrap}>
                  <Text style={styles.emptyLink}>Sign in</Text>
                </Pressable>
              </View>
            ) : !loaded && myGames.length === 0 ? (
              <View style={styles.card}>{skeletonRows(2)}</View>
            ) : myGames.length === 0 ? (
              <View style={styles.emptyCard}>
                <BadgeArt badgeId="first_game" size={54} />
                <Text style={styles.emptyTitle}>Your games will appear here.</Text>
                <Text style={styles.emptySub}>Start a game above, or join an open table below.</Text>
              </View>
            ) : (
              <View style={styles.card}>
                {myGames.map((g, i) => (
                  <Pressable
                    key={g.id}
                    style={({ pressed }) => [styles.listRow, i === myGames.length - 1 && styles.rowLast, pressed && styles.rowPressed]}
                    onPress={() => navigation.navigate('Game', { gameId: g.id })}
                  >
                    <View style={styles.rowLeft}>
                      <PlayerAvatar src={g.playerTwo.avatarUrl} name={g.playerTwo.name} size={38} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.rowTitleRow}>
                          <Text numberOfLines={1} style={styles.rowTitle}>vs {g.playerTwo.name}</Text>
                          <CountryFlag code={g.playerTwo.countryCode} size={12} />
                        </View>
                        <Text numberOfLines={1} style={styles.rowSub}>
                          {g.dictionary} · {g.playerOne.score}–{g.playerTwo.score} · {g.minutesPerSide}m
                        </Text>
                      </View>
                    </View>
                    <View style={styles.rowBtn}><Text style={styles.rowBtnText}>Resume</Text></View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Open tables */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Open tables</Text>
              <View style={styles.sectionCountPill}><Text style={styles.sectionCount}>{orderedSeeks.length}</Text></View>
            </View>
            {!loaded && orderedSeeks.length === 0 ? (
              <View style={styles.card}>{skeletonRows(3)}</View>
            ) : orderedSeeks.length === 0 ? (
              <View style={styles.emptyCard}>
                <BadgeArt badgeId="first_game" size={54} />
                <Text style={styles.emptyTitle}>No open tables right now.</Text>
                <Text style={styles.emptySub}>Open a table above and it will show up here for the clubroom instantly.</Text>
              </View>
            ) : (
              <View style={styles.card}>
                {orderedSeeks.map((s, i) => {
                  const mine = user?.id === s.creatorUserId;
                  const delta = getEloDelta(myRating, s.rating);
                  return (
                    <View key={s.id} style={[styles.listRow, styles.seekRow, i === orderedSeeks.length - 1 && styles.rowLast]}>
                      <View style={styles.rowLeft}>
                        <PlayerAvatar src={s.avatarUrl} name={s.hostName} size={38} onPress={() => navigation.navigate('PublicProfile', { handle: s.hostHandle })} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.rowTitleRow}>
                            <Pressable onPress={() => navigation.navigate('PublicProfile', { handle: s.hostHandle })} hitSlop={6}>
                              <Text numberOfLines={1} style={styles.rowTitle}>@{s.hostHandle}</Text>
                            </Pressable>
                            <CountryFlag code={s.countryCode} size={12} />
                            <Text style={styles.seekRating}>· {s.rating}</Text>
                            {s.vegasScoring ? (
                              <View style={styles.vegasBadge}><Text style={styles.vegasBadgeText}>VEGAS</Text></View>
                            ) : null}
                          </View>
                          <Text numberOfLines={2} style={styles.seekSub}>
                            {`${s.dictionary} · ${s.minutesPerSide}${s.incrementSec ? `+${s.incrementSec}` : 'm'} · +${s.overtimeMinutes ?? 5}m OT · ${formatChallengeRuleShort(s.challengeRule)} · ${s.rated ? 'Rated' : 'Casual'}`}
                            {s.vegasScoring ? (
                              <Text style={styles.seekVegas}>
                                {` · Vegas${s.vegasTerms ? ` · Best of ${s.vegasTerms.bestOf} · ${fmtNaira(s.vegasTerms.stakeKobo)} stake` : ''}`}
                              </Text>
                            ) : null}
                            {s.targetUserId && s.creatorUserId !== user?.id
                              ? ' · Direct to you'
                              : s.targetHandle
                                ? ` · Direct → @${s.targetHandle}`
                                : ''}
                            {!mine ? ` · +${delta.win}/-${delta.loss}` : ''}
                          </Text>
                        </View>
                      </View>
                      {mine ? (
                        <Pressable
                          style={({ pressed }) => [styles.subtleSmall, pressed && styles.pressedSoft]}
                          onPress={() => void cancelSeek(s.id)}
                        >
                          <Text style={styles.subtleSmallText}>Cancel</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          style={({ pressed }) => [styles.rowBtn, pressed && styles.pressedSoft]}
                          onPress={() => void acceptSeek(s)}
                          disabled={busy}
                        >
                          <Text style={styles.rowBtnText}>Join</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Clubroom */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Clubroom</Text>
              <View style={styles.onlinePill}>
                <View style={styles.onlineDot} />
                <Text style={styles.onlinePillText}>{onlineCount} online</Text>
              </View>
            </View>
            <View style={styles.card}>
              <View style={styles.clubTabs}>
                <Pressable
                  style={[styles.clubTab, socialTab === 'players' && styles.clubTabActive]}
                  onPress={() => setSocialTab('players')}
                  accessibilityRole="tab"
                  accessibilityState={socialTab === 'players' ? { selected: true } : {}}
                >
                  <Text style={[styles.clubTabText, socialTab === 'players' && styles.clubTabTextActive]}>Players</Text>
                </Pressable>
                <Pressable
                  style={[styles.clubTab, socialTab === 'chat' && styles.clubTabActive]}
                  onPress={() => { setSocialTab('chat'); setTimeout(() => chatScrollRef.current?.scrollToEnd?.({ animated: false }), 60); }}
                  accessibilityRole="tab"
                  accessibilityState={socialTab === 'chat' ? { selected: true } : {}}
                >
                  <Text style={[styles.clubTabText, socialTab === 'chat' && styles.clubTabTextActive]}>Chat</Text>
                </Pressable>
              </View>

              {socialTab === 'players' ? (
                <View style={styles.clubBody}>
                  <TextInput
                    value={playerSearch}
                    onChangeText={setPlayerSearch}
                    placeholder="Search players"
                    placeholderTextColor={colors.muted2}
                    style={styles.searchInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="Search players"
                  />
                  <View style={styles.rosterList}>
                    {!loaded && roster.length === 0 && extras.length === 0 ? (
                      skeletonRows(3)
                    ) : roster.length === 0 && extras.length === 0 ? (
                      <Text style={styles.rosterEmpty}>
                        {searchingPlayers ? 'Searching…' : playerSearch ? 'No players match that search.' : 'Nobody else is online right now.'}
                      </Text>
                    ) : (
                      <>
                        {roster.map(rosterRow)}
                        {extras.length > 0 ? (
                          <>
                            <Text style={styles.allPlayersHead}>All players</Text>
                            {extras.map(rosterRow)}
                          </>
                        ) : null}
                        {searchingPlayers ? <Text style={styles.rosterSearching}>Searching…</Text> : null}
                      </>
                    )}
                  </View>
                </View>
              ) : (
                <View style={styles.clubBody}>
                  <ScrollView
                    ref={chatScrollRef}
                    style={styles.chatList}
                    contentContainerStyle={styles.chatListContent}
                    showsVerticalScrollIndicator={false}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    {!loaded && chat.length === 0 ? (
                      skeletonRows(3)
                    ) : chat.length === 0 ? (
                      <View style={styles.chatEmptyBox}>
                        <BadgeArt badgeId="first_win" size={44} />
                        <Text style={styles.chatEmptyText}>Clubroom chat is quiet — say hello to start a conversation.</Text>
                      </View>
                    ) : (
                      chat.map((m, i) => {
                        const prev = chat[i - 1];
                        const grouped = Boolean(prev && prev.handle === m.handle);
                        return (
                          <View key={m.id} style={[styles.chatMsg, grouped && styles.chatMsgGrouped]}>
                            {grouped ? (
                              <View style={{ width: 30 }} />
                            ) : (
                              <PlayerAvatar src={m.avatarUrl} name={m.sender} size={30} onPress={() => navigation.navigate('PublicProfile', { handle: m.handle })} />
                            )}
                            <View style={{ flex: 1, minWidth: 0 }}>
                              {!grouped ? (
                                <View style={styles.chatMetaRow}>
                                  <Pressable onPress={() => navigation.navigate('PublicProfile', { handle: m.handle })} hitSlop={6}>
                                    <Text numberOfLines={2} style={styles.chatSender}>@{m.handle}</Text>
                                  </Pressable>
                                  <CountryFlag code={m.countryCode} size={12} />
                                  <Flair player={m} size={15} />
                                  <Text style={styles.chatTime}>{m.time}</Text>
                                </View>
                              ) : null}
                              <Text style={styles.chatText}>{m.text}</Text>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </ScrollView>
                  {user ? (
                    <View style={styles.chatForm}>
                      <TextInput
                        value={chatText}
                        onChangeText={setChatText}
                        placeholder="Say hello..."
                        placeholderTextColor={colors.muted2}
                        style={styles.chatInput}
                        returnKeyType="send"
                        maxLength={280}
                        onSubmitEditing={() => void sendChat()}
                      />
                      <Pressable
                        style={({ pressed }) => [styles.chatSend, (!chatText.trim() || busy) && styles.btnDisabled, pressed && styles.pressedSoft]}
                        onPress={() => void sendChat()}
                        disabled={!chatText.trim() || busy}
                      >
                        <Text style={styles.chatSendText}>Send</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.chatSignInBar}>
                      <Text style={styles.chatSignInText}>Sign in to join clubroom chat</Text>
                      <View style={styles.chatSignInBtns}>
                        <Pressable style={styles.subtleSmall} onPress={() => goAuth('Login')}>
                          <Text style={styles.subtleSmallText}>Sign in</Text>
                        </Pressable>
                        <Pressable onPress={() => goAuth('Signup')} hitSlop={8}>
                          <Text style={styles.emptyLink}>Sign up</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>

          {!patronBannerOff ? (
            <View style={styles.patronStrip}>
              <Pressable style={({ pressed }) => [styles.patronStripMain, pressed && styles.pressedSoft]} onPress={() => setPatronModalOpen(true)}>
                <BadgeArt badgeId="patron_sponsor" size={30} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={styles.patronStripTitle}>Koala Patron Drive</Text>
                  <Text numberOfLines={1} style={styles.patronStripSub}>Supporters keep Koala free and ad-free.</Text>
                </View>
                <ArrowRightIcon size={13} color={colors.muted2} />
              </Pressable>
              <Pressable
                onPress={() => {
                  setPatronBannerOff(true);
                  void SecureStore.setItemAsync('koala-patron-banner-dismissed-at', String(Date.now())).catch(() => {});
                }}
                hitSlop={8}
                accessibilityLabel="Dismiss patron banner"
                style={styles.patronStripDismiss}
              >
                <XIcon size={13} color={colors.muted2} />
              </Pressable>
            </View>
          ) : null}

        </View>
      </ScrollView>

      {/* Quick match settings — mirrors the bots settings sheet */}
      <Modal
        visible={quickSettingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setQuickSettingsOpen(false)}
        statusBarTranslucent
      >
        <View style={styles.sheetRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setQuickSettingsOpen(false)} accessibilityLabel="Close quick match settings" />
          <View style={[styles.quickSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.quickSheetHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.quickSheetTitle}>Quick match</Text>
                <Text style={styles.quickSheetSub}>Set the pace and rules before you start.</Text>
              </View>
              <Pressable onPress={() => setQuickSettingsOpen(false)} style={styles.sheetDoneBtn}>
                <Text style={styles.sheetDoneText}>Done</Text>
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.quickSheetBody}>
              <View>
                <Text style={styles.quickFieldLabel}>Time control</Text>
                <View style={styles.quickSegRow}>
                  {timePresets.map((item) => {
                    const active = minutes === item.m;
                    return (
                      <Pressable
                        key={item.m}
                        style={[styles.quickSegCell, active && styles.quickSegCellActive]}
                        onPress={() => setMinutes(item.m)}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.quickSegMain, active && styles.quickSegTextActive]}>
                          {item.m} min
                        </Text>
                        <Text style={[styles.quickSegSub, active && styles.quickSegSubActive]}>{item.speed}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={styles.quickFieldLabel}>Word list</Text>
                <View style={styles.quickSegRow}>
                  {(['CSW24', 'NWL23'] as const).map((d) => {
                    const active = dictionary === d;
                    return (
                      <Pressable
                        key={d}
                        style={[styles.quickSegCell, active && styles.quickSegCellActive]}
                        onPress={() => setDictionary(d)}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.quickSegMain, active && styles.quickSegTextActive]}>{d}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={styles.quickFieldLabel}>Challenge rule</Text>
                <View style={styles.quickRuleWrap}>
                  {CHALLENGE_RULES.map((rule) => {
                    const active = challengeRule === rule;
                    return (
                      <Pressable
                        key={rule}
                        style={[styles.quickRuleChip, active && styles.quickRuleChipActive]}
                        onPress={() => setChallengeRule(rule)}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.quickRuleText, active && styles.quickRuleTextActive]}>
                          {formatChallengeRuleShort(rule)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.quickNoteBox}>
                <Text style={styles.quickNote}>
                  {isRegisteredPlayer
                    ? 'Quick matches are rated. Use Open a Table for casual or Vegas games.'
                    : 'Guests play casual games. Create an account to make quick matches rated.'}
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <SeekSheet
        visible={seekSheetOpen}
        initialAudience={seekAudience}
        initialTargetHandle={seekTargetHandle}
        onClose={() => setSeekSheetOpen(false)}
        busy={busy}
        error={sheetError}
        user={user}
        dictionary={dictionary}
        minutes={minutes}
        challengeRule={challengeRule}
        rated={rated}
        vegasScoring={vegasScoring}
        vegasBestOf={vegasBestOf}
        vegasStakeNaira={vegasStakeNaira}
        vegasBiggieNaira={vegasBiggieNaira}
        onDictionaryChange={setDictionary}
        onMinutesChange={setMinutes}
        onChallengeRuleChange={(v) => setChallengeRule(v)}
        onRatedChange={setRated}
        onVegasScoringChange={setVegasScoring}
        onVegasBestOfChange={setVegasBestOf}
        onVegasStakeChange={setVegasStakeNaira}
        onVegasBiggieChange={setVegasBiggieNaira}
        onPublish={(target, terms) => void publishSeek(target, terms)}
        onCreateInviteLink={() => void createInviteLink()}
      />

      <Modal visible={fairPlayOpen} transparent animationType="fade" onRequestClose={() => setFairPlayOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Play Fair</Text>
            <View style={{ alignItems: 'center', marginTop: 10 }}><HandshakeArt size={76} /></View>
            <Text style={styles.modalLead}>Follow these rules to keep word play fun…</Text>
            <View style={{ gap: 12, marginTop: 12 }}>
              {[
                'Treat others how you want to be treated',
                'No help from players, apps, or engines in live rated games',
                'Finish every game — no quitting or stalling',
              ].map((rule, i) => (
                <View key={rule} style={styles.ruleRow}>
                  <View style={styles.ruleNum}><Text style={styles.ruleNumText}>{i + 1}</Text></View>
                  <Text style={styles.ruleText}>{rule}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.modalFine}>
              Breaking these rules can get an account labelled as a fair-play violator. By agreeing you accept Koala&apos;s Terms of Service.
            </Text>
            <View style={{ marginTop: 18 }}>
              <KoalaButton
                label="I Agree"
                onPress={() => {
                  setFairPlayAgreed(true);
                  setFairPlayLoaded(true);
                  void SecureStore.setItemAsync('koala-fairplay-agreed-v1', '1').catch(() => {});
                  setFairPlayOpen(false);
                  const pending = fairPlayPendingRef.current;
                  fairPlayPendingRef.current = null;
                  pending?.();
                }}
              />
            </View>
            <Pressable
              onPress={() => {
                fairPlayPendingRef.current = null;
                setFairPlayOpen(false);
              }}
              hitSlop={8}
              style={{ marginTop: 14, alignItems: 'center' }}
            >
              <Text style={styles.modalGhost}>I Do Not Agree</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={patronModalOpen} transparent animationType="fade" onRequestClose={() => setPatronModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Become a Koala Patron</Text>
            <Text style={styles.modalSub}>
              Patrons get a badge and our thanks — nothing that changes the game. Gifts keep Koala running and free to play.
            </Text>
            <ScrollView style={{ maxHeight: 320, marginTop: 12 }} showsVerticalScrollIndicator={false}>
              {PATRON_TIERS.map((tier) => (
                <View key={tier.id} style={styles.patronTierRow}>
                  <BadgeArt badgeId={tier.badgeId} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.patronTierName}>{tier.animal} Tier · {tier.thresholdLabel}</Text>
                    <Text style={styles.patronTierBlurb}>{tier.blurb}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={{ marginTop: 18 }}>
              <KoalaButton
                label="Become a Patron"
                onPress={() => {
                  setPatronModalOpen(false);
                  void Linking.openURL(`${API_BASE}/donate`).catch(() => {});
                }}
              />
            </View>
            <Pressable onPress={() => setPatronModalOpen(false)} hitSlop={8} style={{ marginTop: 14, alignItems: 'center' }}>
              <Text style={styles.modalGhost}>No Thanks</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const PATRON_TIERS: Array<{ id: string; badgeId: string; animal: string; thresholdLabel: string; blurb: string }> = [
  { id: 'joey', badgeId: 'patron_joey', animal: 'Joey', thresholdLabel: '₦2,000+', blurb: 'A small, steady gift that helps keep the lights on and the board free.' },
  { id: 'bilby', badgeId: 'patron_bilby', animal: 'Bilby', thresholdLabel: '₦10,000+', blurb: 'Covers a real slice of what it takes to keep Koala running every month.' },
  { id: 'quokka', badgeId: 'patron_quokka', animal: 'Quokka', thresholdLabel: '₦25,000+', blurb: 'Backs the boring, essential parts: servers, dictionaries, and uptime.' },
  { id: 'wombat', badgeId: 'patron_wombat', animal: 'Wombat', thresholdLabel: '₦50,000+', blurb: 'Puts meaningful weight behind a free, ad-free Scrabble club.' },
  { id: 'guardian', badgeId: 'patron_guardian', animal: 'Guardian', thresholdLabel: '₦150,000+', blurb: 'A serious commitment to keeping Koala independent and open to everyone.' },
  { id: 'sponsor', badgeId: 'patron_sponsor', animal: 'Sponsor', thresholdLabel: '₦500,000+', blurb: "Underwrites Koala's running costs so every player can keep playing for free." },
];

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  pressedSoft: { opacity: 0.8 },

  // ---- Masthead ----
  masthead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, marginBottom: 18 },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  greetDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  greetKicker: { color: colors.ink3, fontSize: 13, fontFamily: fonts.bold, letterSpacing: 0.1 },
  greetName: { color: colors.ink, fontSize: 28, fontFamily: fonts.extraBold, letterSpacing: -0.6, lineHeight: 33 },
  guestSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 6, maxWidth: 250 },
  metaLine: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 6, fontVariant: ['tabular-nums'] },
  metaHandle: { color: colors.ink2, fontFamily: fonts.medium },
  ratingTile: {
    width: 84, minHeight: 76, borderRadius: 16, flexShrink: 0,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 10,
    backgroundColor: '#F5EBD4', borderWidth: 1, borderColor: '#D9CDB4',
    borderBottomWidth: 4, borderBottomColor: '#BFAF90',
    shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  ratingTilePressed: { transform: [{ translateY: 1 }], opacity: 0.94 },
  ratingTileLabel: { color: '#7A6A4F', fontSize: 9.5, fontFamily: fonts.extraBold, letterSpacing: 1.2 },
  ratingTileNum: { color: '#1E1A13', fontSize: 23, fontFamily: fonts.extraBold, letterSpacing: -0.4, fontVariant: ['tabular-nums'], marginTop: 3 },
  signInBtn: {
    minHeight: 40, borderRadius: 12, backgroundColor: colors.surface3, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
  },
  signInBtnText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },

  // ---- Banners ----
  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
    marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.12)', paddingHorizontal: 14, paddingVertical: 11,
  },
  errorBannerText: { flex: 1, color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.medium, lineHeight: 18 },
  matchedCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12,
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(34,153,104,0.32)',
    backgroundColor: 'rgba(34,153,104,0.12)', paddingHorizontal: 14, paddingVertical: 11,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.emeraldInk },
  matchedTitle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.extraBold },
  matchedSub: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 1 },
  matchedCta: { color: colors.emeraldInk, fontSize: 12.5, fontFamily: fonts.extraBold },
  seekNotice: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12,
    borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 14, paddingVertical: 11,
  },
  seekNoticeText: { flex: 1, color: colors.ink2, fontSize: 12.5, fontFamily: fonts.medium, lineHeight: 18 },
  seekNoticeDismiss: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.extraBold },

  // ---- Match desk ----
  deskCard: {
    borderRadius: 20, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4,
    marginBottom: 22,
  },
  deskInner: { padding: 16 },
  deskTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  deskPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
    borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.wash,
    paddingHorizontal: 9, paddingVertical: 4,
  },
  deskPillDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emeraldInk },
  deskPillText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
  deskLiveLink: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  deskLiveText: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },

  rack: {
    flexDirection: 'row', gap: 8, marginTop: 14, padding: 6,
    borderRadius: 16, backgroundColor: colors.rail, borderWidth: 1, borderColor: colors.line,
  },
  rackTile: {
    flex: 1, minHeight: 66, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 9,
    backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.lineStrong,
    borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.22)',
  },
  rackTileActive: {
    backgroundColor: '#F5EBD4', borderColor: '#D5C7AA', borderBottomColor: '#C0B195',
    shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  rackNum: { color: colors.ink, fontSize: 20, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], lineHeight: 24 },
  rackNumActive: { color: '#181715' },
  rackUnit: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  rackUnitActive: { color: '#6A5B44' },
  rackSpeed: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.bold, marginTop: 2 },
  rackSpeedActive: { color: '#6A5B44' },

  deskOptions: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, minHeight: 44,
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.app,
    paddingHorizontal: 12,
  },
  deskOptionsText: { flex: 1, color: colors.ink2, fontSize: 12.5, fontFamily: fonts.medium },
  deskOptionsLink: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.extraBold },
  startBtn: { marginTop: 12 },

  // ---- Choose your seat ----
  sectionBlock: { marginBottom: 24 },
  sectionHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    marginBottom: 10, paddingHorizontal: 2,
  },
  sectionTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
  sectionCountPill: { borderRadius: 999, backgroundColor: colors.wash, paddingHorizontal: 8, paddingVertical: 2 },
  sectionCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  seatStack: { gap: 10 },
  seatGrid: { flexDirection: 'row', gap: 10 },
  seatPressed: { transform: [{ translateY: 1 }], opacity: 0.96 },
  seatEmblem: {
    width: 40, height: 40, borderRadius: 13, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  featureSeat: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72,
    borderRadius: 16, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 14, paddingVertical: 12,
    shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  featureSeatTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  featureSeatSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2, lineHeight: 16 },
  seatTile: {
    flex: 1, minHeight: 122, borderRadius: 16, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, padding: 13,
    shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  seatTileTitle: { color: colors.ink, fontSize: 14.5, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  seatTileSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 15.5, marginTop: 3 },

  quietLinks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 12 },
  quietLink: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 4 },
  quietLinkText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  quietDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.muted2 },

  // ---- Lists / sections ----
  card: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3,
  },
  emptyCard: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 22, paddingVertical: 26, alignItems: 'center',
  },
  emptyTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, textAlign: 'center', marginTop: 8, letterSpacing: -0.2 },
  emptySub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 4, textAlign: 'center', maxWidth: 300 },
  emptyLinkWrap: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 4 },
  emptyLink: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold },

  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  seekRow: { alignItems: 'flex-start' },
  rowLast: { borderBottomWidth: 0 },
  rowPressed: { backgroundColor: colors.surface2 },
  rowLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.extraBold, letterSpacing: -0.1, flexShrink: 1 },
  rowSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2, fontVariant: ['tabular-nums'] },
  rowBtn: {
    minHeight: 34, borderRadius: 10, backgroundColor: colors.surface3, paddingHorizontal: 14,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
  },
  rowBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  subtleSmall: {
    minHeight: 34, borderRadius: 10, backgroundColor: colors.surface3, paddingHorizontal: 14,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
  },
  subtleSmallText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

  seekRating: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  vegasBadge: {
    borderRadius: 999, borderWidth: 1, borderColor: 'rgba(245,184,0,0.35)',
    backgroundColor: 'rgba(245,184,0,0.10)', paddingHorizontal: 6, paddingVertical: 2,
  },
  vegasBadgeText: { color: colors.goldInk, fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 1 },
  seekSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 16, marginTop: 2 },
  seekVegas: { color: colors.goldInk },

  // ---- Clubroom ----
  onlinePill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999,
    borderWidth: 1, borderColor: 'rgba(34,153,104,0.26)', backgroundColor: 'rgba(34,153,104,0.10)',
    paddingHorizontal: 9, paddingVertical: 3,
  },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emeraldInk },
  onlinePillText: { color: colors.emeraldInk, fontSize: 10.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  clubTabs: {
    flexDirection: 'row', gap: 2, marginHorizontal: 10, marginTop: 10, padding: 4,
    borderRadius: 12, backgroundColor: colors.rail,
  },
  clubTab: { flex: 1, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  clubTabActive: { backgroundColor: colors.surface4 },
  clubTabText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  clubTabTextActive: { color: colors.ink },
  clubBody: { padding: 14 },

  searchInput: {
    minHeight: 40, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8,
    color: colors.ink, fontSize: 12.5, fontFamily: fonts.regular,
  },
  rosterList: { marginTop: 12 },
  rosterRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 4, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  rosterLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rosterNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rosterHandle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, flexShrink: 1 },
  rosterMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2, fontVariant: ['tabular-nums'] },
  youPill: { borderRadius: 999, backgroundColor: 'rgba(34,153,104,0.15)', paddingHorizontal: 8, paddingVertical: 2, flexShrink: 0 },
  youPillText: { color: colors.emeraldInk, fontSize: 11, fontFamily: fonts.bold },
  challengePill: {
    borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong,
    paddingHorizontal: 12, paddingVertical: 4, flexShrink: 0,
  },
  challengePillText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  rosterEmpty: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, textAlign: 'center', paddingHorizontal: 4, paddingVertical: 16 },
  rosterSearching: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, textAlign: 'center', paddingVertical: 8 },
  allPlayersHead: {
    color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, letterSpacing: 0.6,
    textTransform: 'uppercase', paddingHorizontal: 4, paddingTop: 12, paddingBottom: 4,
  },

  chatList: { maxHeight: 240 },
  chatListContent: { paddingBottom: 2 },
  chatEmptyBox: {
    borderRadius: 14, backgroundColor: colors.surface2, paddingHorizontal: 16, paddingVertical: 20,
    alignItems: 'center', gap: 8,
  },
  chatEmptyText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 19, textAlign: 'center' },
  chatMsg: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 2, paddingVertical: 8 },
  chatMsgGrouped: { paddingVertical: 3 },
  chatMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatSender: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, flexShrink: 1 },
  chatTime: { marginLeft: 'auto', color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular, flexShrink: 0 },
  chatText: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 19, marginTop: 2 },
  chatForm: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'flex-end' },
  chatInput: {
    flex: 1, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.rail, paddingHorizontal: 14, paddingVertical: 10,
    color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  chatSend: {
    minHeight: 42, borderRadius: 12, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
  },
  chatSendText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  chatSignInBar: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    gap: 8, marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
  },
  chatSignInText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  chatSignInBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btnDisabled: { opacity: 0.45 },

  patronStrip: {
    flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 4,
    borderRadius: 16, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
  },
  patronStripMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingVertical: 10, minWidth: 0 },
  patronStripTitle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  patronStripSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 1 },
  patronStripDismiss: { paddingHorizontal: 12, paddingVertical: 12 },

  // ---- Santa strip ----
  santaCard: {
    marginTop: 0, marginBottom: 20, borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, padding: 14,
  },
  santaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  santaTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  santaTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  santaBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  santaBadgeLive: { backgroundColor: 'rgba(34,153,104,0.15)' },
  santaBadgeOpen: { backgroundColor: 'rgba(245,184,0,0.14)' },
  santaBadgeMuted: { backgroundColor: colors.wash },
  santaBadgeText: { fontSize: 10, fontFamily: fonts.bold },
  santaBadgeTextLive: { color: colors.emeraldInk },
  santaBadgeTextOpen: { color: colors.goldInk },
  santaBadgeTextMuted: { color: colors.muted },
  santaCopy: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4 },
  santaCta: {
    marginTop: 12, minHeight: 42, width: '100%', borderRadius: 10, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center', paddingVertical: 8,
  },
  santaCtaText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.extraBold },

  // ---- Skeletons ----
  skeletonPad: { padding: 14 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  skeletonAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface3 },
  skeletonBarWide: { height: 10, width: '60%', borderRadius: 5, backgroundColor: colors.surface3 },
  skeletonBarShort: { height: 9, width: '38%', borderRadius: 4.5, backgroundColor: colors.surface2 },

  // ---- Quick match sheet (matches bots settings sheet) ----
  sheetRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  quickSheet: {
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.lineStrong,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 18, maxHeight: '88%',
  },
  quickSheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
  quickSheetTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  quickSheetSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 2 },
  sheetDoneBtn: {
    minHeight: 38, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  sheetDoneText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  quickSheetBody: { gap: 16, paddingBottom: 8 },
  quickFieldLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginBottom: 6 },
  quickSegRow: { flexDirection: 'row', gap: 2, borderRadius: 10, backgroundColor: colors.rail, padding: 4 },
  quickSegCell: {
    flex: 1, minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4, paddingVertical: 6,
  },
  quickSegCellActive: { backgroundColor: colors.surface4 },
  quickSegMain: { color: colors.muted2, fontSize: 12.5, fontFamily: fonts.bold, textAlign: 'center' },
  quickSegSub: { color: colors.muted2, fontSize: 9.5, fontFamily: fonts.medium, marginTop: 1 },
  quickSegSubActive: { color: colors.muted },
  quickSegTextActive: { color: colors.ink },
  quickRuleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickRuleChip: {
    minHeight: 38, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  quickRuleChipActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.10)' },
  quickRuleText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  quickRuleTextActive: { color: colors.ink },
  quickNoteBox: {
    borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.app,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  quickNote: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16 },

  // ---- Modals ----
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 22 },
  modalCard: {
    width: '100%', maxWidth: 460, alignSelf: 'center', borderRadius: 20,
    borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 24,
    shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  modalTitle: { color: colors.ink, fontSize: 22, fontFamily: fonts.extraBold, textAlign: 'center', letterSpacing: -0.3 },
  modalLead: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, textAlign: 'center', lineHeight: 21, marginTop: 14 },
  modalSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  modalFine: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center', marginTop: 14 },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ruleNum: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: colors.washStrong,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1,
  },
  ruleNumText: { color: colors.ink, fontSize: 12, fontFamily: fonts.extraBold },
  ruleText: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 19, flexShrink: 1 },
  modalGhost: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold },
  patronTierRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  patronTierName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  patronTierBlurb: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 16, marginTop: 2 },
  });
}
