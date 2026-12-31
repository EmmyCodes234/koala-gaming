import React, { useCallback, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';

type Props = NativeStackScreenProps<RootStackParamList, 'ClubsList'>;
type CreateProps = NativeStackScreenProps<RootStackParamList, 'CreateClub'>;

export type Club = {
  id: string; slug: string; name: string; description: string; motto?: string;
  meetingRhythm?: string; city: string; countryCode?: string; accent: string;
  logoUrl?: string; visibility: string; joinMode: string;
  memberCount: number; myRole?: string; myStatus?: string; ownerHandle: string;
  defaults: {
    dictionary: string; minutesPerSide: number; incrementSec?: number;
    overtimeMinutes?: number; challengeRule: string; rated: boolean; vegasScoring?: boolean;
  };
};

const ACCENT_COLORS: Record<string, string> = {
  gold: '#F5B800', emerald: '#229968', sky: '#3B78A8', crimson: '#E03E52', slate: '#6E6A61',
};

export function resolveClubLogo(club: Club): string | undefined {
  if (!club.logoUrl) return undefined;
  return club.logoUrl.startsWith('/') ? `${API_BASE}${club.logoUrl}` : club.logoUrl;
}

export function ClubsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [tab, setTab] = useState<'discover' | 'mine'>('discover');
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ clubs: Club[] }>(tab === 'mine' ? '/api/clubs?mine=1' : '/api/clubs');
      setClubs(data.clubs ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load clubs.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pageTitle}>Clubs</Text>
              <Text style={styles.pageSub}>Find your people and play together.</Text>
            </View>
            <Pressable style={styles.createBtn} onPress={() => navigation.navigate('CreateClub')}>
              <Text style={styles.createBtnText}>+ New club</Text>
            </Pressable>
          </View>

          <View style={styles.segment}>
            <Pressable style={[styles.segmentBtn, tab === 'discover' && styles.segmentBtnActive]} onPress={() => setTab('discover')}>
              <Text style={[styles.segmentText, tab === 'discover' && styles.segmentTextActive]}>Discover</Text>
            </Pressable>
            <Pressable style={[styles.segmentBtn, tab === 'mine' && styles.segmentBtnActive]} onPress={() => setTab('mine')}>
              <Text style={[styles.segmentText, tab === 'mine' && styles.segmentTextActive]}>My clubs</Text>
            </Pressable>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {loading && clubs.length === 0 ? (
            <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>
          ) : clubs.length === 0 ? (
            <Text style={styles.emptyText}>{tab === 'mine' ? 'You haven’t joined a club yet.' : 'No public clubs yet — start one.'}</Text>
          ) : (
            clubs.map((club) => {
              const logo = resolveClubLogo(club);
              const accent = ACCENT_COLORS[club.accent] ?? colors.gold;
              return (
                <Pressable key={club.id} style={styles.clubCard} onPress={() => navigation.navigate('ClubDetail', { slug: club.slug })}>
                  {logo ? (
                    <Image source={{ uri: logo }} style={styles.clubLogo} />
                  ) : (
                    <View style={[styles.clubLogo, styles.clubLogoFallback, { backgroundColor: accent + '26', borderColor: accent + '66' }]}>
                      <Text style={[styles.clubInitials, { color: accent }]}>{club.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.clubName}>{club.name}</Text>
                    {club.motto ? <Text numberOfLines={1} style={styles.clubMotto}>{club.motto}</Text> : null}
                    <Text numberOfLines={2} style={styles.clubDesc}>{club.description}</Text>
                    <View style={styles.chipRow}>
                      <View style={styles.chip}><Text style={styles.chipText}>{club.memberCount} members</Text></View>
                      <View style={styles.chip}><Text style={styles.chipText}>{club.visibility === 'private' ? 'Private' : 'Public'} · {club.joinMode === 'approval' ? 'Approval' : 'Open'}</Text></View>
                      {club.myRole ? <View style={[styles.chip, styles.chipGold]}><Text style={[styles.chipText, { color: colors.goldInk }]}>{club.myRole}{club.myStatus && club.myStatus !== 'active' ? ` · ${club.myStatus}` : ''}</Text></View> : null}
                    </View>
                  </View>
                  <Text style={styles.chev}>›</Text>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

export function CreateClubScreen({ navigation }: CreateProps) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [form, setForm] = useState({
    name: '', description: '', motto: '', city: '', countryCode: '',
    visibility: 'public' as 'public' | 'private',
    joinMode: 'open' as 'open' | 'approval',
    accent: 'gold',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    setError(null);
    if (form.name.trim().length < 3) { setError('Club name must be at least 3 characters.'); return; }
    setBusy(true);
    try {
      const data = await apiFetch<{ club: Club }>('/api/clubs', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim(),
          motto: form.motto.trim() || undefined,
          city: form.city.trim(),
          countryCode: form.countryCode.trim().toUpperCase() || undefined,
          accent: form.accent,
          visibility: form.visibility,
          joinMode: form.joinMode,
        }),
      });
      navigation.replace('ClubDetail', { slug: data.club.slug });
    } catch (e: any) {
      setError(e?.message || 'Could not create club.');
    } finally { setBusy(false); }
  }

  const field = (label: string, key: keyof typeof form, placeholder: string, multiline = false) => (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={form[key]}
        onChangeText={set(key)}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        style={[styles.input, multiline && styles.inputMulti]}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'auto'}
      />
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 8 }}><Text style={styles.backLink}>← Clubs</Text></Pressable>
          <Text style={styles.pageTitle}>Start a club</Text>
          <Text style={styles.pageSub}>Your room, your people, your rhythm.</Text>
          {error ? <View style={styles.errorBox}><Text style={styles.errorTextBox}>{error}</Text></View> : null}
          {field('CLUB NAME', 'name', 'e.g. Lagos Word Warriors')}
          {field('DESCRIPTION', 'description', 'What is this club about?', true)}
          {field('MOTTO (OPTIONAL)', 'motto', 'One line, big energy')}
          {field('CITY (OPTIONAL)', 'city', 'Lagos')}
          {field('COUNTRY CODE (OPTIONAL)', 'countryCode', 'NG')}
          <Text style={styles.label}>VISIBILITY</Text>
          <View style={styles.chipRow}>
            {([['public', 'Public'], ['private', 'Private']] as const).map(([k, label]) => (
              <Pressable key={k} style={[styles.pickChip, form.visibility === k && styles.pickChipOn]} onPress={() => setForm((f) => ({ ...f, visibility: k }))}>
                <Text style={[styles.pickChipText, form.visibility === k && styles.pickChipTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.label, { marginTop: 16 }]}>JOINING</Text>
          <View style={styles.chipRow}>
            {([['open', 'Open to all'], ['approval', 'By approval']] as const).map(([k, label]) => (
              <Pressable key={k} style={[styles.pickChip, form.joinMode === k && styles.pickChipOn]} onPress={() => setForm((f) => ({ ...f, joinMode: k }))}>
                <Text style={[styles.pickChipText, form.joinMode === k && styles.pickChipTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.label, { marginTop: 16 }]}>ACCENT</Text>
          <View style={styles.chipRow}>
            {Object.keys(ACCENT_COLORS).map((a) => (
              <Pressable key={a} style={[styles.accentChip, form.accent === a && styles.accentChipOn]} onPress={() => setForm((f) => ({ ...f, accent: a }))}>
                <View style={[styles.accentDot, { backgroundColor: ACCENT_COLORS[a] }]} />
                <Text style={styles.pickChipText}>{a}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={[styles.createCta, busy && styles.btnDisabled]} onPress={submit} disabled={busy}>
            {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.createCtaText}>CREATE CLUB</Text>}
          </Pressable>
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
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  createBtn: {
    backgroundColor: colors.gold, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge, marginTop: 4,
  },
  createBtnText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  segment: { flexDirection: 'row', gap: 2, borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginBottom: 14 },
  segmentBtn: { flex: 1, borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: colors.surface4 },
  segmentText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold },
  segmentTextActive: { color: colors.ink },
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginBottom: 12 },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 12 },

  clubCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.surface, padding: 14, marginBottom: 10,
  },
  clubLogo: { width: 58, height: 58, borderRadius: 14, backgroundColor: colors.surface3 },
  clubLogoFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  clubInitials: { fontSize: 18, fontFamily: fonts.extraBold },
  clubName: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold },
  clubMotto: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.medium, marginTop: 2 },
  clubDesc: { color: colors.ink3, fontSize: 13, fontFamily: fonts.regular, marginTop: 4, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 8, paddingVertical: 3 },
  chipGold: { backgroundColor: 'rgba(245,184,0,0.14)' },
  chipText: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.bold },
  chev: { color: colors.faint, fontSize: 26, marginTop: -4 },

  label: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.8, marginBottom: 8, marginTop: 14 },
  input: {
    backgroundColor: colors.rail, color: colors.ink, borderRadius: 10, borderWidth: 1,
    borderColor: colors.lineStrong, paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular,
  },
  inputMulti: { minHeight: 84 },
  pickChip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.surface2,
    borderWidth: 1, borderColor: colors.lineStrong,
  },
  pickChipOn: { backgroundColor: 'rgba(245,184,0,0.14)', borderColor: 'rgba(245,184,0,0.55)' },
  pickChipText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold, textTransform: 'capitalize' },
  pickChipTextOn: { color: colors.goldInk },
  accentChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9,
    borderRadius: 10, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.lineStrong, textTransform: 'capitalize',
  },
  accentChipOn: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.12)' },
  accentDot: { width: 10, height: 10, borderRadius: 5 },
  createCta: {
    marginTop: 24, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  createCtaText: { color: '#181715', fontSize: 14, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  btnDisabled: { opacity: 0.45 },
  errorBox: {
    backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 12, padding: 12, marginBottom: 12,
    borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)',
  },
  errorTextBox: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },
  });
}
