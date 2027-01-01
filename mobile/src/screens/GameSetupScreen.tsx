import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Image, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { getBot } from '@/lib/bots';
import { apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';

type Props = NativeStackScreenProps<RootStackParamList, 'GameSetup'>;

const DICTS = ['CSW24', 'NWL23'] as const;
const TIMES = [5, 10, 15, 25] as const;
const RULES = [
  { id: 'void', label: 'Void (free challenge)' },
  { id: 'five', label: '5-point challenge' },
  { id: 'single', label: 'Single (lose turn)' },
] as const;

export function GameSetupScreen({ navigation, route }: Props) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const bot = getBot(route.params.botId);
  const [dictionary, setDictionary] = useState<'CSW24' | 'NWL23'>('CSW24');
  const [minutes, setMinutes] = useState<number>(10);
  const [challengeRule, setChallengeRule] = useState<'void' | 'five' | 'single'>(bot.id === 'baloney' ? 'five' : 'void');
  const [rated, setRated] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = bot.id === 'baloney' ? RULES.filter(r => r.id === 'five') : RULES;

  async function start() {
    setError(null); setBusy(true);
    try {
      const data = await apiFetch<{ gameId: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'bot',
          botId: bot.id,
          dictionary,
          minutesPerSide: minutes,
          incrementSec: 0,
          overtimeMinutes: 1,
          challengeRule: bot.id === 'baloney' ? 'five' : challengeRule,
          rated,
        }),
      });
      navigation.replace('Game', { gameId: data.gameId });
    } catch (e: any) {
      setError(e?.message || 'Could not start game.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.back}>← Back</Text></Pressable>

      <View style={styles.hero}>
        <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={72} />
        <View style={{ flex: 1 }}>
          <Text style={styles.vs}>VS</Text>
          <Text style={styles.name}>{bot.name}</Text>
          <Text style={styles.meta}>{bot.rating} · {bot.tag}</Text>
        </View>
      </View>

      {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

      <Text style={styles.label}>DICTIONARY</Text>
      <View style={styles.row}>
        {DICTS.map(d => (
          <Pressable key={d} style={[styles.chip, dictionary === d && styles.chipOn]} onPress={() => setDictionary(d)}>
            <Text style={[styles.chipText, dictionary === d && styles.chipTextOn]}>{d}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>MINUTES PER SIDE</Text>
      <View style={styles.row}>
        {TIMES.map(t => (
          <Pressable key={t} style={[styles.chip, minutes === t && styles.chipOn]} onPress={() => setMinutes(t)}>
            <Text style={[styles.chipText, minutes === t && styles.chipTextOn]}>{t}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>CHALLENGE RULE</Text>
      <View style={{ gap: 8 }}>
        {rules.map(r => (
          <Pressable key={r.id} style={[styles.rule, challengeRule === r.id && styles.ruleOn]} onPress={() => setChallengeRule(r.id as any)}>
            <Text style={[styles.ruleText, challengeRule === r.id && styles.ruleTextOn]}>{r.label}</Text>
          </Pressable>
        ))}
      </View>
      {bot.id === 'baloney' ? <Text style={styles.note}>Baloney only plays 5-point challenge.</Text> : null}

      <Text style={styles.label}>RATED</Text>
      <View style={styles.row}>
        {[{ v: true, l: 'Rated' }, { v: false, l: 'Casual' }].map(o => (
          <Pressable key={String(o.v)} style={[styles.chip, rated === o.v && styles.chipOn]} onPress={() => setRated(o.v)}>
            <Text style={[styles.chipText, rated === o.v && styles.chipTextOn]}>{o.l}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable style={[styles.cta, busy && { opacity: 0.7 }]} onPress={start} disabled={busy}>
        {busy ? <ActivityIndicator color="#1a2a16" /> : <Text style={styles.ctaText}>START GAME</Text>}
      </Pressable>
    </ScrollView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, paddingTop: 64 },
  back: { color: colors.muted, fontSize: 15, fontFamily: fonts.medium },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 10, marginBottom: 18, backgroundColor: colors.surface2, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.lineStrong },
  avatar: { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.surface3 },
  vs: { color: colors.gold, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.5 },
  name: { color: colors.ink, fontSize: 28, fontFamily: fonts.extraBold, letterSpacing: -0.5 },
  meta: { color: colors.muted, fontSize: 14, marginTop: 4, fontFamily: fonts.medium },
  label: { color: colors.muted, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.1, marginBottom: 10, marginTop: 18 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.lineStrong },
  chipOn: { backgroundColor: 'rgba(245,184,0,0.14)', borderColor: 'rgba(245,184,0,0.55)' },
  chipText: { color: colors.ink2, fontSize: 15, fontFamily: fonts.bold },
  chipTextOn: { color: colors.goldInk },
  rule: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 10, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.lineStrong },
  ruleOn: { backgroundColor: 'rgba(245,184,0,0.14)', borderColor: 'rgba(245,184,0,0.55)' },
  ruleText: { color: colors.ink2, fontSize: 15, fontFamily: fonts.medium },
  ruleTextOn: { color: colors.goldInk, fontFamily: fonts.bold },
  note: { color: colors.bronze, fontSize: 13, marginTop: 8 },
  cta: { marginTop: 28, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center' },
  ctaText: { color: '#1a2a16', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  errorBox: { backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 12, padding: 12, marginTop: 8, borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)' },
  errorText: { color: colors.crimsonInk, fontSize: 14, lineHeight: 20 },
  });
}
