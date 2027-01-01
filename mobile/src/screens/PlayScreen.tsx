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
import { AppHeader } from '@/components/AppHeader';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { PlayerFlair } from '@/components/PlayerFlair';
import { BadgeArt } from '@/components/BadgeArt';
import { HandshakeArt } from '@/components/UiIcons';
import { KoalaButton } from '@/components/KoalaButton';
import { TrophyTileIcon, ClockTileIcon, XIcon, ArrowRightIcon } from '@/components/TileIcons';
import { LinearGradient } from 'expo-linear-gradient';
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

  const nextUpEyebrow = nextUp
    ? (nextUp.eyebrow ?? (nextUp.urgency >= 95 ? 'Live now'
      : nextUp.urgency >= 90 ? 'Your move'
      : nextUp.urgency >= 70 ? 'Result filed'
      : nextUp.urgency >= 60 ? 'Round in progress'
      : nextUp.urgency >= 40 ? "You're entered" : 'Update'))
    : '';

  function openNextUp() {
    if (!nextUp) return;
    const t = /\/tournaments\/([^/?#]+)/.exec(nextUp.href);
    if (t) { navigation.navigate('TournamentDetail', { slug: decodeURIComponent(t[1]) }); return; }
    const g = /\/game\/([^/?#]+)/.exec(nextUp.href);
    if (g) { navigation.navigate('Game', { gameId: decodeURIComponent(g[1]) }); return; }
    navigation.navigate('Tournaments');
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

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>

          {/* AccountStrip + links (web LobbyClient top row) */}
          <View style={styles.accountRow}>
            {user ? (
              <View style={styles.accountLeft}>
                <PlayerAvatar src={user.avatarUrl} name={user.fullName} size={38} statusDot="online" />
                <View style={styles.accountTexts}>
                  <View style={styles.accountNameRow}>
                    <Text numberOfLines={1} style={styles.accountName}>{user.fullName}</Text>
                    <CountryFlag code={user.countryCode} size={15} />
                  </View>
                  <Text style={styles.accountHandle}>@{user.handle}</Text>
                </View>
              </View>
            ) : (
              <View style={styles.accountLeft}>
                <Text style={styles.readyText}>Ready for a game?</Text>
                <Pressable
                  style={({ pressed }) => [styles.createAcctBtn, pressed && styles.btnPressed2]}
                  onPress={() => goAuth('Signup')}
                >
                  <Text style={styles.createAcctText}>Create account</Text>
                </Pressable>
              </View>
            )}
            <View style={styles.topLinks}>
              <Pressable style={styles.topLinkBtn} onPress={() => navigation.navigate('Tournaments')} hitSlop={8}>
                <TrophyTileIcon size={14} color={colors.goldInk} />
                <Text style={styles.topLinkText}>Tournaments</Text>
              </Pressable>
              <Pressable style={styles.topLinkBtn} onPress={() => navigation.navigate('Ranks')} hitSlop={8}>
                <Text style={styles.topLinkText}>Ranks</Text>
              </Pressable>
              {user ? (
                <Pressable style={styles.ratingPill} onPress={() => navigation.navigate('Profile')} hitSlop={8}>
                  <ClockTileIcon size={13} color={colors.muted} />
                  <Text style={styles.ratingPillMain}>{myRating} Rapid</Text>
                  <Text style={styles.ratingPillDot}>·</Text>
                  <Text style={styles.ratingPillGames}>{loaded ? `${gamesPlayed} Games` : '··· Games'}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Hero (Chess.com home pattern: mascot art + one-line promise) */}
          <View style={styles.heroCard}>
            <BadgeArt badgeId="first_win" size={56} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroTitle}>Play Scrabble. Have fun!</Text>
              <Text style={styles.heroSub}>Quick matches, friends, bots and tournaments — one tap to a board.</Text>
            </View>
          </View>

          {!patronBannerOff ? (
            <View style={styles.patronBanner}>
              <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }} onPress={() => setPatronModalOpen(true)}>
                <BadgeArt badgeId="patron_sponsor" size={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={styles.patronBannerTitle}>Koala Patron Drive</Text>
                  <Text numberOfLines={2} style={styles.patronBannerSub}>Supporters keep Koala free and ad-free. See the tiers →</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => {
                  setPatronBannerOff(true);
                  void SecureStore.setItemAsync('koala-patron-banner-dismissed-at', String(Date.now())).catch(() => {});
                }}
                hitSlop={8}
                accessibilityLabel="Dismiss patron banner"
              >
                <XIcon size={14} color={colors.muted} />
              </Pressable>
            </View>
          ) : null}

          {actionError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{actionError}</Text>
              <Pressable onPress={() => setActionError(null)} hitSlop={8} accessibilityLabel="Dismiss error">
                <XIcon size={13} color={colors.ink} />
              </Pressable>
            </View>
          ) : null}

          {user && nextUp ? (
            <View style={styles.nextUpSection}>
              <View style={styles.nextUpSectionHead}>
                <Text style={styles.nextUpSectionTitle}>Tournaments</Text>
                <Pressable onPress={() => navigation.navigate('Tournaments')} hitSlop={8} style={styles.nextUpAllLink}>
                  <Text style={styles.nextUpAllText}>All events</Text>
                  <ArrowRightIcon size={13} color={colors.muted} />
                </Pressable>
              </View>
              <Pressable
                onPress={openNextUp}
                style={({ pressed }) => [styles.nextUpCard, pressed && styles.nextUpCardPressed]}
                accessibilityRole="button"
                accessibilityLabel={`${nextUpEyebrow}: ${nextUp.tournamentName || nextUp.line}. ${nextUp.ctaLabel}`}
              >
                <LinearGradient
                  colors={[colors.surface2, colors.surface] as unknown as [string, string]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.nextUpGradient}
                >
                  <View style={styles.nextUpTopRow}>
                    <View style={[
                      styles.nextUpPill,
                      nextUp.urgency >= 90 ? styles.nextUpPillLive : nextUp.urgency >= 40 ? styles.nextUpPillWarm : styles.nextUpPillMuted,
                    ]}>
                      <View style={[
                        styles.nextUpPillDot,
                        { backgroundColor: nextUp.urgency >= 90 ? colors.emeraldInk : nextUp.urgency >= 40 ? colors.goldInk : colors.muted },
                      ]} />
                      <Text style={[
                        styles.nextUpPillText,
                        { color: nextUp.urgency >= 90 ? colors.emeraldInk : nextUp.urgency >= 40 ? colors.goldInk : colors.ink2 },
                      ]}>
                        {nextUpEyebrow}
                      </Text>
                    </View>
                    {nextUp.moreCount > 0 ? (
                      <Text style={styles.nextUpMoreTag}>
                        +{nextUp.moreCount} more
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.nextUpMainRow}>
                    <View style={styles.nextUpEmblem}>
                      <LinearGradient
                        colors={['#2f604d', '#18392d'] as const}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.nextUpEmblemFill}
                      >
                        <View style={styles.nextUpEmblemHighlight} />
                        <TrophyTileIcon size={28} color="#f5c642" />
                      </LinearGradient>
                    </View>
                    <View style={styles.nextUpTextCol}>
                      <Text numberOfLines={2} style={styles.nextUpTitle}>
                        {nextUp.tournamentName || nextUp.line.split(' · ')[0]}
                      </Text>
                      {(() => {
                        const name = nextUp.tournamentName || nextUp.line.split(' · ')[0];
                        const detail = nextUp.line.startsWith(name)
                          ? nextUp.line.slice(name.length).replace(/^\s*·\s*/, '').trim()
                          : nextUp.line;
                        return detail ? (
                          <Text numberOfLines={2} style={styles.nextUpDetail}>{detail}</Text>
                        ) : null;
                      })()}
                    </View>
                  </View>

                  <View style={styles.nextUpCtaOuter}>
                    <LinearGradient
                      colors={['#FFD83D', '#F5B800'] as const}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0, y: 1 }}
                      style={styles.nextUpCtaFace}
                    >
                      <Text style={styles.nextUpCtaText}>{nextUp.ctaLabel}</Text>
                      <ArrowRightIcon size={15} color="#181715" />
                    </LinearGradient>
                  </View>
                </LinearGradient>
              </Pressable>
            </View>
          ) : null}

          <SantaStrip navigation={navigation} />

          {seekNotice ? (
            <View style={styles.seekNotice}>
              <Text style={styles.seekNoticeText}>{seekNotice}</Text>
              <Pressable onPress={() => setSeekNotice(null)} hitSlop={8}>
                <Text style={styles.seekNoticeDismiss}>Dismiss</Text>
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
              <Text style={styles.matchedCta}>Join →</Text>
            </Pressable>
          ) : null}

          {/* Quick match */}
          <View style={styles.panel}>
            <View style={styles.quickPad}>
              <View style={styles.quickHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.kicker}>Quick match</Text>
                  <Text style={styles.panelTitle}>Play online</Text>
                </View>
                <Pressable onPress={() => (navigation as any).getParent?.()?.navigate('Watch')} hitSlop={8}>
                  <Text style={styles.liveLink}>{loaded ? `${liveCount} live to watch` : '··· live to watch'}</Text>
                </Pressable>
              </View>
              <Text style={styles.panelSub}>Paired with an open table when one fits, otherwise a calibrated Koala.</Text>

              <View style={styles.settingsStack}>
                <View style={styles.settingRow}>
                  <Text style={styles.settingLabel}>Dictionary</Text>
                  <Pressable style={styles.toggleBtn} onPress={toggleDict} accessibilityLabel="Switch dictionary">
                    <View style={styles.lexBadge}><Text style={styles.lexBadgeText}>{dictionary}</Text></View>
                  </Pressable>
                </View>
                <View style={styles.settingRow}>
                  <Text style={styles.settingLabel}>Challenge</Text>
                  <Pressable style={styles.ruleBtn} onPress={toggleRule} accessibilityLabel="Switch challenge rule">
                    <Text style={styles.ruleBtnText}>{formatChallengeRuleShort(challengeRule)}</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.timeRow}>
                {[{ m: 10, label: '10 min' }, { m: 5, label: '5 min' }, { m: 3, label: '3 min' }].map((item) => {
                  const active = minutes === item.m;
                  return (
                    <Pressable
                      key={item.m}
                      style={[styles.timeBtn, active && styles.timeBtnActive]}
                      onPress={() => setMinutes(item.m)}
                      accessibilityState={active ? { selected: true } : {}}
                    >
                      <Text style={[styles.timeBtnText, active && styles.timeBtnTextActive]}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={({ pressed }) => [styles.startBtn, busy && styles.btnDisabled, pressed && styles.btnPressed2]}
                onPress={() => void quickStart()}
                disabled={busy}
              >
                {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.startBtnText}>Start Game</Text>}
              </Pressable>
            </View>

            <View style={styles.secondaryWrap}>
              <View style={styles.secondaryRow}>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => (navigation as any).getParent?.()?.navigate('Bots')}
                  disabled={busy}
                >
                  <Text style={styles.secondaryBtnText}>Play a koala</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} onPress={() => openSeekSetup('direct')} disabled={busy}>
                  <Text style={styles.secondaryBtnText}>Challenge a friend</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} onPress={() => openSeekSetup('anyone')} disabled={busy}>
                  <Text style={styles.secondaryBtnText}>Open a table</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Your games */}
          <View style={[styles.panel, { marginTop: 16 }]}>
            <View style={styles.panelHeader}>
              <Text style={styles.panelHeaderTitle}>Your games</Text>
              <Text style={styles.panelHeaderCount}>{myGames.length}</Text>
            </View>
            {!user ? (
              <View style={styles.signedOutRow}>
                <Text style={styles.signedOutText}>Sign in to keep your games and ratings.</Text>
                <Pressable onPress={() => goAuth('Login')} hitSlop={8}>
                  <Text style={styles.signInLink}>Sign in</Text>
                </Pressable>
              </View>
            ) : !loaded && myGames.length === 0 ? (
              skeletonRows(2)
            ) : myGames.length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.emptyText}>No active games yet — your next board is one Start away.</Text>
              </View>
            ) : (
              myGames.map((g, i) => (
                <Pressable
                  key={g.id}
                  style={[styles.gameRow, i === myGames.length - 1 && styles.rowLast]}
                  onPress={() => navigation.navigate('Game', { gameId: g.id })}
                >
                  <View style={styles.gameRowLeft}>
                    <PlayerAvatar src={g.playerTwo.avatarUrl} name={g.playerTwo.name} size={34} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.gameNameRow}>
                        <Text numberOfLines={1} style={styles.gameTitle}>vs {g.playerTwo.name}</Text>
                        <CountryFlag code={g.playerTwo.countryCode} size={12} />
                      </View>
                      <Text style={styles.gameSub}>
                        {g.dictionary} · {g.playerOne.score}–{g.playerTwo.score} · {g.minutesPerSide}m
                      </Text>
                    </View>
                  </View>
                  <View style={styles.resumeBtn}><Text style={styles.resumeBtnText}>Resume</Text></View>
                </Pressable>
              ))
            )}
          </View>

          {/* Open tables */}
          <View style={[styles.panel, { marginTop: 16 }]}>
            <View style={styles.panelHeader}>
              <View style={styles.panelHeaderLeft}>
                <Text style={styles.panelHeaderTitle}>Open tables</Text>
                <Text style={styles.panelHeaderCount}>{orderedSeeks.length}</Text>
              </View>
            </View>
            {!loaded && orderedSeeks.length === 0 ? (
              skeletonRows(3)
            ) : orderedSeeks.length === 0 ? (
              <View style={styles.emptyPadLg}>
                <BadgeArt badgeId="first_game" size={52} />
                <Text style={styles.emptyTextLg}>No open tables right now.</Text>
                <Text style={styles.emptySubText}>Someone will sit down soon — or start a table yourself below.</Text>
              </View>
            ) : (
              orderedSeeks.map((s, i) => {
                const mine = user?.id === s.creatorUserId;
                const delta = getEloDelta(myRating, s.rating);
                return (
                  <View key={s.id} style={[styles.seekRow, i === orderedSeeks.length - 1 && styles.rowLast]}>
                    <View style={styles.seekLeft}>
                      <PlayerAvatar src={s.avatarUrl} name={s.hostName} size={34} onPress={() => navigation.navigate('PublicProfile', { handle: s.hostHandle })} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.seekNameRow}>
                          <Pressable onPress={() => navigation.navigate('PublicProfile', { handle: s.hostHandle })} hitSlop={6}>
                            <Text numberOfLines={1} style={styles.seekHandle}>@{s.hostHandle}</Text>
                          </Pressable>
                          <CountryFlag code={s.countryCode} size={12} />
                          <Text style={styles.seekRating}>· {s.rating}</Text>
                          {s.vegasScoring ? (
                            <View style={styles.vegasBadge}><Text style={styles.vegasBadgeText}>VEGAS</Text></View>
                          ) : null}
                        </View>
                        <Text style={styles.seekSub}>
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
                        style={({ pressed }) => [styles.cancelBtn, pressed && styles.btnPressed1]}
                        onPress={() => void cancelSeek(s.id)}
                      >
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        style={({ pressed }) => [styles.joinBtn, pressed && styles.btnPressed1]}
                        onPress={() => void acceptSeek(s)}
                        disabled={busy}
                      >
                        <Text style={styles.joinBtnText}>Join</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Players / Chat */}
          <View style={[styles.panel, { marginTop: 16 }]}>
            <View style={styles.socialTabs}>
              <Pressable
                style={styles.socialTabBtn}
                onPress={() => setSocialTab('players')}
                accessibilityRole="tab"
                accessibilityState={socialTab === 'players' ? { selected: true } : {}}
              >
                <Text style={[styles.socialTabText, socialTab === 'players' && styles.socialTabTextOn]}>Players</Text>
                <View style={[styles.socialTabLine, socialTab === 'players' && styles.socialTabLineOn]} />
              </Pressable>
              <Pressable
                style={styles.socialTabBtn}
                onPress={() => { setSocialTab('chat'); setTimeout(() => chatScrollRef.current?.scrollToEnd?.({ animated: false }), 60); }}
                accessibilityRole="tab"
                accessibilityState={socialTab === 'chat' ? { selected: true } : {}}
              >
                <Text style={[styles.socialTabText, socialTab === 'chat' && styles.socialTabTextOn]}>Chat</Text>
                <View style={[styles.socialTabLine, socialTab === 'chat' && styles.socialTabLineOn]} />
              </Pressable>
              <View style={styles.onlineWrap}>
                <Text style={styles.onlineCount}>{onlineCount} online</Text>
              </View>
            </View>

            {socialTab === 'players' ? (
              <View style={styles.socialBody}>
                <TextInput
                  value={playerSearch}
                  onChangeText={setPlayerSearch}
                  placeholder="Search players"
                  placeholderTextColor={colors.muted2}
                  style={styles.playerSearch}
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
              <View style={styles.socialBody}>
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
                        <View key={m.id} style={[styles.chatMsg, grouped && styles.chatMsgGrouped, i === chat.length - 1 && styles.rowLast]}>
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
                      style={({ pressed }) => [styles.chatSend, (!chatText.trim() || busy) && styles.btnDisabled, pressed && styles.btnPressed1]}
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
                      <Pressable style={styles.chatSignInSlate} onPress={() => goAuth('Login')}>
                        <Text style={styles.chatSignInSlateText}>Sign in</Text>
                      </Pressable>
                      <Pressable style={({ pressed }) => [styles.chatSignInAmber, pressed && styles.btnPressed1]} onPress={() => goAuth('Signup')}>
                        <Text style={styles.chatSignInAmberText}>Sign up</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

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

      {/* Sticky primary CTA (Chess.com Home pattern: one big Play above the tab bar) */}
      <View style={styles.stickyCtaWrap}>
        <KoalaButton
          label={`Start game · ${minutes} min`}
          onPress={() => quickStart()}
          loading={busy}
          disabled={seekSheetOpen}
          style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}
        />
      </View>

      <Modal visible={fairPlayOpen} transparent animationType="fade" onRequestClose={() => setFairPlayOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={{ alignItems: 'center' }}><HandshakeArt size={76} /></View>
            <Text style={styles.modalTitle}>Play Fair</Text>
            <Text style={styles.modalSub}>Follow these rules to keep Scrabble fun…</Text>
            <View style={{ gap: 12, marginTop: 14 }}>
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
                label="I AGREE"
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
              style={{ marginTop: 12, alignItems: 'center' }}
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
                label="BECOME A PATRON"
                onPress={() => {
                  setPatronModalOpen(false);
                  void Linking.openURL(`${API_BASE}/donate`).catch(() => {});
                }}
              />
            </View>
            <Pressable onPress={() => setPatronModalOpen(false)} hitSlop={8} style={{ marginTop: 12, alignItems: 'center' }}>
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
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 120 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12,
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5,
  },
  heroTitle: { color: colors.ink, fontSize: 20, fontFamily: fonts.extraBold, letterSpacing: -0.3 },
  heroSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 3 },
  patronBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16,
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
    backgroundColor: 'rgba(245,184,0,0.08)', paddingHorizontal: 14, paddingVertical: 12,
  },
  patronBannerTitle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.extraBold },
  patronBannerSub: { color: colors.ink2, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  stickyCtaWrap: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12,
    backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line,
    alignItems: 'center',
  },
  stickyCta: {
    width: '100%', maxWidth: 640, minHeight: 56, borderRadius: 14, backgroundColor: colors.gold,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
  },
  stickyCtaText: { color: '#181715', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.3 },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 24,
  },
  modalCard: {
    width: '100%', maxWidth: 480, alignSelf: 'center', borderRadius: 18, borderWidth: 1,
    borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 24,
  },
  modalEmoji: { fontSize: 44, textAlign: 'center' },
  modalTitle: { color: colors.ink, fontSize: 24, fontFamily: fonts.extraBold, textAlign: 'center', marginTop: 8 },
  modalSub: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 20, textAlign: 'center', marginTop: 6 },
  modalFine: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center', marginTop: 14 },
  modalCta: {
    marginTop: 18, minHeight: 52, borderRadius: 12, backgroundColor: colors.gold,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
  },
  modalCtaText: { color: '#181715', fontSize: 15, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  modalGhost: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ruleNum: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1,
  },
  ruleNumText: { color: colors.ink, fontSize: 12, fontFamily: fonts.extraBold },
  ruleText: { color: colors.ink2, fontSize: 14, fontFamily: fonts.regular, lineHeight: 20, flexShrink: 1 },
  patronTierRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  patronTierName: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.extraBold },
  patronTierBlurb: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, marginTop: 2 },
  btnDisabled: { opacity: 0.6 },
  btnPressed2: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  btnPressed1: { transform: [{ translateY: 1 }], borderBottomWidth: 2 },

  // AccountStrip row
  accountRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 },
  accountLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0, flexShrink: 1 },
  accountTexts: { minWidth: 0 },
  accountNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  accountName: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, flexShrink: 1 },
  accountHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  readyText: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  createAcctBtn: {
    minHeight: 38, borderRadius: 10, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 14, paddingVertical: 6, justifyContent: 'center',
  },
  createAcctText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  topLinks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  topLinkBtn: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  topLinkText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  ratingPill: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: 6 },
  ratingPillMain: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  ratingPillDot: { color: 'rgba(245,243,238,0.3)', fontSize: 11, fontFamily: fonts.bold },
  ratingPillGames: { color: colors.ink3, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
    marginBottom: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.12)', paddingHorizontal: 16, paddingVertical: 12,
  },
  errorBannerText: { flex: 1, color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },

  nextUpSection: { marginBottom: 18 },
  nextUpSectionHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 10, paddingHorizontal: 2,
  },
  nextUpSectionTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
  nextUpAllLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  nextUpAllText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.medium },
  nextUpCard: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5,
  },
  nextUpCardPressed: { transform: [{ translateY: 1 }], opacity: 0.96 },
  nextUpGradient: { padding: 16, gap: 14 },
  nextUpTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nextUpPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1,
    paddingHorizontal: 9, paddingVertical: 4,
  },
  nextUpPillLive: { backgroundColor: 'rgba(34,153,104,0.14)', borderColor: 'rgba(34,153,104,0.38)' },
  nextUpPillWarm: { backgroundColor: 'rgba(245,184,0,0.11)', borderColor: 'rgba(245,184,0,0.34)' },
  nextUpPillMuted: { backgroundColor: colors.wash, borderColor: colors.line },
  nextUpPillDot: { width: 6, height: 6, borderRadius: 3 },
  nextUpPillText: { fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
  nextUpMoreTag: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  nextUpMainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nextUpEmblem: {
    width: 56, height: 56, borderRadius: 16, overflow: 'hidden', flexShrink: 0,
    borderWidth: 1, borderColor: 'rgba(245,198,66,0.22)', backgroundColor: '#12352b',
    shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  nextUpEmblemFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  nextUpEmblemHighlight: {
    position: 'absolute', left: 0, right: 0, top: 0, height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  nextUpTextCol: { flex: 1, minWidth: 0 },
  nextUpTitle: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.2, lineHeight: 22 },
  nextUpDetail: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.medium, lineHeight: 18, marginTop: 4 },
  nextUpCtaOuter: { borderRadius: 12, backgroundColor: colors.goldEdge, paddingBottom: 4 },
  nextUpCtaFace: {
    minHeight: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 18,
  },
  nextUpCtaText: { color: '#181715', fontSize: 14, fontFamily: fonts.extraBold, letterSpacing: 0.2 },

  seekNotice: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
    marginBottom: 16, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(34,153,104,0.4)',
    backgroundColor: 'rgba(34,153,104,0.15)', paddingHorizontal: 14, paddingVertical: 10,
  },
  seekNoticeText: { flex: 1, color: colors.emeraldInk, fontSize: 11.5, fontFamily: fonts.medium, lineHeight: 17 },
  seekNoticeDismiss: { color: colors.emeraldInk, fontSize: 10.5, fontFamily: fonts.bold, opacity: 0.8 },

  matchedCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16, borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)', backgroundColor: 'rgba(245,184,0,0.1)',
    paddingHorizontal: 14, paddingVertical: 12,
  },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.emerald },
  matchedTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  matchedSub: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.medium, marginTop: 2 },
  matchedCta: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.extraBold },

  panel: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  panelHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  panelHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelHeaderTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  panelHeaderCount: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  quickPad: { padding: 16 },
  quickHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  kicker: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
  panelTitle: { color: colors.ink, fontSize: 19, fontFamily: fonts.bold, marginTop: 4, letterSpacing: -0.3 },
  liveLink: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  panelSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 18, marginTop: 8 },

  settingsStack: { gap: 8, marginTop: 16 },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  settingLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  toggleBtn: {
    minHeight: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 8, paddingVertical: 4, justifyContent: 'center',
  },
  lexBadge: { borderRadius: 5, backgroundColor: colors.wash, paddingHorizontal: 6, paddingVertical: 2 },
  lexBadgeText: { color: colors.ink3, fontSize: 10.5, fontFamily: fonts.bold, letterSpacing: -0.2 },
  ruleBtn: {
    minHeight: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 10, paddingVertical: 4, justifyContent: 'center',
  },
  ruleBtnText: { color: colors.ink3, fontSize: 11, fontFamily: fonts.bold },

  timeRow: { flexDirection: 'row', gap: 6, marginTop: 20, fontVariant: ['tabular-nums'] },
  timeBtn: {
    flex: 1, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 8,
  },
  timeBtnActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
  timeBtnText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  timeBtnTextActive: { color: colors.ink },

  startBtn: {
    marginTop: 10, minHeight: 52, width: '100%', borderRadius: 12, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center', paddingVertical: 14,
  },
  startBtnText: { color: '#181715', fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.3 },

  secondaryWrap: { paddingHorizontal: 16, paddingBottom: 16 },
  secondaryRow: {
    marginTop: 12, flexDirection: 'row', gap: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, padding: 4,
  },
  secondaryBtn: {
    flex: 1, minHeight: 42, borderRadius: 8, backgroundColor: colors.surface2,
    paddingHorizontal: 6, paddingVertical: 6, alignItems: 'center', justifyContent: 'center',
  },
  secondaryBtnText: { color: colors.ink3, fontSize: 11, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 14 },

  signedOutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 16 },
  signedOutText: { flex: 1, color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
  signInLink: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold },
  skeletonPad: { paddingHorizontal: 16, paddingVertical: 10, gap: 14 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skeletonAvatar: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.surface3 },
  skeletonBarWide: { width: '58%', height: 12, borderRadius: 6, backgroundColor: colors.surface3 },
  skeletonBarShort: { width: '36%', height: 10, borderRadius: 6, backgroundColor: colors.rail },
  emptyPad: { paddingHorizontal: 20, paddingVertical: 16 },
  emptyText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
  emptyPadLg: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40 },
  emptyTextLg: { color: colors.ink2, fontSize: 14, fontFamily: fonts.bold, lineHeight: 19, textAlign: 'center', maxWidth: 320, marginTop: 12 },
  emptySubText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, textAlign: 'center', maxWidth: 320, marginTop: 4 },

  rowLast: { borderBottomWidth: 0 },
  gameRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  gameRowLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  gameNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gameTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, flexShrink: 1 },
  gameSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 4, fontVariant: ['tabular-nums'] },
  resumeBtn: {
    minHeight: 34, borderRadius: 9, backgroundColor: colors.surface3,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 12, paddingVertical: 6, justifyContent: 'center', flexShrink: 0,
  },
  resumeBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

  seekRow: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  seekLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  seekNameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  seekHandle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, flexShrink: 1 },
  seekRating: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  vegasBadge: { borderRadius: 999, backgroundColor: colors.gold, paddingHorizontal: 6, paddingVertical: 2 },
  vegasBadgeText: { color: '#000000', fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 1 },
  seekSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4, fontVariant: ['tabular-nums'] },
  seekVegas: { color: colors.goldInk, fontFamily: fonts.bold },
  joinBtn: {
    minHeight: 34, borderRadius: 9, backgroundColor: colors.emerald,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', borderBottomWidth: 3, borderBottomColor: colors.emeraldEdge,
    paddingHorizontal: 16, paddingVertical: 6, justifyContent: 'center', flexShrink: 0, marginTop: 2,
  },
  joinBtnText: { color: '#FFFFFF', fontSize: 12, fontFamily: fonts.extraBold },
  cancelBtn: {
    minHeight: 34, borderRadius: 9, backgroundColor: colors.surface3,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 14, paddingVertical: 6, justifyContent: 'center', flexShrink: 0, marginTop: 2,
  },
  cancelBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

  socialTabs: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 12 },
  socialTabBtn: { flex: 1, minHeight: 38, paddingHorizontal: 8, justifyContent: 'flex-end' },
  socialTabText: {
    color: colors.muted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.9,
    textTransform: 'uppercase', textAlign: 'center', paddingBottom: 10,
  },
  socialTabTextOn: { color: colors.ink },
  socialTabLine: { height: 2, backgroundColor: 'transparent', marginHorizontal: -8 },
  socialTabLineOn: { backgroundColor: colors.goldInk },
  onlineWrap: { justifyContent: 'flex-end', paddingBottom: 12, paddingRight: 4 },
  onlineCount: { color: colors.emeraldInk, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  socialBody: { padding: 14 },

  playerSearch: {
    minHeight: 38, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 8, color: colors.ink, fontSize: 12, fontFamily: fonts.regular,
  },
  rosterList: { marginTop: 12 },
  rosterEmpty: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, textAlign: 'center', paddingHorizontal: 4, paddingVertical: 16 },
  rosterSearching: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, textAlign: 'center', paddingVertical: 8 },
  allPlayersHead: {
    color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, letterSpacing: 0.6,
    textTransform: 'uppercase', paddingHorizontal: 4, paddingTop: 12, paddingBottom: 4,
  },
  rosterRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 4, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.035)',
  },
  rosterLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rosterNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rosterHandle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold, flexShrink: 1 },
  rosterMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2, fontVariant: ['tabular-nums'] },
  youPill: { borderRadius: 999, backgroundColor: 'rgba(34,153,104,0.15)', paddingHorizontal: 8, paddingVertical: 2, flexShrink: 0 },
  youPillText: { color: colors.emeraldInk, fontSize: 11, fontFamily: fonts.bold },
  challengePill: {
    borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong,
    paddingHorizontal: 12, paddingVertical: 4, flexShrink: 0,
  },
  challengePillText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  flairFounding: { backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  flairMedal: {
    backgroundColor: 'rgba(245,184,0,0.18)', borderWidth: 1, borderColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  flairStar: { color: '#181715', fontSize: 9, fontFamily: fonts.extraBold, lineHeight: 10 },

  chatList: { maxHeight: 240 },
  chatListContent: { paddingBottom: 2 },
  chatEmptyBox: { borderRadius: 14, backgroundColor: colors.surface2, paddingHorizontal: 16, paddingVertical: 20, alignItems: 'center', gap: 8 },
  chatEmptyText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 19, textAlign: 'center' },
  chatMsg: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    paddingHorizontal: 2, paddingVertical: 8,
  },
  chatMsgGrouped: { paddingVertical: 3 },
  chatMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatSender: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, flexShrink: 1 },
  chatTime: { marginLeft: 'auto', color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular, flexShrink: 0 },
  chatText: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 19, marginTop: 2 },
  chatForm: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'flex-end' },
  chatInput: {
    flex: 1, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 16, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  chatSend: {
    minHeight: 42, borderRadius: 999, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center',
  },
  chatSendText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  chatSignInBar: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    marginTop: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  chatSignInText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  chatSignInBtns: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatSignInSlate: {
    minHeight: 32, borderRadius: 8, backgroundColor: colors.surface3,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 10, paddingVertical: 4, justifyContent: 'center',
  },
  chatSignInSlateText: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
  chatSignInAmber: {
    minHeight: 32, borderRadius: 8, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 10, paddingVertical: 4, justifyContent: 'center',
  },
  chatSignInAmberText: { color: '#181715', fontSize: 11, fontFamily: fonts.extraBold },

  santaCard: {
    marginBottom: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 16,
  },
  santaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  santaTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  santaTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  santaBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  santaBadgeLive: { backgroundColor: 'rgba(34,153,104,0.12)' },
  santaBadgeOpen: { backgroundColor: 'rgba(245,184,0,0.12)' },
  santaBadgeMuted: { backgroundColor: colors.wash },
  santaBadgeText: { fontSize: 10, fontFamily: fonts.bold },
  santaBadgeTextLive: { color: colors.emeraldInk },
  santaBadgeTextOpen: { color: colors.goldInk },
  santaBadgeTextMuted: { color: colors.muted },
  santaCopy: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4 },
  santaCta: {
    marginTop: 12, minHeight: 42, width: '100%', borderRadius: 10, backgroundColor: colors.surface3,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center', paddingVertical: 8,
  },
  santaCtaText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.extraBold },
  });
}
