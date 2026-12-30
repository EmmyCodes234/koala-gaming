import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

type GameState = {
  id: string;
  status: string;
  endReason?: string | null;
  winnerIndex?: 0 | 1 | null;
  playerOne: { name: string; score: number; userId?: string | null };
  playerTwo: { name: string; score: number; userId?: string | null };
  moves: Array<{ kind: string; playerIndex: 0 | 1; word?: string; score?: number; totalScore?: number }>;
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

  const myIndex = user?.id === game.playerOne.userId ? 0 : user?.id === game.playerTwo.userId ? 1 : null;
  const iWon = myIndex !== null && game.winnerIndex === myIndex;
  const tied = game.winnerIndex === null || game.winnerIndex === undefined;
  const headline = tied ? "It's a draw" : iWon ? 'You win!' : 'Good game';
  const lastMoves = game.moves.slice(-6).reverse();

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={styles.eyebrow}>GAME OVER</Text>
      <Text style={styles.title}>{headline}</Text>
      <Text style={styles.reason}>{game.endReason || 'Game finished.'}</Text>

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
            <Text style={styles.moveWord}>{m.kind === 'play' ? (m.word || 'Play') : m.kind.toUpperCase()}</Text>
            <Text style={styles.moveScore}>{m.score != null ? `+${m.score}` : ''}</Text>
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
  eyebrow: { color: colors.gold, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textAlign: 'center', marginBottom: 8 },
  title: { color: colors.ink, fontSize: 36, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 },
  reason: { color: '#b9cdc3', fontSize: 16, textAlign: 'center', marginTop: 8, marginBottom: 22 },
  scoreBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface2, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.lineStrong, marginBottom: 16 },
  scoreSide: { flex: 1, alignItems: 'center' },
  name: { color: colors.ink3, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  score: { color: colors.ink, fontSize: 42, fontWeight: '800' },
  scoreWin: { color: colors.goldInk },
  dash: { color: colors.faint, fontSize: 28, fontWeight: '700', paddingHorizontal: 8 },
  card: { backgroundColor: colors.surface2, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.lineStrong, marginBottom: 14 },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  muted: { color: '#b9cdc3', fontSize: 14, lineHeight: 21 },
  moveRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  moveWho: { flex: 1, color: colors.ink3, fontSize: 13 },
  moveWord: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  moveScore: { width: 40, color: colors.goldInk, fontSize: 14, fontWeight: '700', textAlign: 'right' },
  analysis: { color: colors.ink2, fontSize: 14, lineHeight: 22, marginTop: 12, marginBottom: 4 },
  secondaryBtn: { marginTop: 14, paddingVertical: 14, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(245,184,0,0.45)', backgroundColor: 'rgba(245,184,0,0.08)' },
  secondaryBtnText: { color: colors.goldInk, fontSize: 13, fontWeight: '800', letterSpacing: 0.6 },
  cta: { marginTop: 10, backgroundColor: colors.gold, borderRadius: 16, paddingVertical: 18, alignItems: 'center' },
  ctaText: { color: '#1a2a16', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
});
