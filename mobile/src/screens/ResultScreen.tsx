import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { exportGameToGcg, type GcgExportGame } from '@/lib/gcg';
import { saveAndShareTextFile } from '@/lib/shareFile';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

type Seat = {
  userId?: string; botId?: string | null; name: string; handle?: string; score: number;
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
export function ResultScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);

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

  const openAnalyzer = (ply?: number) =>
    navigation.navigate('Analyzer', { gameId, ...(ply !== undefined ? { ply } : {}) });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 20 }]} showsVerticalScrollIndicator={false}>
      <View style={styles.column}>
        <Text style={styles.eyebrow}>GAME OVER</Text>
        <Text style={styles.title}>{headline}</Text>
        <Text style={styles.reason}>{game.endReason || 'Game finished.'}</Text>
        {game.rated && myDelta != null ? (
          <Text style={styles.ratingLine}>Rating {myDelta >= 0 ? '+' : ''}{myDelta}</Text>
        ) : null}

        <View style={styles.scoreBox}>
          <View style={styles.scoreSide}>
            <Text
              style={styles.name}
              numberOfLines={1}
              onPress={game.playerOne.handle && !game.playerOne.botId ? () => navigation.navigate('PublicProfile', { handle: game.playerOne.handle! }) : undefined}
            >
              {game.playerOne.name}
            </Text>
            <Text style={[styles.score, game.winnerIndex === 0 && styles.scoreWin]}>{game.playerOne.score}</Text>
          </View>
          <Text style={styles.dash}>–</Text>
          <View style={styles.scoreSide}>
            <Text
              style={styles.name}
              numberOfLines={1}
              onPress={game.playerTwo.handle && !game.playerTwo.botId ? () => navigation.navigate('PublicProfile', { handle: game.playerTwo.handle! }) : undefined}
            >
              {game.playerTwo.name}
            </Text>
            <Text style={[styles.score, game.winnerIndex === 1 && styles.scoreWin]}>{game.playerTwo.score}</Text>
          </View>
        </View>

        {canAnalyze ? (
          <Pressable style={styles.cta} onPress={() => openAnalyzer(startPly)}>
            <Text style={styles.ctaText}>ANALYZE GAME</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={styles.secondaryCta}
          onPress={() => {
            const g = game as unknown as GcgExportGame;
            void saveAndShareTextFile(`koala-${gameId}.gcg`, exportGameToGcg(g), 'text/plain').catch(() => {});
          }}
        >
          <Text style={styles.secondaryCtaText}>EXPORT .GCG</Text>
        </Pressable>

        {botId ? (
          <Pressable style={styles.secondaryCta} onPress={() => navigation.replace('GameSetup', { botId })}>
            <Text style={styles.secondaryCtaText}>REMATCH</Text>
          </Pressable>
        ) : null}
        <Pressable style={styles.secondaryCta} onPress={() => (navigation as any).getParent?.()?.navigate('Bots')}>
          <Text style={styles.secondaryCtaText}>PLAY ANOTHER BOT</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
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

  turningText: { flex: 1, color: colors.ink3, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16 },
  turningStrong: { color: colors.ink, fontFamily: fonts.bold },
  turningLoss: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.bold },
  });
}
