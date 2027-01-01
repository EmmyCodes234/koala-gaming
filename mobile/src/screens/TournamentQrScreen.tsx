import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { CloseIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentQr'>;

interface QrEntryContext {
  tournamentName: string;
  slug: string;
  myHandle: string;
  myName: string;
  mySeatIndex: 0 | 1 | null;
  tableId: string | null;
  tableNumber: number | null;
  roundNumber: number | null;
  divisionName: string | null;
  opponentHandle: string | null;
  opponentName: string | null;
  alreadyRecorded: boolean;
  recordedScore: { p1Score: number; p2Score: number } | null;
  gameInProgress: boolean;
  message: string;
}

function parseTokenFromInput(raw: string): { slug: string; token: string } | null {
  const text = raw.trim();
  if (!text) return null;
  // Full URL: .../tournaments/<slug>/qr?t=<token>
  const m = /\/tournaments\/([^/?#]+)\/qr\?t=([^&#]+)/.exec(text);
  if (m) return { slug: decodeURIComponent(m[1]), token: decodeURIComponent(m[2]) };
  const m2 = /[?&]t=([^&#]+)/.exec(text);
  if (m2) return { slug: '', token: decodeURIComponent(m2[1]) };
  return { slug: '', token: text };
}

export function TournamentQrScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const initialSlug = route.params?.slug ?? '';
  const initialToken = route.params?.token ?? (route.params as { t?: string } | undefined)?.t ?? '';
  const [slug, setSlug] = useState(initialSlug);
  const [token, setToken] = useState(initialToken);
  const [pasteText, setPasteText] = useState('');
  const [ctx, setCtx] = useState<QrEntryContext | null>(null);
  const [loading, setLoading] = useState(!!initialToken);
  const [error, setError] = useState<string | null>(null);
  const [p1Score, setP1Score] = useState('');
  const [p2Score, setP2Score] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const scannedRef = useRef(false);

  const load = useCallback(async (forSlug: string, forToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<QrEntryContext & { error?: string }>(
        `/api/tournaments/${encodeURIComponent(forSlug)}/qr?t=${encodeURIComponent(forToken)}`,
      );
      setCtx(data);
      setSlug(forSlug);
      setToken(forToken);
    } catch (e: any) {
      setCtx(null);
      setError(e?.message || 'This scorecard link is not valid.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialSlug && initialToken) void load(initialSlug, initialToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openFromPaste() {
    const parsed = parseTokenFromInput(pasteText);
    if (!parsed) {
      setError('Paste your scorecard link first.');
      return;
    }
    const forSlug = parsed.slug || slug.trim();
    if (!forSlug) {
      setError('That link is missing the tournament. Paste the full scorecard link.');
      return;
    }
    await load(forSlug, parsed.token);
  }

  async function openScanner() {
    setError(null);
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setError('Camera access is off. Allow it in Settings, or paste your scorecard link instead.');
        return;
      }
    }
    scannedRef.current = false;
    setScannerOpen(true);
  }

  async function onBarcodeScanned({ data }: { data: string }) {
    if (scannedRef.current) return;
    scannedRef.current = true;
    setScannerOpen(false);
    const parsed = parseTokenFromInput(data);
    if (!parsed) {
      setError('That QR code is not a Koala scorecard.');
      return;
    }
    const forSlug = parsed.slug || slug.trim() || initialSlug;
    if (!forSlug) {
      setError('That QR code is missing the tournament. Scan your own scorecard, or paste the full link.');
      return;
    }
    await load(forSlug, parsed.token);
  }

  async function pasteFromClipboard() {
    const text = await Clipboard.getStringAsync();
    setPasteText(text);
    const parsed = parseTokenFromInput(text);
    if (parsed?.slug && parsed?.token) await load(parsed.slug, parsed.token);
  }

  const submit = async () => {
    if (!ctx?.tableId) return;
    const n1 = Number(p1Score);
    const n2 = Number(p2Score);
    if (
      p1Score.trim() === '' || p2Score.trim() === '' ||
      !Number.isFinite(n1) || !Number.isFinite(n2) || n1 < 0 || n2 < 0
    ) {
      setError('Enter both scores as whole numbers.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/qr`, {
        method: 'POST',
        body: JSON.stringify({ token, tableId: ctx.tableId, p1Score: n1, p2Score: n2 }),
      });
      setDone(true);
    } catch (e: any) {
      setError(e?.message || 'Could not record the result.');
      await load(slug, token);
    } finally {
      setBusy(false);
    }
  };

  const myScoreFirst = ctx?.mySeatIndex === 0;
  const myScore = myScoreFirst ? p1Score : p2Score;
  const oppScore = myScoreFirst ? p2Score : p1Score;
  const setMyScore = (v: string) => { if (myScoreFirst) setP1Score(v); else setP2Score(v); };
  const setOppScore = (v: string) => { if (myScoreFirst) setP2Score(v); else setP1Score(v); };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Tournaments</Text>
          </Pressable>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.panel}>
              <ActivityIndicator color={colors.gold} />
              <Text style={styles.panelText}>Opening your scorecard…</Text>
            </View>
          ) : !ctx ? (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Scorecard not recognised</Text>
              <Text style={styles.panelSub}>
                This link doesn&rsquo;t match a player in this event. Ask a director for a fresh scorecard.
              </Text>
              {scannerOpen && permission?.granted ? (
                <View style={{ gap: 10, marginTop: 14 }}>
                  <CameraView
                    style={styles.scanner}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={onBarcodeScanned}
                  />
                  <Text style={styles.scannerHint}>Point the camera at your scorecard QR code.</Text>
                  <Pressable style={styles.outlineBtn} onPress={() => setScannerOpen(false)}>
                    <Text style={styles.outlineBtnText}>Close scanner</Text>
                  </Pressable>
                </View>
              ) : null}
              <View style={{ gap: 10, marginTop: 14 }}>
                <TextInput
                  value={pasteText}
                  onChangeText={setPasteText}
                  placeholder="Paste your scorecard link…"
                  placeholderTextColor={colors.muted2}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.pasteInput}
                  accessibilityLabel="Scorecard link"
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Pressable style={styles.amberBtn} onPress={() => void openScanner()}>
                    <Text style={styles.amberBtnText}>Scan QR code</Text>
                  </Pressable>
                  <Pressable style={styles.outlineBtn} onPress={() => void openFromPaste()}>
                    <Text style={styles.outlineBtnText}>Open scorecard</Text>
                  </Pressable>
                  <Pressable style={styles.outlineBtn} onPress={() => void pasteFromClipboard()}>
                    <Text style={styles.outlineBtnText}>Paste from clipboard</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : done || ctx.alreadyRecorded ? (
            <View style={[styles.panel, { alignItems: 'center' }]}>
              <Text style={styles.doneTitle}>Result recorded</Text>
              <Text style={styles.doneSub}>
                {ctx.recordedScore
                  ? `Table ${ctx.tableNumber} · ${ctx.recordedScore.p1Score}–${ctx.recordedScore.p2Score}`
                  : 'Thank you — the director has your score.'}
              </Text>
              <Text style={styles.doneNote}>
                Wrong score? Find a director — only crew can change a recorded result.
              </Text>
              <Pressable style={styles.amberBtn} onPress={() => navigation.navigate('TournamentDetail', { slug })}>
                <Text style={styles.amberBtnText}>Back to the room</Text>
              </Pressable>
            </View>
          ) : !ctx.tableId ? (
            <View style={[styles.panel, { alignItems: 'center' }]}>
              <Text style={styles.doneTitle}>Hi @{ctx.myHandle}</Text>
              <Text style={styles.doneSub}>{ctx.message}</Text>
              <Pressable style={styles.amberBtn} onPress={() => navigation.navigate('TournamentDetail', { slug })}>
                <Text style={styles.amberBtnText}>Back to the room</Text>
              </Pressable>
            </View>
          ) : ctx.gameInProgress ? (
            <View style={[styles.panel, { alignItems: 'center' }]}>
              <Text style={styles.doneTitle}>This game is still being played</Text>
              <Text style={styles.doneSub}>
                Table {ctx.tableNumber} is live online — its result records itself.
              </Text>
            </View>
          ) : (
            <View style={styles.panel}>
              <Text style={styles.eyebrow}>{ctx.tournamentName.toUpperCase()}</Text>
              <Text style={styles.formTitle}>Round {ctx.roundNumber} · Table {ctx.tableNumber}</Text>
              <Text style={styles.formSub}>
                {ctx.divisionName} · You ({ctx.mySeatIndex === 0 ? 'Player 1' : 'Player 2'}) vs @
                {ctx.opponentHandle ?? 'opponent'}
                {ctx.mySeatIndex === 0 ? ' · you went first' : ' · your opponent went first'}
              </Text>

              <View style={styles.scoresRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scoreLabel}>Your score</Text>
                  <TextInput
                    value={myScore}
                    onChangeText={setMyScore}
                    keyboardType="number-pad"
                    style={styles.scoreInput}
                    accessibilityLabel="Your score"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scoreLabel}>@{ctx.opponentHandle ?? 'Opponent'}</Text>
                  <TextInput
                    value={oppScore}
                    onChangeText={setOppScore}
                    keyboardType="number-pad"
                    style={styles.scoreInput}
                    accessibilityLabel="Opponent score"
                  />
                </View>
              </View>

              <Pressable style={[styles.amberBtnWide, busy && styles.btnBusy]} disabled={busy} onPress={() => void submit()}>
                {busy ? <ActivityIndicator color="#201806" /> : <Text style={styles.amberBtnText}>{busy ? 'Recording…' : 'Record result'}</Text>}
              </Pressable>
              <Text style={styles.formNote}>
                Double-check both scores — once recorded, only a director can change them.
              </Text>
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
    column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
    backRow: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    btnBusy: { opacity: 0.5 },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)', backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    panel: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 24 },
    panelText: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, marginTop: 10, textAlign: 'center' },
    panelTitle: { color: colors.ink, fontSize: 17, fontFamily: fonts.bold },
    panelSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 4 },
    pasteInput: {
      minHeight: 44, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.rail, paddingHorizontal: 12, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
    },
    doneTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold, textAlign: 'center' },
    doneSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 6, textAlign: 'center', fontVariant: ['tabular-nums'] },
    doneNote: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 12, textAlign: 'center', lineHeight: 18 },
    eyebrow: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.extraBold, letterSpacing: 1.1 },
    formTitle: { color: colors.ink, fontSize: 19, fontFamily: fonts.extraBold, marginTop: 4 },
    formSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 4, lineHeight: 18 },
    scoresRow: { flexDirection: 'row', gap: 12, marginTop: 20 },
    scoreLabel: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
    scoreInput: {
      minHeight: 52, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.rail, paddingHorizontal: 12, color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold,
    },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start',
    },
    amberBtnWide: {
      marginTop: 20, minHeight: 48, width: '100%', borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    amberBtnText: { color: '#201806', fontSize: 14, fontFamily: fonts.extraBold },
    outlineBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
    outlineBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    scanner: { width: '100%', height: 320, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000000' },
    scannerHint: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, textAlign: 'center' },
    formNote: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 8, textAlign: 'center' },
  });
}
