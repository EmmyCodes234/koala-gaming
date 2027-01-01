import React, { useCallback, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { CheckIcon } from '@/components/UiIcons';
import { Image as ExpoImage } from 'expo-image';

type Props = NativeStackScreenProps<RootStackParamList, 'ClubsList'>;
type CreateProps = NativeStackScreenProps<RootStackParamList, 'CreateClub'>;

export type ClubDefaults = {
  dictionary: string; minutesPerSide: number; incrementSec?: number;
  overtimeMinutes: number; challengeRule: string; rated: boolean; vegasScoring?: boolean;
};

export type Club = {
  id: string; slug: string; name: string; description: string; motto?: string;
  meetingRhythm?: string; city: string; countryCode?: string; accent: string;
  logoUrl?: string; visibility: string; joinMode: string;
  memberCount: number; myRole?: string; myStatus?: string; ownerHandle: string;
  defaults: ClubDefaults;
};

type AccentMeta = { ring: string; soft: string; text: string; badgeBg: string; badgeText: string; swatch: string };
const ACCENTS: Record<string, AccentMeta> = {
  gold: { ring: 'rgba(245,184,0,0.3)', soft: 'rgba(245,184,0,0.1)', text: '#f5c642', badgeBg: 'rgba(245,184,0,0.15)', badgeText: '#f5c642', swatch: '#f5b800' },
  emerald: { ring: 'rgba(34,153,104,0.3)', soft: 'rgba(34,153,104,0.1)', text: '#4ee2a4', badgeBg: 'rgba(34,153,104,0.15)', badgeText: '#4ee2a4', swatch: '#229968' },
  sky: { ring: 'rgba(59,120,168,0.3)', soft: 'rgba(59,120,168,0.1)', text: '#87b3d1', badgeBg: 'rgba(59,120,168,0.15)', badgeText: '#87b3d1', swatch: '#3b78a8' },
  crimson: { ring: 'rgba(224,62,82,0.3)', soft: 'rgba(224,62,82,0.1)', text: '#ff8a98', badgeBg: 'rgba(224,62,82,0.15)', badgeText: '#ff8a98', swatch: '#e03e52' },
  slate: { ring: 'rgba(255,255,255,0.1)', soft: '#21201d', text: '#f5f3ee', badgeBg: '#21201d', badgeText: '#9e998e', swatch: '#9e998e' },
};

function clubInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts.slice(0, 2).map((p) => p[0]).join('');
  return letters.toUpperCase().slice(0, 2) || 'K';
}

export function resolveClubLogo(club: Club): string | undefined {
  if (!club.logoUrl) return undefined;
  return club.logoUrl.startsWith('/') ? `${API_BASE}${club.logoUrl}` : club.logoUrl;
}

