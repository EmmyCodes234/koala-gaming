import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

type GameState = {
  id: string;
  status: string;
  endReason?: string | null;
  winnerIndex?: 0 | 1 | 'draw';
  viewerSeat?: 0 | 1 | 'spectator';
  rated?: boolean;
  p1RatingDelta?: number;
  p2RatingDelta?: number;
  p1RatingBefore?: number;
  p2RatingBefore?: number;
  playerOne: { name: string; score: number; userId?: string | null };
  playerTwo: { name: string; score: number; userId?: string | null };
  moves: Array<{ kind: string; playerIndex: 0 | 1; word?: string; hookedWord?: string; coord?: string; points?: number; totalScore?: number }>;
  dictionary: string;
};

export function ResultScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const { user } = useAuth();
  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch<{ game: GameState }>(`/api/games/${gameId}`);
        setGame(data.game);
      } finally { setLoading(false); }
    })();
  }, [gameId]);

  async function runAnalysis() {
    if (!game) return;
    setAnalyzing(true);
    try {
      const data = await apiFetch<any>(`/api/games/${gameId}/analyze`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const best = data?.analysis?.bestMove;
      if (best) {
        const word = best.word || best.tiles?.map((t: any) => t.letter).join('') || 'Best move';
        const score = best.score != null ? ` for ${best.score}` : '';
        setAnalysis(`Best move at final position: ${word}${score}. (Full analysis view coming next.)`);
      } else {
        setAnalysis('Analysis ready. (Full analysis view coming next.)');
      }
    } catch (e: any) {
      setAnalysis(e?.message || 'Could not load analysis.');
    } finally { setAnalyzing(false); }
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>;
  if (!game) return <View style={styles.center}><Text style={styles.muted}>Game not found.</Text></View>;

  const myIndex = game.viewerSeat === 0 || game.viewerSeat === 1
    ? game.viewerSeat
    : user?.id === game.playerOne.userId ? 0 : user?.id === game.playerTwo.userId ? 1 : null;
  const iWon = myIndex !== null && game.winnerIndex === myIndex;
  const tied = game.winnerIndex === 'draw' || game.winnerIndex === null || game.winnerIndex === undefined;
  const headline = tied ? "It's a draw" : iWon ? 'You win!' : 'Good game';
  const myDelta = myIndex === 0 ? game.p1RatingDelta : myIndex === 1 ? game.p2RatingDelta : undefined;
  const lastMoves = game.moves.slice(-6).reverse();

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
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

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent moves</Text>
        {lastMoves.length === 0 ? <Text style={styles.muted}>No moves recorded.</Text> : lastMoves.map((m, i) => (
          <View key={i} style={styles.moveRow}>
            <Text style={styles.moveWho}>{m.playerIndex === 0 ? game.playerOne.name : game.playerTwo.name}</Text>
            <Text style={styles.moveWord}>{m.kind === 'play' ? (m.hookedWord || m.word || 'Play') : m.kind.toUpperCase()}</Text>
            <Text style={styles.moveScore}>{m.points != null ? `${m.points >= 0 ? '+' : ''}${m.points}` : ''}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Analysis</Text>
        <Text style={styles.muted}>Review the final position and spot your best play.</Text>
        {analysis ? <Text style={styles.analysis}>{analysis}</Text> : null}
        <Pressable style={[styles.secondaryBtn, analyzing && { opacity: 0.7 }]} onPress={runAnalysis} disabled={analyzing}>
          {analyzing ? <ActivityIndicator color={colors.goldInk} /> : <Text style={styles.secondaryBtnText}>ANALYZE FINAL POSITION</Text>}
        </Pressable>
      </View>

      <Pressable style={styles.cta} onPress={() => navigation.replace('BotSelect')}>
        <Text style={styles.ctaText}>PLAY ANOTHER BOT</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, paddingTop: 72 },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: colors.gold, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.6, textAlign: 'center', marginBottom: 8 },
  title: { color: colors.ink, fontSize: 36, fontFamily: fonts.extraBold, textAlign: 'center', letterSpacing: -0.5 },
  reason: { color: colors.ink2, fontSize: 16, fontFamily: fonts.regular, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  ratingLine: { color: colors.goldInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', marginBottom: 14 },
  scoreBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface2, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.lineStrong, marginBottom: 16 },
  scoreSide: { flex: 1, alignItems: 'center' },
  name: { color: colors.ink3, fontSize: 14, fontFamily: fonts.bold, marginBottom: 6 },
  score: { color: colors.ink, fontSize: 42, fontFamily: fonts.extraBold },
  scoreWin: { color: colors.goldInk },
  dash: { color: colors.faint, fontSize: 28, fontFamily: fonts.bold, paddingHorizontal: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: colors.lineStrong, marginBottom: 14 },
  cardTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginBottom: 10 },
  muted: { color: colors.ink2, fontSize: 14, lineHeight: 21, fontFamily: fonts.regular },
  moveRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  moveWho: { flex: 1, color: colors.ink3, fontSize: 13, fontFamily: fonts.regular },
  moveWord: { flex: 1, color: colors.ink, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center' },
  moveScore: { width: 40, color: colors.goldInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'right' },
  analysis: { color: colors.ink2, fontSize: 14, lineHeight: 22, marginTop: 12, marginBottom: 4 },
  secondaryBtn: { marginTop: 14, paddingVertical: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)', backgroundColor: 'rgba(245,184,0,0.08)' },
  secondaryBtnText: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  cta: { marginTop: 10, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center' },
  ctaText: { color: '#1a2a16', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
});
