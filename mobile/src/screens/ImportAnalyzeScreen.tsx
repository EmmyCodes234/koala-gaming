import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, useWindowDimensions,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import { MiniBoard } from '@/components/MiniBoard';
import { XIcon } from '@/components/TileIcons';
import { parseGcgToGame, buildBoardAtPly, exportGameToGcg, type ParsedGcgGame } from '@/lib/gcg';
import { saveAndShareTextFile } from '@/lib/shareFile';

type Props = NativeStackScreenProps<RootStackParamList, 'ImportAnalyze'>;

type Candidate = {
  rank: number; coord: string; word: string; score: number; leave: string;
  tilesPlaced: Array<{ r: number; c: number; letter: string; isBlank?: boolean }>;
  isBingo: boolean;
};
type PlayerSummary = {
  name: string; turnsAnalyzed: number; accuracyPct: number; avgEquityLoss: number;
  estimatedElo: number; bestPlaysCount: number; bingosCount: number;
};
type MatchReport = {
  lexicon: string; totalPliesAnalyzed: number;
  players: [PlayerSummary, PlayerSummary];
  turningPoint: {
    ply: number; playerName: string; playedWord: string; playedCoord: string;
    playedPoints: number; bestWord: string; bestCoord: string; bestPoints: number; equityLoss: number;
  } | null;
};

function samePlay(cand: Candidate, playedTiles?: Array<{ r: number; c: number; letter: string }>): boolean {
  if (!playedTiles || playedTiles.length === 0) return false;
  if (cand.tilesPlaced.length !== playedTiles.length) return false;
  const key = (t: { r: number; c: number; letter: string }) => `${t.r},${t.c},${t.letter.toUpperCase()}`;
  const a = new Set(cand.tilesPlaced.map(key));
  return playedTiles.every((t) => a.has(key(t)));
}

