import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

type Seat = {
  userId?: string; botId?: string | null; name: string; score: number;
  rack: Array<{ id: string; letter: string; points: number }>;
};
type GameState = {
  id: string;
  status: string;
  endReason?: string | null;
  winnerIndex?: 0 | 1 | 'draw';
  viewerSeat?: 0 | 1 | 'spectator';
  rated?: boolean;
  vegasScoring?: boolean;
  boutMeta?: unknown;
  p1RatingDelta?: number;
  p2RatingDelta?: number;
  playerOne: Seat;
  playerTwo: Seat;
  moves: Array<unknown>;
  dictionary: string;
};
type MatchSummary = {
  name: string; accuracyPct: number; avgEquityLoss: number; estimatedElo: number;
  bestPlay: { ply: number; turnNumber: number; coord: string; word: string; points: number; equity: number } | null;
};
type MatchReport = {
  lexicon: string;
  totalPliesAnalyzed: number;
  players: [MatchSummary, MatchSummary];
  turningPoint: {
    ply: number; turnNumber: number; playerName: string; playedWord: string; playedCoord: string;
    playedPoints: number; bestWord: string; bestCoord: string; bestPoints: number; equityLoss: number;
  } | null;
};

export function ResultScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<MatchReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`);
        if (!cancelled) setGame(data.game);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [gameId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ report?: MatchReport }>(`/api/games/${encodeURIComponent(gameId)}/report`);
        if (!cancelled && data.report) setReport(data.report);
      } catch {
        // accuracy report is best-effort
      } finally {
        if (!cancelled) setReportLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [gameId]);

  if (loading || !game) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading result…</Text>
      </View>
    );
  }

  const mySeat: 0 | 1 | null =
    game.viewerSeat === 0 || game.viewerSeat === 1
      ? game.viewerSeat
      : user?.id === game.playerOne.userId ? 0 : user?.id === game.playerTwo.userId ? 1 : null;
  const iWon = mySeat !== null && game.winnerIndex === mySeat;
  const tied = game.winnerIndex === 'draw' || game.winnerIndex === null || game.winnerIndex === undefined;
  const headline = tied ? "It's a draw" : iWon ? 'You win!' : 'Good game';
  const myDelta = mySeat === 0 ? game.p1RatingDelta : mySeat === 1 ? game.p2RatingDelta : undefined;
  const botId = game.playerOne.botId ?? game.playerTwo.botId ?? null;
  const canAnalyze = !game.vegasScoring && !game.boutMeta;
  const totalMoves = game.moves.length;
  const myRackLen = mySeat === 1 ? game.playerTwo.rack.length : mySeat === 0 ? game.playerOne.rack.length : 0;
  const startPly = totalMoves > 0 && myRackLen === 0 ? totalMoves - 1 : totalMoves;
  const tp = report?.turningPoint ?? null;

  const openAnalyzer = (ply?: number) =>
    navigation.navigate('Analyzer', { gameId, ...(ply !== undefined ? { ply } : {}) });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 20 }]}
    >
      <View style={styles.column}>
        <Text style={styles.eyebrow}>GAME OVER</Text>
        <Text style={styles.title}>{headline}</Text>
        <Text style={styles.reason}>{game.endReason || 'Game finished.'}</Text>
        {game.rated && myDelta != null ? (
          <Text style={styles.ratingLine}>Rating {myDelta >= 0 ? '+' : ''}{myDelta}</Text>
        ) : null}

        <View style={styles.scoreBox}>
          <View style={styles.scoreSide}>
            <Text style={styles.name} numberOfLines={1}>{game.playerOne.name}</Text>
            <Text style={[styles.score, game.winnerIndex === 0 && styles.scoreWin]}>{game.playerOne.score}</Text>
          </View>
          <Text style={styles.dash}>–</Text>
          <View style={styles.scoreSide}>
            <Text style={styles.name} numberOfLines={1}>{game.playerTwo.name}</Text>
            <Text style={[styles.score, game.winnerIndex === 1 && styles.scoreWin]}>{game.playerTwo.score}</Text>
          </View>
        </View>

        {canAnalyze ? (
          <Pressable style={styles.cta} onPress={() => openAnalyzer(startPly)}>
            <Text style={styles.ctaText}>ANALYZE GAME</Text>
          </Pressable>
        ) : null}

        {/* Match accuracy at a glance (full replay lives in the Analyzer) */}
        {reportLoading && !report ? (
          <View style={styles.reportLoading}><Text style={styles.reportLoadingText}>Computing Ackee match accuracy report…</Text></View>
        ) : report && report.totalPliesAnalyzed > 0 ? (
          <View style={styles.reportCard}>
            <View style={styles.reportHead}>
              <Text style={styles.reportTitle}>Match Report</Text>
              <Text style={styles.reportMeta}>{report.totalPliesAnalyzed} turns · {report.lexicon}</Text>
            </View>
            <View style={styles.reportPlayers}>
              {report.players.map((p, idx) => (
                <View key={p.name + idx} style={styles.reportPlayer}>
                  <Text numberOfLines={2} style={styles.reportPlayerName}>{p.name}</Text>
                  <View style={styles.reportPlayerRow}>
                    <Text style={styles.reportAccuracy}>{p.accuracyPct}%</Text>
                    <Text style={styles.reportEst}>Est. {p.estimatedElo}</Text>
                  </View>
                  <View style={styles.reportPlayerRow2}>
                    <Text style={styles.reportEq}>-{p.avgEquityLoss.toFixed(1)} eq/t</Text>
                    {p.bestPlay ? (
                      <Pressable onPress={() => openAnalyzer(p.bestPlay!.ply)}>
                        <Text style={styles.reportBest}>{p.bestPlay.word} (+{p.bestPlay.points})</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
            {tp && tp.equityLoss >= 1 ? (
              <Pressable style={styles.turningRow} onPress={() => openAnalyzer(tp.ply)}>
                <Text style={styles.turningText}>
                  <Text style={styles.turningStrong}>Turning point (T{tp.turnNumber}): </Text>
                  {tp.playerName} played {tp.playedWord} ({tp.playedPoints}), best was{' '}
                  <Text style={{ color: colors.emeraldInk, fontFamily: fonts.bold }}>
                    {tp.bestCoord} {tp.bestWord} (+{tp.bestPoints})
                  </Text>
                </Text>
                <Text style={styles.turningLoss}>-{tp.equityLoss.toFixed(1)}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {botId ? (
          <Pressable style={styles.secondaryCta} onPress={() => navigation.replace('GameSetup', { botId })}>
            <Text style={styles.secondaryCtaText}>REMATCH</Text>
          </Pressable>
        ) : null}
        <Pressable style={styles.secondaryCta} onPress={() => navigation.replace('BotSelect')}>
          <Text style={styles.secondaryCtaText}>PLAY ANOTHER BOT</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },

  eyebrow: { color: colors.gold, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.6, textAlign: 'center', marginBottom: 8 },
  title: { color: colors.ink, fontSize: 36, fontFamily: fonts.extraBold, textAlign: 'center', letterSpacing: -0.5 },
  reason: { color: colors.ink2, fontSize: 16, fontFamily: fonts.regular, textAlign: 'center', marginTop: 8 },
  ratingLine: { color: colors.goldInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', marginTop: 6 },
  muted: { color: colors.ink2, fontSize: 14, lineHeight: 21, fontFamily: fonts.regular },

  scoreBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
    borderRadius: 14, padding: 20, borderWidth: 1, borderColor: colors.line, marginTop: 18, marginBottom: 14,
  },
  scoreSide: { flex: 1, alignItems: 'center' },
  name: { color: colors.ink3, fontSize: 14, fontFamily: fonts.bold, marginBottom: 6 },
  score: { color: colors.ink, fontSize: 42, fontFamily: fonts.extraBold },
  scoreWin: { color: colors.goldInk },
  dash: { color: colors.faint, fontSize: 28, fontFamily: fonts.bold, paddingHorizontal: 8 },

  cta: {
    backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 15,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', marginBottom: 14,
  },
  ctaText: { color: '#181715', fontSize: 15, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  secondaryCta: {
    marginTop: 10, borderRadius: 12, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, paddingVertical: 13, alignItems: 'center',
  },
  secondaryCtaText: { color: colors.ink, fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.4 },

  reportLoading: {
    marginBottom: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 12,
  },
  reportLoadingText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  reportCard: {
    marginBottom: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 16,
  },
  reportHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 8,
  },
  reportTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  reportMeta: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
  reportPlayers: { flexDirection: 'row', gap: 8, marginTop: 10 },
  reportPlayer: {
    flex: 1, borderRadius: 9, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.rail, paddingHorizontal: 10, paddingVertical: 8,
  },
  reportPlayerName: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold, lineHeight: 14 },
  reportPlayerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 },
  reportAccuracy: { color: colors.goldInk, fontSize: 14, fontFamily: fonts.extraBold },
  reportEst: { color: colors.ink2, fontSize: 10.5, fontFamily: fonts.medium },
  reportPlayerRow2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  reportEq: { color: colors.muted2, fontSize: 10, fontFamily: fonts.regular },
  reportBest: { color: colors.skyInk, fontSize: 10, fontFamily: fonts.bold },
  turningRow: {
    marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 10, paddingVertical: 6,
  },
  turningText: { flex: 1, color: colors.ink3, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16 },
  turningStrong: { color: colors.ink, fontFamily: fonts.bold },
  turningLoss: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.bold },
});
