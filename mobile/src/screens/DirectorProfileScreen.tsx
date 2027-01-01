import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, getCachedApi } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { formatEventStateWord } from '@/lib/tournaments';

type Props = NativeStackScreenProps<RootStackParamList, 'DirectorProfile'>;

interface DirectorPublicRecord {
  handle: string;
  name: string;
  avatarUrl: string;
  eventsRun: number;
  completedCount: number;
  completionRatePct: number;
  averageFillPct: number;
  correctionsCount: number;
  disputesCount: number;
  pastEvents: Array<{
    id: string;
    slug: string;
    name: string;
    status: string;
    startsAt: number;
    playerCount: number;
    rated: boolean;
  }>;
}

export function DirectorProfileScreen({ navigation, route }: Props) {
  const { handle } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const boot = useMemo(
    () => getCachedApi<{ record?: DirectorPublicRecord }>(`/api/directors/${encodeURIComponent(handle)}`),
    [handle],
  );
  const [record, setRecord] = useState<DirectorPublicRecord | null>(() => boot?.record ?? null);
  const [loading, setLoading] = useState(() => !boot?.record);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ record?: DirectorPublicRecord }>(
        `/api/directors/${encodeURIComponent(handle)}`,
      );
      if (data.record) setRecord(data.record);
    } catch {
      // leave null -> not found state
    } finally {
      setLoading(false);
    }
  }, [handle]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !record) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading director record…</Text>
      </View>
    );
  }

  if (!record) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.centerTitle}>Director not found</Text>
        <Pressable style={styles.amberBtn} onPress={() => navigation.navigate('Tournaments')}>
          <Text style={styles.amberBtnText}>Back to noticeboard</Text>
        </Pressable>
      </View>
    );
  }

  const stats: Array<{ label: string; value: string }> = [
    { label: 'Events run', value: String(record.eventsRun) },
    { label: 'Completion', value: record.eventsRun > 0 ? `${record.completionRatePct}%` : ', ' },
    { label: 'Average fill', value: record.eventsRun > 0 ? `${record.averageFillPct}%` : ', ' },
    { label: 'Corrections · Disputes', value: `${record.correctionsCount} · ${record.disputesCount}` },
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Noticeboard</Text>
          </Pressable>

          <Text style={styles.pageTitle}>{record.name}</Text>
          <Text style={styles.pageSub}>
            @{record.handle} · {record.eventsRun === 0
              ? 'New host · 0 events'
              : `${record.eventsRun} event${record.eventsRun === 1 ? '' : 's'} run`}
          </Text>

          <View style={styles.statsPanel}>
            <PlayerAvatar src={record.avatarUrl} name={record.name} size={48} />
            <View style={styles.statsGrid}>
              {stats.map((s) => (
                <View key={s.label} style={styles.statCell}>
                  <Text style={styles.statLabel}>{s.label}</Text>
                  <Text style={styles.statValue}>{s.value}</Text>
                </View>
              ))}
            </View>
          </View>

          <Text style={styles.sectionLabel}>Past &amp; upcoming events</Text>
          {record.pastEvents.length === 0 ? (
            <View style={styles.simplePanel}>
              <Text style={styles.simplePanelText}>New host · 0 public events yet.</Text>
            </View>
          ) : (
            <View style={styles.eventsPanel}>
              {record.pastEvents.map((ev) => (
                <View key={ev.id} style={styles.eventRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.eventName}>{ev.name}</Text>
                    <Text style={styles.eventMeta}>
                      {new Date(ev.startsAt).toLocaleDateString()} · {ev.playerCount} players ·{' '}
                      {formatEventStateWord(ev.status as any)} · {ev.rated ? 'Rated' : 'Casual'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Pressable
                      style={styles.eventBtn}
                      onPress={() => navigation.navigate('TournamentDetail', { slug: ev.slug })}
                    >
                      <Text style={styles.eventBtnText}>Room</Text>
                    </Pressable>
                    {ev.status === 'final' || ev.status === 'archived' ? (
                      <Pressable
                        style={styles.eventBtn}
                        onPress={() => navigation.navigate('TournamentReport', { slug: ev.slug })}
                      >
                        <Text style={styles.eventBtnText}>Report</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}

          <View style={{ height: 20 }} />
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 820, alignSelf: 'center' },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
    muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
    centerTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
    backRow: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.6 },
    pageSub: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular, marginTop: 4 },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', marginTop: 16,
    },
    amberBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },
    statsPanel: {
      marginTop: 16, marginBottom: 20, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, padding: 20, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16,
    },
    statsGrid: { flex: 1, minWidth: 220, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    statCell: { minWidth: 110, flexGrow: 1 },
    statLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
    statValue: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, marginTop: 4, fontVariant: ['tabular-nums'] },
    sectionLabel: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold, marginBottom: 10 },
    simplePanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
    simplePanelText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
    eventsPanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    eventRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
    eventName: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
    eventMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
    eventBtn: { minHeight: 38, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    eventBtnText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  });
}