export function ImportAnalyzeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const boardSize = Math.min(width - 72, 360);

  const [parsed, setParsed] = useState<ParsedGcgGame | null>(null);
  const [ply, setPly] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [dictOverride, setDictOverride] = useState<'auto' | 'CSW24' | 'NWL23'>('auto');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candLoading, setCandLoading] = useState(false);
  const [report, setReport] = useState<MatchReport | null>(null);
  const [ghostIdx, setGhostIdx] = useState<number | null>(null);
  const reqSeqRef = useRef(0);
  const reportSeqRef = useRef(0);

  const totalMoves = parsed?.moves.length ?? 0;
  const clampedPly = Math.max(0, Math.min(totalMoves, ply));
  const effectiveDict = !parsed ? 'CSW24' : dictOverride === 'auto' ? parsed.dictionary : dictOverride;

  const boardView = useMemo(
    () => (parsed ? buildBoardAtPly(parsed.moves, clampedPly) : { board: {}, lastWordKeys: [], p1Score: 0, p2Score: 0 }),
    [parsed, clampedPly],
  );
  const mvAtPly = parsed && clampedPly < totalMoves ? parsed.moves[clampedPly] : null;
  const activeRackStr = mvAtPly?.rackStr ?? '';
  const mappedBoard = useMemo(() => {
    const out: Record<string, { letter: string; points: number; isBlank?: boolean }> = {};
    for (const [k, v] of Object.entries(boardView.board)) out[k] = { letter: v.letter, points: v.points, isBlank: v.isBlank };
    return out;
  }, [boardView]);

  const ghostKeys = ghostIdx !== null && candidates[ghostIdx]
    ? candidates[ghostIdx].tilesPlaced.map((t) => `${t.r},${t.c}`)
    : boardView.lastWordKeys;

  function loadText(text: string) {
    setError(null);
    const game = parseGcgToGame(text);
    if (game.moves.length === 0) {
      setError('No moves found in that file. Make sure it is a standard .gcg transcript.');
      setParsed(null);
      return;
    }
    setParsed(game);
    setPly(0);
    setGhostIdx(null);
    setCandidates([]);
    setReport(null);
  }

  async function pickFile() {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const text = await FileSystem.readAsStringAsync(asset.uri);
      loadText(text);
    } catch {
      setError('Could not read that file. Try a .gcg transcript.');
    }
  }

  // Position analysis at active ply (web AnalyzeWorkspaceClient parity).
  useEffect(() => {
    if (!parsed) return;
    const rackChars = activeRackStr.split('').filter((ch) => ch === '?' || (ch >= 'A' && ch <= 'Z')).slice(0, 7);
    if (rackChars.length === 0) { setCandidates([]); return; }
    const seq = ++reqSeqRef.current;
    setCandLoading(true);
    setGhostIdx(null);
    void apiFetch<any>('/api/analyze/position', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'position',
        dictionary: effectiveDict,
        ply: clampedPly,
        deep: false,
        rack: rackChars,
        moves: parsed.moves,
      }),
    })
      .then((data) => {
        if (reqSeqRef.current === seq) setCandidates(data.analysis?.candidates ?? []);
      })
      .catch(() => { if (reqSeqRef.current === seq) setCandidates([]); })
      .finally(() => { if (reqSeqRef.current === seq) setCandLoading(false); });
  }, [parsed, activeRackStr, clampedPly, effectiveDict]);

  // Match report for the whole imported game.
  useEffect(() => {
    if (!parsed || parsed.moves.length === 0) { setReport(null); return; }
    const seq = ++reportSeqRef.current;
    void apiFetch<any>('/api/analyze/position', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'report',
        dictionary: effectiveDict,
        playerOneName: parsed.playerOne.name,
        playerTwoName: parsed.playerTwo.name,
        moves: parsed.moves,
      }),
    })
      .then((data) => { if (reportSeqRef.current === seq && data.report) setReport(data.report); })
      .catch(() => { /* ignore */ });
  }, [parsed, effectiveDict]);

  const playedIdx = mvAtPly?.kind === 'play'
    ? candidates.findIndex((c) => samePlay(c, mvAtPly.tilesPlaced))
    : -1;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.backRow}>
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>

          <Text style={styles.pageTitle}>Import .gcg</Text>
          <Text style={styles.pageSub}>
            Import a finished .gcg game to review every turn, find the best plays, and read the match report.
          </Text>

          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={8} accessibilityLabel="Dismiss error">
                <XIcon size={13} color={colors.ink} />
              </Pressable>
            </View>
          ) : null}

          {!parsed ? (
            <View style={styles.pickCard}>
              <Pressable style={({ pressed }) => [styles.pickBtn, pressed && styles.btnPressed2]} onPress={() => void pickFile()}>
                <Text style={styles.pickBtnText}>Choose .gcg file</Text>
              </Pressable>
              <Pressable onPress={() => setPasteOpen((v) => !v)} hitSlop={8} style={styles.pasteToggle}>
                <Text style={styles.pasteToggleText}>{pasteOpen ? 'Hide paste box' : 'Paste GCG text instead'}</Text>
              </Pressable>
              {pasteOpen ? (
                <>
                  <TextInput
                    value={pasteText}
                    onChangeText={setPasteText}
                    placeholder="#title …\n>nick: RACK 8H WORD 12 12"
                    placeholderTextColor={colors.faint}
                    multiline
                    textAlignVertical="top"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.pasteInput}
                  />
                  <Pressable
                    style={({ pressed }) => [styles.parseBtn, (!pasteText.trim() || pressed) && styles.btnDisabled]}
                    onPress={() => loadText(pasteText)}
                    disabled={!pasteText.trim()}
                  >
                    <Text style={styles.parseBtnText}>Parse transcript</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : (
            <>
              <View style={styles.panel}>
                <Text style={styles.gameTitle} numberOfLines={2}>{parsed.title}</Text>
                <Text style={styles.gameSub}>
                  {parsed.playerOne.name} {parsed.playerOne.score} – {parsed.playerTwo.score} {parsed.playerTwo.name}
                  {parsed.endReason ? ` · ${parsed.endReason}` : ''}
                </Text>
                <View style={styles.dictRow}>
                  {([
                    { id: 'auto' as const, label: 'Auto' },
                    { id: 'CSW24' as const, label: 'CSW24' },
                    { id: 'NWL23' as const, label: 'NWL23' },
                  ]).map((o) => {
                    const active = dictOverride === o.id;
                    return (
                      <Pressable
                        key={o.id}
                        onPress={() => setDictOverride(o.id)}
                        style={[styles.dictPill, active && styles.dictPillActive]}
                      >
                        <Text style={[styles.dictPillText, active ? styles.dictPillTextActive : styles.dictPillTextMuted]}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    style={styles.dictPill}
                    onPress={() => {
                      void saveAndShareTextFile(
                        'koala-study.gcg',
                        exportGameToGcg({
                          id: 'study',
                          dictionary: effectiveDict,
                          minutesPerSide: 10,
                          playerOne: parsed.playerOne,
                          playerTwo: parsed.playerTwo,
                          moves: parsed.moves,
                          endReason: parsed.endReason,
                        }),
                        'text/plain',
                      ).catch(() => {});
                    }}
                  >
                    <Text style={styles.dictPillTextMuted}>Export .gcg</Text>
                  </Pressable>
                </View>

                <View style={styles.boardCenter}>
                  <MiniBoard board={mappedBoard} lastWordKeys={ghostKeys} size={boardSize} />
                </View>

                <View style={styles.scoreRow}>
                  <Text numberOfLines={1} style={styles.scoreSide}>{parsed.playerOne.name}</Text>
                  <Text style={styles.scoreBig}>{boardView.p1Score} – {boardView.p2Score}</Text>
                  <Text numberOfLines={1} style={[styles.scoreSide, { textAlign: 'right' }]}>{parsed.playerTwo.name}</Text>
                </View>

                <Text style={styles.moveLine}>
                  {mvAtPly
                    ? `${mvAtPly.playerName}: ${mvAtPly.word} +${mvAtPly.points}${mvAtPly.coord !== '-' ? ` (${mvAtPly.coord})` : ''}${mvAtPly.rackStr ? ` · Rack ${mvAtPly.rackStr}` : ''}`
                    : 'Final position'}
                </Text>

                <View style={styles.stepperRow}>
                  <Pressable style={styles.stepBtn} onPress={() => setPly(0)} disabled={clampedPly === 0}><Text style={styles.stepBtnText}>« First</Text></Pressable>
                  <Pressable style={styles.stepBtn} onPress={() => setPly((p) => Math.max(0, p - 1))} disabled={clampedPly === 0}><Text style={styles.stepBtnText}>‹ Prev</Text></Pressable>
                  <Text style={styles.plyLabel}>Ply {clampedPly}/{totalMoves}</Text>
                  <Pressable style={styles.stepBtn} onPress={() => setPly((p) => Math.min(totalMoves, p + 1))} disabled={clampedPly >= totalMoves}><Text style={styles.stepBtnText}>Next ›</Text></Pressable>
                  <Pressable style={styles.stepBtn} onPress={() => setPly(totalMoves)} disabled={clampedPly >= totalMoves}><Text style={styles.stepBtnText}>End »</Text></Pressable>
                </View>
              </View>

              <View style={[styles.panel, { marginTop: 16 }]}>
                <View style={styles.panelHeadRow}>
                  <Text style={styles.panelHeadTitle}>Best plays</Text>
                  <Text style={styles.panelHeadMeta}>
                    {activeRackStr ? `Rack ${activeRackStr}` : 'No rack at this ply'}
                  </Text>
                </View>
                {candLoading ? (
                  <View style={styles.centerRow}><ActivityIndicator color={colors.gold} /><Text style={styles.mutedText}>Analyzing…</Text></View>
                ) : candidates.length === 0 ? (
                  <Text style={styles.emptyText}>
                    {activeRackStr ? 'No legal plays found for this rack.' : 'Step to a play turn to see the best plays for its rack.'}
                  </Text>
                ) : (
                  candidates.slice(0, 8).map((c, i) => {
                    const isPlayed = i === playedIdx;
                    const isGhost = ghostIdx === i;
                    return (
                      <Pressable
                        key={`${c.coord}-${c.word}-${i}`}
                        onPress={() => setGhostIdx(isGhost ? null : i)}
                        style={[styles.candRow, (isPlayed || isGhost) && styles.candRowHot]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.candTopRow}>
                            <Text style={styles.candWord}>{c.word}</Text>
                            {c.isBingo ? <View style={styles.bingoPill}><Text style={styles.bingoPillText}>BINGO</Text></View> : null}
                            {isPlayed ? <View style={styles.playedPill}><Text style={styles.playedPillText}>Played</Text></View> : null}
                          </View>
                          <Text style={styles.candSub}>{c.coord} · Leave {c.leave || '—'}</Text>
                        </View>
                        <Text style={styles.candScore}>+{c.score}</Text>
                      </Pressable>
                    );
                  })
                )}
              </View>

              {report ? (
                <View style={[styles.panel, { marginTop: 16 }]}>
                  <Text style={styles.panelHeadTitle}>Match report</Text>
                  {report.players.map((p, i) => (
                    <View key={i} style={styles.reportRow}>
                      <Text numberOfLines={1} style={styles.reportName}>{p.name}</Text>
                      <Text style={styles.reportStats}>
                        {Math.round(p.accuracyPct)}% accuracy · ~{Math.round(p.estimatedElo)} Elo · −{p.avgEquityLoss.toFixed(1)} avg
                      </Text>
                    </View>
                  ))}
                  {report.turningPoint ? (
                    <Text style={styles.reportTurning}>
                      Turning point: {report.turningPoint.playerName} played {report.turningPoint.playedWord} +{report.turningPoint.playedPoints}
                      {report.turningPoint.bestWord ? ` (best ${report.turningPoint.bestWord} +${report.turningPoint.bestPoints})` : ''}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <Pressable
                style={styles.newImportBtn}
                onPress={() => { setParsed(null); setPly(0); setCandidates([]); setReport(null); setGhostIdx(null); }}
              >
                <Text style={styles.newImportText}>Import another game</Text>
              </Pressable>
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
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  btnPressed2: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  btnDisabled: { opacity: 0.45 },

  backRow: { alignSelf: 'flex-start', marginBottom: 10, minHeight: 32, justifyContent: 'center' },
  backLink: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold },
  pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.bold, letterSpacing: -0.6, lineHeight: 30 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 10, maxWidth: 560 },

  errorBanner: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
    marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
    backgroundColor: 'rgba(224,62,82,0.12)', paddingHorizontal: 16, paddingVertical: 12,
  },
  errorBannerText: { flex: 1, color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },

  pickCard: { marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  pickBtn: {
    minHeight: 50, width: '100%', borderRadius: 12, backgroundColor: colors.gold,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center', paddingVertical: 14,
  },
  pickBtnText: { color: '#181715', fontSize: 15, fontFamily: fonts.extraBold },
  pasteToggle: { alignSelf: 'center', marginTop: 12, minHeight: 36, justifyContent: 'center' },
  pasteToggleText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
  pasteInput: {
    marginTop: 4, minHeight: 140, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink,
    fontSize: 12, fontFamily: fonts.regular,
  },
  parseBtn: {
    marginTop: 10, minHeight: 42, borderRadius: 10, backgroundColor: colors.surface3,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  parseBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

  panel: { marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16 },
  gameTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
  gameSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 4 },
  dictRow: { flexDirection: 'row', gap: 4, alignSelf: 'flex-start', borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 12 },
  dictPill: { minHeight: 36, borderRadius: 8, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  dictPillActive: { backgroundColor: colors.wash },
  dictPillText: { fontSize: 11.5, fontFamily: fonts.bold },
  dictPillTextActive: { color: colors.ink },
  dictPillTextMuted: { color: colors.muted },
  boardCenter: { alignItems: 'center', marginTop: 14 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12 },
  scoreSide: { flex: 1, color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
  scoreBig: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
  moveLine: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, marginTop: 8, textAlign: 'center' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 14 },
  stepBtn: {
    minHeight: 38, borderRadius: 9, backgroundColor: colors.surface3, paddingHorizontal: 12,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center',
  },
  stepBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  plyLabel: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

  panelHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 },
  panelHeadTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  panelHeadMeta: { color: colors.muted2, fontSize: 11, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  centerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 20 },
  mutedText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  emptyText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, paddingVertical: 12 },
  candRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    borderRadius: 10, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 10, paddingVertical: 9,
  },
  candRowHot: { borderColor: 'rgba(245,198,66,0.5)', backgroundColor: colors.rail },
  candTopRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  candWord: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
  bingoPill: { borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.16)', paddingHorizontal: 6, paddingVertical: 2 },
  bingoPillText: { color: colors.goldInk, fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
  playedPill: { borderRadius: 999, backgroundColor: 'rgba(34,153,104,0.16)', paddingHorizontal: 6, paddingVertical: 2 },
  playedPillText: { color: colors.emeraldInk, fontSize: 9, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
  candSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2, fontVariant: ['tabular-nums'] },
  candScore: { color: colors.goldInk, fontSize: 14, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },

  reportRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  reportName: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flexShrink: 1 },
  reportStats: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
  reportTurning: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 10 },

  newImportBtn: { alignSelf: 'center', marginTop: 18, minHeight: 38, justifyContent: 'center', paddingHorizontal: 12 },
  newImportText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
  });
}
