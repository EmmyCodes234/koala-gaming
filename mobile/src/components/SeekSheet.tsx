import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, Modal, ActivityIndicator } from 'react-native';
import { apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { XIcon, ArrowRightIcon } from '@/components/TileIcons';
import { CHALLENGE_RULE_SHEET_OPTIONS, type ChallengeRuleId } from '@/lib/gameFormat';

export type SeekAudience = 'anyone' | 'direct';

type PlayerHit = {
  id: string; handle: string; fullName: string; avatarUrl: string; countryCode: string;
  online?: boolean; ratings?: { cswRapid?: number };
};

export type VegasTermsInput = { bestOf: number; gamesRequiredToWin: number; stakeKobo: number; biggieValueKobo: number };

// RN bottom-sheet port of web SeekModal (src/components/lobby/LobbyModals.tsx).
export function SeekSheet({
  visible,
  initialAudience = 'anyone',
  initialTargetHandle,
  onClose,
  busy,
  error,
  user,
  dictionary,
  minutes,
  challengeRule,
  rated,
  vegasScoring,
  vegasBestOf,
  vegasStakeNaira,
  vegasBiggieNaira,
  onDictionaryChange,
  onMinutesChange,
  onChallengeRuleChange,
  onRatedChange,
  onVegasScoringChange,
  onVegasBestOfChange,
  onVegasStakeChange,
  onVegasBiggieChange,
  onPublish,
  onCreateInviteLink,
}: {
  visible: boolean;
  initialAudience?: SeekAudience;
  initialTargetHandle?: string;
  onClose: () => void;
  busy: boolean;
  error: string | null;
  user: { id: string; isGuest?: boolean } | null;
  dictionary: 'CSW24' | 'NWL23';
  minutes: number;
  challengeRule: string;
  rated: boolean;
  vegasScoring: boolean;
  vegasBestOf: number;
  vegasStakeNaira: string;
  vegasBiggieNaira: string;
  onDictionaryChange: (v: 'CSW24' | 'NWL23') => void;
  onMinutesChange: (v: number) => void;
  onChallengeRuleChange: (v: ChallengeRuleId) => void;
  onRatedChange: (v: boolean) => void;
  onVegasScoringChange: (v: boolean) => void;
  onVegasBestOfChange: (v: number) => void;
  onVegasStakeChange: (v: string) => void;
  onVegasBiggieChange: (v: string) => void;
  onPublish: (targetHandle?: string, vegasTerms?: VegasTermsInput | null) => void;
  onCreateInviteLink: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [audience, setAudience] = useState<SeekAudience>(initialAudience);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerHit[]>([]);
  const [selected, setSelected] = useState<PlayerHit | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setAudience(initialAudience);
    const clean = (initialTargetHandle ?? '').trim().replace(/^@/, '');
    setQuery(clean);
    setResults([]);
    setSelected(null);
    setSearchError(null);
    if (clean.length >= 2 && initialAudience === 'direct') {
      void (async () => {
        try {
          const res = await apiFetch<{ players: PlayerHit[] }>(`/api/players?q=${encodeURIComponent(clean)}`);
          const players = res.players ?? [];
          if (players.length > 0) {
            setSelected(players.find((p) => p.handle.toLowerCase() === clean.toLowerCase()) ?? players[0]);
          }
        } catch { /* noop */ }
      })();
    }
  }, [visible, initialAudience, initialTargetHandle]);

  useEffect(() => {
    if (!visible || audience !== 'direct') return;
    const term = query.trim().replace(/^@/, '');
    if (term.length < 2) { setResults([]); setSearching(false); return; }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ players: PlayerHit[] }>(`/api/players?q=${encodeURIComponent(term)}`);
        if (cancelled) return;
        setSearching(false);
        setSearchError(null);
        setResults(res.players ?? []);
      } catch (e: any) {
        if (cancelled) return;
        setSearching(false);
        setResults([]);
        setSearchError(e?.message || 'Search failed. Try again.');
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [visible, audience, query]);

  if (!visible) return null;

  const isDirect = audience === 'direct';
  const vegasTerms: VegasTermsInput | null = vegasScoring
    ? {
        bestOf: vegasBestOf,
        gamesRequiredToWin: (vegasBestOf + 1) / 2,
        stakeKobo: Math.round((Number(vegasStakeNaira) || 0) * 100),
        biggieValueKobo: Math.round((Number(vegasBiggieNaira) || 0) * 100),
      }
    : null;

  function submit() {
    if (isDirect) {
      if (!selected) { setSearchError('Search for a handle and pick a player first.'); return; }
      onPublish(selected.handle, vegasTerms);
      return;
    }
    onPublish(undefined, vegasTerms);
  }

  const primaryLabel = busy
    ? 'Publishing…'
    : !user || user.isGuest
      ? 'Sign up to challenge rated'
      : isDirect
        ? (selected ? `Challenge @${selected.handle}` : 'Choose a player')
        : 'Publish open seek';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title}>{isDirect ? 'Challenge a player' : 'Open a table'}</Text>
                <Text style={styles.subtitle}>
                  {isDirect
                    ? 'Find a player by handle and send them a private seek.'
                    : 'Publish your settings and let anyone online take the other seat.'}
                </Text>
              </View>
              <Pressable style={styles.closeBtn} onPress={onClose} accessibilityLabel="Close">
                <XIcon size={15} color={colors.ink} />
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.audienceRow}>
              {([
                { id: 'anyone' as const, label: 'Anyone online' },
                { id: 'direct' as const, label: 'Specific player' },
              ]).map((o) => (
                <Pressable
                  key={o.id}
                  style={[styles.segCell, audience === o.id && styles.segCellOn]}
                  onPress={() => { setAudience(o.id); setSearchError(null); }}
                >
                  <Text style={[styles.segText, audience === o.id ? styles.segTextOn : styles.segTextMuted2]}>{o.label}</Text>
                </Pressable>
              ))}
            </View>

            {isDirect ? (
              <View style={{ marginTop: 12 }}>
                {selected ? (
                  <View style={styles.selectedCard}>
                    <View style={styles.selectedLeft}>
                      <PlayerAvatar src={selected.avatarUrl} name={selected.fullName} size={34} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.selectedNameRow}>
                          <Text numberOfLines={1} style={styles.selectedName}>{selected.fullName}</Text>
                          <CountryFlag code={selected.countryCode} size={12} />
                        </View>
                        <Text numberOfLines={1} style={styles.selectedHandle}>
                          @{selected.handle}{selected.online ? ' · Online' : ''}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      style={styles.changeBtn}
                      onPress={() => { setSelected(null); setQuery(''); setResults([]); }}
                    >
                      <Text style={styles.changeBtnText}>Change</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <Text style={styles.fieldLabel}>Player handle</Text>
                    <TextInput
                      value={query}
                      onChangeText={(v) => { setQuery(v); setSearchError(null); }}
                      placeholder="@handle or name"
                      placeholderTextColor={colors.faint}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.handleInput}
                    />
                    <ScrollView style={styles.resultsBox} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                      {searching ? (
                        <View style={styles.resultHintRow}><ActivityIndicator size="small" color={colors.muted2} /><Text style={styles.resultHint}>Searching…</Text></View>
                      ) : results.length > 0 ? (
                        results.map((p) => (
                          <Pressable
                            key={p.id}
                            style={styles.resultRow}
                            onPress={() => { setSelected(p); setSearchError(null); }}
                          >
                            <View style={styles.resultLeft}>
                              <PlayerAvatar src={p.avatarUrl} name={p.fullName} size={28} statusDot={p.online ? 'online' : null} />
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <View style={styles.selectedNameRow}>
                                  <Text numberOfLines={1} style={styles.resultName}>{p.fullName}</Text>
                                  <CountryFlag code={p.countryCode} size={11} />
                                </View>
                                <Text numberOfLines={1} style={styles.resultHandle}>@{p.handle}</Text>
                              </View>
                            </View>
                            <Text style={styles.resultRating}>{p.ratings?.cswRapid ?? ''}</Text>
                          </Pressable>
                        ))
                      ) : query.trim().length >= 2 ? (
                        <Text style={styles.resultHint}>No players found. Check the handle and try again.</Text>
                      ) : (
                        <Text style={styles.resultHint}>Type at least two characters to search.</Text>
                      )}
                    </ScrollView>
                  </>
                )}
              </View>
            ) : null}

            <View style={styles.optionsStack}>
              <OptionGrid
                label="Word list"
                value={dictionary}
                options={[{ value: 'CSW24', label: 'CSW24' }, { value: 'NWL23', label: 'NWL23' }]}
                onChange={(v) => onDictionaryChange(v as 'CSW24' | 'NWL23')}
              />
              <OptionGrid
                label="Time control"
                value={String(minutes)}
                options={[3, 5, 10, 20].map((m) => ({ value: String(m), label: `${m} min` }))}
                onChange={(v) => onMinutesChange(Number(v))}
              />
              <OptionGrid
                label="Challenge rule"
                value={challengeRule}
                options={CHALLENGE_RULE_SHEET_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                columns={3}
                onChange={(v) => onChallengeRuleChange(v as ChallengeRuleId)}
              />
              <ToggleRow
                title="Rated game"
                sub={rated ? 'On, your rating can move.' : 'Off, casual, rating stays put.'}
                on={rated}
                onColor="#229968"
                onPress={() => onRatedChange(!rated)}
              />
              <ToggleRow
                title="Vegas scoring"
                sub={vegasScoring ? 'On, Biggies counted automatically, series terms below.' : 'Off, standard scoring only.'}
                on={vegasScoring}
                onColor="#f5b800"
                onPress={() => onVegasScoringChange(!vegasScoring)}
              />
              {vegasScoring ? (
                <View style={styles.vegasTerms}>
                  <OptionGrid
                    label="Series, best of games"
                    value={String(vegasBestOf)}
                    options={[1, 3, 5, 7, 9, 11, 13, 15].map((n) => ({ value: String(n), label: String(n) }))}
                    columns={4}
                    onChange={(v) => onVegasBestOfChange(Number(v))}
                  />
                  <View style={styles.vegasInputsRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Stake per game, each player (₦)</Text>
                      <TextInput
                        value={vegasStakeNaira}
                        onChangeText={(v) => onVegasStakeChange(v.replace(/[^0-9]/g, ''))}
                        keyboardType="number-pad"
                        style={styles.moneyInput}
                        accessibilityLabel="Vegas stake per game per player in naira"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Per Biggie (₦)</Text>
                      <TextInput
                        value={vegasBiggieNaira}
                        onChangeText={(v) => onVegasBiggieChange(v.replace(/[^0-9]/g, ''))}
                        keyboardType="number-pad"
                        style={styles.moneyInput}
                        accessibilityLabel="Vegas value per Biggie in naira"
                      />
                    </View>
                  </View>
                  <Text style={styles.vegasNote}>
                    Your opponent sees these exact terms when they join. Biggies tracked: J, K, Q, X, Z, both blanks, both bingos, played or held at game end.
                  </Text>
                </View>
              ) : null}
            </View>

            {isDirect && searchError ? <Text style={styles.searchErrorText}>{searchError}</Text> : null}

            <View style={styles.ctaStack}>
              {isDirect ? (
                <Pressable
                  disabled={busy}
                  onPress={onCreateInviteLink}
                  style={({ pressed }) => [styles.inviteBtn, (busy || pressed) && styles.btnBusy]}
                >
                  <Text style={styles.inviteBtnText}>{busy ? 'Creating board…' : 'Create & Copy Instant Invite Link'}</Text>
                  <ArrowRightIcon size={14} color="#181715" />
                </Pressable>
              ) : null}
              <Pressable
                disabled={busy}
                onPress={submit}
                style={({ pressed }) => [styles.publishBtn, (busy || pressed) && styles.btnBusy]}
              >
                <Text style={styles.publishBtnText}>{primaryLabel}</Text>
                <ArrowRightIcon size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function OptionGrid({
  label, value, options, columns = 2, onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  columns?: number;
  onChange: (v: string) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const rows: Array<Array<{ value: string; label: string }>> = [];
  for (let i = 0; i < options.length; i += columns) rows.push(options.slice(i, i + columns));

  return (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.segBox}>
        {rows.map((row, ri) => (
          <View key={ri} style={styles.segRowLine}>
            {row.map((o, i) => {
              const active = value === o.value;
              const lastInRow = i === row.length - 1;
              return (
                <Pressable
                  key={o.value}
                  style={[styles.segCellFlex, active && styles.segCellOn, !lastInRow && { marginRight: 2 }]}
                  onPress={() => onChange(o.value)}
                  accessibilityState={active ? { selected: true } : {}}
                >
                  <Text style={[styles.segText, active ? styles.segTextOn : styles.segTextMuted]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

function ToggleRow({
  title, sub, on, onColor, onPress,
}: {
  title: string; sub: string; on: boolean; onColor: string; onPress: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable style={styles.toggleRow} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleSub}>{sub}</Text>
      </View>
      <View style={[styles.switchTrack, { backgroundColor: on ? onColor : colors.surface4 }]}>
        <View style={[styles.switchKnob, { left: on ? 23 : 3 }]} />
      </View>
    </Pressable>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.line,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '92%',
  },
  sheetContent: { padding: 20, paddingBottom: 28 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  title: { color: colors.ink, fontSize: 20, fontFamily: fonts.bold, letterSpacing: -0.3 },
  subtitle: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 4 },
  closeBtn: {
    width: 40, height: 40, borderRadius: 10, backgroundColor: colors.wash,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  errorBox: {
    marginTop: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.35)',
    backgroundColor: 'rgba(224,62,82,0.15)', paddingHorizontal: 12, paddingVertical: 8,
  },
  errorText: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.medium, lineHeight: 16 },

  audienceRow: { flexDirection: 'row', gap: 4, borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 16 },
  segBox: { borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 6 },
  segRowLine: { flexDirection: 'row', marginBottom: 2 },
  segCell: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  segCellFlex: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 6 },
  segCellOn: { backgroundColor: colors.wash },
  segText: { fontSize: 11.5, fontFamily: fonts.bold, textAlign: 'center' },
  segTextOn: { color: colors.ink },
  segTextMuted: { color: colors.muted },
  segTextMuted2: { color: colors.muted2 },

  fieldLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },
  handleInput: {
    marginTop: 6, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
    color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  resultsBox: { marginTop: 8, maxHeight: 176 },
  resultHintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 8 },
  resultHint: { color: colors.muted2, fontSize: 11, fontFamily: fonts.medium, paddingHorizontal: 4, paddingVertical: 8 },
  resultRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderRadius: 10, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 10, paddingVertical: 8,
  },
  resultLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectedNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resultName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flexShrink: 1 },
  resultHandle: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 1 },
  resultRating: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  selectedCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.washSoft,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  selectedLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  selectedName: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold, flexShrink: 1 },
  selectedHandle: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  changeBtn: { minHeight: 32, paddingHorizontal: 8, justifyContent: 'center', flexShrink: 0 },
  changeBtnText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },

  optionsStack: { gap: 14, marginTop: 16 },
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    borderRadius: 10, backgroundColor: colors.rail, paddingHorizontal: 14, paddingVertical: 12,
  },
  toggleTitle: { color: colors.ink3, fontSize: 12.5, fontFamily: fonts.medium },
  toggleSub: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2, lineHeight: 16 },
  switchTrack: { width: 46, height: 26, borderRadius: 13, flexShrink: 0 },
  switchKnob: { position: 'absolute', top: 3, width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.lineStrong },

  vegasTerms: { gap: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  vegasInputsRow: { flexDirection: 'row', gap: 12 },
  moneyInput: {
    marginTop: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  vegasNote: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16 },

  searchErrorText: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.medium, marginTop: 8 },
  ctaStack: { gap: 8, marginTop: 20 },
  inviteBtn: {
    minHeight: 44, width: '100%', borderRadius: 12, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16,
  },
  inviteBtnText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  publishBtn: {
    minHeight: 46, width: '100%', borderRadius: 12, backgroundColor: colors.emerald,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', borderBottomWidth: 3, borderBottomColor: colors.emeraldEdge,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16,
  },
  publishBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: fonts.extraBold },
  btnBusy: { opacity: 0.6 },
  });
}
