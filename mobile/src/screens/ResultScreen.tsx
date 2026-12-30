import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Image,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts, boardTheme, tileColors } from '@/theme/tokens';
import { formatClock } from '@/lib/clock';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

type TilePlacement = { r: number; c: number; letter: string; isBlank?: boolean };
type BoardTile = { letter: string; points: number; isBlank?: boolean; locked: boolean; turnPlayed?: number };
type BoardMap = Record<string, BoardTile>;
type MoveLogItem = {
  turn: number; playerIndex: 0 | 1; playerName: string; playerHandle: string; avatarUrl: string;
  coord: string; word: string; hookedWord: string; rackStr: string;
  points: number; totalScore: number; clockSecAfter: number;
  kind: 'play' | 'swap' | 'pass' | 'challenge' | 'overtime';
  tilesPlaced?: TilePlacement[]; challenged?: boolean; challengeResult?: 'upheld' | 'denied';
  p1ScoreAfter?: number; p2ScoreAfter?: number; p1RackAfter?: string; p2RackAfter?: string;
  bagLettersAfter?: string[];
};
type Seat = {
  userId?: string; botId?: string | null; name: string; handle: string; avatarUrl: string;
  rating: number; score: number; rack: Array<{ id: string; letter: string; points: number }>;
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
  dictionary: string;
  turnIndex: 0 | 1;
  turnCount: number;
  overtimeMaxSec?: number;
  p1RatingDelta?: number;
  p2RatingDelta?: number;
  initialP1Rack?: string;
  initialP2Rack?: string;
  playerOne: Seat;
  playerTwo: Seat;
  moves: MoveLogItem[];
  lastWordKeys: string[];
  unseenLetters: string[];
  board?: BoardMap;
};
type Candidate = {
  rank: number; coord: string; word: string; hookedWord: string; score: number;
  leave: string; leaveEquity: number; totalEquity: number; tilesPlaced: TilePlacement[];
  isBingo: boolean;
  winPct?: number; simSpread?: number; spreadStdev?: number; bingoPct?: number;
  endgameWdl?: 'W' | 'D' | 'L'; endgameSpread?: number; endgameLine?: string[];
};
type AnalysisResult = {
  candidates: Candidate[];
  simIterations?: number;
  endgameSolved?: boolean;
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

const LETTER_SCORES: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1,
  J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1,
  S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, '?': 0,
};

const BONUS_MAP: Record<string, 'TW' | 'DW' | 'TL' | 'DL' | 'STAR'> = {};
function addSymmetry(coords: [number, number][], type: 'TW' | 'DW' | 'TL' | 'DL') {
  for (const [r, c] of coords) {
    for (const [sr, sc] of [[r, c], [r, 14 - c], [14 - r, c], [14 - r, 14 - c]] as [number, number][]) {
      BONUS_MAP[`${sr},${sc}`] = type;
    }
  }
}
addSymmetry([[0, 0], [0, 7], [7, 0]], 'TW');
addSymmetry([[1, 1], [2, 2], [3, 3], [4, 4]], 'DW');
addSymmetry([[1, 5], [5, 1], [5, 5]], 'TL');
addSymmetry([[0, 3], [2, 6], [3, 0], [3, 7], [6, 2], [6, 6], [7, 3]], 'DL');
BONUS_MAP['7,7'] = 'STAR';
const BONUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  TW: { bg: boardTheme.twBg, fg: '#FFF8F7', label: '3W' },
  DW: { bg: boardTheme.dwBg, fg: '#5C1B1B', label: '2W' },
  STAR: { bg: boardTheme.dwBg, fg: '#5C1B1B', label: '★' },
  TL: { bg: boardTheme.tlBg, fg: '#F4F9FD', label: '3L' },
  DL: { bg: boardTheme.dlBg, fg: '#143752', label: '2L' },
};

