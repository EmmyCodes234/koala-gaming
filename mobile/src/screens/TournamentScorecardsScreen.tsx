import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { useMemo } from 'react';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentScorecards'>;

interface QrScorecard {
  userId: string;
  handle: string;
  name: string;
  divisionName: string;
  url: string;
}

export function TournamentScorecardsScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [cards, setCards] = useState<QrScorecard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ cards?: QrScorecard[]; error?: string }>(
          `/api/tournaments/${encodeURIComponent(slug)}/qr-cards`,
        );
        if (cancelled) return;
        setCards(data.cards ?? []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Could not load scorecards.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  async function copyAll() {
    const text = cards.map((c) => `@${c.handle} (${c.divisionName}): ${c.url}`).join('\n');
    await Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Back to run sheet</Text>
          </Pressable>

          <View style={styles.headRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.pageTitle}>Printable scorecards</Text>
              <Text style={styles.pageSub}>
                One card per player. Players scan their own QR code after the game to enter both
                scores. Print before the event — the cards work for every round, and survive
                re-pairings or division moves.
              </Text>
            </View>
            <Pressable
              style={[styles.amberBtn, (loading || cards.length === 0) && styles.btnBusy]}
              disabled={loading || cards.length === 0}
              onPress={() => void copyAll()}
            >
              <Text style={styles.amberBtnText}>{copied ? 'Copied!' : 'Copy all links'}</Text>
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={6}><Text style={styles.errorDismiss}>✕</Text></Pressable>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.panel}>
              <ActivityIndicator color={colors.gold} />
              <Text style={styles.panelText}>Preparing scorecards…</Text>
            </View>
          ) : cards.length === 0 ? (
            <View style={styles.panel}>
              <Text style={styles.panelText}>No entered players yet. Add players first, then print their scorecards.</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {cards.map((card) => (
                <Pressable
                  key={card.userId}
                  style={styles.card}
                  onPress={() => {
                    const m = /[?&]t=([^&#]+)/.exec(card.url);
                    const token = m ? decodeURIComponent(m[1]) : undefined;
                    if (token) navigation.navigate('TournamentQr', { slug, token });
                    else void Clipboard.setStringAsync(card.url);
                  }}
                  accessibilityLabel={`Open scorecard for ${card.handle}`}
                >
                  <Text numberOfLines={1} style={styles.cardHandle}>@{card.handle}</Text>
                  <Text numberOfLines={1} style={styles.cardDivision}>{card.divisionName}</Text>
                  <Text style={styles.cardEyebrow}>SCAN AFTER YOUR GAME</Text>
                  <View style={styles.qrWrap}>
                    <QRCode value={card.url} size={148} backgroundColor="#ffffff" color="#111111" />
                  </View>
                  <Text numberOfLines={2} style={styles.cardUrl}>{card.url}</Text>
                  <Text style={styles.cardHint}>Tap to open scorecard</Text>
                </Pressable>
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
    column: { width: '100%', maxWidth: 920, alignSelf: 'center' },
    backRow: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    headRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
    pageTitle: { color: colors.ink, fontSize: 20, fontFamily: fonts.bold },
    pageSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 4, maxWidth: 560 },
    btnBusy: { opacity: 0.5 },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    amberBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)', backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    panel: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 24, alignItems: 'center', gap: 10 },
    panelText: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 19 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: {
      width: '100%', maxWidth: 300, flexGrow: 1,
      borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
      padding: 16, alignItems: 'center',
    },
    cardHandle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
    cardDivision: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
    cardEyebrow: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.6, marginTop: 8, textTransform: 'uppercase' },
    qrWrap: { marginTop: 4, backgroundColor: '#ffffff', padding: 6, borderRadius: 8 },
    cardUrl: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 8, textAlign: 'center' },
    cardHint: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular, marginTop: 4 },
  });
}
