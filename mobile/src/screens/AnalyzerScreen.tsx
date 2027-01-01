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
import { colors, fonts, boardTheme, tileColors } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { StarIcon } from '@/components/UiIcons';
import { GameTile } from '@/components/GameTile';
import { BOARD_THEMES, TILE_STYLE_META, DEFAULT_PREFERENCES, mergePreferences, type KoalaPreferences } from '@/lib/preferences';
import { formatClock } from '@/lib/clock';

type Props = NativeStackScreenProps<RootStackParamList, 'Analyzer'>;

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
};
type Seat = {
  userId?: string; botId?: string | null; name: string; handle: string; avatarUrl: string;
  rating: number; score: number; rack: Array<{ id: string; letter: string; points: number }>;
};
type GameState = {
  id: string; status: string; dictionary: string; turnIndex: 0 | 1; turnCount: number;
  viewerSeat?: 0 | 1 | 'spectator'; vegasScoring?: boolean; boutMeta?: unknown;
  overtimeMaxSec?: number; initialP1Rack?: string; initialP2Rack?: string;
  playerOne: Seat; playerTwo: Seat; moves: MoveLogItem[]; lastWordKeys: string[];
};
type Candidate = {
  rank: number; coord: string; word: string; hookedWord: string; score: number;
  leave: string; leaveEquity: number; totalEquity: number; tilesPlaced: TilePlacement[];
  isBingo: boolean;
  winPct?: number; simSpread?: number; spreadStdev?: number; bingoPct?: number;
  endgameWdl?: 'W' | 'D' | 'L'; endgameSpread?: number; endgameLine?: string[];
};
type AnalysisResult = { candidates: Candidate[]; simIterations?: number; endgameSolved?: boolean };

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
function bonusStyleFor(theme: (typeof BOARD_THEMES)[keyof typeof BOARD_THEMES]): Record<string, { bg: string; fg: string; label: string }> {
  return {
    TW: { bg: theme.twBg, fg: '#FFF8F7', label: '3W' },
    DW: { bg: theme.dwBg, fg: '#5C1B1B', label: '2W' },
    STAR: { bg: theme.dwBg, fg: '#5C1B1B', label: '' },
    TL: { bg: theme.tlBg, fg: '#F4F9FD', label: '3L' },
    DL: { bg: theme.dlBg, fg: '#143752', label: '2L' },
  };
}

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

