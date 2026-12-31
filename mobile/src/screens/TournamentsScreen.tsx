import React, { useCallback, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';

type Props = NativeStackScreenProps<RootStackParamList, 'Tournaments'>;

export type Tournament = {
  id: string; slug: string; name: string; description?: string;
  kind: string; where: string; visibility: string; status: string; rated: boolean;
  hostName: string; startsAt: number; capacity: number; currentRound: number; totalRounds: number;
  clubName?: string; clubSlug?: string;
  rules?: { dictionary?: string; minutesPerSide?: number; challengeRule?: string };
};

type Noticeboard = {
  nextUp: { tournamentName: string; line: string; slug: string; ctaLabel: string } | null;
  yourEvents: Tournament[];
  onNow: Tournament[];
  tonight: Tournament[];
  thisWeek: Tournament[];
  later: Tournament[];
  recentFinished: Tournament[];
  entryCounts: Record<string, number>;
};

function fmtWhen(ts: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `Today ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} ${time}`;
}

function kindLabel(kind: string): string {
  return kind === 'round_robin' ? 'Round robin' : kind === 'arena' ? 'Arena' : 'Swiss';
}

export function TournamentsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [data, setData] = useState<Noticeboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<Noticeboard>('/api/tournaments');
      setData(res);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load tournaments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => { void load(); }, [load]),
  );

  const eventRow = (t: Tournament) => (
    <Pressable key={t.id} style={styles.eventCard} onPress={() => navigation.navigate('TournamentDetail', { slug: t.slug })}>
      <View style={styles.eventTop}>
        <Text numberOfLines={1} style={styles.eventName}>{t.name}</Text>
        <View style={[styles.statusChip, t.status === 'live' && styles.statusChipLive]}>
          <Text style={[styles.statusChipText, t.status === 'live' && { color: colors.crimsonInk }]}>{t.status}</Text>
        </View>
      </View>
      <Text style={styles.eventMeta}>
        {fmtWhen(t.startsAt)} · {kindLabel(t.kind)} · {t.where === 'in_person' ? 'In person' : t.where === 'hybrid' ? 'Hybrid' : 'Online'}
        {t.rules?.dictionary ? ` · ${t.rules.dictionary}` : ''}
      </Text>
      <Text style={styles.eventMeta}>
        {data?.entryCounts[t.id] ?? 0} entered{t.capacity > 0 ? ` of ${t.capacity}` : ''}
        {t.currentRound > 0 ? ` · Round ${t.currentRound}/${t.totalRounds}` : ''}
        {t.rated ? ' · Rated' : ' · Casual'}
        {t.clubName ? ` · ${t.clubName}` : ''}
      </Text>
      <Text style={styles.eventHost}>Hosted by {t.hostName}</Text>
    </Pressable>
  );

  const section = (title: string, items: Tournament[] | undefined) =>
    items && items.length > 0 ? (
      <View style={styles.section} key={title}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {items.map(eventRow)}
      </View>
    ) : null;

  const hasAny = data && [data.yourEvents, data.onNow, data.tonight, data.thisWeek, data.later, data.recentFinished].some((arr) => arr.length > 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 8 }}><Text style={styles.backLink}>← Back</Text></Pressable>
          <Text style={styles.pageTitle}>Tournaments</Text>
          <Text style={styles.pageSub}>Swiss nights, club events, and championships.</Text>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {loading && !data ? (
            <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>
          ) : (
            <>
              {data?.nextUp ? (
                <Pressable style={styles.nextUpCard} onPress={() => navigation.navigate('TournamentDetail', { slug: data.nextUp!.slug })}>
                  <Text style={styles.nextUpEyebrow}>UP NEXT</Text>
                  <Text style={styles.nextUpTitle}>{data.nextUp.tournamentName}</Text>
                  <Text style={styles.nextUpLine}>{data.nextUp.line}</Text>
                  <Text style={styles.nextUpCta}>{data.nextUp.ctaLabel} →</Text>
                </Pressable>
              ) : null}
              {!hasAny ? <Text style={styles.emptyText}>Nothing scheduled right now.</Text> : null}
              {section('Your events', data?.yourEvents)}
              {section('Live now', data?.onNow)}
              {section('Tonight', data?.tonight)}
              {section('This week', data?.thisWeek)}
              {section('Later', data?.later)}
              {section('Recently finished', data?.recentFinished)}
            </>
          )}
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
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, marginBottom: 12 },
  emptyText: { color: colors.muted2, fontSize: 13, fontFamily: fonts.regular, paddingVertical: 12 },
  section: { marginTop: 18 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginBottom: 10 },

  nextUpCard: {
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,0,0.35)',
    backgroundColor: colors.surface, padding: 16, marginBottom: 14,
  },
  nextUpEyebrow: { color: colors.gold, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 1.4 },
  nextUpTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, marginTop: 4 },
  nextUpLine: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
  nextUpCta: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, marginTop: 8 },

  eventCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    padding: 14, marginBottom: 10,
  },
  eventTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eventName: { flex: 1, color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold },
  statusChip: { borderRadius: 6, backgroundColor: colors.surface3, paddingHorizontal: 7, paddingVertical: 3 },
  statusChipLive: { backgroundColor: 'rgba(224,62,82,0.15)' },
  statusChipText: { color: colors.ink2, fontSize: 10, fontFamily: fonts.extraBold, textTransform: 'uppercase' },
  eventMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 4 },
  eventHost: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, marginTop: 4 },
  });
}
