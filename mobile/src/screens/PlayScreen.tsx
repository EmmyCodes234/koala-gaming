import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { AppHeader } from '@/components/AppHeader';
import { MiniBoard } from '@/components/MiniBoard';
import { formatGameFormatLine, formatChallengeRuleLabel } from '@/lib/gameFormat';

type Props = NativeStackScreenProps<RootStackParamList, 'PlayHub'>;

type BoardTile = { letter: string; points: number; isBlank?: boolean };
type BoardMap = Record<string, BoardTile>;
type WatchCard = {
  id: string; mode: string; dictionary: string; minutesPerSide: number;
  playerOne: { name: string; handle: string; avatarUrl: string; rating: number; score: number };
  playerTwo: { name: string; handle: string; avatarUrl: string; rating: number; score: number };
  lastMoveWord?: string; lastMovePoints?: number; viewerCount: number;
  board: BoardMap; lastWordKeys: string[];
};
type ActiveGame = {
  id: string; dictionary: string; minutesPerSide: number; status: string; turnIndex: number;
  playerOne: { name: string; handle: string; score: number; rating: number };
  playerTwo: { name: string; handle: string; score: number; rating: number };
};
type Seek = {
  id: string; creatorUserId: string; hostName: string; hostHandle: string; avatarUrl: string;
  rating: number; dictionary: string; minutesPerSide: number; challengeRule: string;
  rated: boolean; targetHandle?: string; createdAt: number;
};
type ChatMsg = { id: string; sender: string; handle: string; avatarUrl: string; text: string; time: string };
type Player = { id: string; handle: string; fullName: string; avatarUrl: string; countryCode: string; rating?: number; ratings?: Record<string, number>; online?: boolean };
type HostedEvent = {
  id: string; slug: string; name: string; status: string; startsAt: number; kind: string; where: string;
};
type Noticeboard = {
  nextUp: { tournamentName: string; line: string; slug: string; ctaLabel: string } | null;
  onNow: HostedEvent[]; tonight: HostedEvent[]; thisWeek: HostedEvent[]; entryCounts: Record<string, number>;
};

const DICTS = ['CSW24', 'NWL23'] as const;
const TIMES = [3, 5, 10, 20] as const;
const RULES = [
  { id: 'void', label: 'Void' },
  { id: 'single', label: 'Single' },
  { id: 'double', label: 'Double' },
  { id: 'five', label: '+5pt' },
] as const;

function avatarUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

function fmtTime(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today ${time}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
}

