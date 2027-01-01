import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { File as FsFile, UploadType } from 'expo-file-system';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { Image as ExpoImage } from 'expo-image';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CheckIcon, LockIcon } from '@/components/UiIcons';
import { KoalaButton } from '@/components/KoalaButton';
import { ArrowRightIcon, ClockTileIcon } from '@/components/TileIcons';
import type { Club } from '@/screens/ClubsScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'ClubDetail'>;

type Member = {
  id: string; userId: string; handle: string; name: string; avatarUrl?: string;
  role: string; status: string; joinedAt: number;
};
type Message = { id: string; userId?: string; handle: string; name: string; avatarUrl?: string; body: string; createdAt: number };
type Announcement = { id: string; authorHandle: string; title: string; body: string; pinned: boolean; createdAt: number };
type ClubTournament = { id: string; slug: string; name: string; status: string; startsAt: number; totalRounds: number; currentRound: number };
type Room = {
  club: Club & { ownerUserId?: string };
  members: Member[];
  memberCount: number;
  messages: Message[];
  announcements: Announcement[];
  myMember: Member | null;
  isDirector: boolean;
  access: string;
  tournaments?: ClubTournament[];
};

const ACCENTS: Record<string, { ring: string; soft: string; text: string; badgeBg: string; badgeText: string; swatch: string; glow: string; glowMid: string; glowRgb: string }> = {
  gold: { ring: 'rgba(245,184,0,0.3)', soft: 'rgba(245,184,0,0.1)', text: '#f5c642', badgeBg: 'rgba(245,184,0,0.15)', badgeText: '#f5c642', swatch: '#f5b800', glow: 'rgba(245,184,0,0.18)', glowMid: 'rgba(245,184,0,0.05)', glowRgb: '245,184,0' },
  emerald: { ring: 'rgba(34,153,104,0.3)', soft: 'rgba(34,153,104,0.1)', text: '#4ee2a4', badgeBg: 'rgba(34,153,104,0.15)', badgeText: '#4ee2a4', swatch: '#229968', glow: 'rgba(34,153,104,0.18)', glowMid: 'rgba(34,153,104,0.05)', glowRgb: '34,153,104' },
  sky: { ring: 'rgba(59,120,168,0.3)', soft: 'rgba(59,120,168,0.1)', text: '#87b3d1', badgeBg: 'rgba(59,120,168,0.15)', badgeText: '#87b3d1', swatch: '#3b78a8', glow: 'rgba(59,120,168,0.18)', glowMid: 'rgba(59,120,168,0.05)', glowRgb: '59,120,168' },
  crimson: { ring: 'rgba(224,62,82,0.3)', soft: 'rgba(224,62,82,0.1)', text: '#ff8a98', badgeBg: 'rgba(224,62,82,0.15)', badgeText: '#ff8a98', swatch: '#e03e52', glow: 'rgba(224,62,82,0.18)', glowMid: 'rgba(224,62,82,0.05)', glowRgb: '224,62,82' },
  slate: { ring: 'rgba(255,255,255,0.1)', soft: '#21201d', text: '#f5f3ee', badgeBg: '#21201d', badgeText: '#9e998e', swatch: '#9e998e', glow: 'rgba(245,243,238,0.08)', glowMid: 'rgba(245,243,238,0.02)', glowRgb: '245,243,238' },
};

function clubInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts.slice(0, 2).map((p) => p[0]).join('');
  return letters.toUpperCase().slice(0, 2) || 'K';
}

function resolveUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
function fmtWhen(ts: number): string {
  return new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function statusLabel(status: string): string {
  const map: Record<string, string> = {
    registration: 'Registration', scheduled: 'Scheduled', checkin: 'Check-in', live: 'Live',
    paused: 'Paused', final: 'Final', archived: 'Archived', cancelled: 'Cancelled', voided: 'Voided',
  };
  return map[status] ?? status.charAt(0).toUpperCase() + status.slice(1);
}
function challengeLabel(rule: string): string {
  if (rule === 'five') return '5-point';
  if (rule === 'double') return 'Double';
  if (rule === 'single') return 'Single';
  if (rule === 'void') return 'Void';
  return rule;
}

function Crest({ club, size = 76 }: { club: Club; size?: number }) {
  const a = ACCENTS[club.accent] ?? ACCENTS.gold;
  const logo = resolveUrl(club.logoUrl);
  const [failed, setFailed] = useState(false);
  React.useEffect(() => { setFailed(false); }, [logo]);
  if (logo && !failed) {
    return (
      <View style={{ width: size, height: size, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: a.ring, backgroundColor: a.soft, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Text style={{ color: a.text, fontSize: Math.max(18, Math.round(size * 0.34)), fontFamily: fonts.extraBold, letterSpacing: -0.5 }}>
          {clubInitials(club.name)}
        </Text>
        <ExpoImage
          source={{ uri: logo }}
          style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          recyclingKey={logo}
          accessibilityLabel={`${club.name} logo`}
          onError={() => setFailed(true)}
        />
      </View>
    );
  }
  return (
    <View style={{
      width: size, height: size, borderRadius: 22, borderWidth: 1, borderColor: a.ring,
      backgroundColor: a.soft, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>
      <Text style={{ color: a.text, fontSize: Math.max(18, Math.round(size * 0.34)), fontFamily: fonts.extraBold, letterSpacing: -0.5 }}>
        {clubInitials(club.name)}
      </Text>
    </View>
  );
}

export function ClubDetailScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const bootRoom = useMemo(() => getCachedApi<Room>(`/api/clubs/${encodeURIComponent(slug)}`), [slug]);
  const [room, setRoom] = useState<Room | null>(() => bootRoom);
  const [loading, setLoading] = useState(() => !bootRoom);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [editAnnTitle, setEditAnnTitle] = useState('');
  const [editAnnBody, setEditAnnBody] = useState('');
  const [editAnnPinned, setEditAnnPinned] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sName, setSName] = useState('');
  const [sDescription, setSDescription] = useState('');
  const [sMotto, setSMotto] = useState('');
  const [sRhythm, setSRhythm] = useState('');
  const [sCity, setSCity] = useState('');
  const [sAccent, setSAccent] = useState('gold');
  const [sVisibility, setSVisibility] = useState<'public' | 'private'>('public');
  const [sJoinMode, setSJoinMode] = useState<'open' | 'approval'>('open');
  const [sDictionary, setSDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [sMinutes, setSMinutes] = useState('15');
  const [sOt, setSOt] = useState('5');
  const [sChallenge, setSChallenge] = useState('double');
  const [sRated, setSRated] = useState(true);
  const [sVegas, setSVegas] = useState(false);
  const chatScrollRef = useRef<any>(null);
  const scrollRef = useRef<any>(null);
  const sectionY = useRef<Record<string, number>>({});
  const [activeSection, setActiveSection] = useState('events');
  const [annComposerOpen, setAnnComposerOpen] = useState(false);

  function jumpToSection(key: string) {
    setActiveSection(key);
    const y = sectionY.current[key];
    if (typeof y === 'number') scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  }

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<Room>(`/api/clubs/${encodeURIComponent(slug)}`);
      setRoom(data);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Club not found.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => { void load(); }, 15000);
      return () => clearInterval(t);
    }, [load]),
  );

  useEffect(() => {
    setTimeout(() => chatScrollRef.current?.scrollToEnd?.({ animated: false }), 60);
  }, [room?.messages.length]);

  function goSignup() {
    (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Signup');
  }

  async function act(path: string, body?: unknown): Promise<boolean> {
    if (!user || user.isGuest) { goSignup(); return false; }
    setBusy(path);
    try {
      await apiFetch(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      await load();
      return true;
    } catch (e: any) {
      Alert.alert(e?.message || 'Something went wrong.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function postMessage() {
    const text = msg.trim();
    if (!text) return;
    const ok = await act(`/api/clubs/${encodeURIComponent(slug)}/messages`, { body: text });
    if (ok) setMsg('');
  }

  async function postAnnouncement() {
    if (!annTitle.trim() || !annBody.trim()) return;
    const ok = await act(`/api/clubs/${encodeURIComponent(slug)}/announcements`, { title: annTitle, body: annBody, pinned: annPinned });
    if (ok) { setAnnTitle(''); setAnnBody(''); setAnnPinned(false); setAnnComposerOpen(false); }
  }

  function deleteAnnouncement(id: string) {
    Alert.alert('Delete announcement?', 'This announcement will be removed for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusy(id);
          try {
            await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/announcements?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
            void load();
          } catch (e: any) {
            Alert.alert(e?.message || 'Could not delete.');
          } finally { setBusy(null); }
        },
      },
    ]);
  }

  function startEditAnnouncement(a: Announcement) {
    setEditingAnnId(a.id);
    setEditAnnTitle(a.title);
    setEditAnnBody(a.body);
    setEditAnnPinned(a.pinned);
  }

  async function saveAnnouncementEdit(id: string) {
    setBusy(`edit-${id}`);
    try {
      await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/announcements`, {
        method: 'PATCH',
        body: JSON.stringify({ id, title: editAnnTitle, body: editAnnBody, pinned: editAnnPinned }),
      });
      setEditingAnnId(null);
      void load();
    } catch (e: any) {
      Alert.alert(e?.message || 'Could not update announcement.');
    } finally { setBusy(null); }
  }

  function openSettings() {
    if (!room) return;
    const c = room.club;
    setSName(c.name);
    setSDescription(c.description ?? '');
    setSMotto(c.motto ?? '');
    setSRhythm(c.meetingRhythm ?? '');
    setSCity(c.city ?? '');
    setSAccent(c.accent ?? 'gold');
    setSVisibility(c.visibility as 'public' | 'private');
    setSJoinMode(c.joinMode as 'open' | 'approval');
    setSDictionary(c.defaults.dictionary as 'CSW24' | 'NWL23');
    setSMinutes(String(c.defaults.minutesPerSide));
    setSOt(String(c.defaults.overtimeMinutes ?? 5));
    setSChallenge(c.defaults.challengeRule);
    setSRated(c.defaults.rated);
    setSVegas(!!c.defaults.vegasScoring);
    setSettingsOpen(true);
  }

  async function saveSettings() {
    setBusy('settings');
    try {
      await apiFetch(`/api/clubs/${encodeURIComponent(slug)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: sName,
          description: sDescription,
          motto: sMotto,
          meetingRhythm: sRhythm,
          city: sCity,
          accent: sAccent,
          visibility: sVisibility,
          joinMode: sJoinMode,
          defaults: {
            dictionary: sDictionary,
            minutesPerSide: Number(sMinutes) || 15,
            overtimeMinutes: Number(sOt) || 0,
            challengeRule: sChallenge,
            rated: sRated,
            vegasScoring: sVegas,
            incrementSec: 0,
          },
        }),
      });
      setSettingsOpen(false);
      void load();
    } catch (e: any) {
      Alert.alert(e?.message || 'Could not save settings.');
    } finally { setBusy(null); }
  }

  function doDeleteClub() {
    if (!room) return;
    Alert.alert('Delete club?', `Delete "${room.club.name}"? This removes the club room, members, chat, and announcements.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete club',
        style: 'destructive',
        onPress: async () => {
          setBusy('delete-club');
          try {
            await apiFetch(`/api/clubs/${encodeURIComponent(slug)}`, { method: 'DELETE' });
            try {
              navigation.reset({ index: 0, routes: [{ name: 'ClubsList' as any }] });
            } catch {
              (navigation as any).getParent?.()?.navigate('Clubs');
            }
          } catch (e: any) {
            Alert.alert(e?.message || 'Could not delete club.');
            setBusy(null);
          }
        },
      },
    ]);
  }

  async function onLogoPick() {
    if (!user || user.isGuest) { goSignup(); return; }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { Alert.alert('Permission to access photos was denied.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const mime = asset.mimeType ?? '';
      if (!/^image\/(png|jpeg|webp)$/.test(mime)) { Alert.alert('Use a PNG, JPG, or WebP image.'); return; }
      if ((asset.fileSize ?? 0) > 8 * 1024 * 1024) { Alert.alert('Image is too large.'); return; }
      setBusy('logo');
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(asset.width || maxDim, asset.height || maxDim));
      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: Math.max(1, Math.round((asset.width || maxDim) * scale)), height: Math.max(1, Math.round((asset.height || maxDim) * scale)) } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.WEBP },
      );
      const prep = await apiFetch<{ uploadUrl?: string }>('/api/clubs/' + encodeURIComponent(slug) + '/logo', {
        method: 'POST',
        body: JSON.stringify({ action: 'prepare' }),
      });
      if (!prep.uploadUrl) { Alert.alert('Could not start upload.'); return; }
      const task = new FsFile(manipulated.uri).createUploadTask(prep.uploadUrl, {
        httpMethod: 'POST',
        uploadType: UploadType.BINARY_CONTENT,
        headers: { 'Content-Type': 'image/webp' },
      } as any);
      const upload = await task.uploadAsync();
      task.release();
      let storageId: string | null = null;
      try {
        const parsed = JSON.parse(upload.body) as { storageId?: string };
        storageId = parsed.storageId ?? null;
      } catch { storageId = null; }
      if (upload.status < 200 || upload.status >= 300 || !storageId) {
        Alert.alert('Upload failed. Try again.');
        return;
      }
      await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/logo`, {
        method: 'POST',
        body: JSON.stringify({ action: 'attach', storageId }),
      });
      void load();
    } catch (e: any) {
      Alert.alert(e?.message || 'Upload failed. Try again.');
    } finally {
      setBusy(null);
    }
  }

  function clearLogo() {
    Alert.alert('Remove logo?', 'Remove the club logo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setBusy('logo');
          try {
            await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/logo`, { method: 'DELETE' });
            void load();
          } catch (e: any) {
            Alert.alert(e?.message || 'Could not remove logo.');
          } finally { setBusy(null); }
        },
      },
    ]);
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
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}><Text style={styles.linkText}>Back</Text></Pressable>
      </View>
    );
  }

  const { club, members, messages, announcements, myMember, isDirector, access, memberCount } = room;
  const activeMembers = members.filter((m) => m.status === 'active');
  const pendingMembers = members.filter((m) => m.status === 'pending');
  const isMember = myMember?.status === 'active';
  const isPending = myMember?.status === 'pending' || access === 'pending';
  const tournaments = room.tournaments ?? [];
  const isPrivateShell = club.visibility === 'private' && !isMember;
  const isBlocked = access === 'blocked';
  const a = ACCENTS[club.accent] ?? ACCENTS.gold;
  const isOwner = club.ownerUserId === user?.id;

  const field = (label: string, value: string, onChange: (v: string) => void, opts: { placeholder?: string; maxLength?: number; multiline?: boolean; keyboardType?: any } = {}) => (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={opts.placeholder}
        placeholderTextColor={colors.muted2}
        maxLength={opts.maxLength}
        multiline={opts.multiline}
        keyboardType={opts.keyboardType}
        textAlignVertical={opts.multiline ? 'top' : 'auto'}
        style={[styles.input, opts.multiline && styles.inputMulti]}
      />
    </View>
  );

  const optionRows = (label: string, value: string, options: Array<{ value: string; label: string }>, onPick: (v: string) => void) => (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.optionList}>
        {options.map((o) => {
          const active = value === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onPick(o.value)}
              style={[styles.optionRow, active && styles.optionRowActive]}
              accessibilityState={active ? { selected: true } : {}}
            >
              <Text style={[styles.optionRowText, active ? styles.optionRowTextActive : styles.optionRowTextMuted]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const checkboxRow = (label: string, checked: boolean, onToggle: () => void) => (
    <Pressable style={styles.checkboxRow} onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View style={[styles.checkbox, checked && styles.checkboxOn]}>
        {checked ? <CheckIcon size={14} color="#181715" /> : null}
      </View>
      <Text style={styles.checkboxLabel}>{label}</Text>
    </Pressable>
  );

  const startClubTable = () => {
    (navigation as any).getParent?.()?.navigate('Play', {
      screen: 'PlayHub',
      params: {
        clubDefaults: {
          dictionary: club.defaults.dictionary,
          minutesPerSide: club.defaults.minutesPerSide,
          challengeRule: club.defaults.challengeRule,
          rated: club.defaults.rated,
          vegasScoring: club.defaults.vegasScoring,
        },
      },
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.column}>

            <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backPill}>
              <View style={{ transform: [{ rotate: '180deg' }] }}>
                <ArrowRightIcon size={12} color={colors.ink2} />
              </View>
              <Text style={styles.backPillText}>Clubs</Text>
            </Pressable>

            {/* Clubhouse hero */}
            <View style={styles.heroCard}>
              <LinearGradient
                colors={[colors.surface2, colors.surface] as unknown as [string, string]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroInner}
              >
                <View style={styles.heroTopRow}>
                  <View style={styles.heroKickerRow}>
                    <View style={[styles.heroKickerDot, { backgroundColor: a.text }]} />
                    <Text style={[styles.heroKicker, { color: a.text }]}>Club room</Text>
                  </View>
                  <View style={styles.heroBadges}>
                    <View style={styles.visibilityPill}>
                      <LockIcon size={10} color={colors.muted} />
                      <Text style={styles.visibilityPillText}>{club.visibility === 'private' ? 'Private' : 'Public'}</Text>
                    </View>
                    {isDirector ? (
                      <View style={[styles.rolePill, { backgroundColor: a.badgeBg }]}>
                        <Text style={[styles.rolePillText, { color: a.badgeText }]}>Director</Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={styles.heroMain}>
                  <Crest club={club} size={78} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.clubTitle}>{club.name}</Text>
                    <Text style={styles.clubMeta}>
                      @{club.ownerHandle}{club.city ? ` · ${club.city}` : ''} · {memberCount} member{memberCount === 1 ? '' : 's'}
                    </Text>
                  </View>
                </View>

                {club.motto ? (
                  <View style={styles.mottoNote}>
                    <Text style={styles.mottoMark}>“</Text>
                    <Text style={styles.mottoText}>{club.motto}</Text>
                  </View>
                ) : null}
                {club.description ? <Text style={styles.clubDesc}>{club.description}</Text> : null}

                <View style={styles.statBar}>
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{memberCount}</Text>
                    <Text style={styles.statLabel}>member{memberCount === 1 ? '' : 's'}</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>{club.defaults.dictionary}</Text>
                    <Text style={styles.statLabel}>word list</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statCell}>
                    <Text style={styles.statValue}>
                      {club.defaults.minutesPerSide}<Text style={styles.statValueUnit}> +{club.defaults.overtimeMinutes}</Text>
                    </Text>
                    <Text style={styles.statLabel}>minutes</Text>
                  </View>
                </View>

                {(club.meetingRhythm || club.joinMode === 'approval' || club.defaults.vegasScoring) ? (
                  <View style={styles.tagRow}>
                    {club.meetingRhythm ? (
                      <View style={styles.tag}>
                        <ClockTileIcon size={12} color={colors.muted2} />
                        <Text style={styles.tagText}>{club.meetingRhythm}</Text>
                      </View>
                    ) : null}
                    {club.joinMode === 'approval' ? (
                      <View style={styles.tag}>
                        <LockIcon size={11} color={colors.muted2} />
                        <Text style={styles.tagText}>Approval to join</Text>
                      </View>
                    ) : null}
                    {club.defaults.vegasScoring ? (
                      <View style={[styles.vegasTag, { backgroundColor: a.badgeBg }]}>
                        <Text style={[styles.vegasTagText, { color: a.badgeText }]}>Vegas scoring</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* One gold primary per role, everything else slate */}
                <View style={styles.heroActions}>
                  {!isMember && !isPending && !isBlocked ? (
                    <KoalaButton
                      label={busy === 'join' ? 'Joining…' : club.joinMode === 'approval' ? 'Request to join' : 'Join club'}
                      onPress={() => void act(`/api/clubs/${encodeURIComponent(slug)}/join`)}
                      loading={busy === 'join'}
                      disabled={busy === 'join'}
                    />
                  ) : null}
                  {isMember ? (
                    <KoalaButton label="Start a table" onPress={startClubTable} />
                  ) : null}
                </View>

                <View style={styles.secondaryRow}>
                  {isPending ? (
                    <View style={styles.statePill}><Text style={styles.statePillText}>Request pending</Text></View>
                  ) : null}
                  {isBlocked ? (
                    <View style={styles.statePill}><Text style={styles.statePillText}>Not available</Text></View>
                  ) : null}
                  {isOwner ? (
                    <View style={[styles.statePill, { backgroundColor: a.badgeBg, borderColor: a.ring }]}>
                      <Text style={[styles.statePillText, { color: a.badgeText }]}>You own this club</Text>
                    </View>
                  ) : null}
                  {!isMember && !isPending && !isBlocked && !isPrivateShell ? (
                    <Pressable style={({ pressed }) => [styles.slatePill, pressed && styles.btnBusy]} onPress={startClubTable}>
                      <Text style={styles.slatePillText}>Try a table</Text>
                    </Pressable>
                  ) : null}
                  {isDirector ? (
                    <>
                      <Pressable
                        style={({ pressed }) => [styles.slatePill, pressed && styles.btnBusy]}
                        onPress={() => navigation.navigate('Tournaments' as any, {
                          clubSlug: club.slug,
                          clubName: club.name,
                          defaults: club.defaults,
                        } as any)}
                      >
                        <Text style={styles.slatePillText}>Club night</Text>
                      </Pressable>
                      <Pressable
                        style={({ pressed }) => [styles.slatePill, (busy === 'logo' || pressed) && styles.btnBusy]}
                        onPress={() => void onLogoPick()}
                        disabled={busy === 'logo'}
                      >
                        <Text style={styles.slatePillText}>
                          {busy === 'logo' ? 'Uploading…' : club.logoUrl ? 'Change crest' : 'Add crest'}
                        </Text>
                      </Pressable>
                      {club.logoUrl ? (
                        <Pressable style={styles.slatePillGhost} onPress={clearLogo} disabled={busy === 'logo'}>
                          <Text style={styles.slatePillGhostText}>Remove crest</Text>
                        </Pressable>
                      ) : null}
                      <Pressable style={({ pressed }) => [styles.slatePill, pressed && styles.btnBusy]} onPress={openSettings}>
                        <Text style={styles.slatePillText}>{settingsOpen ? 'Hide settings' : 'Club settings'}</Text>
                      </Pressable>
                    </>
                  ) : null}
                  {isMember && !isOwner ? (
                    <Pressable
                      style={({ pressed }) => [styles.slatePillGhost, (busy === 'leave' || pressed) && styles.btnBusy]}
                      onPress={() => void act(`/api/clubs/${encodeURIComponent(slug)}/leave`)}
                      disabled={busy === 'leave'}
                    >
                      <Text style={styles.slatePillGhostText}>{busy === 'leave' ? 'Leaving…' : 'Leave club'}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </LinearGradient>
            </View>

            {/* Director settings */}
            {settingsOpen && isDirector ? (
              <View style={styles.panel}>
                <View style={styles.panelHeadRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.panelTitle}>Club settings</Text>
                    <Text style={styles.panelSub}>Manage your club&apos;s identity, access, and default table rules.</Text>
                  </View>
                  <Pressable onPress={() => setSettingsOpen(false)} style={styles.closePill} hitSlop={6}>
                    <Text style={styles.closePillText}>Done</Text>
                  </Pressable>
                </View>
                <View style={styles.formStack}>
                  {field('Club name', sName, setSName, { maxLength: 60 })}
                  {field('Motto', sMotto, setSMotto, { placeholder: 'Play sharp. Play fair.', maxLength: 80 })}
                  {field('Description', sDescription, setSDescription, { maxLength: 500, multiline: true })}
                  {field('Meeting rhythm', sRhythm, setSRhythm, { placeholder: 'Tuesdays 7pm', maxLength: 60 })}
                  {field('City', sCity, setSCity, { maxLength: 60 })}
                  {optionRows('Colour', sAccent, [
                    { value: 'gold', label: 'Gold' }, { value: 'emerald', label: 'Emerald' },
                    { value: 'sky', label: 'Sky' }, { value: 'crimson', label: 'Crimson' }, { value: 'slate', label: 'Slate' },
                  ], setSAccent)}
                  {optionRows('Visibility', sVisibility, [
                    { value: 'public', label: 'Public' }, { value: 'private', label: 'Private' },
                  ], (v) => setSVisibility(v as 'public' | 'private'))}
                  {optionRows('Join mode', sJoinMode, [
                    { value: 'open', label: 'Open' }, { value: 'approval', label: 'Approval' },
                  ], (v) => setSJoinMode(v as 'open' | 'approval'))}
                  <View style={styles.rulesBox}>
                    <Text style={styles.rulesBoxTitle}>Default table rules</Text>
                    {optionRows('Dictionary', sDictionary, [
                      { value: 'CSW24', label: 'CSW24' }, { value: 'NWL23', label: 'NWL23' },
                    ], (v) => setSDictionary(v as 'CSW24' | 'NWL23'))}
                    <View style={styles.rulesRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Minutes</Text>
                        <TextInput
                          value={sMinutes}
                          onChangeText={(v) => setSMinutes(v.replace(/[^0-9]/g, ''))}
                          keyboardType="number-pad"
                          style={styles.input}
                          accessibilityLabel="Minutes per side"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Overtime (min)</Text>
                        <TextInput
                          value={sOt}
                          onChangeText={(v) => setSOt(v.replace(/[^0-9]/g, ''))}
                          keyboardType="number-pad"
                          style={styles.input}
                          accessibilityLabel="Overtime minutes"
                        />
                      </View>
                    </View>
                    {optionRows('Challenge', sChallenge, [
                      { value: 'double', label: 'Double' }, { value: 'five', label: '5-point' },
                      { value: 'single', label: 'Single' }, { value: 'void', label: 'Void' },
                    ], setSChallenge)}
                    <View style={styles.checkboxPair}>
                      {checkboxRow('Rated', sRated, () => setSRated((v) => !v))}
                      {checkboxRow('Vegas scoring', sVegas, () => setSVegas((v) => !v))}
                    </View>
                  </View>
                  <View style={styles.submitRow}>
                    <Pressable
                      style={({ pressed }) => [styles.slateAction, (busy === 'settings' || pressed) && styles.btnBusy]}
                      onPress={() => void saveSettings()}
                      disabled={busy === 'settings'}
                    >
                      <Text style={styles.slateActionText}>{busy === 'settings' ? 'Saving…' : 'Save settings'}</Text>
                    </Pressable>
                    {isOwner ? (
                      <Pressable
                        style={({ pressed }) => [styles.deleteClubBtn, (busy === 'delete-club' || pressed) && styles.btnBusy]}
                        onPress={doDeleteClub}
                        disabled={busy === 'delete-club'}
                      >
                        <Text style={styles.deleteClubText}>{busy === 'delete-club' ? 'Deleting…' : 'Delete club'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {isPrivateShell ? (
              <View style={styles.panel}>
                <View style={styles.privateHead}>
                  <View style={styles.privateLock}>
                    <LockIcon size={18} color={colors.goldInk} />
                  </View>
                  <Text style={styles.plainTitle}>This club is private</Text>
                </View>
                <Text style={styles.plainSub}>
                  {isPending
                    ? "Your request is with the directors. You'll get full access once you're approved."
                    : "Only members can see this club's board, chat, and events. Ask a director for access or request to join."}
                </Text>
                <View style={styles.privateTiles}>
                  <View style={styles.privateTile}>
                    <Text style={styles.privateTileLabel}>Members</Text>
                    <Text style={styles.privateTileValue}>{memberCount}</Text>
                  </View>
                  <View style={styles.privateTile}>
                    <Text style={styles.privateTileLabel}>House rules</Text>
                    <Text style={styles.privateTileValueSmall}>
                      {club.defaults.dictionary} · {club.defaults.minutesPerSide}+{club.defaults.overtimeMinutes}
                    </Text>
                  </View>
                  <View style={styles.privateTile}>
                    <Text style={styles.privateTileLabel}>Directors</Text>
                    <View style={styles.directorChips}>
                      {activeMembers.filter((m) => m.role === 'owner' || m.role === 'director').map((m) => (
                        <View key={m.id} style={styles.directorChip}>
                          <PlayerAvatar src={m.avatarUrl} name={m.name} size={18} />
                          <Text style={styles.directorChipText}>@{m.handle}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              </View>
            ) : (
              <>
                {/* Section anchor rail */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.anchorRow} style={styles.anchorScroll}>
                  {[
                    { key: 'events', label: 'Events' },
                    { key: 'board', label: 'Board' },
                    { key: 'chat', label: 'Chat' },
                    { key: 'members', label: 'Members' },
                    { key: 'rules', label: 'House rules' },
                  ].map((sec) => {
                    const active = activeSection === sec.key;
                    return (
                      <Pressable
                        key={sec.key}
                        style={[styles.anchorChip, active && styles.anchorChipActive]}
                        onPress={() => jumpToSection(sec.key)}
                        accessibilityRole="button"
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.anchorText, active && styles.anchorTextActive]}>{sec.label}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.mainStack}>
                  {/* Club events */}
                  <View style={styles.panel} onLayout={(e) => { sectionY.current.events = e.nativeEvent.layout.y; }}>
                    <View style={styles.panelHeadRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.panelTitle}>Club events</Text>
                        <Text style={styles.panelSub}>Club nights and tournaments hosted by this club.</Text>
                      </View>
                      {tournaments.length > 0 ? (
                        <View style={styles.countPill}><Text style={styles.countText}>{tournaments.length}</Text></View>
                      ) : null}
                    </View>
                    {tournaments.length === 0 ? (
                      <View style={styles.emptyBox}>
                        <Text style={styles.emptyBoxText}>
                          No club events yet.{isDirector ? ' Start a club night when you\u2019re ready.' : ''}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.eventList}>
                        {tournaments.map((t) => {
                          const d = new Date(t.startsAt);
                          const day = d.getDate();
                          const month = d.toLocaleString('en-GB', { month: 'short' });
                          const tone = t.status === 'live' || t.status === 'paused' ? 'live' : t.status === 'final' || t.status === 'archived' ? 'muted' : 'warm';
                          const toneColor = tone === 'live' ? colors.emeraldInk : tone === 'warm' ? colors.goldInk : colors.muted;
                          return (
                            <Pressable
                              key={t.id}
                              style={({ pressed }) => [styles.eventRow, pressed && styles.eventRowPressed]}
                              onPress={() => navigation.navigate('TournamentDetail', { slug: t.slug })}
                            >
                              <View style={styles.eventDateTile}>
                                <Text style={styles.eventDay}>{day}</Text>
                                <Text style={styles.eventMonth}>{month}</Text>
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text numberOfLines={1} style={styles.eventName}>{t.name}</Text>
                                <Text numberOfLines={1} style={styles.eventMeta}>
                                  {fmtWhen(t.startsAt)}{t.totalRounds ? ` · ${t.totalRounds} rounds` : ''}
                                </Text>
                              </View>
                              <View style={[
                                styles.eventStatusPill,
                                tone === 'live' ? styles.eventStatusLive : tone === 'warm' ? styles.eventStatusWarm : styles.eventStatusMuted,
                              ]}>
                                <View style={[styles.eventStatusDot, { backgroundColor: toneColor }]} />
                                <Text style={[styles.eventStatusText, { color: toneColor }]}>{statusLabel(t.status)}</Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>

                  {/* Club board: paper notes pinned by the directors */}
                  <View style={styles.panel} onLayout={(e) => { sectionY.current.board = e.nativeEvent.layout.y; }}>
                    <View style={styles.panelHeadRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.panelTitle}>Club board</Text>
                        <Text style={styles.panelSub}>Announcements and house notes from the directors.</Text>
                      </View>
                      {isDirector && !annComposerOpen ? (
                        <Pressable onPress={() => setAnnComposerOpen(true)} style={styles.composeBtn}>
                          <Text style={styles.composeBtnText}>Write note</Text>
                        </Pressable>
                      ) : null}
                    </View>

                    {isDirector && annComposerOpen ? (
                      <View style={styles.annForm}>
                        <TextInput
                          value={annTitle}
                          onChangeText={setAnnTitle}
                          placeholder="Announcement title"
                          placeholderTextColor={colors.muted2}
                          maxLength={100}
                          style={styles.input}
                        />
                        <TextInput
                          value={annBody}
                          onChangeText={setAnnBody}
                          placeholder="What members need to know…"
                          placeholderTextColor={colors.muted2}
                          maxLength={2000}
                          multiline
                          textAlignVertical="top"
                          style={[styles.input, styles.inputMulti]}
                        />
                        <View style={styles.annFormRow}>
                          {checkboxRow('Pin to top', annPinned, () => setAnnPinned((v) => !v))}
                          <View style={styles.annFormBtns}>
                            <Pressable onPress={() => setAnnComposerOpen(false)} hitSlop={6}>
                              <Text style={styles.annActionMuted}>Cancel</Text>
                            </Pressable>
                            <Pressable
                              style={({ pressed }) => [styles.slateActionSm, (busy !== null || pressed) && styles.btnBusy]}
                              onPress={() => void postAnnouncement()}
                              disabled={busy !== null}
                            >
                              <Text style={styles.slateActionSmText}>Post note</Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    ) : null}

                    {announcements.length === 0 ? (
                      <View style={styles.emptyBox}>
                        <Text style={styles.emptyBoxText}>No announcements yet.</Text>
                      </View>
                    ) : (
                      <View style={styles.annList}>
                        {announcements.map((ann) => (
                          editingAnnId === ann.id ? (
                            <View key={ann.id} style={styles.annEditForm}>
                              <TextInput value={editAnnTitle} onChangeText={setEditAnnTitle} maxLength={100} style={styles.input} />
                              <TextInput
                                value={editAnnBody}
                                onChangeText={setEditAnnBody}
                                maxLength={2000}
                                multiline
                                textAlignVertical="top"
                                style={[styles.input, styles.inputMulti]}
                              />
                              <View style={styles.annFormRow}>
                                {checkboxRow('Pin to top', editAnnPinned, () => setEditAnnPinned((v) => !v))}
                                <View style={styles.annFormBtns}>
                                  <Pressable onPress={() => setEditingAnnId(null)} hitSlop={8}>
                                    <Text style={styles.annActionMuted}>Cancel</Text>
                                  </Pressable>
                                  <Pressable
                                    style={({ pressed }) => [styles.slateActionSm, (busy === `edit-${ann.id}` || pressed) && styles.btnBusy]}
                                    onPress={() => void saveAnnouncementEdit(ann.id)}
                                    disabled={busy === `edit-${ann.id}`}
                                  >
                                    <Text style={styles.slateActionSmText}>{busy === `edit-${ann.id}` ? 'Saving…' : 'Save note'}</Text>
                                  </Pressable>
                                </View>
                              </View>
                            </View>
                          ) : (
                            <View key={ann.id} style={styles.annPaper}>
                              <View style={[styles.pin, { backgroundColor: a.swatch }]} />
                              <View style={styles.annHeadRow}>
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <View style={styles.annTitleRow}>
                                    {ann.pinned ? (
                                      <View style={styles.paperPinnedPill}>
                                        <Text style={styles.paperPinnedText}>Pinned</Text>
                                      </View>
                                    ) : null}
                                    <Text style={styles.annTitle}>{ann.title}</Text>
                                  </View>
                                  <Text style={styles.annMeta} onPress={() => navigation.navigate('PublicProfile', { handle: ann.authorHandle })}>
                                    @{ann.authorHandle} · {fmtDate(ann.createdAt)}
                                  </Text>
                                </View>
                                {isDirector ? (
                                  <View style={styles.annActions}>
                                    <Pressable onPress={() => startEditAnnouncement(ann)} hitSlop={6}>
                                      <Text style={styles.annActionText}>Edit</Text>
                                    </Pressable>
                                    <Pressable onPress={() => deleteAnnouncement(ann.id)} hitSlop={6}>
                                      <Text style={[styles.annActionText, { color: '#b02a3d' }]}>Delete</Text>
                                    </Pressable>
                                  </View>
                                ) : null}
                              </View>
                              <Text style={styles.annBody}>{ann.body}</Text>
                            </View>
                          )
                        ))}
                      </View>
                    )}
                  </View>

                  {/* Club chat */}
                  <View style={styles.panel} onLayout={(e) => { sectionY.current.chat = e.nativeEvent.layout.y; }}>
                    <View style={styles.panelHeadRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.panelTitle}>Club chat</Text>
                        <Text style={styles.panelSub}>For check-ins, pairings, and club talk.</Text>
                      </View>
                      {isMember ? (
                        <View style={styles.liveChatPill}>
                          <View style={styles.liveChatDot} />
                          <Text style={styles.liveChatText}>Members</Text>
                        </View>
                      ) : null}
                    </View>
                    <ScrollView
                      ref={chatScrollRef}
                      style={styles.chatBox}
                      contentContainerStyle={{ padding: 12 }}
                      showsVerticalScrollIndicator={false}
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                    >
                      {!isMember ? (
                        <Text style={styles.chatEmpty}>Club chat is for members. Join the club to take part.</Text>
                      ) : messages.length === 0 ? (
                        <Text style={styles.chatEmpty}>No messages yet. Say hello.</Text>
                      ) : (
                        messages.map((m) => (
                          <View key={m.id} style={styles.chatRow}>
                            <PlayerAvatar src={m.avatarUrl} name={m.name} size={32} onPress={() => navigation.navigate('PublicProfile', { handle: m.handle })} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.chatSender} onPress={() => navigation.navigate('PublicProfile', { handle: m.handle })}>
                                @{m.handle} <Text style={styles.chatTime}>· {fmtTime(m.createdAt)}</Text>
                              </Text>
                              <Text style={styles.chatBody}>{m.body}</Text>
                            </View>
                          </View>
                        ))
                      )}
                    </ScrollView>
                    {isMember ? (
                      <View style={styles.chatForm}>
                        <TextInput
                          value={msg}
                          onChangeText={setMsg}
                          placeholder="Message the club…"
                          placeholderTextColor={colors.muted2}
                          maxLength={800}
                          style={styles.chatInput}
                          returnKeyType="send"
                          onSubmitEditing={() => void postMessage()}
                        />
                        <Pressable
                          style={({ pressed }) => [styles.chatSend, (busy !== null || pressed) && styles.btnBusy]}
                          onPress={() => void postMessage()}
                          disabled={busy !== null}
                        >
                          <Text style={styles.chatSendText}>Send</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>

                  {/* Members */}
                  <View style={styles.panel} onLayout={(e) => { sectionY.current.members = e.nativeEvent.layout.y; }}>
                    <View style={styles.panelHeadRow}>
                      <Text style={styles.panelTitle}>Members</Text>
                      <View style={styles.countPill}><Text style={styles.countText}>{memberCount}</Text></View>
                    </View>
                    {activeMembers.length === 0 ? (
                      <View style={styles.emptyBox}>
                        <Text style={styles.emptyBoxText}>No members to show.</Text>
                      </View>
                    ) : (
                      <View style={styles.memberList}>
                        {activeMembers.map((m) => (
                          <MemberRow
                            key={m.id}
                            member={m}
                            canManage={isDirector}
                            isOwner={isOwner}
                            slug={slug}
                            onDone={load}
                            onOpenProfile={(h) => navigation.navigate('PublicProfile', { handle: h })}
                          />
                        ))}
                      </View>
                    )}
                    {!isMember && activeMembers.length < memberCount ? (
                      <Text style={styles.rosterNote}>Full roster is visible to members.</Text>
                    ) : null}
                    {isDirector && pendingMembers.length > 0 ? (
                      <View style={styles.pendingSection}>
                        <Text style={styles.pendingHead}>Requests</Text>
                        <View style={styles.memberList}>
                          {pendingMembers.map((m) => (
                            <MemberRow
                              key={m.id}
                              member={m}
                              canManage={isDirector}
                              isOwner={isOwner}
                              slug={slug}
                              onDone={load}
                              onOpenProfile={(h) => navigation.navigate('PublicProfile', { handle: h })}
                            />
                          ))}
                        </View>
                      </View>
                    ) : null}
                  </View>

                  {/* House rules as a spec grid */}
                  <View style={styles.panel} onLayout={(e) => { sectionY.current.rules = e.nativeEvent.layout.y; }}>
                    <View style={styles.panelHeadRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.panelTitle}>House rules</Text>
                        <Text style={styles.panelSub}>The default settings this club plays with.</Text>
                      </View>
                    </View>
                    <View style={styles.ruleGrid}>
                      {[
                        { label: 'Dictionary', value: club.defaults.dictionary },
                        { label: 'Clock', value: `${club.defaults.minutesPerSide} min + ${club.defaults.overtimeMinutes} OT` },
                        { label: 'Challenge', value: challengeLabel(club.defaults.challengeRule) },
                        { label: 'Rated', value: club.defaults.rated ? 'Yes' : 'No' },
                        { label: 'Vegas scoring', value: club.defaults.vegasScoring ? 'On' : 'Off' },
                        { label: 'Join mode', value: club.joinMode === 'approval' ? 'Approval' : 'Open' },
                      ].map((r) => (
                        <View key={r.label} style={styles.ruleTile}>
                          <Text style={styles.ruleTileLabel}>{r.label}</Text>
                          <Text style={styles.ruleTileValue}>{r.value}</Text>
                        </View>
                      ))}
                    </View>
                    <Text style={styles.rulesFoot}>
                      {isDirector
                        ? 'Use "Club settings" above to change these defaults.'
                        : '“Start a table” opens a game with these settings pre-filled.'}
                    </Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function MemberRow({ member, canManage, isOwner, slug, onDone, onOpenProfile }: { member: Member; canManage: boolean; isOwner: boolean; slug: string; onDone: () => Promise<void>; onOpenProfile?: (handle: string) => void }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);

  async function action(act: string) {
    setBusy(true);
    try {
      await apiFetch(`/api/clubs/${encodeURIComponent(slug)}/members`, {
        method: 'POST',
        body: JSON.stringify({ action: act, userId: member.userId }),
      });
      await onDone();
    } catch (e: any) {
      Alert.alert(e?.message || 'Could not update member.');
    } finally {
      setBusy(false);
    }
  }

  const roleLabel = member.role === 'owner' ? 'Owner' : member.role === 'director' ? 'Director' : 'Member';

  return (
    <View style={styles.memberRow}>
      <PlayerAvatar src={member.avatarUrl} name={member.name} size={34} onPress={onOpenProfile ? () => onOpenProfile(member.handle) : undefined} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.memberNameRow}>
          <Text numberOfLines={1} style={styles.memberHandle} onPress={onOpenProfile ? () => onOpenProfile(member.handle) : undefined}>
            @{member.handle}
          </Text>
          {member.role === 'owner' || member.role === 'director' ? (
            <View style={styles.memberRolePill}><Text style={styles.memberRolePillText}>{roleLabel}</Text></View>
          ) : null}
        </View>
        <Text style={styles.memberRole}>
          {member.status === 'pending' ? 'Request to join' : member.status === 'banned' ? 'Removed' : 'Member'}
        </Text>
      </View>
      {canManage && member.role !== 'owner' ? (
        <View style={styles.memberActions}>
          {member.status === 'pending' ? (
            <Pressable
              style={[styles.memberActionBtn, styles.memberApproveBtn, busy && styles.btnBusy]}
              onPress={() => void action('approve')}
              disabled={busy}
            >
              <Text style={styles.memberApproveText}>Approve</Text>
            </Pressable>
          ) : null}
          {isOwner && member.status === 'active' ? (
            <Pressable
              style={[styles.memberActionBtn, styles.memberNeutralBtn, busy && styles.btnBusy]}
              onPress={() => void action(member.role === 'director' ? 'demote' : 'promote')}
              disabled={busy}
            >
              <Text style={styles.memberNeutralText}>{member.role === 'director' ? 'Demote' : 'Make director'}</Text>
            </Pressable>
          ) : null}
          {member.status !== 'banned' ? (
            <Pressable
              style={[styles.memberActionBtn, styles.memberNeutralBtn, busy && styles.btnBusy]}
              onPress={() => void action('remove')}
              disabled={busy}
            >
              <Text style={styles.memberNeutralText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 44 },
  column: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
  errText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', paddingHorizontal: 24 },
  linkText: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold },
  btnBusy: { opacity: 0.6 },
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginTop: 12 },

  backPill: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5,
    minHeight: 34, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 11, marginBottom: 12,
  },
  backPillText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },

  // ---- Clubhouse hero ----
  heroCard: {
    borderRadius: 20, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  heroInner: { padding: 16 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroKickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroKickerDot: { width: 6, height: 6, borderRadius: 3 },
  heroKicker: { fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
  heroBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  visibilityPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999,
    borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.wash,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  visibilityPillText: { color: colors.muted, fontSize: 10, fontFamily: fonts.bold },
  rolePill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  rolePillText: { fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  clubTitle: { color: colors.ink, fontSize: 26, fontFamily: fonts.extraBold, letterSpacing: -0.6, lineHeight: 30 },
  clubMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginTop: 4, lineHeight: 17 },

  mottoNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 2, marginTop: 12,
    backgroundColor: '#fbf9f4', borderRadius: 12, borderTopLeftRadius: 5,
    borderWidth: 1, borderColor: 'rgba(35,31,26,0.10)',
    paddingHorizontal: 11, paddingVertical: 8,
    shadowColor: '#000000', shadowOpacity: 0.12, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  mottoMark: {
    color: '#b88600', fontSize: 19, fontFamily: fonts.extraBold, lineHeight: 19, marginTop: 1, marginRight: 3,
  },
  mottoText: { flex: 1, color: '#3a332a', fontSize: 12.5, fontFamily: fonts.bold, fontStyle: 'italic', lineHeight: 17.5 },
  clubDesc: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19.5, marginTop: 12 },

  statBar: {
    flexDirection: 'row', alignItems: 'stretch', marginTop: 14,
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingVertical: 9,
  },
  statCell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  statDivider: { width: 1, backgroundColor: colors.line, marginVertical: 2 },
  statValue: { color: colors.ink, fontSize: 14.5, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], letterSpacing: -0.2 },
  statValueUnit: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  statLabel: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium, marginTop: 1 },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 10 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tagText: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.medium },
  vegasTag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  vegasTagText: { fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.4 },

  heroActions: { marginTop: 16 },
  secondaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
  statePill: {
    minHeight: 38, borderRadius: 11, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center',
  },
  statePillText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  slatePill: {
    minHeight: 38, borderRadius: 11, backgroundColor: colors.surface3, paddingHorizontal: 13,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  slatePillText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  slatePillGhost: { minHeight: 38, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  slatePillGhostText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },

  // ---- Panels ----
  panel: {
    marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  panelHeadRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  panelTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  panelSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 3 },
  countPill: { borderRadius: 999, backgroundColor: colors.wash, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  closePill: {
    minHeight: 34, borderRadius: 10, backgroundColor: colors.surface3, borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  closePillText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  mainStack: { marginTop: 0 },

  // ---- Anchor rail ----
  anchorScroll: { marginTop: 14 },
  anchorRow: { gap: 8, paddingHorizontal: 2, paddingVertical: 2 },
  anchorChip: {
    minHeight: 38, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  anchorChipActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.10)' },
  anchorText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  anchorTextActive: { color: colors.ink },

  // ---- Settings / forms ----
  formStack: { gap: 16, marginTop: 16 },
  fieldLabel: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
  input: {
    width: '100%', borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 11, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  inputMulti: { minHeight: 88 },
  optionList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionRow: {
    borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
  },
  optionRowActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.10)' },
  optionRowText: { fontSize: 12, fontFamily: fonts.bold },
  optionRowTextActive: { color: colors.ink },
  optionRowTextMuted: { color: colors.muted },
  rulesBox: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 14, gap: 14 },
  rulesBoxTitle: { color: colors.ink2, fontSize: 13, fontFamily: fonts.extraBold },
  rulesRow: { flexDirection: 'row', gap: 12 },
  checkboxPair: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  checkbox: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  checkboxLabel: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.medium },
  submitRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  slateAction: {
    minHeight: 42, borderRadius: 11, backgroundColor: colors.surface3, paddingHorizontal: 18,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  slateActionText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  deleteClubBtn: {
    minHeight: 42, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  deleteClubText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold },

  // ---- Private shell ----
  privateHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  privateLock: {
    width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(245,184,0,0.10)', borderWidth: 1, borderColor: 'rgba(245,184,0,0.26)',
  },
  plainTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  plainSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19.5, marginTop: 4 },
  privateTiles: { gap: 10, marginTop: 16 },
  privateTile: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  privateTileLabel: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.medium },
  privateTileValue: { color: colors.ink, fontSize: 24, fontFamily: fonts.extraBold, marginTop: 2, fontVariant: ['tabular-nums'] },
  privateTileValueSmall: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, marginTop: 4 },
  directorChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  directorChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 8, paddingVertical: 4,
  },
  directorChipText: { color: colors.ink, fontSize: 11.5, fontFamily: fonts.medium },

  // ---- Events ----
  emptyBox: { marginTop: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 14, paddingVertical: 16 },
  emptyBoxText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
  eventList: { gap: 8, marginTop: 14 },
  eventRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
  },
  eventRowPressed: { backgroundColor: colors.surface2 },
  eventDateTile: {
    width: 42, height: 46, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  eventDay: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, lineHeight: 18, fontVariant: ['tabular-nums'] },
  eventMonth: { color: colors.muted2, fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 1 },
  eventName: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.extraBold, letterSpacing: -0.1 },
  eventMeta: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2 },
  eventStatusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1,
    paddingHorizontal: 8, paddingVertical: 4, flexShrink: 0,
  },
  eventStatusLive: { backgroundColor: 'rgba(34,153,104,0.12)', borderColor: 'rgba(34,153,104,0.30)' },
  eventStatusWarm: { backgroundColor: 'rgba(245,184,0,0.10)', borderColor: 'rgba(245,184,0,0.30)' },
  eventStatusMuted: { backgroundColor: colors.wash, borderColor: colors.line },
  eventStatusDot: { width: 5, height: 5, borderRadius: 2.5 },
  eventStatusText: { fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.2 },

  // ---- Board (paper notes) ----
  composeBtn: {
    minHeight: 34, borderRadius: 10, backgroundColor: colors.surface3, borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center',
  },
  composeBtnText: { color: colors.ink, fontSize: 11.5, fontFamily: fonts.bold },
  annForm: { marginTop: 14, gap: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 12 },
  annFormRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  annFormBtns: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  slateActionSm: {
    minHeight: 36, borderRadius: 10, backgroundColor: colors.surface3, paddingHorizontal: 14,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  slateActionSmText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  annActionMuted: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  annEditForm: { gap: 8, marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 12 },
  annList: { gap: 12, marginTop: 14 },
  annPaper: {
    position: 'relative', backgroundColor: '#fbf9f4', borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(35,31,26,0.12)', padding: 14, paddingTop: 16,
    shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  pin: {
    position: 'absolute', top: 6, left: '50%', marginLeft: -4.5, width: 9, height: 9, borderRadius: 4.5,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)',
    shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
  },
  annHeadRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  annTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  paperPinnedPill: { borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.30)', paddingHorizontal: 7, paddingVertical: 2 },
  paperPinnedText: { color: '#6b4f00', fontSize: 9.5, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
  annTitle: { color: '#231f1a', fontSize: 15, fontFamily: fonts.extraBold, letterSpacing: -0.1, lineHeight: 20, flexShrink: 1 },
  annMeta: { color: '#8a8072', fontSize: 11, fontFamily: fonts.regular, marginTop: 3 },
  annActions: { flexDirection: 'row', gap: 12, flexShrink: 0 },
  annActionText: { color: '#7c7365', fontSize: 11, fontFamily: fonts.bold },
  annBody: { color: '#3e3830', fontSize: 13, fontFamily: fonts.regular, lineHeight: 19.5, marginTop: 8 },

  // ---- Chat ----
  liveChatPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999,
    backgroundColor: 'rgba(34,153,104,0.12)', borderWidth: 1, borderColor: 'rgba(34,153,104,0.26)',
    paddingHorizontal: 8, paddingVertical: 3,
  },
  liveChatDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.emeraldInk },
  liveChatText: { color: colors.emeraldInk, fontSize: 10, fontFamily: fonts.bold },
  chatBox: { marginTop: 14, maxHeight: 380, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail },
  chatEmpty: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, paddingHorizontal: 10, paddingVertical: 20, lineHeight: 18 },
  chatRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
  chatSender: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.extraBold, flexShrink: 1 },
  chatTime: { color: colors.muted2, fontSize: 11, fontFamily: fonts.medium },
  chatBody: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 20, marginTop: 2 },
  chatForm: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'flex-end' },
  chatInput: {
    flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 14, paddingVertical: 11, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  chatSend: {
    minHeight: 44, borderRadius: 12, backgroundColor: colors.surface3, paddingHorizontal: 16,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  chatSendText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },

  // ---- Members ----
  memberList: { gap: 8, marginTop: 14 },
  rosterNote: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 12 },
  pendingSection: { marginTop: 18, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14 },
  pendingHead: { color: colors.ink2, fontSize: 13, fontFamily: fonts.extraBold },
  memberRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
  },
  memberNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  memberHandle: { color: colors.ink, fontSize: 13, fontFamily: fonts.extraBold, flexShrink: 1 },
  memberRolePill: { borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.14)', paddingHorizontal: 6, paddingVertical: 2 },
  memberRolePillText: { color: colors.goldInk, fontSize: 9.5, fontFamily: fonts.extraBold, letterSpacing: 0.3 },
  memberRole: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  memberActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flexShrink: 0 },
  memberActionBtn: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  memberApproveBtn: { backgroundColor: 'rgba(34,153,104,0.15)' },
  memberApproveText: { color: colors.emeraldInk, fontSize: 10, fontFamily: fonts.extraBold },
  memberNeutralBtn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  memberNeutralText: { color: colors.muted, fontSize: 10, fontFamily: fonts.bold },

  // ---- House rules ----
  ruleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  ruleTile: {
    flexBasis: '46%', flexGrow: 1, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
  },
  ruleTileLabel: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium },
  ruleTileValue: { color: colors.ink, fontSize: 14.5, fontFamily: fonts.extraBold, letterSpacing: -0.1, marginTop: 2 },
  rulesFoot: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, marginTop: 12 },
  });
}