function Crest({ club, size = 48 }: { club: Club; size?: number }) {
  const a = ACCENTS[club.accent] ?? ACCENTS.gold;
  const logo = resolveClubLogo(club);
  const radius = size >= 64 ? 22 : 16;
  const [failed, setFailed] = useState(false);
  React.useEffect(() => { setFailed(false); }, [logo]);
  if (logo && !failed) {
    return (
      <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden', borderWidth: 1, borderColor: a.ring, backgroundColor: a.soft, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Text style={{ color: a.text, fontSize: Math.max(14, Math.round(size * 0.34)), fontFamily: fonts.extraBold }}>
          {clubInitials(club.name)}
        </Text>
        <ExpoImage
          source={{ uri: logo }}
          style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          recyclingKey={logo}
          onError={() => setFailed(true)}
        />
      </View>
    );
  }
  return (
    <View style={{
      width: size, height: size, borderRadius: radius, borderWidth: 1, borderColor: a.ring,
      backgroundColor: a.soft, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>
      <Text style={{ color: a.text, fontSize: Math.max(14, Math.round(size * 0.34)), fontFamily: fonts.extraBold }}>
        {clubInitials(club.name)}
      </Text>
    </View>
  );
}

export function ClubsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const bootAll = useMemo(() => getCachedApi<{ clubs: Club[] }>('/api/clubs'), []);
  const bootMine = useMemo(() => (user ? getCachedApi<{ clubs: Club[] }>('/api/clubs?mine=1') : null), [user?.id]);
  const [clubs, setClubs] = useState<Club[]>(() => bootAll?.clubs ?? []);
  const [myClubs, setMyClubs] = useState<Club[]>(() => bootMine?.clubs ?? []);
  const [loading, setLoading] = useState(() => !bootAll);

  const load = useCallback(async () => {
    const [all, mine] = await Promise.all([
      apiFetch<{ clubs: Club[] }>('/api/clubs').catch(() => ({ clubs: [] as Club[] })),
      user ? apiFetch<{ clubs: Club[] }>('/api/clubs?mine=1').catch(() => ({ clubs: [] as Club[] })) : Promise.resolve({ clubs: [] as Club[] }),
    ]);
    setClubs(all.clubs ?? []);
    setMyClubs(mine.clubs ?? []);
    setLoading(false);
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  const clubCard = (club: Club, mine: boolean) => {
    const a = ACCENTS[club.accent] ?? ACCENTS.gold;
    return (
      <Pressable
        key={club.id}
        style={({ pressed }) => [styles.clubCard, pressed && styles.clubCardPressed]}
        onPress={() => navigation.navigate('ClubDetail', { slug: club.slug })}
      >
        <View style={styles.clubCardTop}>
          <Crest club={club} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.clubNameRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={styles.clubName}>{club.name}</Text>
                <Text numberOfLines={1} style={styles.clubOwner}>
                  @{club.ownerHandle}{club.city ? ` · ${club.city}` : ''}
                </Text>
              </View>
              {mine ? (
                <View style={[styles.mineBadge, { backgroundColor: a.badgeBg }]}>
                  <Text style={[styles.mineBadgeText, { color: a.badgeText }]}>
                    {club.myStatus === 'pending' ? 'Pending' : 'Joined'}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        {club.motto ? (
          <Text numberOfLines={1} style={[styles.clubMotto, { marginTop: 12 }]}>“{club.motto}”</Text>
        ) : null}
        {club.description ? (
          <Text numberOfLines={2} style={[styles.clubDesc, { marginTop: club.motto ? 6 : 12 }]}>{club.description}</Text>
        ) : !club.motto ? (
          <Text style={[styles.clubDescFallback, { marginTop: 12 }]}>A club room for games that matter.</Text>
        ) : null}
        <View style={styles.clubChips}>
          <View style={styles.clubChip}><Text style={styles.clubChipText}>{club.memberCount} member{club.memberCount === 1 ? '' : 's'}</Text></View>
          <View style={styles.clubChip}><Text style={styles.clubChipText}>{club.defaults.dictionary}</Text></View>
          <View style={styles.clubChip}><Text style={styles.clubChipText}>{club.defaults.minutesPerSide}+{club.defaults.overtimeMinutes}</Text></View>
          {club.meetingRhythm ? (
            <View style={styles.clubChip}><Text style={styles.clubChipText}>{club.meetingRhythm}</Text></View>
          ) : null}
          {club.defaults.vegasScoring ? (
            <View style={[styles.clubChip, { backgroundColor: a.badgeBg }]}>
              <Text style={[styles.clubChipText, { color: a.badgeText }]}>Vegas</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <View style={styles.headerBlock}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>Community</Text>
              <Text style={styles.pageTitle}>Clubs</Text>
              <Text style={styles.pageSub}>
                A home for your Scrabble people. Meet in one room, play by your house rules, and make it yours.
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.createClubBtn, pressed && styles.btnPressed2]}
              onPress={() => navigation.navigate('CreateClub')}
            >
              <Text style={styles.createClubBtnText}>Create a club</Text>
            </Pressable>
          </View>

          {user && myClubs.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your clubs</Text>
              <View style={styles.cardsStack}>
                {myClubs.map((c) => clubCard(c, true))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Public clubs</Text>
            {loading ? (
              <View style={styles.loadingPanel}><Text style={styles.loadingText}>Loading clubs…</Text></View>
            ) : clubs.length === 0 ? (
              <View style={styles.emptyPanel}>
                <Text style={styles.emptyTitle}>No clubs yet</Text>
                <Text style={styles.emptySub}>Be the first to start one for your club night or friend group.</Text>
              </View>
            ) : (
              <View style={styles.cardsStack}>
                {clubs.map((c) => clubCard(c, myClubs.some((m) => m.id === c.id)))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const ACCENT_OPTIONS = [
  { id: 'gold', label: 'Gold' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'sky', label: 'Sky' },
  { id: 'crimson', label: 'Crimson' },
  { id: 'slate', label: 'Slate' },
] as const;

export function CreateClubScreen({ navigation }: CreateProps) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [motto, setMotto] = useState('');
  const [meetingRhythm, setMeetingRhythm] = useState('');
  const [city, setCity] = useState('');
  const [accent, setAccent] = useState<string>('gold');
  const [joinMode, setJoinMode] = useState<'open' | 'approval'>('open');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutesPerSide, setMinutesPerSide] = useState('15');
  const [overtimeMinutes, setOvertimeMinutes] = useState('5');
  const [challengeRule, setChallengeRule] = useState('double');
  const [rated, setRated] = useState(true);
  const [vegasScoring, setVegasScoring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!user || user.isGuest) {
      (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Signup');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await apiFetch<{ club: Club }>('/api/clubs', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          motto,
          meetingRhythm,
          city,
          accent,
          visibility,
          joinMode,
          defaults: {
            dictionary,
            minutesPerSide: Number(minutesPerSide) || 15,
            overtimeMinutes: Number(overtimeMinutes) || 0,
            challengeRule,
            rated,
            vegasScoring,
            incrementSec: 0,
          },
        }),
      });
      navigation.replace('ClubDetail', { slug: data.club.slug });
    } catch (e: any) {
      setError(e?.message || 'Could not create club.');
    } finally {
      setBusy(false);
    }
  }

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

  const optionRow = (label: string, value: string, options: Array<{ value: string; label: string }>, onPick: (v: string) => void) => (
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

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.columnNarrow}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
              <Text style={styles.backLink}>← Clubs</Text>
            </Pressable>
            <Text style={styles.eyebrow}>Clubs</Text>
            <Text style={styles.pageTitle}>Create a club</Text>
            <Text style={styles.pageSub}>
              A permanent room for your club night, team, or friend group. Give it a name your members will be proud of.
            </Text>

            <View style={styles.formCard}>
              {field('Club name', name, setName, { placeholder: 'Lagos Scrabble Club', maxLength: 60 })}
              {field('Motto (optional)', motto, setMotto, { placeholder: 'Play sharp. Play fair.', maxLength: 80 })}
              {field('Description', description, setDescription, { placeholder: 'Who the club is for, when you meet, and how you play.', maxLength: 500, multiline: true })}
              {field('Meeting rhythm (optional)', meetingRhythm, setMeetingRhythm, { placeholder: 'Tuesdays 7pm', maxLength: 60 })}
              {field('City (optional)', city, setCity, { placeholder: 'Lagos', maxLength: 60 })}

              <View>
                <Text style={styles.fieldLabel}>Club colour</Text>
                <View style={styles.accentRow}>
                  {ACCENT_OPTIONS.map((a) => {
                    const active = accent === a.id;
                    return (
                      <Pressable
                        key={a.id}
                        onPress={() => setAccent(a.id)}
                        style={[styles.accentChip, active ? styles.accentChipActive : styles.accentChipIdle]}
                      >
                        <View style={[styles.accentDot, { backgroundColor: ACCENTS[a.id].swatch }]} />
                        <Text style={[styles.accentChipText, active ? styles.accentChipTextActive : styles.accentChipTextMuted]}>{a.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {optionRow('Join mode', joinMode, [
                { value: 'open', label: 'Open — anyone can join' },
                { value: 'approval', label: 'Approval — director accepts requests' },
              ], (v) => setJoinMode(v as 'open' | 'approval'))}

              {optionRow('Visibility', visibility, [
                { value: 'public', label: 'Public — visible in club list' },
                { value: 'private', label: 'Private — link only' },
              ], (v) => setVisibility(v as 'public' | 'private'))}

              {optionRow('Dictionary', dictionary, [
                { value: 'CSW24', label: 'CSW24' },
                { value: 'NWL23', label: 'NWL23' },
              ], (v) => setDictionary(v as 'CSW24' | 'NWL23'))}

              <View style={styles.rulesBox}>
                <Text style={styles.rulesBoxTitle}>Default table rules</Text>
                <View style={styles.rulesRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Minutes</Text>
                    <TextInput
                      value={minutesPerSide}
                      onChangeText={(v) => setMinutesPerSide(v.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      style={styles.input}
                      accessibilityLabel="Minutes per side"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Overtime (min)</Text>
                    <TextInput
                      value={overtimeMinutes}
                      onChangeText={(v) => setOvertimeMinutes(v.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      style={styles.input}
                      accessibilityLabel="Overtime minutes"
                    />
                  </View>
                </View>
                {optionRow('Challenge', challengeRule, [
                  { value: 'double', label: 'Double' },
                  { value: 'five', label: '5-point' },
                  { value: 'single', label: 'Single' },
                  { value: 'void', label: 'Void' },
                ], setChallengeRule)}
                <View style={styles.checkboxPair}>
                  {checkboxRow('Rated', rated, () => setRated((v) => !v))}
                  {checkboxRow('Vegas scoring', vegasScoring, () => setVegasScoring((v) => !v))}
                </View>
              </View>

              {error ? (
                <View style={styles.errorBox}><Text style={styles.errorBoxText}>{error}</Text></View>
              ) : null}

              <View style={styles.submitRow}>
                <Pressable
                  style={({ pressed }) => [styles.submitBtn, (busy || pressed) && styles.btnBusy]}
                  onPress={() => void submit()}
                  disabled={busy}
                >
                  <Text style={styles.submitBtnText}>{busy ? 'Creating…' : 'Create club'}</Text>
                </Pressable>
                <Text style={styles.submitNote}>You’ll be the club owner. You can add a crest after creating it.</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  columnNarrow: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  btnPressed2: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  btnBusy: { opacity: 0.6 },

  eyebrow: { color: colors.muted2, fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 1.8, textTransform: 'uppercase' },
  pageTitle: { color: colors.ink, fontSize: 34, fontFamily: fonts.extraBold, letterSpacing: -1, lineHeight: 36, marginTop: 8 },
  pageSub: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular, lineHeight: 21, marginTop: 12, maxWidth: 620 },
  headerBlock: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  createClubBtn: {
    minHeight: 42, borderRadius: 12, backgroundColor: colors.gold, paddingHorizontal: 16,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  createClubBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },

  section: { marginTop: 32 },
  sectionTitle: { color: colors.muted2, fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.9, textTransform: 'uppercase' },
  cardsStack: { gap: 12, marginTop: 12 },
  loadingPanel: { marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 24 },
  loadingText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
  emptyPanel: { marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 32, alignItems: 'center' },
  emptyTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.bold },
  emptySub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 8, textAlign: 'center' },

  clubCard: { borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16 },
  clubCardPressed: { borderColor: colors.lineStrong, backgroundColor: colors.surface2 },
  clubCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  clubNameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  clubName: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  clubOwner: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginTop: 2 },
  mineBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, flexShrink: 0 },
  mineBadgeText: { fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.8, textTransform: 'uppercase' },
  clubMotto: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.medium, fontStyle: 'italic' },
  clubDesc: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19 },
  clubDescFallback: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular },
  clubChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  clubChip: { borderRadius: 999, backgroundColor: colors.rail, paddingHorizontal: 8, paddingVertical: 4 },
  clubChipText: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },

  backRow: { alignSelf: 'flex-start', marginBottom: 10, minHeight: 32, justifyContent: 'center' },
  backLink: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  formCard: { marginTop: 24, gap: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  fieldLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
  input: {
    width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.app,
    paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  inputMulti: { minHeight: 104 },
  accentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accentChip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  accentChipActive: { borderColor: colors.lineStrong, backgroundColor: colors.rail },
  accentChipIdle: { borderColor: colors.line, backgroundColor: colors.surface },
  accentDot: { width: 14, height: 14, borderRadius: 7 },
  accentChipText: { fontSize: 12, fontFamily: fonts.bold },
  accentChipTextActive: { color: colors.ink },
  accentChipTextMuted: { color: colors.muted },
  optionList: { gap: 8 },
  optionRow: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 11 },
  optionRowActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
  optionRowText: { fontSize: 13, fontFamily: fonts.bold },
  optionRowTextActive: { color: colors.ink },
  optionRowTextMuted: { color: colors.muted },
  rulesBox: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 16, gap: 16 },
  rulesBoxTitle: { color: colors.muted2, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 0.9, textTransform: 'uppercase' },
  rulesRow: { flexDirection: 'row', gap: 16 },
  checkboxPair: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  checkbox: {
    width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  checkboxTick: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold, lineHeight: 14 },
  checkboxLabel: { color: colors.ink, fontSize: 13, fontFamily: fonts.medium },
  errorBox: {
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 8,
  },
  errorBoxText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19 },
  submitRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  submitBtn: {
    minHeight: 42, borderRadius: 12, backgroundColor: colors.gold, paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  submitBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },
  submitNote: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, flex: 1, minWidth: 180 },
  });
}
