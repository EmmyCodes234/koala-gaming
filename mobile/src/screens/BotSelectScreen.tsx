import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { BOTS, type Bot } from '@/lib/bots';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import { KoalaButton } from '@/components/KoalaButton';
import { KoalaIcon, TrophyTileIcon, SettingsGearIcon, XIcon } from '@/components/TileIcons';
import { CheckIcon, ChevronDownIcon } from '@/components/UiIcons';
import { TimeControlPicker } from '@/components/TimeControlPicker';
import { mergePreferences } from '@/lib/preferences';
import { formatChallengeRuleShort, CHALLENGE_RULE_SHEET_OPTIONS, type ChallengeRuleId } from '@/lib/gameFormat';

type Props = NativeStackScreenProps<RootStackParamList, 'BotSelect'>;

type BotProgress = { wins: number; losses: number; draws: number; defeated: boolean };

const BOT_GROUPS: Array<{ key: string; title: string; subtitle: string; ids: string[] }> = [
  { key: 'warmup', title: 'Warm-up', subtitle: 'Find your feet', ids: ['pebble', 'baloney'] },
  { key: 'clubhouse', title: 'Clubhouse', subtitle: 'Solid club players', ids: ['dozey', 'bramble', 'gumleaf'] },
  { key: 'bosses', title: 'Bosses', subtitle: 'The real test', ids: ['dropbear', 'mumin', 'santa'] },
];

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(245,184,0,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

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
  const bootProgress = useMemo(
    () => getCachedApi<{ progress?: Record<string, BotProgress> }>('/api/bots/progress'),
    [],
  );
  const [progress, setProgress] = useState<Record<string, BotProgress>>(() => bootProgress?.progress ?? {});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);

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
  const nextBot = BOTS.find((b) => !progress[b.id]?.defeated) ?? BOTS[BOTS.length - 1] ?? BOTS[0];
  const selectedBot = BOTS.find((b) => b.id === selectedBotId) ?? nextBot;
  const selectedRec = progress[selectedBot.id];
  const selectedIsNext = selectedBot.id === nextBot.id;
  const heroStatus = selectedRec?.defeated ? 'Defeated' : selectedIsNext ? 'Next challenge' : 'Selected';
  const heroStatusColor = selectedRec?.defeated ? colors.emeraldInk : selectedIsNext ? colors.goldInk : colors.skyInk;

  const ruleRows: Array<Array<{ value: string; label: string }>> = [];
  for (let i = 0; i < CHALLENGE_RULE_SHEET_OPTIONS.length; i += 3) {
    ruleRows.push(CHALLENGE_RULE_SHEET_OPTIONS.slice(i, i + 3).map((o) => ({ value: o.value, label: o.label })));
  }

  const groupedBots = BOT_GROUPS.map((group) => ({
    ...group,
    bots: group.ids
      .map((id) => BOTS.find((b) => b.id === id))
      .filter((b): b is Bot => Boolean(b)),
  })).filter((group) => group.bots.length > 0);

  const botCard = (bot: Bot) => {
    const busy = busyBotId === bot.id;
    const rec = progress[bot.id];
    const totalPlayed = rec ? rec.wins + rec.losses + rec.draws : 0;
    const selected = selectedBot.id === bot.id;
    return (
      <Pressable
        key={bot.id}
        onPress={() => setSelectedBotId(bot.id)}
        style={({ pressed }) => [styles.botCard, selected && styles.botCardSelected, pressed && styles.botCardPressed]}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${bot.name}, ${bot.rating}, ${bot.tag}${rec?.defeated ? ', defeated' : ''}`}
      >
        <View style={styles.botCardInner}>
          <View style={styles.botCardTop}>
            <View style={[styles.botAvatarStage, {
              backgroundColor: hexToRgba(bot.color, 0.10),
              borderColor: hexToRgba(bot.color, 0.28),
            }]}>
              <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={52} statusDot="online" />
            </View>
            <View style={[styles.selectDot, selected && styles.selectDotOn]}>
              {selected ? <View style={styles.selectDotInner} /> : null}
            </View>
          </View>

          <View style={styles.botNameRow}>
            <Text numberOfLines={1} style={styles.botName}>{bot.name}</Text>
            <CountryFlag code={bot.countryCode} size={12} />
          </View>

          <View style={styles.botMetaRow}>
            <Text style={styles.botRating}>{bot.rating}</Text>
            <View style={[styles.botTagPill, {
              backgroundColor: hexToRgba(bot.color, 0.10),
              borderColor: hexToRgba(bot.color, 0.26),
            }]}>
              <Text style={styles.botTagText}>{bot.tag}</Text>
            </View>
            {bot.id === 'santa' ? (
              <View style={styles.casualPill}><Text style={styles.casualText}>Casual</Text></View>
            ) : null}
          </View>

          <Text numberOfLines={2} style={styles.botBlurb}>{bot.blurb}</Text>

          <View style={styles.botRecordRow}>
            {rec?.defeated ? (
              <View style={styles.recordWinRow}>
                <CheckIcon size={11} color={colors.emeraldInk} />
                <Text style={styles.recordWin}>Defeated</Text>
              </View>
            ) : totalPlayed > 0 && rec ? (
              <Text style={styles.recordText}>
                {rec.wins}W · {rec.losses}L{rec.draws ? ` · ${rec.draws}D` : ''}
              </Text>
            ) : (
              <Text style={styles.recordNew}>Not played yet</Text>
            )}
            {busy ? <ActivityIndicator size="small" color={colors.ink2} /> : null}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>

          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>Play a Koala</Text>
            <Text style={styles.pageSub}>
              Pick an opponent, set the clock, and take the board. Rated for registered players — Santa only plays for fun.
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

          {/* Selected bot spotlight: art + speech bubble + identity */}
          <View style={styles.heroCard}>
            <LinearGradient
              colors={[colors.surface2, colors.surface] as unknown as [string, string]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.heroStatusPill}>
                  <View style={[styles.heroStatusDot, { backgroundColor: heroStatusColor }]} />
                  <Text style={[styles.heroStatusText, { color: heroStatusColor }]}>{heroStatus}</Text>
                </View>
                <Text style={styles.heroRating}>{selectedBot.rating}</Text>
              </View>

              <View style={styles.heroMainRow}>
                <View style={[styles.heroAvatarRing, {
                  borderColor: hexToRgba(selectedBot.color, 0.36),
                  backgroundColor: hexToRgba(selectedBot.color, 0.08),
                }]}>
                  <PlayerAvatar src={selectedBot.avatarUrl} name={selectedBot.name} size={82} statusDot="online" />
                </View>
                <View style={styles.heroBubble}>
                  <Text style={styles.heroBubbleText}>{selectedBot.greeting}</Text>
                  <View style={styles.heroBubbleFoot}>
                    <Text style={styles.heroBubbleSig}>— {selectedBot.name}</Text>
                    <Text style={styles.heroBubbleHandle}>@{selectedBot.handle}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.heroNameRow}>
                <Text numberOfLines={1} style={styles.heroName}>{selectedBot.name}</Text>
                <CountryFlag code={selectedBot.countryCode} size={16} />
                <View style={[styles.heroTagPill, {
                  backgroundColor: hexToRgba(selectedBot.color, 0.11),
                  borderColor: hexToRgba(selectedBot.color, 0.28),
                }]}>
                  <Text style={styles.heroTagText}>{selectedBot.tag}</Text>
                </View>
              </View>
              <Text numberOfLines={3} style={styles.heroBlurb}>{selectedBot.blurb}</Text>
            </LinearGradient>
          </View>

          {/* Bot ladder progress track */}
          <View style={styles.ladderCard}>
            <View style={styles.ladderHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.ladderTitle}>Bot ladder</Text>
                <Text style={styles.ladderSub}>{defeatedCount} of {BOTS.length} defeated</Text>
              </View>
              <View style={styles.ladderBadge}>
                <TrophyTileIcon size={14} color={colors.goldInk} />
                <Text style={styles.ladderBadgeText}>{defeatedCount}/{BOTS.length}</Text>
              </View>
            </View>
            <View style={styles.ladderTokens}>
              {BOTS.map((bot) => {
                const defeated = Boolean(progress[bot.id]?.defeated);
                const isNext = bot.id === nextBot.id;
                const active = bot.id === selectedBot.id;
                return (
                  <Pressable
                    key={bot.id}
                    onPress={() => setSelectedBotId(bot.id)}
                    hitSlop={4}
                    style={[styles.ladderToken, active && styles.ladderTokenActive]}
                    accessibilityLabel={`${bot.name}${defeated ? ', defeated' : isNext ? ', next challenge' : ''}`}
                  >
                    <View style={[styles.ladderAvatarWrap, {
                      borderColor: defeated ? colors.emerald : isNext ? colors.gold : colors.lineStrong,
                      opacity: defeated || isNext || active ? 1 : 0.62,
                    }]}>
                      <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={24} />
                      {defeated ? (
                        <View style={styles.ladderCheck}>
                          <CheckIcon size={8} color="#10251a" />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.ladderTrack}>
              <View style={[styles.ladderFill, { width: `${BOTS.length ? (defeatedCount / BOTS.length) * 100 : 0}%` }]} />
            </View>
          </View>

          {/* Grouped bot roster */}
          {groupedBots.map((group) => (
            <View key={group.key} style={styles.groupSection}>
              <View style={styles.groupHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.groupTitle}>{group.title}</Text>
                  <Text style={styles.groupSub}>{group.subtitle}</Text>
                </View>
                <View style={styles.groupCountPill}>
                  <Text style={styles.groupCount}>{group.bots.length}</Text>
                </View>
              </View>
              <View style={styles.botGrid}>
                {group.bots.map(botCard)}
              </View>
            </View>
          ))}

        </View>
      </ScrollView>

      {/* Bottom action dock: compact options + one clear primary Play */}
      <View style={styles.dock}>
        <Pressable
          style={({ pressed }) => [styles.optionsBtn, pressed && styles.optionsBtnPressed]}
          onPress={() => setSettingsOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Match options"
        >
          <SettingsGearIcon size={17} color={colors.ink2} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.optionsTitle}>Options</Text>
            <Text numberOfLines={1} style={styles.optionsSummary}>
              {minutes}m · {dictionary}
            </Text>
          </View>
          <ChevronDownIcon size={13} color={colors.muted2} />
        </Pressable>
        <KoalaButton
          label={busyBotId ? 'Opening board…' : `Play ${selectedBot.name}`}
          onPress={() => void challenge(selectedBot)}
          loading={busyBotId !== null}
          disabled={busyBotId !== null}
          style={{ flex: 1 }}
        />
      </View>

      {/* Match settings sheet */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsOpen(false)}
        statusBarTranslucent
      >
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSettingsOpen(false)} accessibilityLabel="Close match options" />
          <View style={[styles.settingsSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sheetTitle}>Match settings</Text>
                <Text style={styles.sheetSub}>Applies to your next Koala game.</Text>
              </View>
              <Pressable onPress={() => setSettingsOpen(false)} style={styles.sheetDoneBtn}>
                <Text style={styles.sheetDoneText}>Done</Text>
              </Pressable>
            </View>

            <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.settingsBody}>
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
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
    column: { width: '100%', maxWidth: 640, alignSelf: 'center' },

    pageHeader: { marginBottom: 16 },
    pageTitle: { color: colors.ink, fontSize: 30, fontFamily: fonts.extraBold, letterSpacing: -0.7, lineHeight: 34 },
    pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 6, maxWidth: 560 },

    errorBanner: {
      flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
      marginBottom: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
      backgroundColor: 'rgba(224,62,82,0.12)', paddingHorizontal: 16, paddingVertical: 12,
    },
    errorBannerText: { flex: 1, color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },

    heroCard: {
      borderRadius: 20, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
      shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4,
      marginBottom: 14,
    },
    heroGradient: { padding: 16 },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    heroStatusPill: {
      flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
      borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.wash,
      paddingHorizontal: 9, paddingVertical: 4,
    },
    heroStatusDot: { width: 6, height: 6, borderRadius: 3 },
    heroStatusText: { fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
    heroRating: { color: colors.ink3, fontSize: 14, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    heroMainRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
    heroAvatarRing: { padding: 4, borderRadius: 22, borderWidth: 1.5, flexShrink: 0 },
    heroBubble: {
      flex: 1, minWidth: 0, backgroundColor: '#fbf9f4', borderRadius: 16, borderTopLeftRadius: 5,
      borderWidth: 1, borderColor: 'rgba(35,31,26,0.08)',
      paddingHorizontal: 13, paddingVertical: 10,
      shadowColor: '#000000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2,
    },
    heroBubbleText: { color: '#231f1a', fontSize: 12.5, fontFamily: fonts.bold, lineHeight: 17.5 },
    heroBubbleFoot: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6,
      marginTop: 7, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(35,31,26,0.08)',
    },
    heroBubbleSig: { color: '#5a5348', fontSize: 10.5, fontFamily: fonts.bold, flexShrink: 1 },
    heroBubbleHandle: { color: '#8a8072', fontSize: 10, fontFamily: fonts.medium },
    heroNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
    heroName: { color: colors.ink, fontSize: 21, fontFamily: fonts.extraBold, letterSpacing: -0.4, flexShrink: 1 },
    heroTagPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
    heroTagText: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.bold },
    heroBlurb: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 6 },

    ladderCard: {
      borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, padding: 14,
      marginBottom: 22,
    },
    ladderHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    ladderTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
    ladderSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 2 },
    ladderBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999,
      backgroundColor: colors.wash, paddingHorizontal: 9, paddingVertical: 4,
    },
    ladderBadgeText: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    ladderTokens: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    ladderToken: { borderRadius: 11, padding: 2 },
    ladderTokenActive: { backgroundColor: colors.wash },
    ladderAvatarWrap: {
      padding: 2, borderRadius: 10, borderWidth: 1.5,
      alignItems: 'center', justifyContent: 'center',
    },
    ladderCheck: {
      position: 'absolute', right: -3, bottom: -3, width: 12, height: 12, borderRadius: 6,
      backgroundColor: colors.emeraldInk, alignItems: 'center', justifyContent: 'center',
      borderWidth: 1.5, borderColor: colors.surface,
    },
    ladderTrack: { height: 5, borderRadius: 3, backgroundColor: colors.rail, overflow: 'hidden', marginTop: 12 },
    ladderFill: { height: '100%', borderRadius: 3, backgroundColor: colors.emerald },

    groupSection: { marginBottom: 24 },
    groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, paddingHorizontal: 2 },
    groupTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
    groupSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 2 },
    groupCountPill: { borderRadius: 999, backgroundColor: colors.wash, paddingHorizontal: 8, paddingVertical: 2 },
    groupCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    botGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
    botCard: {
      width: '48.3%', borderRadius: 16, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.surface, overflow: 'hidden',
      shadowColor: '#000000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
    },
    botCardSelected: { borderColor: colors.gold },
    botCardPressed: { transform: [{ translateY: 1 }], opacity: 0.96 },
    botCardInner: { padding: 12, flex: 1 },
    botCardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    botAvatarStage: {
      width: 62, height: 62, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    },
    selectDot: {
      width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.lineStrong,
      alignItems: 'center', justifyContent: 'center', backgroundColor: colors.rail,
    },
    selectDotOn: { borderColor: colors.gold, backgroundColor: colors.gold },
    selectDotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#181715' },
    botNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
    botName: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, flexShrink: 1, letterSpacing: -0.1 },
    botMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 5 },
    botRating: { color: colors.ink3, fontSize: 11.5, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    botTagPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 6, paddingVertical: 2 },
    botTagText: { color: colors.ink2, fontSize: 9.5, fontFamily: fonts.bold },
    casualPill: { borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.wash, paddingHorizontal: 6, paddingVertical: 2 },
    casualText: { color: colors.muted, fontSize: 9.5, fontFamily: fonts.bold },
    botBlurb: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 16, marginTop: 8, minHeight: 32 },
    botRecordRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4,
      marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line, minHeight: 30,
    },
    recordWinRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    recordWin: { color: colors.emeraldInk, fontSize: 10.5, fontFamily: fonts.bold },
    recordText: { color: colors.ink3, fontSize: 10.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    recordNew: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium },

    dock: {
      flexDirection: 'row', alignItems: 'stretch', gap: 8,
      paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12,
      backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line,
    },
    optionsBtn: {
      width: 126, minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8,
      paddingHorizontal: 11, paddingVertical: 8,
      shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
    },
    optionsBtnPressed: { backgroundColor: colors.surface2 },
    optionsTitle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    optionsSummary: { color: colors.muted, fontSize: 10, fontFamily: fonts.medium, marginTop: 2 },

    modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
    settingsSheet: {
      backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.lineStrong,
      borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 18, maxHeight: '88%',
    },
    sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
    sheetTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, letterSpacing: -0.2 },
    sheetSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium, marginTop: 2 },
    sheetDoneBtn: {
      minHeight: 38, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.surface3,
      borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
    },
    sheetDoneText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    settingsBody: { gap: 16, paddingBottom: 8 },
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
  });
}