function resolveAvatar(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE}${url}` : url;
}

function rackStrToTiles(rackStr: string): Array<{ id: string; letter: string; points: number }> {
  if (!rackStr) return [];
  return rackStr.split('').map((ch, idx) => ({
    id: `replay_${idx}_${ch}`,
    letter: ch,
    points: ch === '?' ? 0 : (LETTER_SCORES[ch] ?? 0),
  }));
}

function rackNotation(m: MoveLogItem): string {
  if (!m.rackStr) return '';
  const blanks = (m.tilesPlaced ?? []).filter((t) => t.isBlank).map((t) => t.letter.toUpperCase());
  let i = 0;
  return m.rackStr.split('').map((ch) => (ch === '?' ? `(${blanks[i++] ?? '?'})` : ch)).join('');
}

function sameCandidatePlay(cand: Candidate, played: MoveLogItem | null): boolean {
  if (!played || played.kind !== 'play') return false;
  if (cand.coord === played.coord && cand.word.toUpperCase() === played.word.toUpperCase() && cand.score === played.points) {
    return true;
  }
  if (played.tilesPlaced && played.tilesPlaced.length === cand.tilesPlaced.length && played.tilesPlaced.length > 0) {
    const a = new Set(cand.tilesPlaced.map((t) => `${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`));
    return played.tilesPlaced.every((t) => a.has(`${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`));
  }
  return false;
}

export function ResultScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();

  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [ply, setPly] = useState<number | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [deepMode, setDeepMode] = useState(false);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [analysisMeta, setAnalysisMeta] = useState<{ simIterations?: number; endgameSolved?: boolean }>({});
  const [report, setReport] = useState<MatchReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [detailedLog, setDetailedLog] = useState(true);

  const scrollRef = useRef<any>(null);
  const boardYRef = useRef(0);
  const movesScrollRef = useRef<any>(null);
  const analysisCacheRef = useRef(new Map<string, { analysis: AnalysisResult }>());
  const analysisSeqRef = useRef(0);
  const canAnalyze = Boolean(game && !game.vegasScoring && !game.boutMeta);

  const totalMoves = game?.moves.length ?? 0;
  const mySeat: 0 | 1 | null = game?.viewerSeat === 0 || game?.viewerSeat === 1
    ? game.viewerSeat
    : user?.id === game?.playerOne.userId ? 0 : user?.id === game?.playerTwo.userId ? 1 : null;

  const jumpToPly = useCallback((p: number) => {
    setPly(Math.max(0, Math.min(totalMoves, p)));
    scrollRef.current?.scrollTo({ y: Math.max(0, boardYRef.current - 8), animated: true });
  }, [totalMoves]);

  // Load finished game, then enter analysis at the web's starting ply.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`);
        if (cancelled) return;
        setGame(data.game);
        const seat = data.game.viewerSeat === 0 || data.game.viewerSeat === 1
          ? data.game.viewerSeat
          : null;
        const myRackLen = seat === 1 ? data.game.playerTwo.rack.length : seat === 0 ? data.game.playerOne.rack.length : 0;
        const total = data.game.moves.length;
        setPly(total > 0 && myRackLen === 0 ? total - 1 : total);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [gameId]);

  // Match accuracy report (web MatchReportCard data)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ report?: MatchReport }>(`/api/games/${encodeURIComponent(gameId)}/report`);
        if (!cancelled && data.report) setReport(data.report);
      } catch {
        // report is best-effort; analyzer still works without it
      } finally {
        if (!cancelled) setReportLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [gameId]);

  // Per-ply Ackee analysis (web: POST /analyze {ply, deep})
  useEffect(() => {
    if (!game || ply === null || !canAnalyze) return;
    const key = `${ply}:${deepMode ? 'deep' : 'std'}`;
    const cached = analysisCacheRef.current.get(key);
    if (cached) {
      setCandidates(cached.analysis.candidates);
      setAnalysisMeta({ simIterations: cached.analysis.simIterations, endgameSolved: cached.analysis.endgameSolved });
      setAnalysisLoading(false);
      return;
    }
    const seq = ++analysisSeqRef.current;
    setPinnedIdx(null);
    setAnalysisLoading(true);
    apiFetch<{ analysis: AnalysisResult }>(`/api/games/${encodeURIComponent(gameId)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ view: 'play', ply, deep: deepMode }),
    })
      .then((data) => {
        if (analysisSeqRef.current !== seq || !data.analysis) return;
        analysisCacheRef.current.set(key, { analysis: data.analysis });
        if (analysisCacheRef.current.size > 120) {
          const oldest = analysisCacheRef.current.keys().next().value;
          if (oldest) analysisCacheRef.current.delete(oldest);
        }
        setCandidates(data.analysis.candidates ?? []);
        setAnalysisMeta({ simIterations: data.analysis.simIterations, endgameSolved: data.analysis.endgameSolved });
      })
      .catch(() => {
        if (analysisSeqRef.current === seq) setCandidates([]);
      })
      .finally(() => {
        if (analysisSeqRef.current === seq) setAnalysisLoading(false);
      });
  }, [game, ply, deepMode, gameId, canAnalyze]);

  // Auto-scroll the move log toward the active ply
  useEffect(() => {
    if (ply === null || totalMoves === 0) return;
    const t = setTimeout(() => {
      movesScrollRef.current?.scrollTo?.({ y: Math.max(0, (ply - 1) * 57 - 80), animated: true });
    }, 60);
    return () => clearTimeout(t);
  }, [ply, totalMoves]);

  // Replay reconstruction (port of web replayState)
  const replay = useMemo(() => {
    if (!game || ply === null) return null;
    const viewPly = Math.min(ply, game.moves.length);
    const board: BoardMap = {};
    let lastWordKeys: string[] = [];
    let p1Score = 0;
    let p2Score = 0;
    for (let i = 0; i < viewPly; i++) {
      const mv = game.moves[i];
      if (mv.kind === 'play' && !(mv.challenged && mv.challengeResult === 'upheld')) {
        const keys: string[] = [];
        for (const tp of mv.tilesPlaced ?? []) {
          const k = `${tp.r},${tp.c}`;
          board[k] = {
            letter: tp.letter,
            points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter] ?? 0),
            isBlank: tp.isBlank,
            locked: true,
            turnPlayed: mv.turn,
          };
          keys.push(k);
        }
        if (i === viewPly - 1) lastWordKeys = keys;
      }
      if (typeof mv.p1ScoreAfter === 'number') p1Score = mv.p1ScoreAfter;
      else if (mv.playerIndex === 0) p1Score = mv.totalScore;
      if (typeof mv.p2ScoreAfter === 'number') p2Score = mv.p2ScoreAfter;
      else if (mv.playerIndex === 1) p2Score = mv.totalScore;
    }
    const mvAtPrev = viewPly > 0 ? game.moves[viewPly - 1] : null;
    const mvNext = game.moves[viewPly];
    const activeSeat: 0 | 1 = mvNext ? mvNext.playerIndex : game.turnIndex;
    const firstP1Rack = game.initialP1Rack || game.moves.find((m) => m.playerIndex === 0)?.rackStr || '';
    const firstP2Rack = game.initialP2Rack || game.moves.find((m) => m.playerIndex === 1)?.rackStr || '';
    const rawRack =
      mvNext?.rackStr ||
      (viewPly === 0
        ? activeSeat === 0 ? firstP1Rack : firstP2Rack
        : activeSeat === 0 ? mvAtPrev?.p1RackAfter : mvAtPrev?.p2RackAfter) ||
      '';
    return {
      ply: viewPly,
      board,
      lastWordKeys,
      p1Score,
      p2Score,
      rackTiles: rackStrToTiles(rawRack || ''),
      activeSeat,
    };
  }, [game, ply]);

  const playedMove: MoveLogItem | null = useMemo(() => {
    if (!game || ply === null || totalMoves === 0) return null;
    return game.moves[ply] ?? game.moves[ply - 1] ?? null;
  }, [game, ply, totalMoves]);

  const ghostByKey = useMemo(() => {
    const m = new Map<string, TilePlacement>();
    const cand = pinnedIdx !== null ? candidates[pinnedIdx] : null;
    if (cand) for (const tp of cand.tilesPlaced) m.set(`${tp.r},${tp.c}`, tp);
    return m;
  }, [candidates, pinnedIdx]);

  const matchedIdx = playedMove ? candidates.findIndex((c) => sameCandidatePlay(c, playedMove)) : -1;
  const entries = candidates
    .map((cand, origIdx) => ({ cand, origIdx }))
    .filter((e, i, arr) =>
      arr.findIndex((x) => x.cand.coord === e.cand.coord && x.cand.word.toUpperCase() === e.cand.word.toUpperCase() && x.cand.score === e.cand.score) === i,
    );

  const boardW = Math.min(winW - 24, 540);
  const cellPx = Math.max(12, Math.floor((boardW - 12 - 13) / 15));
  const cols = Array.from({ length: 15 }, (_, i) => String.fromCharCode(65 + i));

  const renderCell = (r: number, c: number) => {
    const key = `${r},${c}`;
    const committed = replay?.board?.[key];
    const ghost = ghostByKey.get(key);
    const bonus = BONUS_MAP[key];
    const isLast = replay ? replay.lastWordKeys.includes(key) : false;
    const showGhostTile = Boolean(ghost && !committed);
    const sharedBest = Boolean(ghost && committed && ghost.letter.toUpperCase() === committed.letter.toUpperCase());
    const conflict = Boolean(ghost && committed && ghost.letter.toUpperCase() !== committed.letter.toUpperCase());

    let inner: React.ReactNode = null;
    if (showGhostTile && ghost) {
      inner = (
        <View
          style={[
            styles.boardTile,
            ghost.isBlank ? styles.tileRound : styles.tileSquare,
            { backgroundColor: tileColors.draftBg, borderColor: tileColors.draftBorder, borderBottomColor: tileColors.draftEdge },
          ]}
        >
          <Text style={{ fontFamily: fonts.extraBold, fontSize: Math.max(9, cellPx * 0.44), color: '#fff', lineHeight: Math.max(10, cellPx * 0.46) }}>
            {ghost.letter}
          </Text>
          {!ghost.isBlank ? <Text style={[styles.tilePoints, { color: '#fff' }]}>{LETTER_SCORES[ghost.letter] ?? 0}</Text> : null}
        </View>
      );
    } else if (committed) {
      const bg = isLast ? tileColors.goldBg : tileColors.ivoryBg;
      const bd = isLast ? tileColors.goldBorder : tileColors.ivoryBorder;
      const edge = isLast ? tileColors.goldEdge : tileColors.ivoryEdge;
      const fg = tileColors.ivoryText;
      inner = (
        <View style={[styles.boardTile, committed.isBlank ? styles.tileRound : styles.tileSquare, { backgroundColor: bg, borderColor: bd, borderBottomColor: edge }]}>
          <Text style={{ fontFamily: fonts.extraBold, fontSize: Math.max(9, cellPx * 0.44), color: fg, lineHeight: Math.max(10, cellPx * 0.46) }}>
            {committed.letter}
          </Text>
          {!committed.isBlank ? <Text style={[styles.tilePoints, { color: fg }]}>{committed.points}</Text> : null}
          {sharedBest ? <View style={styles.sharedRing} pointerEvents="none" /> : null}
          {conflict && ghost ? (
            <View style={styles.conflictBadge} pointerEvents="none">
              <Text style={styles.conflictBadgeText}>{ghost.letter}</Text>
            </View>
          ) : null}
        </View>
      );
    } else if (bonus === 'STAR') {
      inner = <Text style={[styles.bonusIcon, { color: '#5C1B1B', fontSize: cellPx * 0.52 }]}>★</Text>;
    } else if (bonus) {
      inner = <Text style={[styles.bonusLabel, { color: BONUS_STYLE[bonus].fg }]}>{BONUS_STYLE[bonus].label}</Text>;
    }

    return (
      <View
        key={key}
        style={[
          styles.cell,
          {
            width: cellPx,
            height: cellPx,
            backgroundColor: committed || showGhostTile ? boardTheme.gridBg : bonus ? BONUS_STYLE[bonus].bg : boardTheme.cellBg,
          },
        ]}
      >
        {inner}
      </View>
    );
  };

  if (loading || !game) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading result…</Text>
      </View>
    );
  }

  const iWon = mySeat !== null && game.winnerIndex === mySeat;
  const tied = game.winnerIndex === 'draw' || game.winnerIndex === null || game.winnerIndex === undefined;
  const headline = tied ? "It's a draw" : iWon ? 'You win!' : 'Good game';
  const myDelta = mySeat === 0 ? game.p1RatingDelta : mySeat === 1 ? game.p2RatingDelta : undefined;
  const botId = game.playerOne.botId ?? game.playerTwo.botId ?? null;
  const activeName = replay ? (replay.activeSeat === 0 ? game.playerOne.name : game.playerTwo.name) : '';
  const tp = report?.turningPoint ?? null;

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 20 }]}
      keyboardShouldPersistTaps="handled"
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

        {/* Replay board */}
        <View onLayout={(e) => { boardYRef.current = e.nativeEvent.layout.y; }}>
          <View style={styles.boardFrame}>
            <View style={styles.coordRow}>
              <View style={{ width: 13 }} />
              {cols.map((c) => (
                <Text key={c} style={[styles.coordLabel, { width: cellPx }]}>{c}</Text>
              ))}
            </View>
            <View style={styles.boardBodyRow}>
              <View style={styles.rowCoordCol}>
                {Array.from({ length: 15 }, (_, r) => (
                  <Text key={r} style={[styles.rowCoord, { height: cellPx, lineHeight: cellPx }]}>{r + 1}</Text>
                ))}
              </View>
              <View style={styles.grid}>
                {Array.from({ length: 15 }, (_, r) => (
                  <View key={r} style={styles.gridRow}>
                    {Array.from({ length: 15 }, (_, c) => renderCell(r, c))}
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>

        {/* Step controls */}
        <View style={styles.stepRow}>
          <Pressable style={styles.stepBtn} onPress={() => setPly(0)} accessibilityLabel="First move"><Text style={styles.stepBtnText}>«</Text></Pressable>
          <Pressable style={styles.stepBtn} onPress={() => setPly((p) => Math.max(0, (p ?? totalMoves) - 1))} accessibilityLabel="Previous move"><Text style={styles.stepBtnText}>‹</Text></Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.stepLabel}>Turn {ply ?? totalMoves} of {totalMoves}</Text>
            {replay ? (
              <Text style={styles.stepScores}>
                {game.playerOne.name} {replay.p1Score} · {replay.p2Score} {game.playerTwo.name}
              </Text>
            ) : null}
          </View>
          <Pressable style={styles.stepBtn} onPress={() => setPly((p) => Math.min(totalMoves, (p ?? totalMoves) + 1))} accessibilityLabel="Next move"><Text style={styles.stepBtnText}>›</Text></Pressable>
          <Pressable style={styles.stepBtn} onPress={() => setPly(totalMoves)} accessibilityLabel="Last move"><Text style={styles.stepBtnText}>»</Text></Pressable>
        </View>

        {/* Rack at ply */}
        {replay && replay.rackTiles.length > 0 ? (
          <View style={styles.replayRack}>
            <Text style={styles.replayRackLabel}>{activeName}&rsquo;s rack</Text>
            <View style={styles.replayRackRow}>
              {replay.rackTiles.map((t) => (
                <View key={t.id} style={styles.miniTile}>
                  <Text style={styles.miniTileLetter}>{t.letter === '?' ? '' : t.letter}</Text>
                  {t.letter !== '?' ? <Text style={styles.miniTilePoints}>{t.points}</Text> : null}
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Analyzer (web AnalyzerCard clone) */}
        {canAnalyze ? (
          <View style={styles.analyzerCard}>
            <View style={styles.analyzerHead}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.analyzerTitle}>Analyzer</Text>
                {analysisMeta.endgameSolved ? (
                  <View style={styles.endgameBadge}><Text style={styles.endgameBadgeText}>Endgame PV</Text></View>
                ) : null}
              </View>
              <View style={styles.analyzerHeadRight}>
                <Pressable
                  style={[styles.deepBtn, deepMode ? styles.deepBtnOn : null, analysisLoading && styles.btnDisabled]}
                  onPress={() => setDeepMode((v) => !v)}
                  disabled={analysisLoading}
                >
                  <Text style={[styles.deepBtnText, deepMode && styles.deepBtnTextOn]}>
                    {deepMode ? (analysisMeta.simIterations ? `Sim ${analysisMeta.simIterations}×` : 'Deep Sim') : '5-Ply Sim'}
                  </Text>
                </Pressable>
                <Text style={styles.analyzerCount}>
                  {analysisLoading ? 'Analyzing…' : entries.length > 0 ? `Top ${entries.length}` : 'Ackee'}
                </Text>
              </View>
            </View>

            {playedMove && matchedIdx === -1 ? (
              <View style={styles.playedStrip}>
                <View style={styles.playedStripBar} />
                <Text style={styles.playedCoord}>{playedMove.coord}</Text>
                <Text numberOfLines={1} style={styles.playedWord}>{playedMove.hookedWord}</Text>
                <Text style={styles.playedTag}>played</Text>
                <Text style={styles.playedPts}>{playedMove.points >= 0 ? `+${playedMove.points}` : playedMove.points}</Text>
              </View>
            ) : null}

            {analysisLoading && entries.length === 0 ? (
              <View style={styles.analyzerEmptyWrap}><Text style={styles.analyzerEmpty}>Finding best plays…</Text></View>
            ) : entries.length === 0 ? (
              <View style={styles.analyzerEmptyWrap}><Text style={styles.analyzerEmpty}>No legal moves on this turn.</Text></View>
            ) : (
              <View style={styles.candList}>
                {entries.map(({ cand, origIdx: idx }) => {
                  const active = pinnedIdx === idx;
                  const isPlayed = idx === matchedIdx;
                  const hasSim = cand.winPct !== undefined || cand.endgameWdl !== undefined;
                  const showDetail = hasSim && (pinnedIdx === idx || (cand.endgameLine?.length ?? 0) > 0);
                  const winTone = cand.endgameWdl === 'W' || (cand.winPct ?? 0) >= 55
                    ? colors.emeraldInk
                    : cand.endgameWdl === 'L' || (cand.winPct ?? 50) <= 40
                      ? colors.crimsonInk
                      : colors.ink2;
                  return (
                    <View key={`${cand.coord}-${cand.word}-${idx}`}>
                      <Pressable
                        onPress={() => setPinnedIdx((prev) => (prev === idx ? null : idx))}
                        style={[
                          styles.candRow,
                          active ? styles.candRowActive : isPlayed ? styles.candRowPlayed : null,
                        ]}
                      >
                        {isPlayed ? <View style={styles.candPlayedBar} /> : null}
                        <Text style={[styles.candCoord, isPlayed && { color: colors.goldInk }]}>{cand.coord}</Text>
                        <Text numberOfLines={1} style={styles.candWord}>{cand.hookedWord}</Text>
                        <Text style={styles.candScore}>{cand.score}</Text>
                        <Text style={styles.candLeave}>{cand.leave || ''}</Text>
                        <Text style={styles.candEquity}>{cand.totalEquity.toFixed(1)}</Text>
                        {hasSim ? (
                          <Text style={[styles.candWin, { color: winTone }]}>
                            {cand.endgameWdl
                              ? `${cand.endgameWdl}${cand.endgameSpread !== undefined ? `${cand.endgameSpread >= 0 ? '+' : ''}${cand.endgameSpread}` : ''}`
                              : `${cand.winPct}%`}
                          </Text>
                        ) : null}
                      </Pressable>
                      {showDetail ? (
                        <View style={styles.candDetail}>
                          {cand.winPct !== undefined ? (
                            <Text style={styles.candDetailText}>Win <Text style={styles.candDetailStrong}>{cand.winPct}%</Text></Text>
                          ) : null}
                          {cand.simSpread !== undefined ? (
                            <Text style={styles.candDetailText}>Spread <Text style={styles.candDetailStrong}>{cand.simSpread >= 0 ? `+${cand.simSpread}` : cand.simSpread}</Text></Text>
                          ) : null}
                          {cand.spreadStdev !== undefined ? (
                            <Text style={styles.candDetailText}>σ <Text style={styles.candDetailStrong}>{cand.spreadStdev}</Text></Text>
                          ) : null}
                          {cand.bingoPct !== undefined ? (
                            <Text style={styles.candDetailText}>Bingo <Text style={[styles.candDetailStrong, { color: colors.goldInk }]}>{cand.bingoPct}%</Text></Text>
                          ) : null}
                          {cand.endgameLine && cand.endgameLine.length > 0 ? (
                            <Text style={styles.candPv}>PV: {cand.endgameLine.join(' → ')}</Text>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {/* Match report accuracy (web MatchReportCard) */}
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
                      <Pressable onPress={() => jumpToPly(p.bestPlay!.ply)}>
                        <Text style={styles.reportBest}>{p.bestPlay.word} (+{p.bestPlay.points})</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
            {tp && tp.equityLoss >= 1 ? (
              <Pressable style={styles.turningRow} onPress={() => jumpToPly(tp.ply)}>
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

        {/* Move log — tap a move to jump the replay there */}
        <View style={styles.movesCard}>
          <View style={styles.movesHeader}>
            <Text style={styles.movesTitle}>Turn {ply ?? totalMoves} of {totalMoves}</Text>
            <Pressable onPress={() => setDetailedLog((v) => !v)}>
              <Text style={styles.movesToggle}>{detailedLog ? 'Detailed' : 'Compact'}</Text>
            </Pressable>
          </View>
          <ScrollView ref={movesScrollRef} style={styles.movesScroll} nestedScrollEnabled>
            {game.moves.length === 0 ? (
              <Text style={styles.emptyText}>Waiting for first word.</Text>
            ) : (
              game.moves.map((m, idx) => {
                const isActive = ply === idx + 1;
                const isOvertime = m.kind === 'overtime';
                const isNegative = m.points < 0;
                const isBingo = (m.tilesPlaced?.length ?? 0) === 7;
                const avatar = resolveAvatar(m.avatarUrl);
                return (
                  <Pressable
                    key={`${m.turn}-${m.kind}-${idx}`}
                    onPress={() => setPly(idx + 1)}
                    style={[styles.moveRow, isActive && styles.moveRowActive]}
                  >
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.moveAvatar} />
                    ) : (
                      <View style={[styles.moveAvatar, styles.moveAvatarFallback]}><Text style={styles.moveAvatarText}>{(m.playerName || '?').slice(0, 1)}</Text></View>
                    )}
                    <View style={styles.moveCoord}>
                      {isOvertime ? (
                        <Text style={[styles.moveCoordTop, { color: colors.crimsonInk }]}>{formatClock(m.clockSecAfter, game.overtimeMaxSec)}</Text>
                      ) : (
                        <>
                          <Text style={styles.moveCoordTop}>{m.coord}</Text>
                          <Text style={styles.moveClock}>{formatClock(m.clockSecAfter, game.overtimeMaxSec)}</Text>
                        </>
                      )}
                    </View>
                    <View style={styles.moveMain}>
                      <View style={styles.moveWordRow}>
                        <Text numberOfLines={1} style={[styles.moveWord, isOvertime ? { color: colors.crimsonInk } : m.kind === 'play' ? { color: colors.ink } : { color: colors.ink2 }]}>
                          {m.hookedWord}
                        </Text>
                        {(isBingo || m.points >= 50) ? <Text style={[styles.bingoStar, { fontSize: isBingo ? 15 : 13 }]}>★</Text> : null}
                        {m.challenged && m.challengeResult === 'upheld' ? <Text style={styles.verdictBad}>Challenged off</Text> : null}
                        {m.challenged && m.challengeResult === 'denied' ? <Text style={styles.verdictGood}>Challenge failed</Text> : null}
                      </View>
                      {detailedLog && m.rackStr ? <Text numberOfLines={1} style={styles.moveRack}>{rackNotation(m)}</Text> : null}
                    </View>
                    <View style={styles.moveScoreCol}>
                      <Text style={[styles.movePoints, isNegative ? { color: colors.crimsonInk } : null]}>
                        {isNegative ? `-${Math.abs(m.points)}` : `+${m.points}`}
                      </Text>
                      <Text style={styles.moveTotal}>{m.totalScore}</Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>

        {botId ? (
          <Pressable style={styles.cta} onPress={() => navigation.replace('GameSetup', { botId })}>
            <Text style={styles.ctaText}>REMATCH</Text>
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

  boardFrame: {
    backgroundColor: boardTheme.frameBg, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    padding: 6, marginBottom: 6,
  },
  coordRow: { flexDirection: 'row', marginBottom: 2 },
  coordLabel: { textAlign: 'center', fontSize: 8, fontFamily: fonts.bold, color: 'rgba(255,255,255,0.45)' },
  boardBodyRow: { flexDirection: 'row' },
  rowCoordCol: { width: 13 },
  rowCoord: { textAlign: 'right', fontSize: 7.5, fontFamily: fonts.bold, color: 'rgba(255,255,255,0.45)', paddingRight: 2 },
  grid: {
    flex: 1, backgroundColor: boardTheme.gridBg, borderRadius: 8, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.3)',
  },
  gridRow: { flexDirection: 'row' },
  cell: {
    alignItems: 'center', justifyContent: 'center',
    borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: 'rgba(0,0,0,0.15)',
  },
  boardTile: {
    width: '92%', height: '92%', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderBottomWidth: 2,
  },
  tileSquare: { borderRadius: 4 },
  tileRound: { borderRadius: 999 },
  tilePoints: { position: 'absolute', right: 1.5, bottom: 1, fontSize: 5.5, fontFamily: fonts.bold, opacity: 0.65 },
  bonusLabel: { fontSize: 6.5, fontFamily: fonts.extraBold, letterSpacing: -0.3 },
  bonusIcon: { fontFamily: fonts.extraBold },
  sharedRing: {
    position: 'absolute', top: -1, left: -1, right: -1, bottom: -1,
    borderWidth: 2, borderColor: colors.emerald, borderRadius: 5,
  },
  conflictBadge: {
    position: 'absolute', top: -4, right: -4, width: 13, height: 13, borderRadius: 7,
    backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)',
  },
  conflictBadgeText: { color: '#fff', fontSize: 7, fontFamily: fonts.extraBold, lineHeight: 8 },

  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 4 },
  stepBtn: {
    width: 40, height: 36, borderRadius: 9, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  stepBtnText: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, lineHeight: 20 },
  stepLabel: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  stepScores: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },

  replayRack: { marginTop: 8, alignItems: 'center' },
  replayRackLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, marginBottom: 6 },
  replayRackRow: { flexDirection: 'row', gap: 4 },
  miniTile: {
    width: 32, height: 32, borderRadius: 8, backgroundColor: tileColors.ivoryBg,
    borderWidth: 1, borderColor: tileColors.ivoryBorder, borderBottomWidth: 2, borderBottomColor: tileColors.ivoryEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  miniTileLetter: { color: tileColors.ivoryText, fontSize: 14, fontFamily: fonts.extraBold },
  miniTilePoints: { position: 'absolute', right: 3, bottom: 1, fontSize: 6.5, fontFamily: fonts.bold, color: tileColors.ivoryText, opacity: 0.65 },

  analyzerCard: {
    marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, overflow: 'hidden',
  },
  analyzerHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 12,
  },
  analyzerTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  endgameBadge: { borderRadius: 5, backgroundColor: 'rgba(34,153,104,0.2)', paddingHorizontal: 6, paddingVertical: 2 },
  endgameBadgeText: { color: colors.emeraldInk, fontSize: 9.5, fontFamily: fonts.bold },
  analyzerHeadRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deepBtn: {
    borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  deepBtnOn: { borderColor: 'rgba(59,120,168,0.4)', backgroundColor: 'rgba(59,120,168,0.3)' },
  deepBtnText: { color: colors.muted, fontSize: 10, fontFamily: fonts.bold },
  deepBtnTextOn: { color: colors.skyInk },
  analyzerCount: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium },
  btnDisabled: { opacity: 0.45 },
  playedStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, overflow: 'hidden',
    borderBottomWidth: 1, borderBottomColor: 'rgba(245,184,0,0.25)', backgroundColor: 'rgba(245,184,0,0.12)',
    paddingVertical: 6, paddingLeft: 16, paddingRight: 12,
  },
  playedStripBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: colors.gold },
  playedCoord: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold },
  playedWord: { flex: 1, color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
  playedTag: { color: colors.muted, fontSize: 10, fontFamily: fonts.medium },
  playedPts: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold },
  analyzerEmptyWrap: { paddingVertical: 32, alignItems: 'center' },
  analyzerEmpty: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular },
  candList: { paddingHorizontal: 8, paddingVertical: 6, gap: 2 },
  candRow: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 7,
    paddingVertical: 4, paddingLeft: 14, paddingRight: 6,
  },
  candRowActive: { backgroundColor: 'rgba(59,120,168,0.4)', borderWidth: 1, borderColor: 'rgba(59,120,168,0.5)' },
  candRowPlayed: { backgroundColor: 'rgba(245,184,0,0.16)', borderWidth: 1, borderColor: 'rgba(245,184,0,0.65)' },
  candPlayedBar: { position: 'absolute', left: 0, top: 4, bottom: 4, width: 3, borderRadius: 2, backgroundColor: colors.gold },
  candCoord: { width: 32, color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  candWord: { flex: 1, color: colors.ink, fontSize: 11.5, fontFamily: fonts.bold },
  candScore: { width: 28, textAlign: 'right', color: colors.ink3, fontSize: 11, fontFamily: fonts.bold },
  candLeave: { width: 54, textAlign: 'right', color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  candEquity: { width: 44, textAlign: 'right', color: colors.skyInk, fontSize: 11.5, fontFamily: fonts.bold },
  candWin: { width: 38, textAlign: 'right', fontSize: 10.5, fontFamily: fonts.bold },
  candDetail: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 4, marginTop: 2, marginBottom: 4,
    borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  candDetailText: { color: colors.muted, fontSize: 10, fontFamily: fonts.regular },
  candDetailStrong: { color: colors.ink, fontFamily: fonts.bold },
  candPv: { color: colors.emeraldInk, fontSize: 10, fontFamily: fonts.regular },

  reportLoading: {
    marginTop: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 12,
  },
  reportLoadingText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  reportCard: {
    marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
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

  movesCard: {
    marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 12,
  },
  movesHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 4, paddingBottom: 8, marginBottom: 8,
  },
  movesTitle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  movesToggle: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },
  movesScroll: { maxHeight: 256 },
  emptyText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.regular, padding: 8 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 8 },
  moveRowActive: { backgroundColor: colors.wash, borderWidth: 1, borderColor: colors.lineStrong },
  moveAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface3 },
  moveAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  moveAvatarText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  moveCoord: { width: 44, flexShrink: 0 },
  moveCoordTop: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  moveClock: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  moveMain: { flex: 1, minWidth: 0 },
  moveWordRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  moveWord: { fontSize: 14, fontFamily: fonts.bold, flexShrink: 1 },
  bingoStar: { color: colors.goldInk, fontFamily: fonts.extraBold },
  verdictBad: { color: colors.crimsonInk, fontSize: 10, fontFamily: fonts.bold },
  verdictGood: { color: colors.emeraldInk, fontSize: 10, fontFamily: fonts.bold },
  moveRack: { marginTop: 2, color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, letterSpacing: 0.9 },
  moveScoreCol: { width: 54, flexShrink: 0, alignItems: 'flex-end' },
  movePoints: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
  moveTotal: { color: colors.ink, fontSize: 15, fontFamily: fonts.extraBold },

  cta: {
    marginTop: 16, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  ctaText: { color: '#181715', fontSize: 15, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  secondaryCta: {
    marginTop: 10, borderRadius: 12, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, paddingVertical: 13, alignItems: 'center',
  },
  secondaryCtaText: { color: colors.ink, fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.4 },
});
