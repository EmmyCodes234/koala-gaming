import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, getCachedApi } from '@/api/client';
import { syncLiveGameActivity, clearLiveGameActivity, setActiveGamePresence } from '@/lib/pushNotifications';
import { buildClientLiveSnapshot } from '@/lib/liveActivity';
import { colors, fonts, boardTheme, tileColors } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { StarIcon } from '@/components/UiIcons';
import { BOARD_THEMES, TILE_STYLE_META, DEFAULT_PREFERENCES, mergePreferences, type KoalaPreferences } from '@/lib/preferences';
import { formatClock } from '@/lib/clock';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayerFlair } from '@/components/PlayerFlair';
import { BadgeArt } from '@/components/BadgeArt';
import { GameTile } from '@/components/GameTile';
import { PostGameCard } from '@/components/PostGameCard';
import { AnalyzerCard } from '@/components/AnalyzerCard';
import { AnalyzerStepper } from '@/components/AnalyzerStepper';
import { useInlineAnalyzer } from '@/hooks/useInlineAnalyzer';
import { buildWatchReplay, type AnalysisTilePlacement } from '@/lib/analyzer';
import { LETTER_SCORES } from '@/lib/gcg';

type Props = NativeStackScreenProps<RootStackParamList, 'WatchGame'>;