export function PlayScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutes, setMinutes] = useState<number>(10);
  const [challengeRule, setChallengeRule] = useState<string>('void');
  const [rated, setRated] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [liveGames, setLiveGames] = useState<WatchCard[]>([]);
  const [myGames, setMyGames] = useState<ActiveGame[]>([]);
  const [seeks, setSeeks] = useState<Seek[]>([]);
  const [matchedGameId, setMatchedGameId] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatText, setChatText] = useState('');
  const [players, setPlayers] = useState<Player[]>([]);
  const [board, setBoard] = useState<Noticeboard | null>(null);
  const [challengeInput, setChallengeInput] = useState('');
  const [suggestions, setSuggestions] = useState<Player[]>([]);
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
    const [gamesRes, seeksRes, chatRes, meRes, boardRes] = await Promise.allSettled([
      apiFetch<any>('/api/games'),
      apiFetch<any>('/api/seeks'),
      apiFetch<any>('/api/chat/lobby'),
      apiFetch<any>('/api/auth/me?lite=1&players=1'),
      apiFetch<any>('/api/tournaments'),
    ]);
    if (gamesRes.status === 'fulfilled') {
      setLiveGames(gamesRes.value.liveWatchGames ?? []);
      setMyGames(gamesRes.value.userActiveGames ?? []);
    }
    if (seeksRes.status === 'fulfilled') {
      setSeeks(seeksRes.value.seeks ?? []);
      setMatchedGameId(seeksRes.value.matchedGameId ?? null);
    }
    if (chatRes.status === 'fulfilled') setChat(chatRes.value.messages ?? []);
    if (meRes.status === 'fulfilled') {
      setPlayers((meRes.value.onlinePlayers ?? []) as Player[]);
      if (!prefsAppliedRef.current && meRes.value.user?.preferences) {
        prefsAppliedRef.current = true;
        const p = meRes.value.user.preferences;
        if (p.defaultDictionary) setDictionary(p.defaultDictionary);
        if (p.defaultMinutes) setMinutes(p.defaultMinutes);
        if (p.defaultChallengeRule) setChallengeRule(p.defaultChallengeRule);
        if (typeof p.defaultRated === 'boolean') setRated(p.defaultRated);
      }
    }
    if (boardRes.status === 'fulfilled') setBoard(boardRes.value as Noticeboard);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
      const t = setInterval(() => { void loadAll(); }, 8000);
      return () => clearInterval(t);
    }, [loadAll]),
  );

  useEffect(() => {
    chatScrollRef.current?.scrollToEnd?.({ animated: true });
  }, [chat.length]);

  // Player search suggestions for direct challenges (web usePlayerSearch)
  useEffect(() => {
    const term = challengeInput.trim().replace(/^@/, '');
    if (term.length < 2) { setSuggestions([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const data = await apiFetch<{ players: Player[] }>(`/api/players?q=${encodeURIComponent(term)}`);
        if (!cancelled) setSuggestions((data.players ?? []).slice(0, 5));
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [challengeInput]);

  async function quickStart() {
    setBusy(true); setNotice(null);
    try {
      const data = await apiFetch<{ gameId: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({ mode: 'quick', ...setupPayload() }),
      });
      navigation.navigate('Game', { gameId: data.gameId });
    } catch (e: any) {
      if (e?.data?.gameId) {
        navigation.navigate('Game', { gameId: e.data.gameId });
      } else {
        setNotice(e?.message || 'Could not start a quick match.');
      }
    } finally { setBusy(false); }
  }

  async function openTable(targetHandle?: string) {
    setBusy(true); setNotice(null);
    try {
      await apiFetch('/api/seeks', {
        method: 'POST',
        body: JSON.stringify({ ...setupPayload(), ...(targetHandle ? { targetHandle } : {}) }),
      });
      setNotice(targetHandle ? `Challenge sent to @${targetHandle}.` : 'Table open — waiting for an opponent.');
      setChallengeInput('');
      setSuggestions([]);
      void loadAll();
    } catch (e: any) {
      setNotice(e?.message || 'Could not open a table.');
    } finally { setBusy(false); }
  }

  async function acceptSeek(seek: Seek) {
    setBusy(true); setNotice(null);
    try {
      const data = await apiFetch<{ gameId: string }>(`/api/seeks/${encodeURIComponent(seek.id)}/accept`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      navigation.navigate('Game', { gameId: data.gameId });
    } catch (e: any) {
      setNotice(e?.message || 'Could not join that table.');
      void loadAll();
    } finally { setBusy(false); }
  }

  async function cancelSeek(seekId: string) {
    setBusy(true);
    try {
      await apiFetch(`/api/seeks?id=${encodeURIComponent(seekId)}`, { method: 'DELETE' });
      void loadAll();
    } catch (e: any) {
      setNotice(e?.message || 'Could not cancel table.');
    } finally { setBusy(false); }
  }

  async function sendChat() {
    const text = chatText.trim();
    if (!text || busy) return;
    setChatText('');
    try {
      await apiFetch('/api/chat/lobby', { method: 'POST', body: JSON.stringify({ text }) });
      void loadAll();
    } catch (e: any) {
      setNotice(e?.message || 'Could not send message.');
    }
  }

  const chipRow = (items: Array<{ key: string; label: string }>, value: string, onPick: (k: string) => void) => (
    <View style={styles.chipRow}>
      {items.map((it) => (
        <Pressable key={it.key} style={[styles.chip, value === it.key && styles.chipOn]} onPress={() => onPick(it.key)}>
          <Text style={[styles.chipText, value === it.key && styles.chipTextOn]}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  const upcoming = board ? [...board.onNow, ...board.tonight, ...board.thisWeek].slice(0, 4) : [];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Text style={styles.pageTitle}>Play</Text>
          <Text style={styles.pageSub}>Quick match, open tables, and live boards.</Text>

          {notice ? (
            <View style={styles.noticeBanner}><Text style={styles.noticeText}>{notice}</Text></View>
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

          {myGames.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your games</Text>
              {myGames.map((g) => (
                <Pressable key={g.id} style={styles.rowCard} onPress={() => navigation.navigate('Game', { gameId: g.id })}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.rowTitle}>{g.playerOne.name} vs {g.playerTwo.name}</Text>
                    <Text style={styles.rowSub}>{g.playerOne.score} – {g.playerTwo.score} · {g.status === 'waiting' ? 'Waiting' : 'Live'} · {g.dictionary}</Text>
                  </View>
                  <Text style={styles.rowCta}>{g.turnIndex === 0 || g.turnIndex === 1 ? 'Resume →' : ''}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {board?.nextUp ? (
            <Pressable
              style={styles.nextUpCard}
              onPress={() => navigation.navigate('TournamentDetail', { slug: board.nextUp!.slug })}
            >
              <Text style={styles.nextUpEyebrow}>UP NEXT</Text>
              <Text style={styles.nextUpTitle}>{board.nextUp.tournamentName}</Text>
              <Text style={styles.nextUpLine}>{board.nextUp.line}</Text>
              <Text style={styles.nextUpCta}>{board.nextUp.ctaLabel} →</Text>
            </Pressable>
          ) : null}

          {/* Quick match setup */}
          <View style={styles.setupCard}>
            <Text style={styles.label}>DICTIONARY</Text>
            {chipRow(DICTS.map((d) => ({ key: d, label: d })), dictionary, (k) => setDictionary(k as any))}
            <Text style={[styles.label, { marginTop: 14 }]}>MINUTES PER SIDE</Text>
            {chipRow(TIMES.map((t) => ({ key: String(t), label: String(t) })), String(minutes), (k) => setMinutes(Number(k)))}
            <Text style={[styles.label, { marginTop: 14 }]}>CHALLENGE RULE</Text>
            {chipRow(RULES.map((r) => ({ key: r.id, label: r.label })), challengeRule, (k) => setChallengeRule(k))}
            <Text style={[styles.label, { marginTop: 14 }]}>MODE</Text>
            {chipRow([{ key: 'rated', label: 'Rated' }, { key: 'casual', label: 'Casual' }], rated ? 'rated' : 'casual', (k) => setRated(k === 'rated'))}

            <Pressable style={[styles.amberCta, busy && styles.btnDisabled]} onPress={quickStart} disabled={busy}>
              {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.amberCtaText}>QUICK MATCH</Text>}
            </Pressable>
            <Pressable style={[styles.slateCta, busy && styles.btnDisabled]} onPress={() => void openTable()} disabled={busy}>
              <Text style={styles.slateCtaText}>Open a table</Text>
            </Pressable>

            <Text style={[styles.label, { marginTop: 18 }]}>CHALLENGE A PLAYER</Text>
            <View style={styles.challengeRow}>
              <TextInput
                value={challengeInput}
                onChangeText={setChallengeInput}
                placeholder="@handle"
                placeholderTextColor={colors.faint}
                style={styles.challengeInput}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable
                style={[styles.challengeBtn, busy && styles.btnDisabled]}
                onPress={() => void openTable(challengeInput.trim().replace(/^@/, ''))}
                disabled={busy || challengeInput.trim().length < 2}
              >
                <Text style={styles.challengeBtnText}>Challenge</Text>
              </Pressable>
            </View>
            {suggestions.length > 0 ? (
              <View style={styles.suggestBox}>
                {suggestions.map((p) => (
                  <Pressable key={p.id} style={styles.suggestRow} onPress={() => { setChallengeInput(p.handle); setSuggestions([]); }}>
                    {avatarUrl(p.avatarUrl) ? <Image source={{ uri: avatarUrl(p.avatarUrl) }} style={styles.suggestAvatar} /> : <View style={[styles.suggestAvatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{p.handle.slice(0, 1).toUpperCase()}</Text></View>}
                    <Text style={styles.suggestName}>{p.fullName}</Text>
                    <Text style={styles.suggestHandle}>@{p.handle}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          {/* Open tables */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Open tables</Text>
            {seeks.length === 0 ? (
              <Text style={styles.emptyText}>No open tables right now. Open one above.</Text>
            ) : (
              seeks.map((s) => {
                const mine = user?.id === s.creatorUserId;
                return (
                  <View key={s.id} style={styles.rowCard}>
                    {avatarUrl(s.avatarUrl) ? <Image source={{ uri: avatarUrl(s.avatarUrl) }} style={styles.rowAvatar} /> : <View style={[styles.rowAvatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{s.hostName.slice(0, 1)}</Text></View>}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={styles.rowTitle}>{s.hostName} <Text style={styles.rowHandle}>@{s.hostHandle}</Text></Text>
                      <Text style={styles.rowSub}>
                        {formatGameFormatLine({ dictionary: s.dictionary, minutesPerSide: s.minutesPerSide, variant: 'Classic' })} · {formatChallengeRuleLabel(s.challengeRule)} · {s.rated ? 'Rated' : 'Casual'}
                        {s.targetHandle ? ` · for @${s.targetHandle}` : ''}
                      </Text>
                    </View>
                    {mine ? (
                      <Pressable style={styles.cancelBtn} onPress={() => void cancelSeek(s.id)} disabled={busy}>
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </Pressable>
                    ) : (
                      <Pressable style={styles.joinBtn} onPress={() => void acceptSeek(s)} disabled={busy}>
                        <Text style={styles.joinBtnText}>Join</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Live now */}
          {liveGames.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Live now</Text>
                <Pressable onPress={() => navigation.getParent()?.navigate('Watch')}><Text style={styles.sectionLink}>Watch all →</Text></Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liveRow}>
                {liveGames.map((g) => (
                  <Pressable key={g.id} style={styles.liveCard} onPress={() => navigation.navigate('WatchGame', { gameId: g.id })}>
                    <MiniBoard board={g.board} lastWordKeys={g.lastWordKeys} size={132} />
                    <Text numberOfLines={1} style={styles.liveNames}>{g.playerOne.name} vs {g.playerTwo.name}</Text>
                    <Text style={styles.liveMeta}>{g.playerOne.score} – {g.playerTwo.score} · {g.viewerCount} watching</Text>
                    {g.lastMoveWord ? <Text numberOfLines={1} style={styles.liveLast}>{g.lastMoveWord}{g.lastMovePoints != null ? ` +${g.lastMovePoints}` : ''}</Text> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Tournaments coming up */}
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Tournaments</Text>
              <Pressable onPress={() => navigation.navigate('Tournaments')}><Text style={styles.sectionLink}>All events →</Text></Pressable>
            </View>
            {upcoming.length === 0 ? (
              <Text style={styles.emptyText}>Nothing scheduled right now.</Text>
            ) : (
              upcoming.map((t) => (
                <Pressable key={t.id} style={styles.rowCard} onPress={() => navigation.navigate('TournamentDetail', { slug: t.slug })}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.rowTitle}>{t.name}</Text>
                    <Text style={styles.rowSub}>{fmtTime(t.startsAt)} · {t.status === 'live' ? 'Live now' : t.where === 'in_person' ? 'In person' : 'Online'} · {board?.entryCounts[t.id] ?? 0} entered</Text>
                  </View>
                  <Text style={styles.rowCta}>›</Text>
                </Pressable>
              ))
            )}
          </View>

          {/* Players online */}
          {players.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Players</Text>
              {players.slice(0, 12).map((p) => (
                <View key={p.id} style={styles.rowCard}>
                  {avatarUrl(p.avatarUrl) ? <Image source={{ uri: avatarUrl(p.avatarUrl) }} style={styles.rowAvatar} /> : <View style={[styles.rowAvatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{p.handle.slice(0, 1).toUpperCase()}</Text></View>}
                  <View style={styles.onlineDotWrap}><View style={[styles.onlineDot, p.online ? styles.onlineDotOn : styles.onlineDotOff]} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.rowTitle}>{p.fullName}</Text>
                    <Text style={styles.rowSub}>@{p.handle}{p.ratings?.cswRapid ? ` · ${p.ratings.cswRapid}` : ''}</Text>
                  </View>
                  {user?.id !== p.id ? (
                    <Pressable style={styles.joinBtn} onPress={() => void openTable(p.handle)} disabled={busy}>
                      <Text style={styles.joinBtnText}>Challenge</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {/* Lobby chat */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Clubroom chat</Text>
            <View style={styles.chatCard}>
              <ScrollView ref={chatScrollRef} style={styles.chatScroll} showsVerticalScrollIndicator={false}>
                {chat.length === 0 ? (
                  <Text style={styles.emptyText}>No messages yet — say hi.</Text>
                ) : (
                  chat.slice(-40).map((m) => (
                    <View key={m.id} style={styles.chatRow}>
                      <Text style={styles.chatSender}>{m.sender}</Text>
                      <Text style={styles.chatText}>{m.text}</Text>
                      <Text style={styles.chatTime}>{m.time}</Text>
                    </View>
                  ))
                )}
              </ScrollView>
              <View style={styles.chatForm}>
                <TextInput
                  value={chatText}
                  onChangeText={setChatText}
                  placeholder="Message the clubroom…"
                  placeholderTextColor={colors.muted2}
                  style={styles.chatInput}
                  returnKeyType="send"
                  onSubmitEditing={() => void sendChat()}
                />
                <Pressable style={[styles.chatSend, (!chatText.trim() || busy) && styles.btnDisabled]} onPress={() => void sendChat()} disabled={!chatText.trim() || busy}>
                  <Text style={styles.chatSendText}>Send</Text>
                </Pressable>
              </View>
            </View>
          </View>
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
  btnDisabled: { opacity: 0.45 },

  noticeBanner: {
    borderRadius: 10, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: colors.line, marginBottom: 12, alignItems: 'center',
  },
  noticeText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, textAlign: 'center' },
  matchedCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1,
    borderColor: 'rgba(245,184,0,0.45)', backgroundColor: 'rgba(245,184,0,0.1)',
    paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12,
  },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.emerald },
  matchedTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  matchedSub: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.medium, marginTop: 2 },
  matchedCta: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.extraBold },

  nextUpCard: {
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.35)',
    backgroundColor: colors.surface, padding: 16, marginBottom: 14,
  },
  nextUpEyebrow: { color: colors.gold, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.4 },
  nextUpTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, marginTop: 4 },
  nextUpLine: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  nextUpCta: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, marginTop: 8 },

  section: { marginTop: 18 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginBottom: 10 },
  sectionHeadTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold },
  sectionLink: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 6 },

  setupCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16,
  },
  label: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.8, marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.lineStrong,
  },
  chipOn: { backgroundColor: 'rgba(245,184,0,0.14)', borderColor: 'rgba(245,184,0,0.55)' },
  chipText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
  chipTextOn: { color: colors.goldInk },
  amberCta: {
    marginTop: 20, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  amberCtaText: { color: '#181715', fontSize: 14, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  slateCta: {
    marginTop: 10, backgroundColor: colors.surface3, borderRadius: 11, paddingVertical: 12,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center',
  },
  slateCtaText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  challengeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  challengeInput: {
    flex: 1, backgroundColor: colors.rail, color: colors.ink, borderRadius: 10,
    borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 12, paddingVertical: 11,
    fontSize: 14, fontFamily: fonts.regular,
  },
  challengeBtn: {
    backgroundColor: colors.surface3, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
  },
  challengeBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  suggestBox: {
    marginTop: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.rail, overflow: 'hidden',
  },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8 },
  suggestAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface3 },
  suggestName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  suggestHandle: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },

  rowCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.surface, padding: 12, marginBottom: 8,
  },
  rowAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
  rowTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  rowHandle: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  rowSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  rowCta: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold },
  joinBtn: {
    backgroundColor: colors.gold, borderRadius: 9, paddingHorizontal: 14, paddingVertical: 8,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
  },
  joinBtnText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  cancelBtn: {
    backgroundColor: colors.surface3, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8,
    borderBottomWidth: 3, borderBottomColor: colors.surface4,
  },
  cancelBtnText: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold },
  onlineDotWrap: { marginLeft: -14, marginTop: 18 },
  onlineDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: colors.surface },
  onlineDotOn: { backgroundColor: colors.emerald },
  onlineDotOff: { backgroundColor: colors.faint },

  liveRow: { gap: 10, paddingBottom: 4 },
  liveCard: {
    width: 164, borderRadius: 14, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 10, alignItems: 'center',
  },
  liveNames: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold, marginTop: 8, textAlign: 'center' },
  liveMeta: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2, textAlign: 'center' },
  liveLast: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold, marginTop: 2, textAlign: 'center' },

  chatCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 12,
  },
  chatScroll: { maxHeight: 220 },
  chatRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingVertical: 3 },
  chatSender: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  chatText: { flex: 1, color: colors.ink2, fontSize: 12, fontFamily: fonts.regular },
  chatTime: { color: colors.muted2, fontSize: 10, fontFamily: fonts.regular },
  chatForm: { flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, marginTop: 6 },
  chatInput: {
    flex: 1, borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 9, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  chatSend: {
    borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 14, paddingVertical: 9, justifyContent: 'center',
  },
  chatSendText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
});
