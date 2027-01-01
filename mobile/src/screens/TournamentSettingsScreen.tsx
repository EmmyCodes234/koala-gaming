import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { CloseIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import {
  AUTO_EJECT_DEFAULT_WALKOVERS, AUTO_NO_SHOW_DEFAULT_SEC, DIVISION_DEFAULT_NAME, PAIRING_METHODS,
  WALKOVER_DEFAULT_SEC,
  type DivisionConfig, type DivisionRoundControls, type PairingIntent, type PairingMethod,
  type TournamentFieldLocks, type TournamentRoomSnapshot, type VisibilityMode, type WhereMode,
} from '@/lib/tournaments';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentSettings'>;

function toLocalInputValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TournamentSettingsScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [locks, setLocks] = useState<TournamentFieldLocks | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [description, setDescription] = useState('');
  const [where, setWhere] = useState<WhereMode>('online');
  const [visibility, setVisibility] = useState<VisibilityMode>('public');
  const [intent, setIntent] = useState<PairingIntent>('similar_records');
  const [totalRounds, setTotalRounds] = useState('4');
  const [capacity, setCapacity] = useState('16');
  const [rated, setRated] = useState(true);
  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutesPerSide, setMinutesPerSide] = useState('10');
  const [overtimeMinutes, setOvertimeMinutes] = useState('5');
  const [challengeRule, setChallengeRule] = useState('double');
  const [incrementSec, setIncrementSec] = useState('0');
  const [walkoverAfterSec, setWalkoverAfterSec] = useState(String(WALKOVER_DEFAULT_SEC));
  const [autoNoShowAfterSec, setAutoNoShowAfterSec] = useState(String(AUTO_NO_SHOW_DEFAULT_SEC));
  const [autoEjectAfterWalkovers, setAutoEjectAfterWalkovers] = useState(String(AUTO_EJECT_DEFAULT_WALKOVERS));
  const [slowModeSec, setSlowModeSec] = useState('0');
  const [prizesBase, setPrizesBase] = useState('0');
  const [prizesPerPlayer, setPrizesPerPlayer] = useState('0');
  const [prizesRoundTo, setPrizesRoundTo] = useState('500');
  const [prizesPercents, setPrizesPercents] = useState<string[]>(['28', '20', '14', '12', '10', '8', '8']);
  const [autoPair, setAutoPair] = useState(false);
  const [pairingLag, setPairingLag] = useState<'0' | '1'>('0');
  const [divDraft, setDivDraft] = useState<DivisionConfig[]>([]);
  const [roundControlsDraft, setRoundControlsDraft] = useState<DivisionRoundControls[]>([]);
  const [confirmName, setConfirmName] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [roomData, dirData] = await Promise.all([
        apiFetch<TournamentRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}`),
        apiFetch<{ locks?: TournamentFieldLocks }>(`/api/tournaments/${encodeURIComponent(slug)}/director`).catch(() => ({} as any)),
      ]);
      setRoom(roomData);
      const t = roomData.tournament as any;
      setName(t.name);
      setStartsAtLocal(toLocalInputValue(t.startsAt));
      setDescription(t.description ?? '');
      setWhere(t.where);
      setVisibility(t.visibility);
      setIntent(t.intent);
      setTotalRounds(String(t.totalRounds));
      setCapacity(String(t.capacity));
      setRated(t.rated);
      setDictionary(t.rules.dictionary);
      setMinutesPerSide(String(t.rules.minutesPerSide));
      setOvertimeMinutes(String(Math.round((t.rules.overtimeMaxSec ?? 300) / 60)));
      setChallengeRule(t.rules.challengeRule);
      setIncrementSec(String(t.rules.incrementSec ?? 0));
      setWalkoverAfterSec(String(t.walkoverAfterSec ?? WALKOVER_DEFAULT_SEC));
      setAutoNoShowAfterSec(String(t.autoNoShowAfterSec ?? AUTO_NO_SHOW_DEFAULT_SEC));
      setAutoEjectAfterWalkovers(String(t.autoEjectAfterWalkovers ?? AUTO_EJECT_DEFAULT_WALKOVERS));
      setSlowModeSec(String(t.slowModeSec ?? 0));
      if (t.prizes) {
        setPrizesBase(String(t.prizes.baseAmountNgn));
        setPrizesPerPlayer(String(t.prizes.perPlayerAmountNgn));
        setPrizesRoundTo(String(t.prizes.roundToNgn));
        setPrizesPercents(t.prizes.places.map((p: any) => String(p.percent)));
      }
      setAutoPair(Boolean(t.autoPair));
      setPairingLag(t.pairingLag === 1 ? '1' : '0');
      setDivDraft(t.divisions.map((d: DivisionConfig) => ({ ...d })));
      setRoundControlsDraft(
        t.divisions.map((d: DivisionConfig) => ({
          divisionId: d.id,
          ranges: ((t.roundControls ?? []) as DivisionRoundControls[]).find((c) => c.divisionId === d.id)?.ranges.map((r) => ({ ...r })) ?? [],
        })),
      );
      if ((dirData as any)?.locks) setLocks((dirData as any).locks);
    } catch {
      // Ignore transient error.
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const postDirector = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      const data = await apiFetch<{ error?: string; deleted?: boolean }>(
        `/api/tournaments/${encodeURIComponent(slug)}/director`,
        { method: 'POST', body: JSON.stringify(body) },
      );
      if ((data as any)?.deleted) {
        navigation.navigate('Tournaments');
        return;
      }
      setSavedMsg('Settings saved.');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Could not save settings.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading settings…</Text>
      </View>
    );
  }

  if (!room || (room.myRole !== 'host' && room.myRole !== 'director')) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.centerTitle}>Preflight settings</Text>
        <Text style={styles.centerSub}>Only the host or a director can change event settings.</Text>
        <Pressable style={styles.amberBtn} onPress={() => navigation.navigate('TournamentDetail', { slug })}>
          <Text style={styles.amberBtnText}>Back to room</Text>
        </Pressable>
      </View>
    );
  }

  const t = room.tournament as any;
  const isArena = t.kind === 'arena';
  const prizesTotal = prizesPercents.reduce((s, p) => s + (Number(p) || 0), 0);
  const lockReason = {
    name: locks?.name.locked ? locks.name.reason : null,
    startsAt: locks?.startsAt.locked ? locks.startsAt.reason : null,
    where: locks?.where.locked ? locks.where.reason : null,
    visibility: locks?.visibility.locked ? locks.visibility.reason : null,
    format: locks?.format.locked ? locks.format.reason : null,
    capacity: locks?.capacity.locked ? locks.capacity.reason : null,
    rules: locks?.rules.locked ? locks.rules.reason : null,
    rated: locks?.rated.locked ? locks.rated.reason : null,
  };

  const chipRow = (value: string, options: Array<{ value: string; label: string }>, onPick: (v: string) => void, disabled?: boolean) => (
    <View style={styles.chipRowWrap}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <Pressable
            key={o.value}
            disabled={disabled}
            onPress={() => onPick(o.value)}
            style={[styles.pickChip, active && styles.pickChipActive, disabled && styles.btnBusy]}
            accessibilityState={active ? { selected: true } : {}}
          >
            <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const field = (label: string, value: string, onChange: (v: string) => void, opts: { placeholder?: string; maxLength?: number; multiline?: boolean; keyboardType?: any; disabled?: boolean; reason?: string | null; hint?: string } = {}) => (
    <View>
      <View style={styles.fieldLabelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {opts.reason ? <Text style={styles.lockReasonText}>{opts.reason}</Text> : null}
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={opts.placeholder}
        placeholderTextColor={colors.muted2}
        maxLength={opts.maxLength}
        multiline={opts.multiline}
        keyboardType={opts.keyboardType}
        editable={!opts.disabled}
        textAlignVertical={opts.multiline ? 'top' : 'auto'}
        style={[styles.input, opts.multiline && styles.inputMulti, opts.disabled && styles.inputDisabled]}
      />
      {opts.hint ? <Text style={styles.fieldHint}>{opts.hint}</Text> : null}
    </View>
  );

  async function saveAll() {
    const startsAtTs = new Date(startsAtLocal).getTime();
    if (!Number.isFinite(startsAtTs)) {
      setError('Pick a valid start time (YYYY-MM-DDTHH:mm).');
      return;
    }
    const prizesBaseN = Number(prizesBase) || 0;
    const prizesPerPlayerN = Number(prizesPerPlayer) || 0;
    void postDirector({
      action: 'update_settings',
      settings: {
        name,
        startsAt: startsAtTs,
        description,
        where,
        visibility,
        intent,
        totalRounds: Number(totalRounds) || 4,
        capacity: Number(capacity) || 0,
        rated,
        dictionary,
        minutesPerSide: Number(minutesPerSide) || 10,
        overtimeMaxSec: (Number(overtimeMinutes) || 0) * 60,
        challengeRule,
        incrementSec: Number(incrementSec) || 0,
        walkoverAfterSec: Number(walkoverAfterSec) || 0,
        autoNoShowAfterSec: Number(autoNoShowAfterSec) || 0,
        autoEjectAfterWalkovers: Number(autoEjectAfterWalkovers) || 0,
        slowModeSec: Number(slowModeSec) || 0,
        ...(prizesBaseN > 0 || prizesPerPlayerN > 0
          ? {
              prizes: {
                baseAmountNgn: prizesBaseN,
                perPlayerAmountNgn: prizesPerPlayerN,
                roundToNgn: Number(prizesRoundTo) || 0,
                places: prizesPercents.map((p, i) => ({ place: i + 1, percent: Number(p) || 0 })),
              },
            }
          : {}),
        autoPair,
        pairingLag: pairingLag === '1' ? 1 : 0,
        divisions: divDraft,
      },
    });
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Back to run sheet</Text>
          </Pressable>
          <Text style={styles.pageTitle}>Event settings</Text>
          <Text style={styles.pageSub}>Change the schedule, rules and divisions. Rows lock once the event starts.</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
            </View>
          ) : null}
          {savedMsg ? <View style={styles.savedBox}><Text style={styles.savedText}>{savedMsg}</Text></View> : null}

          <View style={styles.panel}>
            <Text style={styles.sectionTitle}>Event details</Text>
            <View style={{ gap: 12, marginTop: 12 }}>
              {field('Name', name, setName, { disabled: !!locks?.name.locked, reason: lockReason.name })}
              {field('Starts at', startsAtLocal, setStartsAtLocal, { placeholder: 'YYYY-MM-DDTHH:mm', disabled: !!locks?.startsAt.locked, reason: lockReason.startsAt })}
              {field('What to know', description, setDescription, {
                placeholder: 'Arrive by 7:00 pm, lexicon notes, house details...',
                multiline: true,
              })}
            </View>

            <View style={[styles.sectionBlock, { gap: 14 }]}>
              <View>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>Where</Text>
                  {lockReason.where ? <Text style={styles.lockReasonText}>{lockReason.where}</Text> : null}
                </View>
                {chipRow(where, [
                  { value: 'online', label: 'Online' },
                  { value: 'in_person', label: 'In person' },
                  { value: 'hybrid', label: 'Hybrid' },
                ], (v) => setWhere(v as WhereMode), !!locks?.where.locked)}
              </View>
              <View>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>Visibility</Text>
                  {lockReason.visibility ? <Text style={styles.lockReasonText}>{lockReason.visibility}</Text> : null}
                </View>
                {chipRow(visibility, [
                  { value: 'public', label: 'Anyone' },
                  { value: 'link_only', label: 'Link only' },
                ], (v) => setVisibility(v as VisibilityMode), !!locks?.visibility.locked)}
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>Format and rounds</Text>
              {lockReason.format ? <Text style={styles.lockReasonText}>{lockReason.format}</Text> : null}
              <View style={{ marginTop: 10, gap: 12 }}>
                {chipRow(intent, [
                  { value: 'similar_records', label: 'Similar records meet' },
                  { value: 'everyone_plays_everyone', label: 'Everyone plays everyone' },
                  { value: 'top_seeds_late', label: 'Top seeds meet late' },
                  { value: 'arena', label: 'Open floor (Arena)' },
                ], (v) => setIntent(v as PairingIntent), !!locks?.format.locked)}
                <View style={styles.twoCol}>
                  {field('Rounds', totalRounds, (v) => setTotalRounds(v.replace(/[^0-9]/g, '')), { keyboardType: 'number-pad', disabled: !!locks?.format.locked || isArena })}
                  {field('Cap', capacity, (v) => setCapacity(v.replace(/[^0-9]/g, '')), { keyboardType: 'number-pad', disabled: !!locks?.capacity.locked, reason: lockReason.capacity })}
                </View>
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>Rules</Text>
              {lockReason.rules ? <Text style={styles.lockReasonText}>{lockReason.rules}</Text> : null}
              <View style={{ gap: 12, marginTop: 10 }}>
                {chipRow(dictionary, [
                  { value: 'CSW24', label: 'CSW24' },
                  { value: 'NWL23', label: 'NWL23' },
                ], (v) => setDictionary(v as 'CSW24' | 'NWL23'), !!locks?.rules.locked)}
                <View style={styles.twoCol}>
                  {field('Minutes per side', minutesPerSide, (v) => setMinutesPerSide(v.replace(/[^0-9]/g, '')), { keyboardType: 'number-pad', disabled: !!locks?.rules.locked })}
                  <View>
                    <Text style={styles.fieldLabel}>Overtime</Text>
                    {chipRow(overtimeMinutes, [
                      { value: '1', label: '1 min' }, { value: '3', label: '3 min' },
                      { value: '5', label: '5 min' }, { value: '10', label: '10 min' },
                    ], setOvertimeMinutes, !!locks?.rules.locked)}
                  </View>
                </View>
                <View>
                  <Text style={styles.fieldLabel}>Challenge</Text>
                  {chipRow(challengeRule, [
                    { value: 'double', label: 'Double challenge' },
                    { value: 'five', label: '5-point challenge' },
                    { value: 'void', label: 'Void challenge' },
                  ], setChallengeRule, !!locks?.rules.locked)}
                </View>
                <View style={{ gap: 12 }}>
                  <View>
                    <Text style={styles.fieldLabel}>Increment per move</Text>
                    {chipRow(incrementSec, [
                      { value: '0', label: 'None' }, { value: '5', label: '+5s' },
                      { value: '10', label: '+10s' }, { value: '15', label: '+15s' }, { value: '30', label: '+30s' },
                    ], setIncrementSec, !!locks?.rules.locked)}
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Walkover after</Text>
                    {chipRow(walkoverAfterSec, [
                      { value: '0', label: 'Never (director decides)' },
                      { value: '120', label: '2 min alone' }, { value: '300', label: '5 min alone' },
                      { value: '600', label: '10 min alone' }, { value: '900', label: '15 min alone' },
                    ], setWalkoverAfterSec)}
                    <Text style={styles.fieldHint}>A seated player whose opponent never arrives wins the table automatically.</Text>
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>No-show unchecked entrants</Text>
                    {chipRow(autoNoShowAfterSec, [
                      { value: '0', label: 'Never (director decides)' },
                      { value: '300', label: '5 min' }, { value: '900', label: '15 min' },
                      { value: '1800', label: '30 min' }, { value: '3600', label: '1 hour' },
                    ], setAutoNoShowAfterSec)}
                    <Text style={styles.fieldHint}>
                      Entrants who never check in are marked no-show once this passes (publishing Round 1 also closes the door on them). Anyone marked by mistake can be restored from the door list.
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Eject after repeated walkovers</Text>
                    {chipRow(autoEjectAfterWalkovers, [
                      { value: '0', label: 'Never' }, { value: '1', label: '1 walkover' },
                      { value: '2', label: '2 walkovers' }, { value: '3', label: '3 walkovers' },
                    ], setAutoEjectAfterWalkovers)}
                    <Text style={styles.fieldHint}>A player who fails to arrive this many times is marked no-show and stops being paired.</Text>
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Room chat slow mode</Text>
                    {chipRow(slowModeSec, [
                      { value: '0', label: 'Off' }, { value: '5', label: '5s' },
                      { value: '15', label: '15s' }, { value: '30', label: '30s' }, { value: '60', label: '1 min' },
                    ], setSlowModeSec)}
                    <Text style={styles.fieldHint}>Calms a heated room chat without closing it. Polls and director posts are exempt.</Text>
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Auto-pair rounds</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <Pressable
                        onPress={() => setAutoPair((v) => !v)}
                        style={[styles.togglePill, autoPair ? styles.togglePillOn : styles.togglePillOff]}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: autoPair }}
                      >
                        <Text style={[styles.togglePillText, autoPair ? { color: colors.emeraldInk } : { color: colors.muted }]}>{autoPair ? 'On' : 'Off'}</Text>
                      </Pressable>
                      {chipRow(pairingLag, [
                        { value: '0', label: 'Pair from last round' },
                        { value: '1', label: 'Pair a round early (lag)' },
                      ], (v) => setPairingLag(v as '0' | '1'), !autoPair)}
                    </View>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>Prize pool</Text>
              <Text style={styles.sectionSub}>
                Optional pool shown in the room with a live breakdown by field size. Locked once the event finishes.
              </Text>
              <View style={{ gap: 12, marginTop: 10 }}>
                <View style={styles.threeCol}>
                  {field('Base amount (₦)', prizesBase, (v) => setPrizesBase(v.replace(/[^0-9]/g, '')), { keyboardType: 'number-pad' })}
                  {field('Per player (₦)', prizesPerPlayer, (v) => setPrizesPerPlayer(v.replace(/[^0-9]/g, '')), { keyboardType: 'number-pad' })}
                  <View>
                    <Text style={styles.fieldLabel}>Round prizes to</Text>
                    {chipRow(prizesRoundTo, [
                      { value: '0', label: 'Exact' }, { value: '100', label: '₦100' },
                      { value: '500', label: '₦500' }, { value: '1000', label: '₦1,000' },
                    ], setPrizesRoundTo)}
                  </View>
                </View>
                <View>
                  <View style={styles.fieldLabelRow}>
                    <Text style={styles.fieldLabel}>Payout by place (%)</Text>
                    <Text style={[styles.prizesTotal, { color: prizesTotal === 100 ? colors.emeraldInk : colors.crimsonInk }]}>Total {prizesTotal}%</Text>
                  </View>
                  <View style={styles.pctsWrap}>
                    {prizesPercents.map((pct, i) => (
                      <View key={i} style={styles.pctChip}>
                        <Text style={styles.pctPlace}>{i + 1}</Text>
                        <TextInput
                          value={pct}
                          onChangeText={(v) => setPrizesPercents((cur) => cur.map((p, j) => (j === i ? v.replace(/[^0-9]/g, '') : p)))}
                          keyboardType="number-pad"
                          style={styles.pctInput}
                          accessibilityLabel={`Place ${i + 1} percent`}
                        />
                        <Text style={styles.pctSign}>%</Text>
                        {prizesPercents.length > 1 ? (
                          <Pressable onPress={() => setPrizesPercents((cur) => cur.filter((_, j) => j !== i))} hitSlop={6}>
                            <CloseIcon size={14} color={colors.crimsonInk} />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                    {prizesPercents.length < 20 ? (
                      <Pressable style={styles.pctAddBtn} onPress={() => setPrizesPercents((cur) => [...cur, '0'])}>
                        <Text style={styles.pctAddText}>+ Add place</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text style={styles.fieldHint}>
                    Tied places split their combined money equally. Leave base and per-player at ₦0 for no prize pool.
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.sectionBlock, styles.toggleRow]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sectionTitle}>Rated event</Text>
                <Text style={styles.sectionSub}>{lockReason.rated ?? 'Toggle rating before start.'}</Text>
              </View>
              <Pressable
                disabled={!!locks?.rated.locked}
                onPress={() => setRated((v) => !v)}
                style={[styles.togglePill, rated ? styles.togglePillOn : styles.togglePillOff, !!locks?.rated.locked && styles.btnBusy]}
                accessibilityRole="switch"
                accessibilityState={{ checked: rated }}
              >
                <Text style={[styles.togglePillText, rated ? { color: colors.emeraldInk } : { color: colors.muted }]}>
                  {rated ? 'Rated · On' : 'Rated · Off'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.sectionBlock}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sectionTitle}>Divisions</Text>
                  <Text style={styles.sectionSub}>Suggested flights by rating, or keep {DIVISION_DEFAULT_NAME}.</Text>
                </View>
                {!locks?.format.locked ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <Pressable style={[styles.outlineBtnSm, busy && styles.btnBusy]} disabled={busy} onPress={() => void postDirector({ action: 'split_divisions', splitCount: 2 })}>
                      <Text style={styles.outlineBtnSmText}>Split into 2 divisions</Text>
                    </Pressable>
                    <Pressable style={[styles.outlineBtnSm, busy && styles.btnBusy]} disabled={busy} onPress={() => void postDirector({ action: 'split_divisions', splitCount: 3 })}>
                      <Text style={styles.outlineBtnSmText}>Split into 3 divisions</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <View style={{ gap: 10, marginTop: 12 }}>
                {(t.divisions as DivisionConfig[]).map((div) => {
                  const divPlayers = room.entries.filter(
                    (e: any) => e.divisionId === div.id && e.status !== 'withdrawn' && e.status !== 'removed',
                  );
                  const draft = divDraft.find((d) => d.id === div.id) ?? div;
                  const divLocked = room.tables.length > 0 || !!locks?.rules.locked;
                  const patchDiv = (patch: Partial<DivisionConfig>) =>
                    setDivDraft((prev) => prev.map((d) => (d.id === div.id ? { ...d, ...patch } : d)));
                  return (
                    <View key={div.id} style={styles.divCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.divName}>{div.name}</Text>
                        <Text style={styles.divCount}>{divPlayers.length} players</Text>
                      </View>
                      <View style={{ marginTop: 10, gap: 12 }}>
                        <View>
                          <Text style={styles.fieldLabel}>Lexicon</Text>
                          {chipRow(draft.dictionary ?? '', [
                            { value: '', label: 'Event default' },
                            { value: 'CSW24', label: 'CSW24' },
                            { value: 'NWL23', label: 'NWL23' },
                          ], (v) => patchDiv({ dictionary: (v || undefined) as DivisionConfig['dictionary'] }), divLocked)}
                        </View>
                        <View>
                          <Text style={styles.fieldLabel}>Clock</Text>
                          {chipRow(draft.minutesPerSide !== undefined ? String(draft.minutesPerSide) : '', [
                            { value: '', label: 'Event default' },
                            { value: '5', label: '5 min' }, { value: '10', label: '10 min' },
                            { value: '15', label: '15 min' }, { value: '25', label: '25 min' },
                          ], (v) => patchDiv({ minutesPerSide: v ? Number(v) : undefined }), divLocked)}
                        </View>
                        <View>
                          <Text style={styles.fieldLabel}>Rated</Text>
                          {chipRow(draft.rated === undefined ? '' : String(draft.rated), [
                            { value: '', label: 'Event default' },
                            { value: 'true', label: 'Rated' },
                            { value: 'false', label: 'Casual' },
                          ], (v) => patchDiv({ rated: v === '' ? undefined : v === 'true' }), divLocked)}
                        </View>
                        <View style={styles.twoCol}>
                          {field('Spread cap', draft.spreadCap !== undefined ? String(draft.spreadCap) : '', (v) => patchDiv({
                            spreadCap: v ? Number(v.replace(/[^0-9]/g, '')) : undefined,
                          }), { placeholder: 'None', keyboardType: 'number-pad', disabled: divLocked })}
                          <View>
                            <Text style={styles.fieldLabel}>Late joiners get</Text>
                            {chipRow(draft.suspendedResult ?? 'void', [
                              { value: 'void', label: 'Nothing (void)' },
                              { value: 'bye', label: 'A bye' },
                              { value: 'forfeit', label: 'A forfeit loss' },
                            ], (v) => patchDiv({ suspendedResult: v as DivisionConfig['suspendedResult'] }), divLocked)}
                          </View>
                        </View>
                        {room.tables.length > 0 ? (
                          <Text style={styles.fieldHint}>Division rules lock once games have been paired.</Text>
                        ) : null}
                      </View>
                      {divPlayers.length > 0 ? (
                        <View style={{ gap: 8, marginTop: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }}>
                          {divPlayers.map((p: any) => (
                            <PlayerTeamRow
                              key={p.userId}
                              player={p}
                              divisions={t.divisions}
                              busy={busy}
                              onSaveTeam={(team) => void postDirector({ action: 'set_entry_team', targetUserId: p.userId, team })}
                              onMove={(divisionId) => void postDirector({ action: 'move_division', targetUserId: p.userId, targetDivisionId: divisionId })}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>Pairing schedule by round</Text>
              <Text style={styles.sectionSub}>
                Pre-set which pairing method each division uses for a run of rounds. The run-sheet chooser can still override a single round.
              </Text>
              <View style={{ gap: 10, marginTop: 10 }}>
                {roundControlsDraft.map((entry) => {
                  const divName = t.divisions.find((d: DivisionConfig) => d.id === entry.divisionId)?.name ?? entry.divisionId;
                  const patchRanges = (ranges: DivisionRoundControls['ranges']) =>
                    setRoundControlsDraft((prev) => prev.map((c) => (c.divisionId === entry.divisionId ? { ...c, ranges } : c)));
                  return (
                    <View key={entry.divisionId} style={styles.divCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.divName}>{divName}</Text>
                        {t.divisions.length > 1 && entry.divisionId !== t.divisions[0].id ? (
                          <Pressable
                            disabled={busy}
                            onPress={() =>
                              setRoundControlsDraft((prev) => {
                                const first = prev.find((c) => c.divisionId === t.divisions[0].id);
                                return prev.map((c) =>
                                  c.divisionId === entry.divisionId
                                    ? { ...c, ranges: (first?.ranges ?? []).map((r) => ({ ...r })) }
                                    : c,
                                );
                              })
                            }
                          >
                            <Text style={[styles.linkText, busy && styles.btnBusy]}>Copy from {t.divisions[0].name}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <View style={{ gap: 8, marginTop: 8 }}>
                        {entry.ranges.map((range, idx) => (
                          <View key={idx} style={{ gap: 8 }}>
                            <View style={styles.rangeRow}>
                              <TextInput
                                value={String(range.fromRound)}
                                onChangeText={(v) => patchRanges(entry.ranges.map((r, i) => (i === idx ? { ...r, fromRound: Number(v.replace(/[^0-9]/g, '')) } : r)))}
                                keyboardType="number-pad"
                                style={styles.rangeNumInput}
                                accessibilityLabel={`${divName} range ${idx + 1} from round`}
                              />
                              <Text style={styles.rangeTo}>to</Text>
                              <TextInput
                                value={String(range.toRound)}
                                onChangeText={(v) => patchRanges(entry.ranges.map((r, i) => (i === idx ? { ...r, toRound: Number(v.replace(/[^0-9]/g, '')) } : r)))}
                                keyboardType="number-pad"
                                style={styles.rangeNumInput}
                                accessibilityLabel={`${divName} range ${idx + 1} to round`}
                              />
                              {range.method === 'factor' ? (
                                <TextInput
                                  value={String(range.factor ?? 2)}
                                  onChangeText={(v) => patchRanges(entry.ranges.map((r, i) => (i === idx ? { ...r, factor: Number(v.replace(/[^0-9]/g, '')) } : r)))}
                                  keyboardType="number-pad"
                                  style={styles.rangeNumInput}
                                  accessibilityLabel={`${divName} range ${idx + 1} factor`}
                                />
                              ) : null}
                              {range.method === 'initial_fontes' ? (
                                <TextInput
                                  value={String(range.fontesSize ?? 6)}
                                  onChangeText={(v) => patchRanges(entry.ranges.map((r, i) => (i === idx ? { ...r, fontesSize: Number(v.replace(/[^0-9]/g, '')) } : r)))}
                                  keyboardType="number-pad"
                                  style={styles.rangeNumInput}
                                  accessibilityLabel={`${divName} range ${idx + 1} group size`}
                                />
                              ) : null}
                              <Pressable disabled={busy} onPress={() => patchRanges(entry.ranges.filter((_, i) => i !== idx))}>
                                <Text style={[styles.removeText, busy && styles.btnBusy]}>Remove</Text>
                              </Pressable>
                            </View>
                            <View style={styles.chipRowWrap}>
                              {PAIRING_METHODS.map((m) => {
                                const active = range.method === m;
                                return (
                                  <Pressable
                                    key={m}
                                    onPress={() => patchRanges(entry.ranges.map((r, i) => (i === idx ? { ...r, method: m as PairingMethod } : r)))}
                                    style={[styles.pickChip, active && styles.pickChipActive]}
                                    accessibilityState={active ? { selected: true } : {}}
                                  >
                                    <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>{m.replace(/_/g, ' ')}</Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                        ))}
                        <Pressable
                          style={[styles.outlineBtnSm, busy && styles.btnBusy]}
                          disabled={busy}
                          onPress={() => patchRanges([...entry.ranges, { fromRound: t.currentRound + 1, toRound: t.totalRounds, method: 'swiss' as PairingMethod }])}
                        >
                          <Text style={styles.outlineBtnSmText}>Add round range</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
              <Pressable
                style={[styles.outlineBtnLg, busy && styles.btnBusy]}
                disabled={busy}
                onPress={() =>
                  void postDirector({
                    action: 'update_settings',
                    settings: {
                      roundControls: roundControlsDraft
                        .map((c) => ({
                          divisionId: c.divisionId,
                          ranges: c.ranges.filter((r) => r.fromRound >= 1 && r.toRound >= r.fromRound),
                        }))
                        .filter((c) => c.ranges.length > 0),
                    },
                  })
                }
              >
                <Text style={styles.outlineBtnLgText}>Save pairing schedule</Text>
              </Pressable>
            </View>

            <View style={styles.saveRow}>
              <Pressable style={[styles.amberBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void saveAll()}>
                {busy ? <ActivityIndicator color="#201806" /> : <Text style={styles.amberBtnText}>Save settings</Text>}
              </Pressable>
            </View>
          </View>

          {room.myRole === 'host' ? (
            <View style={styles.dangerPanel}>
              <Text style={styles.sectionTitle}>Danger zone</Text>
              <View style={{ gap: 10, marginTop: 12 }}>
                <Text style={styles.fieldLabel}>
                  Type <Text style={{ color: colors.ink, fontFamily: fonts.extraBold }}>{t.name}</Text> to confirm returning to draft or deleting a draft
                </Text>
                <TextInput
                  value={confirmName}
                  onChangeText={setConfirmName}
                  placeholder={t.name}
                  placeholderTextColor={colors.muted2}
                  style={styles.input}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {t.status !== 'draft' && t.currentRound === 0 ? (
                    <Pressable
                      style={[styles.dangerNeutralBtn, busy && styles.btnBusy]}
                      disabled={busy}
                      onPress={() => void postDirector({ action: 'return_to_draft', confirmName })}
                    >
                      <Text style={styles.dangerNeutralText}>Return to draft</Text>
                    </Pressable>
                  ) : null}
                  {t.status === 'draft' ? (
                    <Pressable
                      style={[styles.dangerBtn, busy && styles.btnBusy]}
                      disabled={busy}
                      onPress={() => void postDirector({ action: 'delete_draft', confirmName })}
                    >
                      <Text style={styles.dangerBtnText}>Delete draft</Text>
                    </Pressable>
                  ) : null}
                </View>
                {t.status !== 'live' && t.status !== 'final' && t.status !== 'archived' && t.status !== 'cancelled' ? (
                  <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 }}>
                    <TextInput
                      value={cancelReason}
                      onChangeText={setCancelReason}
                      placeholder="Cancellation reason..."
                      placeholderTextColor={colors.muted2}
                      style={styles.input}
                    />
                    <Pressable
                      style={[styles.dangerBtn, busy && styles.btnBusy]}
                      disabled={busy}
                      onPress={() => void postDirector({ action: 'cancel', reason: cancelReason || 'Cancelled by host' })}
                    >
                      <Text style={styles.dangerBtnText}>Cancel event</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          <View style={{ height: 20 }} />
        </View>
      </ScrollView>
    </View>
  );
}

function PlayerTeamRow({
  player, divisions, busy, onSaveTeam, onMove,
}: {
  player: any;
  divisions: DivisionConfig[];
  busy: boolean;
  onSaveTeam: (team: string) => void;
  onMove: (divisionId: string) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [team, setTeam] = useState(player.team ?? '');

  useEffect(() => {
    setTeam(player.team ?? '');
  }, [player.team]);

  // Mobile equivalent of web onBlur: save on blur via TextInput onBlur.
  return (
    <View style={styles.playerRow}>
      <Text style={styles.playerRowText}>@{player.handle} ({player.rating})</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <TextInput
          value={team}
          onChangeText={setTeam}
          placeholder="Team (optional)"
          placeholderTextColor={colors.muted2}
          editable={!busy}
          onBlur={() => {
            const next = team.trim();
            if (next !== (player.team ?? '')) onSaveTeam(next);
          }}
          style={styles.teamInput}
          accessibilityLabel={`Team for ${player.handle}`}
        />
        {divisions.length > 1 ? (
          <View style={styles.chipRowWrap}>
            {divisions.map((opt) => {
              const active = player.divisionId === opt.id;
              const disabled = player.gamesPlayed > 0 || busy || active;
              return (
                <Pressable
                  key={opt.id}
                  disabled={disabled}
                  onPress={() => onMove(opt.id)}
                  style={[styles.pickChip, active && styles.pickChipActive, disabled && styles.btnBusy]}
                  accessibilityState={active ? { selected: true } : {}}
                >
                  <Text style={[styles.pickChipText, active ? styles.pickChipTextActive : styles.pickChipTextMuted]}>
                    {active ? opt.name : `Move to ${opt.name}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 780, alignSelf: 'center' },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
    muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
    centerTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
    centerSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 19 },
    backRow: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginBottom: 6 },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.6 },
    pageSub: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 20, marginTop: 6, marginBottom: 16 },
    btnBusy: { opacity: 0.5 },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)', backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    savedBox: { marginBottom: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(34,153,104,0.4)', backgroundColor: 'rgba(34,153,104,0.1)', paddingHorizontal: 12, paddingVertical: 10 },
    savedText: { color: colors.emeraldInk, fontSize: 13, fontFamily: fonts.bold },
    panel: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
    dangerPanel: { marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)', backgroundColor: colors.surface, padding: 20 },
    sectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
    sectionSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 4, lineHeight: 17 },
    sectionBlock: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16, marginTop: 20 },
    fieldLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
    fieldLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
    lockReasonText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
    fieldHint: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 4, lineHeight: 16 },
    input: {
      minHeight: 44, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 14, fontFamily: fonts.regular,
    },
    inputMulti: { minHeight: 72 },
    inputDisabled: { opacity: 0.6 },
    chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    pickChip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    pickChipActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
    pickChipText: { fontSize: 12, fontFamily: fonts.bold },
    pickChipTextActive: { color: colors.ink },
    pickChipTextMuted: { color: colors.muted },
    twoCol: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    threeCol: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    togglePill: { minHeight: 42, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    togglePillOn: { borderColor: colors.emeraldInk, backgroundColor: 'rgba(34,153,104,0.15)' },
    togglePillOff: { borderColor: colors.line, backgroundColor: colors.rail },
    togglePillText: { fontSize: 12.5, fontFamily: fonts.bold },
    prizesTotal: { fontSize: 12, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    pctsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
    pctChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 8, paddingVertical: 6 },
    pctPlace: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    pctInput: { width: 52, color: colors.ink, fontSize: 13, fontFamily: fonts.bold, textAlign: 'right', fontVariant: ['tabular-nums'] },
    pctSign: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular },
    pctRemove: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold, paddingHorizontal: 2 },
    pctAddBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
    pctAddText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
    outlineBtnSm: { minHeight: 38, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    outlineBtnSmText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    outlineBtnLg: { marginTop: 14, minHeight: 40, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.goldInk, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
    outlineBtnLgText: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.extraBold },
    divCard: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 12 },
    divName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    divCount: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular },
    playerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    playerRowText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular },
    teamInput: { minHeight: 34, width: 130, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 8, color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    rangeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    rangeNumInput: { minHeight: 36, width: 64, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 8, color: colors.ink, fontSize: 12, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    rangeTo: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
    removeText: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold },
    linkText: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold, textDecorationLine: 'underline' },
    saveRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16, marginTop: 20 },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 20, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start',
    },
    amberBtnText: { color: '#201806', fontSize: 13.5, fontFamily: fonts.extraBold },
    dangerNeutralBtn: { minHeight: 42, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    dangerNeutralText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    dangerBtn: { minHeight: 42, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.4)', backgroundColor: 'rgba(224,62,82,0.1)', alignItems: 'center', justifyContent: 'center' },
    dangerBtnText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold },
  });
}