type BoardTile = { letter: string; points: number; isBlank?: boolean; locked?: boolean };
type BoardMap = Record<string, BoardTile>;
type RackTile = { id: string; letter: string; points: number };
type Seat = {
  userId?: string; name: string; handle: string; avatarUrl: string; rating: number; score: number; clockSec: number;
  rack: RackTile[]; rackCount: number; botId?: string | null; highestBadgeId?: string; isFoundingPlayer?: boolean;
};
type MoveLogItem = {
  turn: number; playerIndex: 0 | 1; playerName: string; avatarUrl: string; coord: string;
  hookedWord: string; word?: string; rackStr: string; points: number; totalScore: number; clockSecAfter: number;
  kind: string; tilesPlaced?: Array<{ r: number; c: number; letter: string; isBlank?: boolean }>;
  challenged?: boolean; challengeResult?: string;
  p1ScoreAfter?: number; p2ScoreAfter?: number; p1RackAfter?: string; p2RackAfter?: string;
  bagLettersAfter?: string[];
};
type ChatItem = { id: string; sender: string; handle: string; avatarUrl: string; text: string; time: string; highestBadgeId?: string; isFoundingPlayer?: boolean };
type GameState = {
  id: string; mode: string; dictionary: string; minutesPerSide: number; status: string;
  challengeRule: string; rated: boolean;
  turnIndex: 0 | 1; turnCount: number; endReason?: string; winnerIndex?: 0 | 1 | 'draw';
  playerOne: Seat; playerTwo: Seat; bagCount: number; unseenCount: number; unseenLetters?: string[];
  board: BoardMap; lastWordKeys: string[]; moves: MoveLogItem[]; crowdComments: ChatItem[];
  viewerCount: number; isBotThinking?: boolean; overtimeMaxSec?: number; incrementSec?: number;
  p1RatingAfter?: number; p2RatingAfter?: number; p1RatingDelta?: number; p2RatingDelta?: number;
  vegasScoring?: boolean; boutMeta?: unknown; tournamentMeta?: { slug: string } | null;
  rematchGameId?: string; initialP1Rack?: string; initialP2Rack?: string; updatedAt?: number;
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

function rackNotation(m: MoveLogItem): string {
  if (!m.rackStr) return '';
  const blanks = (m.tilesPlaced ?? []).filter((t) => t.isBlank).map((t) => t.letter.toUpperCase());
  let i = 0;
  return m.rackStr.split('').map((ch) => (ch === '?' ? `(${blanks[i++] ?? '?'})` : ch)).join('');
}

export function WatchGameScreen({ navigation, route }: Props) {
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
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: winW } = useWindowDimensions();
  const bootGame = useMemo(
    () => getCachedApi<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}?view=watch`),
    [gameId],
  );
  const [game, setGame] = useState<GameState | null>(() => bootGame?.game ?? null);
  const [loading, setLoading] = useState(() => !bootGame);

  // Lock-screen scoreboard for watched tables too.
  const liveDepsKey = game ? `${game.id}:${game.status}:${game.turnIndex}:${game.turnCount}:${game.updatedAt}` : '';
  useEffect(() => {
    if (!game || (game.status !== 'live' && game.status !== 'done')) return;
    const snapshot = buildClientLiveSnapshot(game);
    const t = setTimeout(() => { void syncLiveGameActivity(snapshot, 'watching'); }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveDepsKey]);
  useFocusEffect(
    useCallback(() => {
      void setActiveGamePresence(gameId);
      return () => {
        void setActiveGamePresence(null);
        void clearLiveGameActivity(gameId);
      };
    }, [gameId]),
  );
  const [tab, setTab] = useState<'crowd' | 'moves' | 'bag'>('crowd');
  const [detailedLog, setDetailedLog] = useState(true);
  const [unreadCrowd, setUnreadCrowd] = useState(false);
  const [chatText, setChatText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const movesScrollRef = useRef<any>(null);
  const chatScrollRef = useRef<any>(null);
  const prevMovesLenRef = useRef(-1);
  const prevCrowdLenRef = useRef(-1);
  const autoAnalyzerRef = useRef<string | null>(null);
  const analyzer = useInlineAnalyzer({
    gameId,
    totalMoves: game?.moves.length ?? 0,
    canAnalyze: Boolean(game && !game.vegasScoring && !game.boutMeta),
    watchMode: true,
  });
  const watchReplay = useMemo(() => {
    if (!game) return null;
    return buildWatchReplay(game, analyzer.analyzing ? analyzer.viewPly : null, game.lastWordKeys);
  }, [game, analyzer.analyzing, analyzer.viewPly]);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}?view=watch`);
      setGame(data.game);
    } catch {
      // keep last state; poll retries
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    void load();
    const t = setInterval(() => { void load(); }, 2500);
    return () => clearInterval(t);
  }, [load]);

  // Web parity: auto-open the inline Analyzer on finished matches when the
  // preference is on (never for Vegas/bout games).
  useEffect(() => {
    if (!game || game.status !== 'done' || !prefs.autoOpenAnalyzer) return;
    if (game.vegasScoring || game.boutMeta) return;
    if (autoAnalyzerRef.current === game.id) return;
    autoAnalyzerRef.current = game.id;
    analyzer.start(game.moves.length > 0 ? game.moves.length - 1 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, game?.status, game?.moves.length, prefs.autoOpenAnalyzer]);

  async function toggleShowRacks() {
    const next = !prefs.showArenaRacks;
    setPrefs((prev) => mergePreferences(prev, { showArenaRacks: next }));
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: { showArenaRacks: next } }),
      });
    } catch { /* keep local toggle */ }
  }

  // Web parity: auto-scroll only on genuinely new entries; flag unread
  // crowd chat when it arrives while another tab is open.
  useEffect(() => {
    if (!game) return;
    const prevMoves = prevMovesLenRef.current;
    const curMoves = game.moves.length;
    if (curMoves > prevMoves && tab === 'moves') movesScrollRef.current?.scrollToEnd?.({ animated: true });
    prevMovesLenRef.current = curMoves;

    const prevCrowd = prevCrowdLenRef.current;
    const curCrowd = game.crowdComments.length;
    if (curCrowd > prevCrowd) {
      if (tab === 'crowd') chatScrollRef.current?.scrollToEnd?.({ animated: true });
      if (prevCrowd >= 0 && tab !== 'crowd') setUnreadCrowd(true);
    }
    prevCrowdLenRef.current = curCrowd;
  }, [game?.moves?.length, game?.crowdComments?.length, tab]);

  // Opening Moves/Crowd remounts the list at the top on web (MoveLogList
  // autoScrolls); jump to the newest entry there too.
  useEffect(() => {
    if (tab === 'moves') movesScrollRef.current?.scrollToEnd?.({ animated: false });
    else if (tab === 'crowd') chatScrollRef.current?.scrollToEnd?.({ animated: false });
  }, [tab, game?.id]);

  const boardW = Math.min(winW - 32, 540);
  // Web mobile behaviour: the whole page scrolls, so size by width only.
  const widthCell = Math.max(12, Math.floor((boardW - 12 - 12 - 2) / 15));
  const cellPx = widthCell;
  const lastSet = useMemo(
    () => new Set(watchReplay?.lastWordKeys ?? game?.lastWordKeys ?? []),
    [watchReplay, game?.lastWordKeys],
  );
  const cols = Array.from({ length: 15 }, (_, i) => String.fromCharCode(65 + i));
  const activeBoard = watchReplay?.board ?? game?.board ?? {};
  const analyzerGhostByKey = new Map<string, AnalysisTilePlacement>();
  if (analyzer.analyzing && analyzer.pinnedIdx !== null) {
    const cand = analyzer.candidates[analyzer.pinnedIdx];
    if (cand) for (const tp of cand.tilesPlaced) analyzerGhostByKey.set(`${tp.r},${tp.c}`, tp);
  }

  async function sendChat() {
    const text = chatText.trim();
    if (!text || busy) return;
    setChatText('');
    setBusy(true);
    setNotice(null);
    try {
      const data = await apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'crowd_chat', text }),
      });
      setGame(data.game);
    } catch (e: any) {
      setNotice(e?.message || 'Could not send message.');
      void load();
    } finally { setBusy(false); }
  }

  const renderCell = (r: number, c: number) => {
    const key = `${r},${c}`;
    const committed = activeBoard[key];
    const ghost = analyzer.analyzing ? analyzerGhostByKey.get(key) : undefined;
    const tile = committed ?? (ghost ? {
      letter: ghost.letter,
      points: ghost.isBlank ? 0 : (LETTER_SCORES[ghost.letter.toUpperCase()] ?? 0),
      isBlank: ghost.isBlank,
      locked: false,
    } : undefined);
    const ghostOnly = !committed && Boolean(ghost);
    const sharedBest = Boolean(ghost && committed && ghost.letter.toUpperCase() === committed.letter.toUpperCase());
    const conflict = Boolean(ghost && committed && ghost.letter.toUpperCase() !== committed.letter.toUpperCase());
    const bonus = BONUS_MAP[key];
    const isLast = !ghostOnly && lastSet.has(key);
    const tileColorsNow = ghostOnly
      ? { bg: tileColors.draftBg, border: tileColors.draftBorder, edge: tileColors.draftEdge, text: tileColors.draftText }
      : isLast && prefs.highlightLastMove
        ? { bg: tileColors.goldBg, border: tileColors.goldBorder, edge: tileColors.goldEdge, text: tileColors.goldText }
        : { bg: tileMeta.bg, border: tileMeta.border, edge: tileMeta.border, text: tileMeta.text };
    return (
      <View
        key={key}
        style={[
          styles.cell,
          { width: cellPx, height: cellPx, backgroundColor: tile ? theme.gridBg : bonus ? bonusStyle[bonus].bg : theme.cellBg },
        ]}
      >
        {tile ? (
          <View
            style={[
              styles.boardTile,
              tile.isBlank ? styles.tileRound : styles.tileSquare,
              {
                backgroundColor: tileColorsNow.bg,
                borderColor: tileColorsNow.border,
                borderBottomColor: tileColorsNow.edge,
              },
            ]}
          >
            <Text style={{ fontFamily: fonts.extraBold, fontSize: Math.max(9, cellPx * 0.44), color: tileColorsNow.text, lineHeight: Math.max(10, cellPx * 0.46) }}>
              {tile.letter}
            </Text>
            {!tile.isBlank ? <Text style={[styles.tilePoints, { color: tileColorsNow.text }]}>{tile.points}</Text> : null}
            {sharedBest ? <View style={styles.sharedRing} pointerEvents="none" /> : null}
            {conflict && ghost ? (
              <View style={styles.conflictBadge} pointerEvents="none">
                <Text style={styles.conflictBadgeText}>{ghost.letter}</Text>
              </View>
            ) : null}
          </View>
        ) : bonus === 'STAR' ? (
          <StarIcon size={cellPx * 0.52} color="#5C1B1B" />
        ) : bonus ? (
          <Text style={[styles.bonusLabel, { color: bonusStyle[bonus].fg }]}>{bonusStyle[bonus].label}</Text>
        ) : null}
      </View>
    );
  };

  if (loading && !game) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading board…</Text>
      </View>
    );
  }
  if (!game) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.errText}>Game not found.</Text>
        <Pressable onPress={() => navigation.goBack()}><Text style={styles.linkText}>Back</Text></Pressable>
      </View>
    );
  }

  const seats = [
    { seat: 0 as const, player: game.playerOne, label: '1st' },
    { seat: 1 as const, player: game.playerTwo, label: '2nd' },
  ];

  const unseen = watchReplay?.bagLetters ?? game.unseenLetters ?? [];
  // Rack geometry: fixed label column + 7-tile row sized to always fit the
  // phone width, with both rows sharing the same centered ruler width.
  const rackLabelW = Math.min(128, Math.max(96, Math.floor(boardW * 0.30)));
  const rackGap = 4;
  const rackTileSize = Math.min(32, Math.max(18, Math.floor((boardW - rackLabelW - 8 - rackGap * 6) / 7)));
  const rackRulerW = rackLabelW + 8 + rackTileSize * 7 + rackGap * 6;
  const bagDisplay = (() => {
    const sorted = [...unseen].sort((a, b) => {
      if (a === '?' && b !== '?') return -1;
      if (b === '?' && a !== '?') return 1;
      return a.localeCompare(b);
    });
    const groups: string[] = [];
    for (let i = 0; i < sorted.length; ) {
      let j = i + 1;
      while (j < sorted.length && sorted[j] === sorted[i]) j++;
      groups.push(sorted[i].repeat(j - i));
      i = j;
    }
    const vowels = unseen.filter((l) => 'AEIOU'.includes(l)).length;
    const blanks = unseen.filter((l) => l === '?').length;
    const consonants = unseen.length - vowels - blanks;
    return { groups, vowels, blanks, consonants, count: unseen.length || game.unseenCount || game.bagCount };
  })();

  const handleExitWatch = () => {
    const parent = (navigation as any).getParent?.();
    if (parent?.navigate) parent.navigate('Watch', { screen: 'WatchList' });
    else navigation.popToTop();
  };
  const playedAnalyzerMove = game.moves[analyzer.curPly] ?? game.moves[analyzer.curPly - 1] ?? null;
  const startInlineAnalyze = () => analyzer.start(game.moves.length);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 8 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.column}>
        <View style={styles.headerRow}>
          <Pressable style={styles.backBtn} onPress={() => navigation.goBack()} accessibilityLabel="Back">
            <Text style={styles.backBtnText}>←</Text>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={styles.headerTitle}>{game.playerOne.name} vs {game.playerTwo.name}</Text>
            <Text style={styles.headerSub}>
              {game.dictionary} · {game.minutesPerSide} min · {game.viewerCount} watching
            </Text>
          </View>
          <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveBadgeText}>{game.status === 'done' ? 'FINAL' : 'LIVE'}</Text></View>
        </View>

        <View style={styles.hudGrid}>
          {seats.map(({ seat, player: pl, label }) => {
            const activeSeat = watchReplay?.activeSeat ?? game.turnIndex;
            const isTurn = game.status === 'live' && activeSeat === seat;
            const shownScore = watchReplay ? (seat === 0 ? watchReplay.p1Score : watchReplay.p2Score) : pl.score;
            return (
              <View key={seat} style={[styles.hudCard, isTurn ? styles.hudActive : styles.hudIdle]}>
                <View style={styles.hudIdent}>
                  <Pressable onPress={pl.botId ? undefined : () => navigation.navigate('PublicProfile', { handle: pl.handle })} disabled={!!pl.botId}>
                    <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={24} />
                  </Pressable>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text numberOfLines={1} style={[styles.hudName, { flexShrink: 1 }]} onPress={pl.botId ? undefined : () => navigation.navigate('PublicProfile', { handle: pl.handle })}>{pl.name}</Text>
                      <PlayerFlair isFoundingPlayer={pl.isFoundingPlayer} highestBadgeId={pl.highestBadgeId} badgeSize={15} foundingSize={17} />
                    </View>
                    <Text style={styles.hudSub}>{label} · {pl.rating}{isTurn && pl.botId ? ' · thinking…' : ''}</Text>
                  </View>
                </View>
                <View style={styles.hudScoreRow}>
                  <View style={styles.hudScore}><Text style={styles.hudScoreText}>{shownScore}</Text></View>
                  <View style={styles.hudClock}><Text style={styles.hudClockText}>{formatClock(pl.clockSec, game.overtimeMaxSec)}</Text></View>
                </View>
              </View>
            );
          })}
        </View>

        <View style={[styles.boardFrame, { backgroundColor: theme.frameBg }]}>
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

        {!(game.boutMeta || game.vegasScoring) ? (
          <View style={styles.rackSection}>
            {game.status !== 'done' ? (
              <View style={styles.rackHeaderRow}>
                <Text style={styles.rackHeaderLabel}>Player racks</Text>
                <Pressable onPress={() => void toggleShowRacks()} hitSlop={6}>
                  <Text style={styles.rackToggleText}>{prefs.showArenaRacks ? 'Hide racks' : 'Show racks'}</Text>
                </Pressable>
              </View>
            ) : null}
            {game.status === 'done' || prefs.showArenaRacks ? (
              seats.map(({ seat, player: pl }) => {
                const isActive = game.status === 'live' && !watchReplay?.isHistorical && watchReplay?.activeSeat === seat;
                const rack = watchReplay ? (seat === 0 ? watchReplay.p1Rack : watchReplay.p2Rack) : pl.rack;
                return (
                  <View key={seat} style={[styles.rackLine, { width: rackRulerW }]}>
                    <Pressable
                      style={[styles.rackLabelWrap, { width: rackLabelW }]}
                      onPress={pl.botId ? undefined : () => navigation.navigate('PublicProfile', { handle: pl.handle })}
                      disabled={!!pl.botId}
                    >
                      <PlayerAvatar src={resolveAvatar(pl.avatarUrl)} name={pl.name} size={18} />
                      <Text numberOfLines={1} style={[styles.rackLabel, isActive && styles.rackLabelActive]}>{pl.name}</Text>
                    </Pressable>
                    <View style={[styles.rackRow, { gap: rackGap, minHeight: rackTileSize }, !isActive && styles.rackRowDim]}>
                      {(rack ?? []).length === 0 ? (
                        <Text style={styles.rackEmpty}>-</Text>
                      ) : (
                        (rack ?? []).map((t) => (
                          <GameTile
                            key={t.id}
                            tileStyle={prefs.tileStyle}
                            size={rackTileSize}
                            letter={t.letter}
                            points={t.points}
                            blankGlyph="?"
                            radius={7}
                            letterSize={Math.min(13, Math.max(11, Math.round(rackTileSize * 0.42)))}
                            pointsSize={rackTileSize >= 26 ? 7 : 6}
                          />
                        ))
                      )}
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={styles.rackEmpty}>Racks hidden</Text>
            )}
          </View>
        ) : null}

        {game.status === 'done' && game.rematchGameId ? (
          <Pressable
            style={styles.rematchBanner}
            onPress={() => navigation.replace('WatchGame', { gameId: game.rematchGameId! })}
          >
            <View style={styles.rematchBannerLeft}>
              <View style={styles.rematchDot} />
              <Text style={styles.rematchBannerTitle}>Rematch started</Text>
            </View>
            <Text style={styles.rematchBannerLink}>Follow the next game →</Text>
          </Pressable>
        ) : null}

        {game.status === 'done' ? (
          <PostGameCard
            game={game}
            viewerSeat="spectator"
            canAnalyze={!game.boutMeta && !game.vegasScoring}
            exitLabel="Exit"
            onExit={handleExitWatch}
            onStartAnalyze={startInlineAnalyze}
            analyzing={analyzer.analyzing}
            curPly={analyzer.curPly}
            totalMoves={game.moves.length}
            onStepFirst={analyzer.stepFirst}
            onStepPrev={analyzer.stepPrev}
            onStepNext={analyzer.stepNext}
            onStepLast={analyzer.stepLast}
            onExitAnalyze={analyzer.exit}
          />
        ) : null}

        {game.status !== 'done' ? (
          analyzer.analyzing ? (
            <AnalyzerStepper
              variant="row"
              curPly={analyzer.curPly}
              totalMoves={game.moves.length}
              onFirst={analyzer.stepFirst}
              onPrev={analyzer.stepPrev}
              onNext={analyzer.stepNext}
              onLast={analyzer.stepLast}
              onDone={analyzer.exit}
              atLiveTail={analyzer.viewPly === null}
            />
          ) : (
            <View style={styles.watchActionRow}>
              {!(game.boutMeta || game.vegasScoring) ? (
                <Pressable
                  style={({ pressed }) => [styles.watchAnalyzeBtn, pressed && styles.watchActionPressed]}
                  onPress={startInlineAnalyze}
                >
                  <Text style={styles.watchAnalyzeText}>Analyze</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={({ pressed }) => [styles.watchExitBtn, pressed && styles.watchActionPressed]}
                onPress={handleExitWatch}
              >
                <Text style={styles.watchExitText}>Exit</Text>
              </Pressable>
            </View>
          )
        ) : null}

        {analyzer.analyzing ? (
          <View style={styles.analyzerWrap}>
            <AnalyzerCard
              candidates={analyzer.candidates}
              loading={analyzer.loading}
              error={analyzer.error}
              pinnedIdx={analyzer.pinnedIdx}
              playedMove={playedAnalyzerMove}
              deepMode={analyzer.deepMode}
              simIterations={analyzer.meta.simIterations}
              endgameSolved={analyzer.meta.endgameSolved}
              onToggleDeep={() => analyzer.setDeepMode((v) => !v)}
              onSelect={(idx) => analyzer.setPinnedIdx((prev) => (prev === idx ? null : idx))}
            />
          </View>
        ) : null}

        <View style={styles.tabsBar}>
          <Pressable
            style={[styles.tabBtn, tab === 'crowd' && styles.tabBtnActive]}
            onPress={() => {
              setTab('crowd');
              setUnreadCrowd(false);
            }}
          >
            <Text style={[styles.tabText, tab === 'crowd' && styles.tabTextActive]}>Crowd ({game.crowdComments.length})</Text>
            {unreadCrowd ? <View style={styles.tabDotCrowd} /> : null}
          </Pressable>
          <Pressable style={[styles.tabBtn, tab === 'moves' && styles.tabBtnActive]} onPress={() => setTab('moves')}>
            <Text style={[styles.tabText, tab === 'moves' && styles.tabTextActive]}>Moves ({game.moves.length})</Text>
          </Pressable>
          <Pressable style={[styles.tabBtn, tab === 'bag' && styles.tabBtnActive]} onPress={() => setTab('bag')}>
            <Text style={[styles.tabText, tab === 'bag' && styles.tabTextActive]}>Bag ({bagDisplay.count})</Text>
          </Pressable>
        </View>

        <View style={styles.panel}>
          {tab === 'moves' ? (
            <View>
              <View style={styles.movesHeader}>
                <Text style={styles.movesTitle}>
                  {analyzer.analyzing ? `Turn ${analyzer.curPly} of ${game.moves.length}` : `Turn ${game.turnCount}`}
                </Text>
                <Pressable onPress={() => setDetailedLog((v) => !v)}>
                  <Text style={styles.movesToggle}>{detailedLog ? 'Hide details' : 'Show details'}</Text>
                </Pressable>
              </View>
              <ScrollView ref={movesScrollRef} style={styles.panelScroll} contentContainerStyle={styles.movesList} showsVerticalScrollIndicator={false} nestedScrollEnabled>
              {game.moves.length === 0 ? (
                <Text style={styles.emptyText}>Waiting for first word.</Text>
              ) : (
                game.moves.map((m, idx) => {
                  const isNegative = m.points < 0;
                  const isBingo = (m.tilesPlaced?.length ?? 0) === 7;
                  return (
                    <View key={`${m.turn}-${m.kind}-${idx}`} style={styles.moveRow}>
                      <Pressable onPress={() => { const h = seats[m.playerIndex]?.player.handle; if (h && !seats[m.playerIndex]?.player.botId) navigation.navigate('PublicProfile', { handle: h }); }}>
                        <PlayerAvatar src={m.avatarUrl} name={m.playerName || '?'} size={32} />
                      </Pressable>
                      <View style={styles.moveCoord}>
                        {m.kind === 'overtime' ? (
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
                          <Text numberOfLines={1} style={[styles.moveWord, m.kind === 'overtime' ? { color: colors.crimsonInk } : m.kind === 'play' ? { color: colors.ink } : { color: colors.ink2 }]}>{m.hookedWord}</Text>
                          {(isBingo || m.points >= 50) ? <StarIcon size={isBingo ? 15 : 13} color={colors.goldInk} /> : null}
                          {m.challenged && m.challengeResult === 'upheld' ? <Text style={styles.verdictBad}>Challenged off</Text> : null}
                          {m.challenged && m.challengeResult === 'denied' ? <Text style={styles.verdictGood}>Challenge failed</Text> : null}
                        </View>
                        {detailedLog && m.rackStr ? <Text numberOfLines={1} style={styles.moveRack}>{rackNotation(m)}</Text> : null}
                      </View>
                      <View style={styles.moveScoreCol}>
                        <Text style={[styles.movePoints, isNegative ? { color: colors.crimsonInk } : null]}>{isNegative ? `-${Math.abs(m.points)}` : `+${m.points}`}</Text>
                        <Text style={styles.moveTotal}>{m.totalScore}</Text>
                      </View>
                    </View>
                  );
                })
              )}
              </ScrollView>
            </View>
          ) : tab === 'crowd' ? (
            <View style={styles.panelFill}>
              <ScrollView ref={chatScrollRef} style={styles.panelScroll} contentContainerStyle={styles.chatList} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                {game.crowdComments.length === 0 ? (
                  <View style={styles.chatEmpty}>
                    <BadgeArt badgeId="first_game" size={52} />
                    <Text style={styles.emptyText}>No crowd messages yet.</Text>
                  </View>
                ) : (
                  game.crowdComments.map((c, idx) => {
                    const prev = game.crowdComments[idx - 1];
                    const grouped = Boolean(prev && prev.handle === c.handle);
                    return (
                      <View key={c.id} style={[styles.chatItem, grouped && { marginTop: 2 }]}>
                        {grouped ? (
                          <View style={{ width: 30 }} />
                        ) : (
                          <PlayerAvatar src={c.avatarUrl} name={c.sender} size={30} onPress={() => navigation.navigate('PublicProfile', { handle: c.handle })} />
                        )}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          {!grouped ? (
                            <View style={styles.chatHead}>
                              <Text numberOfLines={1} style={styles.chatSender} onPress={() => navigation.navigate('PublicProfile', { handle: c.handle })}>{c.sender}</Text>
                              <PlayerFlair isFoundingPlayer={c.isFoundingPlayer} highestBadgeId={c.highestBadgeId} badgeSize={15} foundingSize={15} />
                              <Text style={styles.chatTime}>{c.time}</Text>
                            </View>
                          ) : null}
                          <Text style={styles.chatBody}>{c.text}</Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
              {notice ? <Text style={styles.chatNotice}>{notice}</Text> : null}
              <View style={styles.chatForm}>
                <TextInput
                  value={chatText}
                  onChangeText={setChatText}
                  placeholder="Message the crowd…"
                  placeholderTextColor={colors.muted2}
                  style={styles.chatInput}
                  returnKeyType="send"
                  onSubmitEditing={() => void sendChat()}
                />
                <Pressable style={[styles.chatSend, (!chatText.trim() || busy) && styles.btnDisabled]} onPress={() => void sendChat()} disabled={!chatText.trim() || busy}>
                  <Text style={styles.chatSendText}>Send</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.bagWatch}>
              <Text style={styles.bagLetters}>{bagDisplay.groups.join(' ')}</Text>
              {bagDisplay.count > 0 ? (
                <View style={styles.watchBagBar}>
                  {bagDisplay.vowels > 0 ? (
                    <View style={[styles.watchBagVowels, { width: `${Math.max(14, Math.round((bagDisplay.vowels / Math.max(1, bagDisplay.count)) * 100))}%` }]}>
                      <Text numberOfLines={1} style={styles.watchBagTextSky}>{bagDisplay.vowels} VOWELS</Text>
                    </View>
                  ) : null}
                  {bagDisplay.blanks > 0 ? (
                    <View style={[styles.watchBagBlanks, { width: `${Math.max(8, Math.round((bagDisplay.blanks / Math.max(1, bagDisplay.count)) * 100))}%` }]}>
                      <Text numberOfLines={1} style={styles.watchBagTextBlank}>{bagDisplay.blanks}?</Text>
                    </View>
                  ) : null}
                  <View style={styles.watchBagCons}>
                    <Text numberOfLines={1} style={styles.watchBagTextCons}>{bagDisplay.consonants} CONSONANTS</Text>
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 16 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
  errText: { color: colors.crimsonInk, fontSize: 14, fontFamily: fonts.bold },
  linkText: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.bold },
  btnDisabled: { opacity: 0.45 },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  backBtn: {
    width: 36, height: 36, borderRadius: 9, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  backBtnText: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, lineHeight: 20 },
  headerTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold },
  headerSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  liveBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 6,
    backgroundColor: 'rgba(224,62,82,0.15)', paddingHorizontal: 7, paddingVertical: 4,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.crimson },
  liveBadgeText: { color: colors.crimsonInk, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.6 },

  hudGrid: { flexDirection: 'row', gap: 12, marginBottom: 10 },
  hudCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12 },
  hudIdle: { borderColor: colors.line, backgroundColor: colors.surface },
  hudActive: { borderColor: colors.sky, backgroundColor: 'rgba(59,120,168,0.1)' },
  hudIdent: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  hudAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface3 },
  hudAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  hudAvatarText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  hudName: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold, lineHeight: 16 },
  hudSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium, marginTop: 2 },
  hudScoreRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  hudScore: { flex: 1, height: 28, borderRadius: 7, backgroundColor: 'rgba(59,120,168,0.15)', alignItems: 'center', justifyContent: 'center' },
  hudScoreText: { color: colors.skyInk, fontSize: 14, fontFamily: fonts.extraBold },
  hudClock: { flex: 1, height: 28, borderRadius: 7, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  hudClockText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
  doneLine: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold, textAlign: 'center', marginBottom: 8 },
  analyzeBtn: {
    alignSelf: 'center', minHeight: 38, borderRadius: 10, backgroundColor: colors.gold,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  analyzeBtnText: { color: '#201806', fontSize: 12, fontFamily: fonts.extraBold },
  exportGcgBtn: {
    alignSelf: 'center', minHeight: 38, borderRadius: 10, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  exportGcgBtnText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.extraBold },
  rackToggleText: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },

  boardFrame: {
    backgroundColor: boardTheme.frameBg, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    padding: 6, marginBottom: 6, alignSelf: 'center',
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

  rackSection: { marginTop: 8, width: '100%', maxWidth: 540, alignSelf: 'center', alignItems: 'center', gap: 6 },
  rackHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rackHeaderLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
  rackLine: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center' },
  rackLabelWrap: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rackLabel: { flex: 1, minWidth: 0, color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
  rackLabelActive: { color: colors.ink, fontFamily: fonts.bold },
  rackRow: { flexDirection: 'row', alignItems: 'center' },
  rackRowDim: { opacity: 0.7 },
  rackEmpty: { color: colors.muted2, fontSize: 11, fontFamily: fonts.medium },
  rematchBanner: {
    marginTop: 8, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(34,153,104,0.4)', backgroundColor: 'rgba(34,153,104,0.15)',
    paddingHorizontal: 14, paddingVertical: 10,
  },
  rematchBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rematchDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emerald },
  rematchBannerTitle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  rematchBannerLink: { color: colors.emeraldInk, fontSize: 12, fontFamily: fonts.bold },
  watchActionRow: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  watchAnalyzeBtn: {
    minHeight: 34, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(135,179,209,0.4)',
    backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  watchAnalyzeText: { color: colors.skyInk, fontSize: 12, fontFamily: fonts.extraBold },
  watchExitBtn: {
    minHeight: 34, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(135,179,209,0.4)',
    backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  watchExitText: { color: colors.skyInk, fontSize: 12, fontFamily: fonts.bold },
  watchActionPressed: { backgroundColor: 'rgba(59,120,168,0.1)' },
  analyzerWrap: { marginTop: 10 },
  sharedRing: {
    position: 'absolute', left: 1, right: 1, top: 1, bottom: 1,
    borderWidth: 2, borderColor: colors.emerald, borderRadius: 3,
  },
  conflictBadge: {
    position: 'absolute', right: 0, top: 0, minWidth: 14, height: 14, borderRadius: 7,
    backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2,
  },
  conflictBadgeText: { color: '#ffffff', fontSize: 6.5, fontFamily: fonts.extraBold },

  tabsBar: { flexDirection: 'row', gap: 4, borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 10 },
  tabBtn: { flex: 1, flexDirection: 'row', borderRadius: 8, paddingVertical: 7, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabBtnActive: { backgroundColor: colors.surface4 },
  tabDotCrowd: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.crimson },
  tabText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold },
  tabTextActive: { color: colors.ink },

  panel: {
    minHeight: 140, maxHeight: 360, marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, overflow: 'hidden',
  },
  panelFill: { minHeight: 120 },
  panelScroll: { maxHeight: 320 },
  movesList: { padding: 8 },
  movesHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, marginBottom: 4,
  },
  movesTitle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  movesToggle: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },
  bagWatch: { padding: 12 },
  bagLetters: { color: colors.ink2, fontSize: 12, fontFamily: fonts.regular, lineHeight: 21, letterSpacing: 0.6 },
  watchBagBar: { flexDirection: 'row', height: 24, marginTop: 10, borderRadius: 8, overflow: 'hidden' },
  watchBagVowels: { backgroundColor: 'rgba(59,120,168,0.2)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  watchBagBlanks: { backgroundColor: 'rgba(245,184,0,0.4)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  watchBagCons: { flex: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  watchBagTextSky: { color: colors.skyInk, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  watchBagTextBlank: { color: colors.ink, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  watchBagTextCons: { color: colors.white, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  emptyText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.regular, padding: 8 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 8 },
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

  chatList: { padding: 12 },
  chatEmpty: { alignItems: 'center', gap: 6, paddingVertical: 28 },
  chatEmptyEmoji: { fontSize: 24 },
  chatItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 10 },
  chatHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  chatSender: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, flexShrink: 1 },
  chatTime: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
  chatBody: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 19 },
  chatNotice: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.bold, paddingHorizontal: 12, paddingBottom: 4 },
  chatForm: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, padding: 10, backgroundColor: colors.surface },
  chatInput: {
    flex: 1, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 16, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  chatSend: {
    minHeight: 42, borderRadius: 999, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center',
  },
  chatSendText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  });
}
