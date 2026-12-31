import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { BOTS, type Bot } from '@/lib/bots';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { KoalaIcon, TrophyTileIcon, ArrowRightIcon, XIcon } from '@/components/TileIcons';
import { TimeControlPicker } from '@/components/TimeControlPicker';
import { mergePreferences } from '@/lib/preferences';
import { formatChallengeRuleShort, CHALLENGE_RULE_SHEET_OPTIONS, type ChallengeRuleId } from '@/lib/gameFormat';

type Props = NativeStackScreenProps<RootStackParamList, 'BotSelect'>;

type BotProgress = { wins: number; losses: number; draws: number; defeated: boolean };

export function BotSelectScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();

  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutes, setMinutes] = useState(10);
  const [incrementSec, setIncrementSec] = useState(0);
  const [maxOvertimeMin, setMaxOvertimeMin] = useState(5);
  const [challengeRule, setChallengeRule] = useState<string>('void');
  const [rated, setRated] = useState(true);
  const prefsAppliedRef = React.useRef(false);

  const [busyBotId, setBusyBotId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, BotProgress>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loadProgress = useCallback(async () => {
    try {
      const data = await apiFetch<{ progress?: Record<string, BotProgress> }>('/api/bots/progress');
      if (data.progress) setProgress(data.progress);
    } catch { /* ignore */ }
  }, []);

  useFocusEffect(
    useCallback(() => { void loadProgress(); }, [loadProgress]),
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apiFetch<any>('/api/auth/me?lite=1&players=0');
        if (!active || prefsAppliedRef.current) return;
        prefsAppliedRef.current = true;
        const prefs = mergePreferences(data.user?.preferences);
        setDictionary(prefs.defaultDictionary);
        setMinutes(prefs.defaultMinutes);
        setChallengeRule(prefs.defaultChallengeRule);
        setRated(prefs.defaultRated);
      } catch { /* keep defaults */ }
    })();
    return () => { active = false; };
  }, [user?.id]);

  async function challenge(bot: Bot) {
    setError(null);
    if (!user) {
      (navigation as any).getParent?.()?.getParent?.()?.navigate?.('Signup');
      return;
    }
    const effectiveRule = bot.id === 'baloney' ? 'five' : challengeRule;
    if (bot.id === 'baloney') setChallengeRule('five');
    setBusyBotId(bot.id);
    try {
      const data = await apiFetch<{ gameId: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'bot',
          botId: bot.id,
          dictionary,
          minutesPerSide: minutes,
          incrementSec,
          maxOvertimeMin,
          challengeRule: effectiveRule,
          rated,
        }),
      });
      if (data.gameId) navigation.navigate('Game', { gameId: data.gameId });
      else setError('Could not start the bot game.');
    } catch (e: any) {
      if (e?.data?.gameId) {
        navigation.navigate('Game', { gameId: e.data.gameId });
      } else {
        setError(e?.message || 'Could not start the bot game.');
      }
    } finally {
      setBusyBotId(null);
    }
  }

  const defeatedCount = BOTS.filter((b) => progress[b.id]?.defeated).length;
  const isRegistered = !!user && !user.isGuest;

  const ruleRows: Array<Array<{ value: string; label: string }>> = [];
  for (let i = 0; i < CHALLENGE_RULE_SHEET_OPTIONS.length; i += 3) {
    ruleRows.push(CHALLENGE_RULE_SHEET_OPTIONS.slice(i, i + 3).map((o) => ({ value: o.value, label: o.label })));
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>

          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>Play a Koala</Text>
            <Text style={styles.pageSub}>
              Seven house bots, from first-friendly Pebble and bluffing Baloney to a genuine endgame test. Bot games are rated for registered players, except Santa: his games never touch your rating.
            </Text>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={8} accessibilityLabel="Dismiss error">
                <XIcon size={13} color={colors.ink} />
              </Pressable>
            </View>
          ) : null}

          {/* Match settings panel */}
          <View style={styles.panel}>
            <Pressable style={styles.settingsHead} onPress={() => setSettingsOpen((v) => !v)} accessibilityState={{ expanded: settingsOpen }}>
              <View style={styles.settingsHeadLeft}>
                <View style={styles.settingsIconBox}>
                  <KoalaIcon size={17} color={colors.emeraldInk} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.settingsTitle}>Match settings</Text>
                  <Text style={styles.settingsSummary}>
                    {`${dictionary} · ${minutes}${incrementSec ? `+${incrementSec}` : 'm'} · ${formatChallengeRuleShort(challengeRule)}`}
                    {isRegistered ? <Text style={styles.settingsRated}> · Rated</Text> : null}
                  </Text>
                </View>
              </View>
              <Text style={styles.settingsToggle}>{settingsOpen ? 'Done' : 'Edit'}</Text>
            </Pressable>

            {settingsOpen ? (
              <View style={styles.settingsBody}>
                <View>
                  <Text style={styles.fieldLabel}>Word list</Text>
                  <View style={styles.segRow}>
                    {(['CSW24', 'NWL23'] as const).map((d) => {
                      const active = dictionary === d;
                      return (
                        <Pressable
                          key={d}
                          onPress={() => setDictionary(d)}
                          style={[styles.segCell, active && styles.segCellActive]}
                          accessibilityState={active ? { selected: true } : {}}
                        >
                          <Text style={[styles.segText, active ? styles.segTextActive : styles.segTextMuted]}>{d}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <TimeControlPicker
                  minutes={minutes}
                  incrementSec={incrementSec}
                  maxOvertimeMin={maxOvertimeMin}
                  onChangeMinutes={setMinutes}
                  onChangeIncrementSec={setIncrementSec}
                  onChangeMaxOvertimeMin={setMaxOvertimeMin}
                  showIncrement
                  showOvertime
                />

                <View>
                  <Text style={styles.fieldLabel}>Challenge rule</Text>
                  <View style={styles.segBox}>
                    {ruleRows.map((row, ri) => (
                      <View key={ri} style={styles.segRowLine}>
                        {row.map((o, i) => {
                          const active = challengeRule === o.value;
                          return (
                            <Pressable
                              key={o.value}
                              onPress={() => setChallengeRule(o.value as ChallengeRuleId)}
                              style={[styles.segCellFlex, active && styles.segCellActive, i < row.length - 1 && { marginRight: 2 }]}
                              accessibilityState={active ? { selected: true } : {}}
                            >
                              <Text style={[styles.segText, active ? styles.segTextActive : styles.segTextMuted]}>{o.label}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.settingsNoteBox}>
                  <Text style={styles.settingsNoteText}>
                    {isRegistered
                      ? "Bot games are rated, except Santa's. Event and practice games never touch your rating."
                      : 'Bot games are casual for guests. Create a free account to make them rated.'}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Bot ladder */}
          <View style={[styles.ladderCard, { marginTop: 16 }]}>
            <Text style={styles.ladderLabel}>Bot ladder</Text>
            <Text style={styles.ladderValue}>{defeatedCount} of {BOTS.length} defeated</Text>
            <View style={styles.ladderTrack}>
              <View style={[styles.ladderFill, { width: `${BOTS.length ? (defeatedCount / BOTS.length) * 100 : 0}%` }]} />
            </View>
          </View>

          {/* Bot cards */}
          <View style={{ gap: 12, marginTop: 12 }}>
            {BOTS.map((bot) => {
              const busy = busyBotId === bot.id;
              const rec = progress[bot.id];
              const totalPlayed = rec ? rec.wins + rec.losses + rec.draws : 0;
              return (
                <View key={bot.id} style={styles.botCard}>
                  <View style={styles.botHead}>
                    <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={46} statusDot="online" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.botNameRow}>
                        <Text numberOfLines={1} style={styles.botName}>{bot.name}</Text>
                        <CountryFlag code={bot.countryCode} size={13} />
                      </View>
                      <Text style={styles.botMeta}>
                        {bot.rating} · {bot.tag}
                        {rec?.defeated ? (
                          <Text style={styles.botDefeated}> · Defeated</Text>
                        ) : totalPlayed > 0 && rec ? (
                          ` · ${rec.wins}W–${rec.losses}L`
                        ) : null}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.botBlurb}>{bot.blurb}</Text>
                  <Pressable
                    disabled={busyBotId !== null}
                    onPress={() => void challenge(bot)}
                    style={({ pressed }) => [
                      styles.playBotBtn,
                      busyBotId !== null && styles.btnDisabled,
                      pressed && styles.playBotBtnPressed,
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.ink2} />
                    ) : null}
                    <Text style={styles.playBotBtnText}>{busy ? 'Opening board…' : `Play ${bot.name}`}</Text>
                    {!busy ? <ArrowRightIcon size={14} color={colors.ink} /> : null}
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Harder test card */}
          <View style={[styles.arenaCard, { marginTop: 12 }]}>
            <View style={styles.arenaIconBox}>
              <TrophyTileIcon size={18} color={colors.goldInk} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.arenaTitle}>Want a harder test?</Text>
              <Text style={styles.arenaSub}>
                The arena runs Santa Koalaus against Dropbear, non-stop. Watch the main event to study their leaves and endgames before you challenge either of them.
              </Text>
              <View style={styles.arenaLinksRow}>
                <Pressable
                  style={styles.arenaLink}
                  onPress={() => (navigation as any).getParent?.()?.navigate('Watch')}
                  hitSlop={6}
                >
                  <Text style={styles.arenaLinkText}>Watch live arena</Text>
                  <ArrowRightIcon size={12} color={colors.goldInk} />
                </Pressable>
                <Pressable
                  style={styles.arenaLink}
                  onPress={() => navigation.navigate('Arena')}
                  hitSlop={6}
                >
                  <Text style={styles.arenaLinkTextMuted}>Head-to-head</Text>
                  <ArrowRightIcon size={12} color={colors.muted} />
                </Pressable>
              </View>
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
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  btnDisabled: { opacity: 0.6 },

  pageHeader: { marginBottom: 24 },
  pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.bold, letterSpacing: -0.6, lineHeight: 30 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 10, maxWidth: 560 },

  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
    marginBottom: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.12)', paddingHorizontal: 16, paddingVertical: 12,
  },
  errorBannerText: { flex: 1, color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },

  panel: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden', padding: 20 },
  settingsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  settingsHeadLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingsIconBox: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(34,153,104,0.16)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  settingsTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  settingsSummary: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2 },
  settingsRated: { color: colors.emeraldInk },
  settingsToggle: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, flexShrink: 0 },
  settingsBody: { gap: 16, marginTop: 20 },
  fieldLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
  segRow: { flexDirection: 'row', gap: 2, borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 6 },
  segBox: { borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 6 },
  segRowLine: { flexDirection: 'row', marginBottom: 2 },
  segCell: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  segCellFlex: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 6 },
  segCellActive: { backgroundColor: colors.surface4 },
  segText: { fontSize: 12, fontFamily: fonts.bold, textAlign: 'center' },
  segTextActive: { color: colors.ink },
  segTextMuted: { color: colors.muted2 },
  settingsNoteBox: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.app, paddingHorizontal: 12, paddingVertical: 8 },
  settingsNoteText: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16 },

  ladderCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 16 },
  ladderLabel: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
  ladderValue: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, marginTop: 4 },
  ladderTrack: { height: 6, borderRadius: 3, backgroundColor: colors.wash, overflow: 'hidden', marginTop: 12 },
  ladderFill: { height: '100%', borderRadius: 3, backgroundColor: colors.emerald },

  botCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  botHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  botNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  botName: { color: colors.ink, fontSize: 16, fontFamily: fonts.bold, flexShrink: 1 },
  botMeta: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 4 },
  botDefeated: { color: colors.emeraldInk },
  botBlurb: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 12 },
  playBotBtn: {
    marginTop: 16, minHeight: 40, width: '100%', borderRadius: 10, backgroundColor: colors.wash,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10,
  },
  playBotBtnPressed: { backgroundColor: colors.washStrong },
  playBotBtnText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },

  arenaCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  arenaIconBox: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(245,184,0,0.15)',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  arenaTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  arenaSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 18, marginTop: 4 },
  arenaLinksRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 8 },
  arenaLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  arenaLinkText: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold },
  arenaLinkTextMuted: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  });
}
