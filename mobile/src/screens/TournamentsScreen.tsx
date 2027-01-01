import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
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
import { TrophyTileIcon, ArrowRightIcon, XIcon } from '@/components/TileIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { BadgeArt } from '@/components/BadgeArt';
import { KoalaButton } from '@/components/KoalaButton';
import { TournamentSpotlightCard } from '@/components/TournamentSpotlightCard';
import { openTournamentHref } from '@/lib/tournamentLinks';
import { playSound } from '@/lib/sounds';
import { saveAndShareTextFile } from '@/lib/shareFile';
import {
  DIVISION_DEFAULT_NAME, formatEventStateWord, formatTournamentSummaryLine, intentLabel,
  prizePoolForPlayers,
  type TournamentRecord, type NoticeboardSnapshot, type HostHouseRules, type PairingIntent, type WhereMode, type VisibilityMode,
} from '@/lib/tournaments';
import { formatChallengeRuleShort } from '@/lib/gameFormat';

export type Tournament = TournamentRecord;

type Props = NativeStackScreenProps<RootStackParamList, 'Tournaments'>;

type FilterState = { where: 'all' | 'online' | 'in_person'; rated: 'all' | 'rated' | 'casual'; openOnly: boolean };

function toLocalInputValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function formatStartsLabel(startsAt: number, status: string): string {
  if (status === 'live') return 'Live now';
  return new Date(startsAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}
function relativeStartLabel(startsAt: number, status: string): string {
  if (status === 'live') return 'Live now';
  const diff = startsAt - Date.now();
  if (diff <= 0) return formatStartsLabel(startsAt, status);
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `Starts in ${mins}m`;
  const hours = Math.round(diff / 3_600_000);
  if (hours < 24) return `Starts in ${hours}h`;
  const days = Math.round(diff / 86_400_000);
  return `Starts in ${days}d`;
}
function fmtNgn(n: number): string {
  return `₦${Math.round(n).toLocaleString('en-US')}`;
}

export function TournamentsScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const boot = useMemo(() => getCachedApi<NoticeboardSnapshot>('/api/tournaments'), []);
  const [data, setData] = useState<NoticeboardSnapshot | null>(() => boot);
  const [loading, setLoading] = useState(() => !boot);
  const [createOpen, setCreateOpen] = useState(false);
  const [exportCopied, setExportCopied] = useState(false);
  const [filters, setFilters] = useState<FilterState>({ where: 'all', rated: 'all', openOnly: false });

  const routeParams = (route.params ?? {}) as {
    clubSlug?: string; clubName?: string;
    defaults?: { dictionary?: string; minutesPerSide?: number; overtimeMinutes?: number; challengeRule?: string; rated?: boolean; vegasScoring?: boolean };
  };
  const clubPrefill = routeParams.clubSlug
    ? { clubSlug: routeParams.clubSlug, clubName: routeParams.clubName ?? 'Club', defaults: routeParams.defaults ?? {} }
    : null;

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch<NoticeboardSnapshot>('/api/tournaments');
      setData(res);
    } catch {
      // keep last snapshot
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const t = setInterval(() => { void refresh(); }, 20000);
      return () => clearInterval(t);
    }, [refresh]),
  );

  useEffect(() => {
    if (routeParams.clubSlug) setCreateOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeParams.clubSlug]);

  const applyFilter = useCallback((list: TournamentRecord[]) =>
    list.filter((t) => {
      if (filters.where === 'online' && t.where !== 'online') return false;
      if (filters.where === 'in_person' && t.where === 'online') return false;
      if (filters.rated === 'rated' && !t.rated) return false;
      if (filters.rated === 'casual' && t.rated) return false;
      if (filters.openOnly && t.status !== 'registration' && t.status !== 'live') return false;
      return true;
    }), [filters]);

  const sections = useMemo(() => {
    if (!data) return [];
    return [
      { title: 'On now', items: applyFilter(data.onNow) },
      { title: 'Tonight', items: applyFilter(data.tonight) },
      { title: 'This week', items: applyFilter(data.thisWeek) },
      { title: 'Later', items: applyFilter(data.later) },
      { title: 'Recent', items: applyFilter(data.recentFinished) },
    ].filter((s) => s.items.length > 0);
  }, [applyFilter, data]);

  const counts = data?.entryCounts ?? {};
  const nextUp = data?.nextUp ?? null;

  function openCreate() {
    if (!user || user.isGuest) {
      (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Signup');
      return;
    }
    setCreateOpen(true);
  }

  async function exportMyData() {
    try {
      const res = await apiFetch<string>('/api/tournaments/my-data');
      await saveAndShareTextFile(
        'koala-tournament-data.json',
        typeof res === 'string' ? res : JSON.stringify(res, null, 2),
        'application/json',
      );
      setExportCopied(true);
      setTimeout(() => setExportCopied(false), 2000);
    } catch { /* ignore */ }
  }

  const segGroup = (value: string, options: Array<{ id: string; label: string }>, onPick: (id: string) => void) => (
    <View style={styles.segGroup}>
      {options.map((o) => {
        const active = value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => onPick(o.id)}
            style={[styles.segCell, active && styles.segCellActive]}
            accessibilityState={active ? { selected: true } : {}}
          >
            <Text style={[styles.segText, active ? styles.segTextActive : styles.segTextMuted]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const eventCard = (t: TournamentRecord) => {
    const playerCount = counts[t.id] ?? 0;
    const stateWord = formatEventStateWord(t.status);
    const isLive = t.status === 'live';
    const isOpen = t.status === 'registration';
    const hasCap = t.capacity > 0;
    const full = hasCap && playerCount >= t.capacity;
    const pct = hasCap ? Math.min(100, Math.round((playerCount / t.capacity) * 100)) : 0;
    const summary = formatTournamentSummaryLine(t);
    const pool = t.prizes ? prizePoolForPlayers(t.prizes, playerCount) : null;
    const emblemColors: readonly [string, string] = isLive
      ? ['#2f604d', '#18392d']
      : isOpen
        ? ['#4a3a17', '#2f2510']
        : ['#31353d', '#22252b'];
    return (
      <Pressable
        key={t.id}
        style={({ pressed }) => [styles.eventCard, pressed && styles.eventCardPressed]}
        onPress={() => navigation.navigate('TournamentDetail', { slug: t.slug })}
      >
        <LinearGradient
          colors={[colors.surface2, colors.surface] as unknown as [string, string]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.eventCardInner}
        >
          <View style={styles.eventTopRow}>
            <View style={[
              styles.statePill,
              isLive ? styles.statePillLive : isOpen ? styles.statePillOpen : styles.statePillMuted,
            ]}>
              {isLive ? <View style={styles.stateDot} /> : null}
              <Text style={[
                styles.statePillText,
                isLive ? styles.statePillTextLive : isOpen ? styles.statePillTextOpen : styles.statePillTextMuted,
              ]}>
                {stateWord}
              </Text>
            </View>
            <View style={styles.eventTopRight}>
              <View style={styles.lexBadge}>
                <Text style={styles.lexBadgeText}>{t.rules.dictionary === 'NWL23' ? 'NWL23' : 'CSW24'}</Text>
              </View>
              <View style={styles.eventArrowCircle}>
                <ArrowRightIcon size={14} color={colors.ink2} />
              </View>
            </View>
          </View>

          <View style={styles.eventMainRow}>
            <View style={styles.eventEmblem}>
              <LinearGradient
                colors={emblemColors}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.eventEmblemFill}
              >
                <View style={styles.eventEmblemHighlight} />
                <TrophyTileIcon
                  size={22}
                  color={isLive ? colors.emeraldInk : isOpen ? '#f5c642' : colors.ink3}
                />
              </LinearGradient>
            </View>
            <View style={styles.eventTextCol}>
              <Text numberOfLines={2} style={styles.eventName}>{t.name}</Text>
              <Text numberOfLines={2} style={styles.eventSub}>
                <Text style={styles.eventStart}>{relativeStartLabel(t.startsAt, t.status)}</Text>
                {' · '}{summary}
              </Text>
            </View>
          </View>

          <View style={styles.eventBottomRow}>
            <View style={styles.capacityRow}>
              {hasCap ? (
                <View style={styles.capacityTrack}>
                  <View style={[styles.capacityFill, { width: `${pct}%`, backgroundColor: full ? colors.emerald : colors.gold }]} />
                </View>
              ) : null}
              <Text style={styles.capacityText}>
                {hasCap ? `${playerCount}/${t.capacity}${full ? ' · Full' : ' players'}` : `${playerCount} player${playerCount === 1 ? '' : 's'}`}
              </Text>
            </View>
            {t.rules.vegasScoring ? (
              <View style={styles.vegasPill}><Text style={styles.vegasPillText}>VEGAS SCORING</Text></View>
            ) : null}
            {pool !== null && t.prizes ? (
              <View style={styles.prizePill}>
                <Text style={styles.prizePillText}>
                  {fmtNgn(pool)}{t.prizes.perPlayerAmountNgn > 0 && playerCount < t.capacity ? '+' : ''} prize pool
                </Text>
              </View>
            ) : null}
          </View>
        </LinearGradient>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>

          <View style={styles.heroRow}>
            <View style={styles.heroEmblem}>
              <LinearGradient
                colors={['#2f604d', '#18392d'] as const}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroEmblemFill}
              >
                <View style={styles.heroEmblemHighlight} />
                <TrophyTileIcon size={26} color="#f5c642" />
              </LinearGradient>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.pageTitle}>Tournaments</Text>
              <Text style={styles.pageSub}>
                Discover club nights, Swiss events, and live rooms. Pick one, check in, take your seat.
              </Text>
            </View>
          </View>

          <View style={styles.startBtnWrap}>
            <KoalaButton label="Start an event" variant="secondary" onPress={openCreate} />
          </View>

          {nextUp ? (
            <TournamentSpotlightCard
              item={nextUp}
              onPress={() => {
                if (!openTournamentHref(navigation as any, nextUp.href) && clubPrefill) setCreateOpen(true);
              }}
              style={{ marginBottom: 20 }}
            />
          ) : null}

          {createOpen ? (
            <CreateEventSheet
              user={user}
              clubPrefill={clubPrefill}
              onClose={() => setCreateOpen(false)}
              onCreated={(slugToOpen) => {
                setCreateOpen(false);
                navigation.navigate('TournamentDetail', { slug: slugToOpen });
              }}
            />
          ) : null}

          <View style={styles.filtersCard}>
            {segGroup(filters.where, [
              { id: 'all', label: 'All' }, { id: 'online', label: 'Online' }, { id: 'in_person', label: 'In person' },
            ], (id) => setFilters((f) => ({ ...f, where: id as FilterState['where'] })))}
            {segGroup(filters.rated, [
              { id: 'all', label: 'All' }, { id: 'rated', label: 'Rated' }, { id: 'casual', label: 'Casual' },
            ], (id) => setFilters((f) => ({ ...f, rated: id as FilterState['rated'] })))}
            <Pressable
              onPress={() => setFilters((f) => ({ ...f, openOnly: !f.openOnly }))}
              style={[styles.openNowBtn, filters.openOnly ? styles.openNowBtnActive : styles.openNowBtnIdle]}
              accessibilityState={filters.openOnly ? { selected: true } : {}}
            >
              <Text style={[styles.openNowText, filters.openOnly ? styles.openNowTextActive : styles.openNowTextMuted]}>Open now</Text>
            </Pressable>
          </View>

          {loading && !data ? (
            <View style={{ gap: 12, marginBottom: 24 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={styles.skeletonCard}>
                  <View style={styles.skeletonTopRow}>
                    <View style={styles.skeletonPill} />
                    <View style={styles.skeletonPillSmall} />
                  </View>
                  <View style={styles.skeletonMainRow}>
                    <View style={styles.skeletonEmblem} />
                    <View style={{ flex: 1, gap: 8 }}>
                      <View style={styles.skeletonTitle} />
                      <View style={styles.skeletonLine} />
                    </View>
                  </View>
                  <View style={styles.skeletonFooter} />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.sectionsStack}>
              {data && data.yourEvents.length > 0 ? (
                <View>
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionTitle}>Your events</Text>
                    <View style={styles.sectionCountPill}>
                      <Text style={styles.sectionCount}>{data.yourEvents.length}</Text>
                    </View>
                  </View>
                  <View style={{ gap: 12 }}>
                    {data.yourEvents.map(eventCard)}
                  </View>
                </View>
              ) : null}

              {sections.length === 0 ? (
                <View style={styles.emptyPanel}>
                  <BadgeArt badgeId="first_win" size={72} />
                  <Text style={styles.emptyTitle}>Nothing matches those filters.</Text>
                  <Text style={styles.emptySub}>Try a wider view, or start your own event for your club night.</Text>
                  <View style={styles.emptyBtns}>
                    <Pressable
                      style={styles.clearFiltersBtn}
                      onPress={() => setFilters({ where: 'all', rated: 'all', openOnly: false })}
                    >
                      <Text style={styles.clearFiltersText}>Clear filters</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [styles.startEventBtn, pressed && styles.btnPressed2]}
                      onPress={openCreate}
                    >
                      <Text style={styles.startEventBtnText}>Start an event</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                sections.map((section) => (
                  <View key={section.title}>
                    <View style={styles.sectionHead}>
                      <Text style={styles.sectionTitle}>{section.title}</Text>
                      <View style={styles.sectionCountPill}>
                        <Text style={styles.sectionCount}>{section.items.length}</Text>
                      </View>
                    </View>
                    <View style={{ gap: 12 }}>
                      {section.items.map(eventCard)}
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {/* Sidebar blocks (stacked on mobile like web below lg) */}
          <View style={styles.sideStack}>
            <View style={styles.hostCard}>
              <View style={styles.hostHead}>
                <View style={styles.hostEmblem}>
                  <LinearGradient
                    colors={['#2f604d', '#18392d'] as const}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.hostEmblemFill}
                  >
                    <TrophyTileIcon size={22} color="#f5c642" />
                  </LinearGradient>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.hostTitle}>Host a club night</Text>
                  <Text style={styles.hostSub}>
                    Swiss or round-robin, online or in person. Live wait rooms, director tools and TSH/TOU exports come with it.
                  </Text>
                </View>
              </View>
              <Pressable
                style={({ pressed }) => [styles.hostBtn, pressed && styles.btnPressed2]}
                onPress={() => {
                  if (createOpen) setCreateOpen(false);
                  else openCreate();
                }}
              >
                <Text style={styles.hostBtnText}>{createOpen ? 'Close create sheet' : 'Start an event'}</Text>
              </Pressable>
            </View>

            {user && !user.isGuest ? (
              <View style={styles.recordsPanel}>
                <Text style={styles.recordsTitle}>Your records</Text>
                <Text style={styles.recordsSub}>
                  Download your entries, pairings, and game slips in one JSON file.
                </Text>
                <Pressable style={styles.recordsBtn} onPress={() => void exportMyData()}>
                  <Text style={styles.recordsBtnText}>{exportCopied ? 'Saved!' : 'Export my tournament data'}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function CreateEventSheet({
  user, clubPrefill, onClose, onCreated,
}: {
  user: { id: string; isGuest?: boolean } | null;
  clubPrefill: { clubSlug: string; clubName: string; defaults: Record<string, any> } | null;
  onClose: () => void;
  onCreated: (slug: string) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [name, setName] = useState('Club Night · Open');
  const [startsAtLocal, setStartsAtLocal] = useState(() => toLocalInputValue(Date.now() + 15 * 60_000));
  const [startsPresetMins, setStartsPresetMins] = useState<number | null>(15);
  const [where, setWhere] = useState<WhereMode>('online');
  const [visibility, setVisibility] = useState<VisibilityMode>('public');
  const [kind, setKind] = useState<'swiss' | 'round_robin' | 'arena'>('swiss');
  const [intent, setIntent] = useState<PairingIntent>('similar_records');
  const [totalRounds, setTotalRounds] = useState('4');
  const [capacity, setCapacity] = useState('0');
  const [rated, setRated] = useState(true);
  const [vegasScoring, setVegasScoring] = useState(false);
  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutesPerSide, setMinutesPerSide] = useState('10');
  const [overtimeMinutes, setOvertimeMinutes] = useState('5');
  const [challengeRule, setChallengeRule] = useState('double');
  const [recurrence, setRecurrence] = useState<'none' | 'weekly' | 'biweekly' | 'monthly'>('none');
  const [showRulesEdit, setShowRulesEdit] = useState(false);
  const [houseRulesLabel, setHouseRulesLabel] = useState('Koala defaults');
  const [pastEvents, setPastEvents] = useState<TournamentRecord[]>([]);
  const [pastPickerOpen, setPastPickerOpen] = useState(false);
  const [savingHouseRules, setSavingHouseRules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStartsAtLocal(toLocalInputValue(Date.now() + 15 * 60_000));
    setStartsPresetMins(15);
    let active = true;
    void apiFetch<any>('/api/tournaments/house-rules')
      .then((data) => {
        if (!active || !data) return;
        if (data.rules) {
          const r = data.rules as HostHouseRules;
          setDictionary(r.dictionary === 'NWL23' ? 'NWL23' : 'CSW24');
          setMinutesPerSide(String(r.minutesPerSide));
          setOvertimeMinutes(String(Math.round((r.overtimeMaxSec ?? 300) / 60)));
          setChallengeRule(r.challengeRule);
          setIntent(r.defaultIntent);
          setWhere(r.defaultWhere);
          setHouseRulesLabel(r.isDefault ? 'Koala defaults' : 'Your house rules');
        }
        if (data.pastEvents) setPastEvents(data.pastEvents);
      })
      .catch(() => null);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!clubPrefill) return;
    setName(`${clubPrefill.clubName} club night`);
    const d = clubPrefill.defaults ?? {};
    if (d.dictionary === 'CSW24' || d.dictionary === 'NWL23') setDictionary(d.dictionary);
    if (typeof d.minutesPerSide === 'number') setMinutesPerSide(String(d.minutesPerSide));
    if (typeof d.overtimeMinutes === 'number') setOvertimeMinutes(String(d.overtimeMinutes));
    if (typeof d.challengeRule === 'string') setChallengeRule(d.challengeRule);
    if (typeof d.rated === 'boolean') setRated(d.rated);
    if (typeof d.vegasScoring === 'boolean') setVegasScoring(d.vegasScoring);
  }, [clubPrefill]);

  async function saveHouseRules() {
    if (!user || user.isGuest) return;
    setSavingHouseRules(true);
    try {
      await apiFetch('/api/tournaments/house-rules', {
        method: 'POST',
        body: JSON.stringify({
          action: 'save_rules',
          rules: {
            dictionary,
            minutesPerSide: Number(minutesPerSide) || 10,
            overtimeMaxSec: (Number(overtimeMinutes) || 0) * 60,
            challengeRule,
            defaultIntent: intent,
            defaultWhere: where,
          },
        }),
      });
      setHouseRulesLabel('Saved to your house rules');
      void playSound('tile', { force: true });
    } catch { /* ignore */ } finally {
      setSavingHouseRules(false);
    }
  }

  async function cloneFromPast(sourceSlug: string) {
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<{ tournament?: TournamentRecord }>('/api/tournaments/house-rules', {
        method: 'POST',
        body: JSON.stringify({ action: 'clone_past', sourceSlug }),
      });
      if (!data.tournament) { setError('Could not copy event.'); return; }
      void playSound('start', { force: true });
      onCreated(data.tournament.slug);
    } catch (e: any) {
      setError(e?.message || 'Network error copying event.');
    } finally {
      setSubmitting(false);
    }
  }

  function chooseIntent(nextIntent: PairingIntent) {
    setIntent(nextIntent);
    if (nextIntent === 'arena') setKind('arena');
    else if (nextIntent === 'everyone_plays_everyone') setKind('round_robin');
    else setKind('swiss');
  }

  async function handleSubmit(publishNow: boolean) {
    if (!user || user.isGuest) return;
    setSubmitting(true);
    setError(null);
    const startsAtTs = new Date(startsAtLocal).getTime();
    if (!Number.isFinite(startsAtTs) || startsAtTs < Date.now() - 60_000) {
      setError('Pick a start time in the future.');
      setSubmitting(false);
      return;
    }
    try {
      const data = await apiFetch<{ tournament?: TournamentRecord }>('/api/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          name,
          startsAt: startsAtTs,
          where,
          visibility,
          kind,
          intent,
          totalRounds: Number(totalRounds) || 4,
          capacity: Number(capacity) || 0,
          rated,
          vegasScoring,
          dictionary,
          minutesPerSide: Number(minutesPerSide) || 10,
          overtimeMaxSec: (Number(overtimeMinutes) || 0) * 60,
          challengeRule,
          recurrence,
          publishNow,
          ...(clubPrefill?.clubSlug ? { clubSlug: clubPrefill.clubSlug } : {}),
        }),
      });
      if (!data.tournament) { setError('Could not create event.'); return; }
      void playSound('start', { force: true });
      onCreated(data.tournament.slug);
    } catch (e: any) {
      setError(e?.message || 'Network error while creating event.');
    } finally {
      setSubmitting(false);
    }
  }

  const intentCards: Array<{ id: PairingIntent; title: string; detail: string }> = [
    { id: 'similar_records', title: 'Similar records meet', detail: 'Swiss rounds · balanced firsts · no rematches' },
    { id: 'everyone_plays_everyone', title: 'Everyone plays everyone', detail: 'Best for up to 8 players' },
    { id: 'top_seeds_late', title: 'Top seeds meet late', detail: 'Seeded start · leaders clash in late rounds' },
    { id: 'arena', title: 'Open floor (Arena)', detail: 'Continuous pairings during the event window' },
  ];

  const chipRow = (value: string, options: Array<{ value: string; label: string }>, onPick: (v: string) => void) => (
    <View style={styles.chipPickRow}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onPick(o.value)}
            style={[styles.pickChip, active ? styles.pickChipActive : styles.pickChipIdle]}
            accessibilityState={active ? { selected: true } : {}}
          >
            <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const ruleSummary = `${Number(minutesPerSide) || 0} min · ${dictionary} · ${challengeRule === 'double' ? 'Double challenge' : challengeRule === 'five' ? '5-point challenge' : 'Void challenge'} · ${overtimeMinutes} min overtime ${kind !== 'arena' ? `· ${totalRounds} rounds` : '· 60 min floor'} · ${Number(capacity) > 0 ? `up to ${capacity} players` : 'no player cap'}`;

  return (
    <View style={styles.sheetCard}>
      <View style={styles.sheetHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.sheetTitle}>Set the table</Text>
          <Text style={styles.sheetSub}>Name it, tune the rules, publish when ready.</Text>
          {clubPrefill ? (
            <View style={styles.clubPrefillPill}>
              <Text style={styles.clubPrefillText}>Hosting for {clubPrefill.clubName}</Text>
            </View>
          ) : null}
        </View>
        <Pressable onPress={onClose} hitSlop={8} style={styles.sheetCloseBtn}>
          <Text style={styles.sheetCloseText}>Close</Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 20 }}>
        {error ? (
          <View style={styles.sheetError}>
            <Text style={styles.sheetErrorText}>{error}</Text>
            <Pressable onPress={() => setError(null)} hitSlop={8} accessibilityLabel="Dismiss error"><XIcon size={13} color={colors.ink} /></Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.sheetSection}>
        <View>
          <Text style={styles.fieldLabelDark}>Name</Text>
          <TextInput value={name} onChangeText={setName} maxLength={64} style={styles.sheetNameInput} accessibilityLabel="Name" />
        </View>
        <View>
          <Text style={styles.fieldLabelDark}>When</Text>
          <View style={styles.chipPickRow}>
            {[
              { label: 'In 15m', mins: 15 },
              { label: 'In 1h', mins: 60 },
              { label: 'Tonight (+2h)', mins: 120 },
              { label: 'Tomorrow', mins: 24 * 60 },
            ].map((opt) => {
              const active = startsPresetMins === opt.mins;
              return (
                <Pressable
                  key={opt.mins}
                  onPress={() => { setStartsPresetMins(opt.mins); setStartsAtLocal(toLocalInputValue(Date.now() + opt.mins * 60_000)); }}
                  style={[styles.pickChip, active ? styles.pickChipActive : styles.pickChipIdle]}
                  accessibilityState={active ? { selected: true } : {}}
                >
                  <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={startsAtLocal}
            onChangeText={(v) => { setStartsAtLocal(v); setStartsPresetMins(null); }}
            placeholder="YYYY-MM-DDTHH:mm"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.sheetNameInput}
            accessibilityLabel="Start date and time"
          />
        </View>
        <View>
          <Text style={styles.fieldLabelDark}>Where</Text>
          {chipRow(where, [
            { value: 'online', label: 'Online' },
            { value: 'in_person', label: 'In person' },
            { value: 'hybrid', label: 'Hybrid' },
          ], (v) => setWhere(v as WhereMode))}
        </View>
        <View>
          <Text style={styles.fieldLabelDark}>Players</Text>
          {chipRow(visibility, [
            { value: 'public', label: 'Anyone' },
            { value: 'link_only', label: 'Link only' },
          ], (v) => setVisibility(v as VisibilityMode))}
        </View>
      </View>

      <View style={styles.sheetSection}>
        <Text style={styles.fieldLabelDark}>Format</Text>
        <View style={{ gap: 8, marginTop: 8 }}>
          {intentCards.map((card) => {
            const active = intent === card.id;
            return (
              <Pressable
                key={card.id}
                onPress={() => chooseIntent(card.id)}
                style={[styles.intentCard, active ? styles.intentCardActive : styles.intentCardIdle]}
                accessibilityState={active ? { selected: true } : {}}
              >
                <Text style={styles.intentTitle}>{card.title}</Text>
                <Text style={styles.intentDetail}>{card.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.sheetSection}>
        <View style={styles.rulesHeadRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.fieldLabelDark}>
              Rules <Text style={{ color: colors.muted, fontFamily: fonts.regular }}>· {houseRulesLabel}</Text>
            </Text>
            <Text style={styles.rulesSummary}>{ruleSummary}</Text>
          </View>
          <Pressable onPress={() => setShowRulesEdit((v) => !v)} style={styles.changeBtn}>
            <Text style={styles.changeBtnText}>{showRulesEdit ? 'Done' : 'Change'}</Text>
          </Pressable>
        </View>

        {showRulesEdit ? (
          <View style={styles.rulesEdit}>
            <View>
              <Text style={styles.fieldLabelMuted}>Lexicon</Text>
              <View style={styles.segRowFlex}>
                {(['CSW24', 'NWL23'] as const).map((d) => {
                  const active = dictionary === d;
                  return (
                    <Pressable key={d} onPress={() => setDictionary(d)} style={[styles.segFlexCell, active ? styles.segFlexCellActive : styles.segFlexCellIdle]}>
                      <Text style={[styles.segFlexText, active ? styles.segFlexTextActive : styles.segFlexTextMuted]}>{d}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View>
              <Text style={styles.fieldLabelMuted}>Clock (min)</Text>
              <View style={styles.segRowFlex}>
                {[5, 8, 10, 15].map((m) => {
                  const active = Number(minutesPerSide) === m;
                  return (
                    <Pressable key={m} onPress={() => setMinutesPerSide(String(m))} style={[styles.segFlexCell, active ? styles.segFlexCellActive : styles.segFlexCellIdle]}>
                      <Text style={[styles.segFlexText, active ? styles.segFlexTextActive : styles.segFlexTextMuted]}>{m}</Text>
                    </Pressable>
                  );
                })}
                <TextInput value={minutesPerSide} onChangeText={(v) => setMinutesPerSide(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" style={styles.miniNumberInput} accessibilityLabel="Minutes per side" />
              </View>
            </View>
            <View>
              <Text style={styles.fieldLabelMuted}>Challenge</Text>
              <View style={styles.segRowFlex}>
                {([
                  { id: 'double', label: 'Double' },
                  { id: 'five', label: '+5' },
                  { id: 'void', label: 'Void' },
                ] as const).map((c) => {
                  const active = challengeRule === c.id;
                  return (
                    <Pressable key={c.id} onPress={() => setChallengeRule(c.id)} style={[styles.segFlexCell, active ? styles.segFlexCellActive : styles.segFlexCellIdle]}>
                      <Text style={[styles.segFlexText, active ? styles.segFlexTextActive : styles.segFlexTextMuted]}>{c.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View>
              <Text style={styles.fieldLabelMuted}>Overtime</Text>
              <View style={styles.segRowFlex}>
                {[1, 3, 5, 10].map((m) => {
                  const active = Number(overtimeMinutes) === m;
                  return (
                    <Pressable key={m} onPress={() => setOvertimeMinutes(String(m))} style={[styles.segFlexCell, active ? styles.segFlexCellActive : styles.segFlexCellIdle]}>
                      <Text style={[styles.segFlexText, active ? styles.segFlexTextActive : styles.segFlexTextMuted]}>{m}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View>
              <Text style={styles.fieldLabelMuted}>{kind === 'arena' ? 'Max players' : 'Rounds'}</Text>
              {kind !== 'arena' ? (
                <View style={styles.segRowFlex}>
                  {[2, 3, 4, 5, 6, 7, 8, 9].map((r) => {
                    const active = Number(totalRounds) === r;
                    return (
                      <Pressable key={r} onPress={() => setTotalRounds(String(r))} style={[styles.segFlexCell, active ? styles.segFlexCellActive : styles.segFlexCellIdle]}>
                        <Text style={[styles.segFlexText, active ? styles.segFlexTextActive : styles.segFlexTextMuted]}>{r}</Text>
                      </Pressable>
                    );
                  })}
                  <TextInput value={totalRounds} onChangeText={(v) => setTotalRounds(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" style={styles.miniNumberInput} accessibilityLabel="Number of rounds" />
                </View>
              ) : null}
              <View style={{ marginTop: 12 }}>
                <Text style={styles.fieldLabelMuted}>Players</Text>
                <View style={styles.chipPickRow}>
                  <Pressable onPress={() => setCapacity('0')} style={[styles.pickChip, Number(capacity) === 0 ? styles.pickChipActive : styles.pickChipIdle]}>
                    <Text style={[styles.pickChipText, Number(capacity) === 0 ? styles.pickChipTextActive : styles.pickChipTextMuted]}>No cap</Text>
                  </Pressable>
                  {[8, 16, 24, 32, 48, 64, 96, 128].map((cap) => {
                    const active = Number(capacity) === cap;
                    return (
                      <Pressable key={cap} onPress={() => setCapacity(String(cap))} style={[styles.pickChip, active ? styles.pickChipActive : styles.pickChipIdle]}>
                        <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>{cap}</Text>
                      </Pressable>
                    );
                  })}
                  <TextInput
                    value={Number(capacity) > 0 ? capacity : ''}
                    onChangeText={(v) => setCapacity(v.replace(/[^0-9]/g, ''))}
                    placeholder="Cap"
                    placeholderTextColor={colors.faint}
                    keyboardType="number-pad"
                    style={styles.capInput}
                    accessibilityLabel="Maximum players"
                  />
                </View>
                <Text style={styles.rulesCaption}>
                  {Number(capacity) > 0 ? `Limited to ${capacity} players.` : 'Anyone can join until you close registration.'}
                </Text>
              </View>
            </View>
            <View style={styles.rulesToolsRow}>
              <Pressable
                style={({ pressed }) => [styles.houseRulesBtn, (savingHouseRules || pressed) && styles.btnBusy]}
                onPress={() => void saveHouseRules()}
                disabled={savingHouseRules}
              >
                <Text style={styles.houseRulesBtnText}>{savingHouseRules ? 'Saving…' : 'Save as house rules'}</Text>
              </Pressable>
              <View style={styles.chipPickRow}>
                {([
                  { value: 'none', label: 'Does not repeat' },
                  { value: 'weekly', label: 'Repeat weekly' },
                  { value: 'biweekly', label: 'Repeat every 2 weeks' },
                  { value: 'monthly', label: 'Repeat monthly' },
                ] as const).map((o) => {
                  const active = recurrence === o.value;
                  return (
                    <Pressable key={o.value} onPress={() => setRecurrence(o.value)} style={[styles.pickChip, active ? styles.pickChipActive : styles.pickChipIdle]}>
                      <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.toggleSectionRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.toggleSectionTitle}>Rated event</Text>
          <Text style={styles.toggleSectionSub}>
            {rated
              ? 'Requires an account. Results record automatically and lock after 24 hours.'
              : 'Casual event. Unrated games; automatic score slips stay enabled.'}
          </Text>
        </View>
        <Pressable
          onPress={() => setRated((v) => !v)}
          style={[styles.switchPill, rated ? styles.switchPillEmerald : styles.switchPillOff]}
          accessibilityRole="switch"
          accessibilityState={{ checked: rated }}
        >
          <Text style={[styles.switchPillText, rated ? styles.switchPillTextEmerald : styles.switchPillTextMuted]}>
            {rated ? 'Rated · On' : 'Rated · Off'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.toggleSectionRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.toggleSectionTitle}>Vegas scoring</Text>
          <Text style={styles.toggleSectionSub}>
            {vegasScoring
              ? 'Biggies tracked automatically in every table game. Standings stay score-based.'
              : 'Off — table games score normally with no Biggie tracking.'}
          </Text>
        </View>
        <Pressable
          onPress={() => setVegasScoring((v) => !v)}
          style={[styles.switchPill, vegasScoring ? styles.switchPillGold : styles.switchPillOff]}
          accessibilityRole="switch"
          accessibilityState={{ checked: vegasScoring }}
        >
          <Text style={[styles.switchPillText, vegasScoring ? styles.switchPillTextGold : styles.switchPillTextMuted]}>
            {vegasScoring ? 'Vegas · On' : 'Vegas · Off'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.sheetFooter}>
        <View style={styles.sheetFooterBtns}>
          <Pressable
            style={({ pressed }) => [styles.publishBtn, (submitting || pressed) && styles.btnBusy]}
            onPress={() => void handleSubmit(true)}
            disabled={submitting}
          >
            <Text style={styles.publishBtnText}>{submitting ? 'Opening room…' : 'Publish event'}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.draftBtn, (submitting || pressed) && styles.btnBusy]}
            onPress={() => void handleSubmit(false)}
            disabled={submitting}
          >
            <Text style={styles.draftBtnText}>Save draft</Text>
          </Pressable>
          {pastEvents.length > 0 ? (
            <Pressable onPress={() => setPastPickerOpen((v) => !v)} hitSlop={8} style={styles.pastToggleBtn}>
              <Text style={styles.pastToggleText}>Start from last week</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.sheetFooterMeta}>{DIVISION_DEFAULT_NAME} · {intentLabel(intent)}</Text>
      </View>

      {pastPickerOpen && pastEvents.length > 0 ? (
        <View style={styles.pastPicker}>
          <Text style={styles.pastPickerLabel}>Copy format and rules from a past event</Text>
          <View style={styles.pastList}>
            {pastEvents.slice(0, 6).map((ev, i) => (
              <Pressable
                key={ev.id}
                disabled={submitting}
                onPress={() => void cloneFromPast(ev.slug)}
                style={[styles.pastRow, i < Math.min(pastEvents.length, 6) - 1 && styles.pastRowBorder]}
              >
                <Text numberOfLines={1} style={styles.pastRowName}>{ev.name}</Text>
                <Text style={styles.pastRowMeta}>{ev.rules.minutesPerSide} min · {ev.rules.dictionary}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  btnPressed2: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  btnBusy: { opacity: 0.5 },

  backRow: { alignSelf: 'flex-start', marginBottom: 10, minHeight: 32, justifyContent: 'center' },
  backLink: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  heroEmblem: {
    width: 52, height: 52, borderRadius: 15, overflow: 'hidden', flexShrink: 0,
    borderWidth: 1, borderColor: 'rgba(245,198,66,0.22)', backgroundColor: '#12352b',
    shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  heroEmblemFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroEmblemHighlight: { position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.18)' },
  pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.7, lineHeight: 34 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 3, maxWidth: 520 },
  startBtnWrap: { marginBottom: 20 },
  startEventBtn: {
    width: '100%', minHeight: 46, borderRadius: 12, backgroundColor: colors.gold, paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  startEventBtnText: { color: '#181715', fontSize: 13.5, fontFamily: fonts.extraBold },

  nextUpCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20, borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: '#12352b', padding: 16, overflow: 'hidden',
  },
  nextUpIconBox: {
    width: 40, height: 40, borderRadius: 11, backgroundColor: 'rgba(245,184,0,0.15)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  nextUpEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nextUpDot: { width: 6, height: 6, borderRadius: 3 },
  nextUpEyebrow: { color: '#f5c642', fontSize: 11, fontFamily: fonts.bold },
  nextUpLine: { color: '#f5f3ee', fontSize: 14.5, fontFamily: fonts.bold, marginTop: 2, lineHeight: 20 },
  nextUpMore: { color: 'rgba(216,211,200,0.75)', fontSize: 11.5, fontFamily: fonts.medium, marginTop: 2, textDecorationLine: 'underline' },
  nextUpCta: {
    minHeight: 44, borderRadius: 10, backgroundColor: colors.gold, paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  nextUpCtaText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },

  filtersCard: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 20,
  },
  segGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  segCell: {
    minHeight: 36, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center',
  },
  segCellActive: { backgroundColor: colors.surface3, borderColor: colors.lineStrong },
  segText: { fontSize: 12, fontFamily: fonts.bold },
  segTextActive: { color: colors.ink },
  segTextMuted: { color: colors.muted },
  openNowBtn: { minHeight: 36, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  openNowBtnActive: { borderColor: colors.lineStrong, backgroundColor: colors.surface3 },
  openNowBtnIdle: { borderColor: colors.line, backgroundColor: colors.rail },
  openNowText: { fontSize: 12, fontFamily: fonts.bold },
  openNowTextActive: { color: colors.ink },
  openNowTextMuted: { color: colors.muted },

  loadingPanel: { borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 24 },
  loadingText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
  skeletonCard: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16, gap: 14,
  },
  skeletonTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skeletonPill: { width: 86, height: 22, borderRadius: 999, backgroundColor: colors.surface3 },
  skeletonPillSmall: { width: 50, height: 22, borderRadius: 7, backgroundColor: colors.rail },
  skeletonMainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skeletonEmblem: { width: 46, height: 46, borderRadius: 13, backgroundColor: colors.surface3 },
  skeletonTitle: { width: '62%', height: 14, borderRadius: 6, backgroundColor: colors.surface3 },
  skeletonLine: { width: '84%', height: 11, borderRadius: 6, backgroundColor: colors.rail },
  skeletonFooter: { width: '100%', height: 8, borderRadius: 4, backgroundColor: colors.rail },

  sectionsStack: { gap: 26 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 2 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
  sectionCountPill: { borderRadius: 999, backgroundColor: colors.wash, paddingHorizontal: 8, paddingVertical: 2 },
  sectionCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  emptyPanel: { borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 28, alignItems: 'center' },
  emptyTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, textAlign: 'center', marginTop: 14 },
  emptySub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 6, textAlign: 'center', maxWidth: 300 },
  emptyBtns: { width: '100%', gap: 8, marginTop: 18 },
  clearFiltersBtn: {
    width: '100%', minHeight: 44, borderRadius: 12, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
  },
  clearFiltersText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },

  eventCard: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.24, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  eventCardPressed: { transform: [{ translateY: 1 }], opacity: 0.96 },
  eventCardInner: { padding: 16, gap: 14 },
  eventTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eventTopRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eventArrowCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
  statePill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 4 },
  statePillLive: { backgroundColor: 'rgba(34,153,104,0.14)', borderColor: 'rgba(34,153,104,0.36)' },
  statePillOpen: { backgroundColor: 'rgba(245,184,0,0.11)', borderColor: 'rgba(245,184,0,0.32)' },
  statePillMuted: { backgroundColor: colors.wash, borderColor: colors.line },
  stateDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emerald },
  statePillText: { fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
  statePillTextLive: { color: colors.emeraldInk },
  statePillTextOpen: { color: colors.goldInk },
  statePillTextMuted: { color: colors.muted },
  lexBadge: { borderRadius: 6, backgroundColor: colors.wash, paddingHorizontal: 7, paddingVertical: 3 },
  lexBadgeText: { color: colors.ink3, fontSize: 10.5, fontFamily: fonts.bold },
  eventMainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eventEmblem: {
    width: 46, height: 46, borderRadius: 13, overflow: 'hidden', flexShrink: 0,
    borderWidth: 1, borderColor: colors.line, backgroundColor: '#22252b',
  },
  eventEmblemFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  eventEmblemHighlight: { position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.16)' },
  eventTextCol: { flex: 1, minWidth: 0 },
  eventName: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, lineHeight: 21, letterSpacing: -0.2 },
  eventSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, lineHeight: 17, marginTop: 4 },
  eventStart: { color: colors.ink2, fontFamily: fonts.bold },
  eventBottomRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8,
    borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12,
  },
  capacityRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 140 },
  capacityTrack: { width: 82, height: 6, borderRadius: 3, backgroundColor: colors.rail, overflow: 'hidden' },
  capacityFill: { height: '100%', borderRadius: 3 },
  capacityText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  vegasPill: {
    borderRadius: 999, borderWidth: 1, borderColor: 'rgba(241,209,0,0.35)',
    backgroundColor: 'rgba(241,209,0,0.12)', paddingHorizontal: 9, paddingVertical: 4,
  },
  vegasPillText: { color: colors.goldInk, fontSize: 10.5, fontFamily: fonts.extraBold },
  prizePill: {
    borderRadius: 999, borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)',
    backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 9, paddingVertical: 4,
  },
  prizePillText: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },

  sideStack: { gap: 16, marginTop: 26 },
  hostCard: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  hostHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hostEmblem: {
    width: 44, height: 44, borderRadius: 12, overflow: 'hidden', flexShrink: 0,
    borderWidth: 1, borderColor: 'rgba(245,198,66,0.22)', backgroundColor: '#12352b',
  },
  hostEmblemFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hostTitle: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.2, lineHeight: 22 },
  hostSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 3 },
  hostBtn: {
    marginTop: 14, minHeight: 44, width: '100%', borderRadius: 12, backgroundColor: colors.surface3,
    borderBottomWidth: 4, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center', paddingVertical: 10,
  },
  hostBtnText: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
  recordsPanel: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 16,
    shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  recordsTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold },
  recordsSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 4 },
  recordsBtn: {
    marginTop: 12, minHeight: 40, borderRadius: 10, backgroundColor: colors.surface3, borderBottomWidth: 3, borderBottomColor: colors.surface4,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  recordsBtnText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },

  // Create sheet
  sheetCard: { marginBottom: 28, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  sheetTitle: { color: colors.ink, fontSize: 17, fontFamily: fonts.bold },
  sheetSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2 },
  clubPrefillPill: { alignSelf: 'flex-start', marginTop: 8, borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.1)', paddingHorizontal: 10, paddingVertical: 4 },
  clubPrefillText: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold },
  sheetCloseBtn: { minHeight: 38, borderRadius: 8, paddingHorizontal: 10, justifyContent: 'center' },
  sheetCloseText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.medium },
  sheetError: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
    marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.12)', paddingHorizontal: 16, paddingVertical: 12,
  },
  sheetErrorText: { flex: 1, color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },
  sheetSection: { gap: 16, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingVertical: 16 },
  fieldLabelDark: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
  fieldLabelMuted: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
  sheetNameInput: {
    minHeight: 44, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 14, paddingVertical: 10, color: colors.ink, fontSize: 15, fontFamily: fonts.medium,
  },
  chipPickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pickChip: { minHeight: 38, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  pickChipActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
  pickChipIdle: { borderColor: colors.line, backgroundColor: colors.rail },
  pickChipText: { fontSize: 12, fontFamily: fonts.bold },
  pickChipTextActive: { color: colors.ink },
  pickChipTextMuted: { color: colors.muted },
  intentCard: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  intentCardActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
  intentCardIdle: { borderColor: colors.line, backgroundColor: colors.rail },
  intentTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  intentDetail: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  rulesHeadRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  rulesSummary: { color: colors.ink, fontSize: 13, fontFamily: fonts.regular, lineHeight: 18, marginTop: 2 },
  changeBtn: {
    minHeight: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center',
  },
  changeBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  rulesEdit: { gap: 16, marginTop: 16 },
  segRowFlex: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  segFlexCell: { minHeight: 40, flexGrow: 1, flexBasis: '22%', borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  segFlexCellActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
  segFlexCellIdle: { borderColor: colors.line, backgroundColor: colors.surface },
  segFlexText: { fontSize: 12.5, fontFamily: fonts.bold },
  segFlexTextActive: { color: colors.ink },
  segFlexTextMuted: { color: colors.muted },
  miniNumberInput: {
    minHeight: 40, width: 64, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 8, textAlign: 'center', color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'],
  },
  capInput: {
    minHeight: 40, width: 76, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 8, textAlign: 'center', color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'],
  },
  rulesCaption: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 6 },
  rulesToolsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  houseRulesBtn: {
    minHeight: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
  },
  houseRulesBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  toggleSectionRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingVertical: 16,
  },
  toggleSectionTitle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
  toggleSectionSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 2 },
  switchPill: { minHeight: 40, borderRadius: 999, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  switchPillEmerald: { borderColor: 'rgba(34,153,104,0.4)', backgroundColor: 'rgba(34,153,104,0.15)' },
  switchPillGold: { borderColor: 'rgba(245,184,0,0.5)', backgroundColor: 'rgba(245,184,0,0.15)' },
  switchPillOff: { borderColor: colors.line, backgroundColor: colors.rail },
  switchPillText: { fontSize: 12.5, fontFamily: fonts.bold },
  switchPillTextEmerald: { color: colors.emeraldInk },
  switchPillTextGold: { color: colors.goldInk },
  switchPillTextMuted: { color: colors.muted },
  sheetFooter: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingVertical: 16,
  },
  sheetFooterBtns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  publishBtn: {
    minHeight: 44, borderRadius: 10, backgroundColor: colors.gold, paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  publishBtnText: { color: '#181715', fontSize: 13.5, fontFamily: fonts.extraBold },
  draftBtn: {
    minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
  },
  draftBtnText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
  pastToggleBtn: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  pastToggleText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
  sheetFooterMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  pastPicker: { backgroundColor: colors.rail, paddingHorizontal: 20, paddingVertical: 16 },
  pastPickerLabel: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  pastList: { marginTop: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
  pastRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  pastRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pastRowName: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
  pastRowMeta: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular },
  });
}
