import React, { useCallback, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { KoalaButton } from '@/components/KoalaButton';
import { ClubhouseArt, SearchGlyph } from '@/components/ClubGlyphs';
import { ArrowRightIcon, ClockTileIcon, XIcon } from '@/components/TileIcons';
import { LockIcon } from '@/components/UiIcons';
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
  const radius = size >= 64 ? 20 : 15;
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
  const [query, setQuery] = useState('');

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

  const filteredClubs = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return clubs;
    return clubs.filter((c) =>
      [c.name, c.city, c.ownerHandle, c.motto, c.description, c.meetingRhythm, c.defaults.dictionary]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term)),
    );
  }, [clubs, query]);

  const clubCard = (club: Club, mine: boolean) => {
    const a = ACCENTS[club.accent] ?? ACCENTS.gold;
    return (
      <Pressable
        key={club.id}
        style={({ pressed }) => [styles.clubCard, pressed && styles.clubCardPressed]}
        onPress={() => navigation.navigate('ClubDetail', { slug: club.slug })}
      >
        <View style={styles.clubCardTop}>
          <Crest club={club} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.clubNameRow}>
              <Text numberOfLines={1} style={styles.clubName}>{club.name}</Text>
              {mine ? (
                <View style={[styles.statusPill, { backgroundColor: a.badgeBg }]}>
                  <View style={[styles.statusDot, { backgroundColor: a.badgeText }]} />
                  <Text style={[styles.statusPillText, { color: a.badgeText }]}>
                    {club.myStatus === 'pending' ? 'Pending' : 'Joined'}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={styles.clubOwner}>
              @{club.ownerHandle}{club.city ? ` · ${club.city}` : ''}
            </Text>
          </View>
        </View>

        {club.motto ? (
          <View style={styles.mottoNote}>
            <Text style={styles.mottoMark}>“</Text>
            <Text numberOfLines={2} style={styles.mottoText}>{club.motto}</Text>
          </View>
        ) : null}

        {club.description ? (
          <Text numberOfLines={2} style={styles.clubDesc}>{club.description}</Text>
        ) : !club.motto ? (
          <Text style={styles.clubDescFallback}>A club room for games that matter.</Text>
        ) : null}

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
                <Text style={[styles.vegasTagText, { color: a.badgeText }]}>Vegas</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.statBar}>
          <View style={styles.statCell}>
            <Text style={styles.statValue}>{club.memberCount}</Text>
            <Text style={styles.statLabel}>member{club.memberCount === 1 ? '' : 's'}</Text>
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
      </Pressable>
    );
  };

  const skeletonCard = (key: number) => (
    <View key={key} style={styles.clubCard}>
      <View style={styles.clubCardTop}>
        <View style={styles.skeletonCrest} />
        <View style={{ flex: 1, gap: 8, paddingTop: 4 }}>
          <View style={[styles.skeletonBar, { width: '56%' }]} />
          <View style={[styles.skeletonBar, { width: '36%' }]} />
        </View>
      </View>
      <View style={styles.skeletonNote} />
      <View style={[styles.skeletonBar, { width: '86%', marginTop: 12 }]} />
      <View style={styles.statBar}>
        <View style={styles.statCell}><View style={[styles.skeletonBar, { width: 36 }]} /></View>
        <View style={styles.statDivider} />
        <View style={styles.statCell}><View style={[styles.skeletonBar, { width: 44 }]} /></View>
        <View style={styles.statDivider} />
        <View style={styles.statCell}><View style={[styles.skeletonBar, { width: 40 }]} /></View>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>

          {/* Masthead */}
          <View style={styles.masthead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.kickerRow}>
                <View style={styles.kickerDot} />
                <Text style={styles.kicker}>The clubhouse</Text>
              </View>
              <Text style={styles.pageTitle}>Clubs</Text>
              <Text style={styles.pageSub}>
                A home for your Scrabble people — house rules, club nights, and a table that&apos;s yours.
              </Text>
            </View>
            <KoalaButton
              label="New club"
              compact
              onPress={() => navigation.navigate('CreateClub')}
              style={styles.newClubBtn}
            />
          </View>

          {user && myClubs.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Your clubs</Text>
                <View style={styles.countPill}><Text style={styles.countText}>{myClubs.length}</Text></View>
              </View>
              <View style={styles.stack}>
                {myClubs.map((c) => clubCard(c, true))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>{user && myClubs.length > 0 ? 'Discover clubs' : 'Public clubs'}</Text>
              {!loading && clubs.length > 0 ? (
                <View style={styles.countPill}><Text style={styles.countText}>{clubs.length}</Text></View>
              ) : null}
            </View>

            {!loading && clubs.length > 0 ? (
              <View style={styles.searchBox}>
                <SearchGlyph size={15} color={colors.muted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search clubs, cities, word lists"
                  placeholderTextColor={colors.muted2}
                  style={styles.searchInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Search clubs"
                />
                {query ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                    <XIcon size={12} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {loading ? (
              <View style={styles.stack}>{[0, 1, 2].map(skeletonCard)}</View>
            ) : clubs.length === 0 ? (
              <View style={styles.emptyCard}>
                <ClubhouseArt width={176} height={127} />
                <Text style={styles.emptyTitle}>No clubs yet</Text>
                <Text style={styles.emptySub}>
                  Start one for your club night or friend group. A name, a motto and a few house rules is all it takes.
                </Text>
                <View style={styles.emptyCta}>
                  <KoalaButton
                    label="Create the first club"
                    variant="secondary"
                    compact
                    onPress={() => navigation.navigate('CreateClub')}
                  />
                </View>
              </View>
            ) : filteredClubs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No clubs match “{query.trim()}”</Text>
                <Text style={styles.emptySub}>Try a club name, a city, or a word list like CSW24.</Text>
                <Pressable onPress={() => setQuery('')} hitSlop={8} style={styles.emptyLinkWrap}>
                  <Text style={styles.emptyLink}>Clear search</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.stack}>
                {filteredClubs.map((c) => clubCard(c, myClubs.some((m) => m.id === c.id)))}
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

const CHALLENGE_CHOICES = [
  { value: 'double', label: 'Double' },
  { value: 'five', label: '5-point' },
  { value: 'single', label: 'Single' },
  { value: 'void', label: 'Void' },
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

  const choiceTile = (title: string, hint: string, active: boolean, onPress: () => void) => (
    <Pressable
      style={[styles.choiceTile, active && styles.choiceTileActive]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={active ? { selected: true } : {}}
    >
      <View style={styles.choiceTileTop}>
        <Text style={[styles.choiceTileTitle, active && styles.choiceTileTitleActive]}>{title}</Text>
        <View style={[styles.choiceRadio, active && styles.choiceRadioOn]}>
          {active ? <View style={styles.choiceRadioDot} /> : null}
        </View>
      </View>
      <Text style={styles.choiceTileHint}>{hint}</Text>
    </Pressable>
  );

  const toggleRow = (label: string, hint: string, checked: boolean, onToggle: () => void) => (
    <Pressable style={styles.toggleRow} onPress={onToggle} accessibilityRole="switch" accessibilityState={{ checked }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleHint}>{hint}</Text>
      </View>
      <View style={[styles.switchTrack, checked && styles.switchTrackOn]}>
        <View style={[styles.switchKnob, checked && styles.switchKnobOn]} />
      </View>
    </Pressable>
  );

  const accentMeta = ACCENTS[accent] ?? ACCENTS.gold;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.column}>

            <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backPill}>
              <View style={{ transform: [{ rotate: '180deg' }] }}>
                <ArrowRightIcon size={12} color={colors.ink2} />
              </View>
              <Text style={styles.backPillText}>Clubs</Text>
            </Pressable>

            <View style={styles.kickerRow}>
              <View style={styles.kickerDot} />
              <Text style={styles.kicker}>Start a clubhouse</Text>
            </View>
            <Text style={styles.pageTitle}>Create a club</Text>
            <Text style={styles.pageSub}>
              A permanent room for your club night, team, or friend group. Give it a name your members will be proud of.
            </Text>

            {/* Live preview */}
            <Text style={styles.previewLabel}>Live preview</Text>
            <View style={[styles.previewCard, { borderColor: accentMeta.ring }]}>
              <View style={styles.clubCardTop}>
                <View style={[styles.previewCrest, { backgroundColor: accentMeta.soft, borderColor: accentMeta.ring }]}>
                  <Text style={[styles.previewCrestText, { color: accentMeta.text }]}>
                    {clubInitials(name.trim() || 'Your club')}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={styles.clubName}>{name.trim() || 'Your club name'}</Text>
                  <Text numberOfLines={1} style={styles.clubOwner}>
                    @{user?.handle ?? 'you'}{city.trim() ? ` · ${city.trim()}` : ''}
                  </Text>
                </View>
              </View>
              <View style={styles.mottoNote}>
                <Text style={styles.mottoMark}>“</Text>
                <Text numberOfLines={2} style={[styles.mottoText, !motto.trim() && styles.mottoPlaceholder]}>
                  {motto.trim() || 'Play sharp. Play fair.'}
                </Text>
              </View>
              {meetingRhythm.trim() ? (
                <View style={styles.tagRow}>
                  <View style={styles.tag}>
                    <ClockTileIcon size={12} color={colors.muted2} />
                    <Text style={styles.tagText}>{meetingRhythm.trim()}</Text>
                  </View>
                </View>
              ) : null}
              <View style={styles.statBar}>
                <View style={styles.statCell}>
                  <Text style={styles.statValue}>1</Text>
                  <Text style={styles.statLabel}>member</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statValue}>{dictionary}</Text>
                  <Text style={styles.statLabel}>word list</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statValue}>
                    {minutesPerSide || '0'}<Text style={styles.statValueUnit}> +{overtimeMinutes || '0'}</Text>
                  </Text>
                  <Text style={styles.statLabel}>minutes</Text>
                </View>
              </View>
            </View>

            {/* The basics */}
            <View style={styles.formCard}>
              <Text style={styles.formSectionTitle}>The basics</Text>
              {field('Club name', name, setName, { placeholder: 'Lagos Scrabble Club', maxLength: 60 })}
              {field('Motto (optional)', motto, setMotto, { placeholder: 'Play sharp. Play fair.', maxLength: 80 })}
              {field('Description', description, setDescription, { placeholder: 'Who the club is for, when you meet, and how you play.', maxLength: 500, multiline: true })}
              {field('Meeting rhythm (optional)', meetingRhythm, setMeetingRhythm, { placeholder: 'Tuesdays 7pm', maxLength: 60 })}
              {field('City (optional)', city, setCity, { placeholder: 'Lagos', maxLength: 60 })}
            </View>

            {/* Identity */}
            <View style={styles.formCard}>
              <Text style={styles.formSectionTitle}>Identity</Text>

              <View>
                <Text style={styles.fieldLabel}>Club colour</Text>
                <View style={styles.accentRow}>
                  {ACCENT_OPTIONS.map((opt) => {
                    const meta = ACCENTS[opt.id];
                    const active = accent === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setAccent(opt.id)}
                        style={[styles.accentChip, active && { borderColor: meta.swatch, backgroundColor: meta.badgeBg }]}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <View style={[styles.accentDot, { backgroundColor: meta.swatch }]} />
                        <Text style={[styles.accentChipText, active && styles.accentChipTextActive]}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={styles.fieldLabel}>Who can join</Text>
                <View style={styles.choiceRow}>
                  {choiceTile('Open', 'Anyone can walk in', joinMode === 'open', () => setJoinMode('open'))}
                  {choiceTile('Approval', 'Directors approve', joinMode === 'approval', () => setJoinMode('approval'))}
                </View>
              </View>

              <View>
                <Text style={styles.fieldLabel}>Visibility</Text>
                <View style={styles.choiceRow}>
                  {choiceTile('Public', 'Listed for everyone', visibility === 'public', () => setVisibility('public'))}
                  {choiceTile('Private', 'Invite link only', visibility === 'private', () => setVisibility('private'))}
                </View>
              </View>

              <View>
                <Text style={styles.fieldLabel}>Word list</Text>
                <View style={styles.segTrack}>
                  {(['CSW24', 'NWL23'] as const).map((d) => {
                    const active = dictionary === d;
                    return (
                      <Pressable
                        key={d}
                        style={[styles.segCell, active && styles.segCellActive]}
                        onPress={() => setDictionary(d)}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.segText, active && styles.segTextActive]}>{d}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* House rules */}
            <View style={styles.formCard}>
              <Text style={styles.formSectionTitle}>House rules</Text>
              <View style={styles.rulesRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Minutes per side</Text>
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

              <View>
                <Text style={styles.fieldLabel}>Challenge rule</Text>
                <View style={styles.chipWrap}>
                  {CHALLENGE_CHOICES.map((c) => {
                    const active = challengeRule === c.value;
                    return (
                      <Pressable
                        key={c.value}
                        style={[styles.ruleChip, active && styles.ruleChipActive]}
                        onPress={() => setChallengeRule(c.value)}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <Text style={[styles.ruleChipText, active && styles.ruleChipTextActive]}>{c.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.toggleList}>
                {toggleRow('Rated games', 'Club results count toward ratings', rated, () => setRated((v) => !v))}
                {toggleRow('Vegas scoring', 'Allow staked Vegas tables in the club', vegasScoring, () => setVegasScoring((v) => !v))}
              </View>
            </View>

            {error ? (
              <View style={styles.errorBox}><Text style={styles.errorBoxText}>{error}</Text></View>
            ) : null}

            <View style={styles.submitBlock}>
              <KoalaButton
                label={busy ? 'Creating…' : 'Create club'}
                onPress={() => void submit()}
                loading={busy}
                disabled={busy}
              />
              <Text style={styles.submitNote}>
                You&apos;ll be the club owner. You can add a crest after creating it.
              </Text>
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 44 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },

  // ---- Masthead ----
  masthead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  kickerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  kicker: { color: colors.ink3, fontSize: 13, fontFamily: fonts.bold, letterSpacing: 0.1 },
  pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.7, lineHeight: 35 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 6, maxWidth: 310 },
  newClubBtn: { width: 110, marginTop: 2 },

  // ---- Sections ----
  section: { marginBottom: 26 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 2 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
  countPill: { borderRadius: 999, backgroundColor: colors.wash, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  stack: { gap: 12 },

  // ---- Search ----
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44,
    borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 12, marginBottom: 12,
  },
  searchInput: { flex: 1, color: colors.ink, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 8 },

  // ---- Club card ----
  clubCard: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3,
  },
  clubCardPressed: { transform: [{ translateY: 1 }], opacity: 0.96 },
  clubCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clubNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clubName: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.25, flexShrink: 1 },
  clubOwner: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, marginTop: 2 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3, flexShrink: 0,
  },
  statusDot: { width: 5, height: 5, borderRadius: 2.5 },
  statusPillText: { fontSize: 10.5, fontFamily: fonts.extraBold, letterSpacing: 0.2 },

  // Cream motto note (shared with Create preview)
  mottoNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 2, marginTop: 12,
    backgroundColor: '#fbf9f4', borderRadius: 12, borderTopLeftRadius: 5,
    borderWidth: 1, borderColor: 'rgba(35,31,26,0.10)',
    paddingHorizontal: 11, paddingVertical: 8,
    shadowColor: '#000000', shadowOpacity: 0.10, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  mottoMark: {
    color: '#b88600', fontSize: 19, fontFamily: fonts.extraBold, lineHeight: 19, marginTop: 1, marginRight: 3,
  },
  mottoText: { flex: 1, color: '#3a332a', fontSize: 12.5, fontFamily: fonts.bold, fontStyle: 'italic', lineHeight: 17.5 },
  mottoPlaceholder: { color: '#8a8072' },

  clubDesc: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18.5, marginTop: 10 },
  clubDescFallback: { color: colors.muted2, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 10 },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 10 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tagText: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.medium },
  vegasTag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  vegasTagText: { fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.4 },

  // Stat strip (shared with Create preview)
  statBar: {
    flexDirection: 'row', alignItems: 'stretch', marginTop: 14,
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingVertical: 9,
  },
  statCell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  statDivider: { width: 1, backgroundColor: colors.line, marginVertical: 2 },
  statValue: { color: colors.ink, fontSize: 14.5, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], letterSpacing: -0.2 },
  statValueUnit: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  statLabel: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium, marginTop: 1 },

  // ---- Empty states ----
  emptyCard: {
    alignItems: 'center', borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, paddingHorizontal: 24, paddingVertical: 28,
    shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3,
  },
  emptyTitle: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.2, marginTop: 14, textAlign: 'center' },
  emptySub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 19, marginTop: 6, textAlign: 'center', maxWidth: 300 },
  emptyCta: { marginTop: 16, width: 220 },
  emptyLinkWrap: { marginTop: 12, paddingHorizontal: 12, paddingVertical: 4 },
  emptyLink: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold },

  // ---- Skeletons ----
  skeletonCrest: { width: 52, height: 52, borderRadius: 15, backgroundColor: colors.surface3 },
  skeletonBar: { height: 10, borderRadius: 5, backgroundColor: colors.surface3 },
  skeletonNote: { height: 34, borderRadius: 12, backgroundColor: colors.surface2, marginTop: 12 },

  // ---- Create club ----
  backPill: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5,
    minHeight: 34, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
    paddingHorizontal: 11, marginBottom: 14,
  },
  backPillText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },

  previewLabel: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.extraBold, letterSpacing: 0.3, marginTop: 18, marginBottom: 8, paddingHorizontal: 2 },
  previewCard: {
    borderRadius: 18, borderWidth: 1, backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3,
  },
  previewCrest: { width: 52, height: 52, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  previewCrestText: { fontSize: 18, fontFamily: fonts.extraBold, letterSpacing: -0.3 },

  formCard: {
    marginTop: 16, gap: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  formSectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
  fieldLabel: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
  input: {
    width: '100%', borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 11, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  inputMulti: { minHeight: 100 },

  accentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accentChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, borderWidth: 1,
    borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8,
  },
  accentDot: { width: 13, height: 13, borderRadius: 6.5 },
  accentChipText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  accentChipTextActive: { color: colors.ink },

  choiceRow: { flexDirection: 'row', gap: 10 },
  choiceTile: {
    flex: 1, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail, padding: 12,
  },
  choiceTileActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.06)' },
  choiceTileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  choiceTileTitle: { color: colors.ink2, fontSize: 13, fontFamily: fonts.extraBold, flexShrink: 1 },
  choiceTileTitleActive: { color: colors.ink },
  choiceTileHint: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 15, marginTop: 4 },
  choiceRadio: {
    width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.lineStrong,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
  },
  choiceRadioOn: { borderColor: colors.gold, backgroundColor: colors.gold },
  choiceRadioDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#181715' },

  segTrack: { flexDirection: 'row', gap: 2, borderRadius: 12, backgroundColor: colors.rail, padding: 4 },
  segCell: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segCellActive: { backgroundColor: colors.surface4 },
  segText: { color: colors.muted2, fontSize: 12.5, fontFamily: fonts.bold },
  segTextActive: { color: colors.ink },

  rulesRow: { flexDirection: 'row', gap: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ruleChip: {
    minHeight: 38, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.rail, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  ruleChipActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.10)' },
  ruleChipText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  ruleChipTextActive: { color: colors.ink },

  toggleList: { gap: 10 },
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 11,
  },
  toggleLabel: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  toggleHint: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 15, marginTop: 2 },
  switchTrack: {
    width: 42, height: 26, borderRadius: 13, backgroundColor: colors.surface3, borderWidth: 1,
    borderColor: colors.lineStrong, padding: 2, justifyContent: 'center',
  },
  switchTrackOn: { backgroundColor: colors.gold, borderColor: colors.goldEdge },
  switchKnob: {
    width: 20, height: 20, borderRadius: 10, backgroundColor: colors.muted,
    shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
  },
  switchKnobOn: { backgroundColor: '#181715', transform: [{ translateX: 16 }] },

  errorBox: {
    marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
  },
  errorBoxText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19 },
  submitBlock: { marginTop: 18, gap: 10 },
  submitNote: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center' },
  });
}
