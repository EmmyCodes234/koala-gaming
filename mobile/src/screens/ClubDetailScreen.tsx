import React, { useCallback, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import type { Club } from '@/screens/ClubsScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'ClubDetail'>;

type Member = {
  id: string; userId: string; handle: string; name: string; avatarUrl?: string;
  role: string; status: string; joinedAt: number;
};
type Message = { id: string; handle: string; name: string; avatarUrl?: string; body: string; createdAt: number };
type Announcement = { id: string; authorHandle: string; title: string; body: string; pinned: boolean; createdAt: number };
type ClubTournament = { id: string; slug: string; name: string; status: string; startsAt: number; where: string };
type Room = {
  club: Club;
  members: Member[];
  memberCount: number;
  messages: Message[];
  announcements: Announcement[];
  myMember: Member | null;
  isDirector: boolean;
  access: string;
  tournaments: ClubTournament[];
};

function resolveUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ClubDetailScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msgText, setMsgText] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<Room>(`/api/clubs/${encodeURIComponent(slug)}`);
      setRoom(data);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load club.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  async function join() {
    setBusy(true);
    try {
      await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/join`, { method: 'POST', body: JSON.stringify({}) });
      void load();
    } catch (e: any) {
      setError(e?.message || 'Could not join club.');
    } finally { setBusy(false); }
  }

  async function leave() {
    Alert.alert('Leave club?', 'You can rejoin later (approval clubs may need approval again).', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/leave`, { method: 'POST', body: JSON.stringify({}) });
            void load();
          } catch (e: any) {
            setError(e?.message || 'Could not leave club.');
          } finally { setBusy(false); }
        },
      },
    ]);
  }

  async function sendMessage() {
    const body = msgText.trim();
    if (!body || busy) return;
    setMsgText('');
    setBusy(true);
    try {
      await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      void load();
    } catch (e: any) {
      setError(e?.message || 'Could not post message.');
    } finally { setBusy(false); }
  }

  if (loading && !room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading club…</Text>
      </View>
    );
  }
  if (!room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.errText}>{error || 'Club not found.'}</Text>
        <Pressable onPress={() => navigation.goBack()}><Text style={styles.linkText}>Back</Text></Pressable>
      </View>
    );
  }

  const club = room.club;
  const logo = resolveUrl(club.logoUrl);
  const isActiveMember = room.myMember?.status === 'active';
  const isPending = room.myMember?.status === 'pending';
  const isBlocked = room.access === 'blocked';
  const sortedAnnouncements = [...room.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
  const sortedMembers = [...room.members].sort((a, b) => {
    const rank = (r: string) => (r === 'owner' ? 0 : r === 'director' ? 1 : 2);
    return rank(a.role) - rank(b.role) || a.name.localeCompare(b.name);
  });
  void user;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.backLink}>← Clubs</Text></Pressable>

          <View style={styles.headerCard}>
            <View style={styles.headerTop}>
              {logo ? (
                <Image source={{ uri: logo }} style={styles.clubLogo} />
              ) : (
                <View style={[styles.clubLogo, styles.clubLogoFallback]}>
                  <Text style={styles.clubInitials}>{club.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</Text>
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.clubName}>{club.name}</Text>
                {club.motto ? <Text style={styles.clubMotto}>{club.motto}</Text> : null}
                <Text style={styles.clubMeta}>
                  {room.memberCount} members · {club.visibility === 'private' ? 'Private' : 'Public'} · {club.joinMode === 'approval' ? 'Approval to join' : 'Open to all'}
                </Text>
                <Text style={styles.clubMeta}>by @{club.ownerHandle}{club.city ? ` · ${club.city}` : ''}</Text>
              </View>
            </View>
            {club.description ? <Text style={styles.clubDesc}>{club.description}</Text> : null}
            {club.meetingRhythm ? <Text style={styles.clubRhythm}>{club.meetingRhythm}</Text> : null}
            <View style={styles.chipRow}>
              <View style={styles.chip}><Text style={styles.chipText}>{club.defaults.dictionary} · {club.defaults.minutesPerSide} min</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>{club.defaults.challengeRule} challenge</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>{club.defaults.rated ? 'Rated' : 'Casual'}</Text></View>
              {room.myMember ? <View style={[styles.chip, styles.chipGold]}><Text style={[styles.chipText, { color: colors.goldInk }]}>{room.myMember.role} · {room.myMember.status}</Text></View> : null}
            </View>

            {isBlocked ? (
              <Text style={styles.blockedText}>You&rsquo;re blocked from this club.</Text>
            ) : isActiveMember ? (
              <Pressable style={styles.leaveBtn} onPress={leave} disabled={busy}>
                <Text style={styles.leaveBtnText}>Leave club</Text>
              </Pressable>
            ) : isPending ? (
              <View style={styles.pendingBox}><Text style={styles.pendingText}>Join request pending approval</Text></View>
            ) : (
              <Pressable style={[styles.joinBtn, busy && styles.btnDisabled]} onPress={() => void join()} disabled={busy}>
                {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.joinBtnText}>{club.joinMode === 'approval' ? 'REQUEST TO JOIN' : 'JOIN CLUB'}</Text>}
              </Pressable>
            )}
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {sortedAnnouncements.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Announcements</Text>
              {sortedAnnouncements.map((a) => (
                <View key={a.id} style={styles.annCard}>
                  <View style={styles.annHead}>
                    <Text style={styles.annTitle}>{a.title}</Text>
                    {a.pinned ? <View style={styles.pinChip}><Text style={styles.pinChipText}>PINNED</Text></View> : null}
                  </View>
                  <Text style={styles.annBody}>{a.body}</Text>
                  <Text style={styles.annMeta}>@{a.authorHandle} · {fmtDate(a.createdAt)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {room.tournaments.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Club events</Text>
              {room.tournaments.map((t) => (
                <Pressable key={t.id} style={styles.eventRow} onPress={() => navigation.navigate('TournamentDetail', { slug: t.slug })}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.eventName}>{t.name}</Text>
                    <Text style={styles.eventMeta}>{new Date(t.startsAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {t.status}</Text>
                  </View>
                  <Text style={styles.eventCta}>›</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Members ({room.memberCount})</Text>
            {sortedMembers.map((m) => {
              const av = resolveUrl(m.avatarUrl);
              return (
                <View key={m.id} style={styles.memberRow}>
                  {av ? <Image source={{ uri: av }} style={styles.memberAvatar} /> : <View style={[styles.memberAvatar, styles.avatarFallback]}><Text style={styles.avatarFallbackText}>{m.name.slice(0, 1)}</Text></View>}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.memberName}>{m.name}</Text>
                    <Text style={styles.memberHandle}>@{m.handle}</Text>
                  </View>
                  <View style={[styles.roleChip, m.role === 'owner' && styles.roleChipOwner]}>
                    <Text style={[styles.roleChipText, m.role === 'owner' && { color: colors.goldInk }]}>{m.role}</Text>
                  </View>
                  {m.status !== 'active' ? <Text style={styles.memberStatus}>{m.status}</Text> : null}
                </View>
              );
            })}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Messages</Text>
            <View style={styles.messagesCard}>
              {room.messages.length === 0 ? (
                <Text style={styles.emptyText}>No messages yet.</Text>
              ) : (
                room.messages.map((m) => (
                  <View key={m.id} style={styles.msgRow}>
                    <Text style={styles.msgSender}>{m.name} <Text style={styles.msgHandle}>@{m.handle}</Text></Text>
                    <Text style={styles.msgBody}>{m.body}</Text>
                    <Text style={styles.msgTime}>{new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>
                  </View>
                ))
              )}
              {isActiveMember ? (
                <View style={styles.msgForm}>
                  <TextInput
                    value={msgText}
                    onChangeText={setMsgText}
                    placeholder="Message the club…"
                    placeholderTextColor={colors.muted2}
                    style={styles.msgInput}
                    returnKeyType="send"
                    onSubmitEditing={() => void sendMessage()}
                  />
                  <Pressable style={[styles.msgSend, (!msgText.trim() || busy) && styles.btnDisabled]} onPress={() => void sendMessage()} disabled={!msgText.trim() || busy}>
                    <Text style={styles.msgSendText}>Send</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.msgHint}>Join the club to post messages.</Text>
              )}
            </View>
          </View>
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
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
  errText: { color: colors.crimsonInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', paddingHorizontal: 24 },
  linkText: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.bold },
  backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
  btnDisabled: { opacity: 0.45 },
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginTop: 10 },

  headerCard: {
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16,
  },
  headerTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  clubLogo: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.surface3 },
  clubLogoFallback: { alignItems: 'center', justifyContent: 'center' },
  clubInitials: { color: colors.goldInk, fontSize: 22, fontFamily: fonts.extraBold },
  clubName: { color: colors.ink, fontSize: 22, fontFamily: fonts.extraBold, letterSpacing: -0.3 },
  clubMotto: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.medium, marginTop: 2 },
  clubMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 3 },
  clubDesc: { color: colors.ink2, fontSize: 14, fontFamily: fonts.regular, lineHeight: 21, marginTop: 12 },
  clubRhythm: { color: colors.ink3, fontSize: 12, fontFamily: fonts.medium, marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 8, paddingVertical: 3 },
  chipGold: { backgroundColor: 'rgba(245,184,0,0.14)' },
  chipText: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.bold },
  joinBtn: {
    marginTop: 16, backgroundColor: colors.gold, borderRadius: 11, paddingVertical: 13,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  joinBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
  leaveBtn: {
    marginTop: 16, backgroundColor: colors.surface3, borderRadius: 11, paddingVertical: 12,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center',
  },
  leaveBtnText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold },
  pendingBox: {
    marginTop: 16, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
    backgroundColor: 'rgba(245,184,0,0.1)', paddingVertical: 12, alignItems: 'center',
  },
  pendingText: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold },
  blockedText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginTop: 14 },

  section: { marginTop: 20 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginBottom: 10 },
  annCard: {
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    padding: 14, marginBottom: 8,
  },
  annHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  annTitle: { flex: 1, color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  pinChip: { borderRadius: 5, backgroundColor: 'rgba(245,184,0,0.16)', paddingHorizontal: 6, paddingVertical: 2 },
  pinChipText: { color: colors.goldInk, fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  annBody: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 6 },
  annMeta: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, marginTop: 6 },

  eventRow: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 12, marginBottom: 8,
  },
  eventName: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  eventMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  eventCta: { color: colors.goldInk, fontSize: 20, fontFamily: fonts.bold },

  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  memberAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarFallbackText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  memberName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  memberHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  roleChip: { borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 8, paddingVertical: 3 },
  roleChipOwner: { backgroundColor: 'rgba(245,184,0,0.14)' },
  roleChipText: { color: colors.ink2, fontSize: 10, fontFamily: fonts.bold, textTransform: 'capitalize' },
  memberStatus: { color: colors.crimsonInk, fontSize: 10, fontFamily: fonts.bold, textTransform: 'capitalize' },

  messagesCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 12,
  },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 8 },
  msgRow: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  msgSender: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  msgHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  msgBody: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, marginTop: 2, lineHeight: 18 },
  msgTime: { color: colors.muted2, fontSize: 10, fontFamily: fonts.regular, marginTop: 2 },
  msgForm: { flexDirection: 'row', gap: 8, paddingTop: 10 },
  msgInput: {
    flex: 1, borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  msgSend: {
    borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 14, justifyContent: 'center',
  },
  msgSendText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  msgHint: { color: colors.muted2, fontSize: 12, fontFamily: fonts.regular, paddingTop: 10 },
  });
}