export function AnalyzerScreen({ navigation, route }: Props) {
  const [prefs, setPrefs] = useState<KoalaPreferences>({ ...DEFAULT_PREFERENCES });
  const theme = BOARD_THEMES[prefs.boardTheme];
  const bonusStyle = useMemo(() => bonusStyleFor(theme), [theme]);
  const tileMeta = TILE_STYLE_META[prefs.tileStyle];
  useEffect(() => {
    let active = true;
    void apiFetch<any>('/api/auth/me?lite=1&players=0')
      .then((d) => { if (active && d.user?.preferences) setPrefs(mergePreferences(d.user.preferences)); })
      .catch(() => { /* keep defaults */ });
    return () => { active = false; };
  }, []);

  const { gameId } = route.params;
  const watchMode = Boolean(route.params.watch);
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: winW, height: winH } = useWindowDimensions();

  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ply, setPly] = useState<number | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [deepMode, setDeepMode] = useState(false);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [analysisMeta, setAnalysisMeta] = useState<{ simIterations?: number; endgameSolved?: boolean }>({});
  const [tab, setTab] = useState<'candidates' | 'moves'>('candidates');
  const [detailedLog, setDetailedLog] = useState(true);

  const movesScrollRef = useRef<any>(null);
  const analysisCacheRef = useRef(new Map<string, { analysis: AnalysisResult }>());
  const analysisSeqRef = useRef(0);

  const totalMoves = game?.moves.length ?? 0;
  const canAnalyze = Boolean(game && !game.vegasScoring && !game.boutMeta);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ game: GameState }>(
          `/api/games/${encodeURIComponent(gameId)}${watchMode ? '?view=watch' : ''}`,
        );
        if (cancelled) return;
        setGame(data.game);
        const total = data.game.moves.length;
        if (typeof route.params.ply === 'number') {
          setPly(Math.max(0, Math.min(total, route.params.ply)));
        } else {
          const seat = data.game.viewerSeat === 0 || data.game.viewerSeat === 1 ? data.game.viewerSeat : null;
          const myRackLen = seat === 1 ? data.game.playerTwo.rack.length : seat === 0 ? data.game.playerOne.rack.length : 0;
          setPly(total > 0 && myRackLen === 0 ? total - 1 : total);
        }
      } catch (e: any) {
        if (!cancelled) setLoadError(e?.message || 'Could not load game.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  useEffect(() => {
    if (!game || ply === null || !canAnalyze) return;
    const key = `${ply}:${deepMode ? 'deep' : 'std'}`;
    const cached = analysisCacheRef.current.get(key);
    if (cached) {
      setCandidates(cached.analysis.candidates);
      setAnalysisError(null);
      setAnalysisMeta({ simIterations: cached.analysis.simIterations, endgameSolved: cached.analysis.endgameSolved });
      setAnalysisLoading(false);
      return;
    }
    const seq = ++analysisSeqRef.current;
    setPinnedIdx(null);
    setAnalysisError(null);
    setAnalysisLoading(true);
    apiFetch<{ analysis: AnalysisResult }>(`/api/games/${encodeURIComponent(gameId)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ view: watchMode ? 'watch' : 'play', ply, deep: deepMode }),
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
      .catch((e: any) => {
        if (analysisSeqRef.current === seq) {
          setCandidates([]);
          setAnalysisError(e?.message || 'Could not analyze this position.');
        }
      })
      .finally(() => {
        if (analysisSeqRef.current === seq) setAnalysisLoading(false);
      });
  }, [game, ply, deepMode, gameId, canAnalyze, watchMode]);

  useEffect(() => {
    if (tab !== 'moves' || ply === null || totalMoves === 0) return;
    const t = setTimeout(() => {
      movesScrollRef.current?.scrollTo?.({ y: Math.max(0, (ply - 1) * 57 - 80), animated: true });
    }, 60);
    return () => clearTimeout(t);
  }, [ply, totalMoves, tab]);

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

  const boardW = Math.min(winW - 32, 540);
  // Board frame: 1px border + 6px padding each side, 12px row coords, 2px gap,
  // 1px grid border. Exact fractional cells keep the grid flush with the room.
  const widthCell = (boardW - 30) / 15;
  // Fixed layout budget: header + score bar + controls + rack + tabs stay put;
  // the board shrinks on short screens so the panel below always has room.
  const fitCell = Math.floor((winH - insets.top - 432) / 15);
  const cellPx = Math.max(11, Math.min(widthCell, fitCell > 0 ? fitCell : widthCell));
  const boardFrameW = cellPx * 15 + 30;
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
      const hl = isLast && prefs.highlightLastMove;
      const bg = hl ? tileColors.goldBg : tileMeta.bg;
      const bd = hl ? tileColors.goldBorder : tileMeta.border;
      const edge = hl ? tileColors.goldEdge : tileMeta.border;
      const fg = hl ? tileColors.goldText : tileMeta.text;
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
      inner = <StarIcon size={cellPx * 0.52} color="#5C1B1B" />;
    } else if (bonus) {
      inner = <Text style={[styles.bonusLabel, { color: bonusStyle[bonus].fg }]}>{bonusStyle[bonus].label}</Text>;
    }

    return (
      <View
        key={key}
        style={[
          styles.cell,
          {
            width: cellPx,
            height: cellPx,
            backgroundColor: committed || showGhostTile ? theme.gridBg : bonus ? bonusStyle[bonus].bg : theme.cellBg,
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
        {loadError ? (
          <>
            <Text style={styles.errText}>{loadError}</Text>
            <Pressable onPress={() => navigation.goBack()}><Text style={styles.linkText}>Back</Text></Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator color={colors.gold} />
            <Text style={styles.muted}>Loading analyzer…</Text>
          </>
        )}
      </View>
    );
  }

  const activeName = replay ? (replay.activeSeat === 0 ? game.playerOne.name : game.playerTwo.name) : '';
  const p1Label = game.playerOne.handle ? `@${game.playerOne.handle}` : game.playerOne.name;
  const p2Label = game.playerTwo.handle ? `@${game.playerTwo.handle}` : game.playerTwo.name;
  const p1ShownScore = replay ? replay.p1Score : game.playerOne.score;
  const p2ShownScore = replay ? replay.p2Score : game.playerTwo.score;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <View style={styles.column}>
        {/* Header */}
        <View style={styles.headerRow}>
          <Pressable style={styles.backBtn} onPress={() => navigation.goBack()} accessibilityLabel="Back to result">
            <Text style={styles.backBtnText}>←</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Analyzer</Text>
          <Text style={styles.headerPly}>Turn {ply ?? totalMoves} of {totalMoves}</Text>
        </View>

        {/* Player score bar: handles truncate cleanly instead of wrapping */}
        <View style={styles.scoreBar}>
          <View style={[styles.scoreCard, styles.scoreCardP1]}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.scoreHandle}>{p1Label}</Text>
            <Text style={[styles.scoreNumber, { color: colors.emeraldInk }]}>{p1ShownScore}</Text>
          </View>
          <View style={[styles.scoreCard, styles.scoreCardP2]}>
            <Text style={[styles.scoreNumber, { color: colors.skyInk }]}>{p2ShownScore}</Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.scoreHandle, { textAlign: 'right' }]}>{p2Label}</Text>
          </View>
        </View>

        {/* Board */}
        <View style={[styles.boardFrame, { backgroundColor: theme.frameBg, width: boardFrameW }]}>
          {prefs.showBoardCoords ? (
            <View style={styles.coordRow}>
              <View style={{ width: 14 }} />
              {cols.map((c) => (
                <Text key={c} style={[styles.coordLabel, { width: cellPx }]}>{c}</Text>
              ))}
            </View>
          ) : null}
          <View style={styles.boardBodyRow}>
            {prefs.showBoardCoords ? (
              <View style={styles.rowCoordCol}>
                {Array.from({ length: 15 }, (_, r) => (
                  <Text key={r} style={[styles.rowCoord, { height: cellPx, lineHeight: cellPx }]}>{r + 1}</Text>
                ))}
              </View>
            ) : null}
            <View style={[styles.grid, { backgroundColor: theme.gridBg }]}>
              {Array.from({ length: 15 }, (_, r) => (
                <View key={r} style={styles.gridRow}>
                  {Array.from({ length: 15 }, (_, c) => renderCell(r, c))}
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Step controls */}
        <View style={styles.stepRow}>
          <Pressable style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]} onPress={() => setPly(0)} accessibilityLabel="First move"><Text style={styles.stepBtnText}>«</Text></Pressable>
          <Pressable style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]} onPress={() => setPly((p) => Math.max(0, (p ?? totalMoves) - 1))} accessibilityLabel="Previous move"><Text style={styles.stepBtnText}>‹</Text></Pressable>
          <Pressable style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]} onPress={() => setPly((p) => Math.min(totalMoves, (p ?? totalMoves) + 1))} accessibilityLabel="Next move"><Text style={styles.stepBtnText}>›</Text></Pressable>
          <Pressable style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]} onPress={() => setPly(totalMoves)} accessibilityLabel="Last move"><Text style={styles.stepBtnText}>»</Text></Pressable>
        </View>

        <View style={styles.rackLine}>
          <Text style={styles.rackLineLabel} numberOfLines={1}>{activeName ? `${activeName}'s rack` : 'Rack'}</Text>
          <View style={styles.rackRow}>
            {replay && replay.rackTiles.length > 0 ? replay.rackTiles.map((t) => (
              <GameTile
                key={t.id}
                tileStyle={prefs.tileStyle}
                size={32}
                letter={t.letter}
                points={t.points}
                radius={8}
                letterSize={14}
                pointsSize={7}
              />
            )) : <Text style={styles.rackEmpty}>–</Text>}
          </View>
        </View>

        {/* Tabs: Candidates | Moves */}
        <View style={styles.tabsBar}>
          <Pressable style={[styles.tabBtn, tab === 'candidates' && styles.tabBtnActive]} onPress={() => setTab('candidates')}>
            <Text style={[styles.tabText, tab === 'candidates' && styles.tabTextActive]}>Candidates</Text>
          </Pressable>
          <Pressable style={[styles.tabBtn, tab === 'moves' && styles.tabBtnActive]} onPress={() => setTab('moves')}>
            <Text style={[styles.tabText, tab === 'moves' && styles.tabTextActive]}>Moves</Text>
          </Pressable>
        </View>

        {/* Panel (flexes; only this area scrolls) */}
        <View style={styles.panel}>
          {tab === 'candidates' ? (
            canAnalyze ? (
              <View style={styles.panelFill}>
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

                <ScrollView style={styles.panelScroll} contentContainerStyle={styles.candList} showsVerticalScrollIndicator={false}>
                  {analysisLoading && entries.length === 0 ? (
                    <View style={styles.analyzerEmptyWrap}><Text style={styles.analyzerEmpty}>Finding best plays…</Text></View>
                  ) : entries.length === 0 ? (
                    <View style={styles.analyzerEmptyWrap}>
                      <Text style={styles.analyzerEmpty}>
                        {analysisError || 'No legal moves on this turn.'}
                      </Text>
                    </View>
                  ) : (
                    entries.map(({ cand, origIdx: idx }) => {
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
                            style={[styles.candRow, active ? styles.candRowActive : isPlayed ? styles.candRowPlayed : null]}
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
                    })
                  )}
                </ScrollView>
              </View>
            ) : (
              <View style={styles.analyzerEmptyWrap}><Text style={styles.analyzerEmpty}>Analyzer is disabled for Vegas games.</Text></View>
            )
          ) : (
            <View style={styles.panelFill}>
              <View style={styles.movesHeader}>
                <Text style={styles.movesTitle}>Turn {ply ?? totalMoves} of {totalMoves}</Text>
                <Pressable onPress={() => setDetailedLog((v) => !v)}>
                  <Text style={styles.movesToggle}>{detailedLog ? 'Detailed' : 'Compact'}</Text>
                </Pressable>
              </View>
              <ScrollView ref={movesScrollRef} style={styles.panelScroll} contentContainerStyle={styles.movesList} showsVerticalScrollIndicator={false}>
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
                            {(isBingo || m.points >= 50) ? <StarIcon size={isBingo ? 15 : 13} color={colors.goldInk} /> : null}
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
          )}
        </View>
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingBottom: 12 },
  column: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
  errText: { color: colors.crimsonInk, fontSize: 14, fontFamily: fonts.bold, textAlign: 'center', paddingHorizontal: 24 },
  linkText: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.bold },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  backBtn: {
    width: 36, height: 36, borderRadius: 9, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  backBtnText: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, lineHeight: 20 },
  headerTitle: { flex: 1, color: colors.ink, fontSize: 20, fontFamily: fonts.extraBold, letterSpacing: -0.3 },
  headerPly: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },

  scoreBar: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  scoreCard: {
    flex: 1, minWidth: 0, minHeight: 42, borderRadius: 12, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  scoreCardP1: { backgroundColor: 'rgba(34,153,104,0.10)', borderColor: 'rgba(34,153,104,0.35)' },
  scoreCardP2: { backgroundColor: 'rgba(59,120,168,0.10)', borderColor: 'rgba(59,120,168,0.35)' },
  scoreHandle: { flex: 1, minWidth: 0, color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  scoreNumber: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },

  boardFrame: {
    backgroundColor: boardTheme.frameBg, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    padding: 6, marginBottom: 8, alignSelf: 'center',
  },
  coordRow: { flexDirection: 'row', marginBottom: 2 },
  coordLabel: { textAlign: 'center', fontSize: 8, fontFamily: fonts.bold, color: 'rgba(255,255,255,0.45)' },
  boardBodyRow: { flexDirection: 'row', gap: 2 },
  rowCoordCol: { width: 12 },
  rowCoord: { textAlign: 'right', fontSize: 7.5, fontFamily: fonts.bold, color: 'rgba(255,255,255,0.45)', paddingRight: 2 },
  grid: {
    backgroundColor: boardTheme.gridBg, borderRadius: 8, overflow: 'hidden',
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

  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 },
  stepBtn: {
    width: 44, height: 36, borderRadius: 9, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  stepBtnPressed: { transform: [{ translateY: 2 }], borderBottomWidth: 1 },
  stepBtnText: { color: colors.ink, fontSize: 18, fontFamily: fonts.extraBold, lineHeight: 20 },

  rackLine: { flexDirection: 'column', alignItems: 'center', marginTop: 8 },
  rackLineLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, textAlign: 'center', marginBottom: 6 },
  rackRow: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'center', minHeight: 32 },
  rackEmpty: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold },
  miniTile: {
    width: 30, height: 30, borderRadius: 8, backgroundColor: tileColors.ivoryBg,
    borderWidth: 1, borderColor: tileColors.ivoryBorder, borderBottomWidth: 2, borderBottomColor: tileColors.ivoryEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  miniTileLetter: { color: tileColors.ivoryText, fontSize: 13, fontFamily: fonts.extraBold },
  miniTilePoints: { position: 'absolute', right: 3, bottom: 1, fontSize: 6, fontFamily: fonts.bold, color: tileColors.ivoryText, opacity: 0.65 },

  tabsBar: { flexDirection: 'row', gap: 4, borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 10 },
  tabBtn: { flex: 1, borderRadius: 8, paddingVertical: 7, alignItems: 'center' },
  tabBtnActive: { backgroundColor: colors.surface4 },
  tabText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold },
  tabTextActive: { color: colors.ink },

  panel: {
    flex: 1, minHeight: 120, marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, overflow: 'hidden',
  },
  panelFill: { flex: 1 },
  panelScroll: { flex: 1 },

  analyzerHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 10,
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

  movesHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingVertical: 10,
  },
  movesTitle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  movesToggle: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },
  movesList: { padding: 8 },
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
  });
}
