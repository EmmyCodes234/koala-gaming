import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Image,
  Animated,
  useWindowDimensions,
  PanResponder,
} from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import * as SecureStore from 'expo-secure-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch, getCachedApi } from '@/api/client';
import { syncLiveGameActivity, clearLiveGameActivity, setActiveGamePresence } from '@/lib/pushNotifications';
import { buildClientLiveSnapshot } from '@/lib/liveActivity';
import { colors, fonts, boardTheme, tileColors } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { StarIcon, CheckIcon, BackspaceIcon } from '@/components/UiIcons';
import {
  buildRackSlots,
  compactRack,
  fillRackSlot,
  reorderRackSlots,
  restoreRackSlots,
  shuffleRackSlots,
} from '@/lib/rack';
import { formatClock, formatClockPrecise, isLowTimeClock, OVERTIME_MAX_SEC } from '@/lib/clock';
import { formatChallengeRuleLabel, formatGameFormatLine } from '@/lib/gameFormat';
import { BOARD_THEMES, TILE_STYLE_META, DEFAULT_PREFERENCES, mergePreferences, type KoalaPreferences } from '@/lib/preferences';
import { playSound } from '@/lib/sounds';
import { WebView } from 'react-native-webview';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayerFlair } from '@/components/PlayerFlair';
import { BadgeArt } from '@/components/BadgeArt';
import { GameTile } from '@/components/GameTile';
import { PostGameCard } from '@/components/PostGameCard';
import { AnalyzerCard } from '@/components/AnalyzerCard';
import { BOTS } from '@/lib/bots';
import { LETTER_SCORES } from '@/lib/gcg';
import { buildGameRoomReplay, type AnalysisTilePlacement } from '@/lib/analyzer';
import { useInlineAnalyzer } from '@/hooks/useInlineAnalyzer';

type Props = NativeStackScreenProps<RootStackParamList, 'Game'>;

type RackTile = { id: string; letter: string; points: number };
type BoardTile = { letter: string; points: number; isBlank?: boolean; locked: boolean; turnPlayed?: number };
type BoardMap = Record<string, BoardTile>;
type TilePlacement = { r: number; c: number; letter: string; isBlank?: boolean };
type DraftedTile = {
  r: number; c: number; letter: string; points: number; isBlank: boolean; tileId: string; slot: number;
};
type MoveLogItem = {
  turn: number; playerIndex: 0 | 1; playerName: string; playerHandle: string; avatarUrl: string;
  coord: string; word: string; hookedWord: string; rackStr: string; prevScore: number;
  points: number; totalScore: number; clockSecAfter: number;
  kind: 'play' | 'swap' | 'pass' | 'challenge' | 'overtime';
  tilesPlaced?: TilePlacement[]; wordsFormed?: string[]; challenged?: boolean;
  challengeResult?: 'upheld' | 'denied'; time: string;
};
type ChatItem = { id: string; sender: string; handle: string; avatarUrl: string; text: string; time: string; highestBadgeId?: string; isFoundingPlayer?: boolean };
type Seat = {
  userId?: string; botId?: string | null; name: string; handle: string; avatarUrl: string;
  countryCode: string; rating: number; score: number; clockSec: number;
  rack: RackTile[]; rackCount: number; highestBadgeId?: string; isFoundingPlayer?: boolean;
};
type GameState = {
  id: string; mode: string; dictionary: string; minutesPerSide: number; challengeRule: string;
  rated: boolean; status: 'waiting' | 'live' | 'done';
  winnerIndex?: 0 | 1 | 'draw'; endReason?: string;
  turnIndex: 0 | 1; turnCount: number; pendingOutplay: boolean;
  viewerSeat: 0 | 1 | 'spectator';
  playerOne: Seat; playerTwo: Seat;
  bagCount: number; unseenCount: number; unseenLetters: string[];
  isBotThinking: boolean; botThinkUntil: number | null;
  board: BoardMap; lastWordKeys: string[]; moves: MoveLogItem[]; playerChat: ChatItem[];
  overtimeMaxSec?: number; incrementSec?: number; readySeats?: [boolean, boolean];
  p1RatingAfter?: number; p2RatingAfter?: number; p1RatingDelta?: number; p2RatingDelta?: number;
  vegasScoring?: boolean; boutMeta?: unknown; tournamentMeta?: { slug: string } | null;
  seriesId?: string; seriesGameNumber?: number; rematchGameId?: string;
  updatedAt: number;
};
type LiveEval = { ok: boolean; score?: number; word?: string; isPhony?: boolean; reason?: string; tiles?: number };
type AimCell = { r: number; c: number; dir: 'H' | 'V' };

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

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

function resolveAvatar(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/')) return `${API_BASE}${url}`;
  return url;
}

function groupAlphabetical(letters: string[]): string[] {
  const counts: Record<string, number> = {};
  for (const ch of letters) counts[ch] = (counts[ch] ?? 0) + 1;
  const order = '?ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const groups: string[] = [];
  for (const ch of order) if (counts[ch]) groups.push(ch.repeat(counts[ch]));
  return groups;
}

/** Woogles-style rack notation: a blank becomes `(X)`, the letter it played as. */
function rackNotation(m: MoveLogItem): string {
  if (!m.rackStr) return '';
  const blanks = (m.tilesPlaced ?? []).filter((t) => t.isBlank).map((t) => t.letter.toUpperCase());
  let i = 0;
  return m.rackStr.split('').map((ch) => (ch === '?' ? `(${blanks[i++] ?? '?'})` : ch)).join('');
}

type DragSource =
  | { kind: 'rack'; tile: RackTile; idx: number }
  | { kind: 'draft'; r: number; c: number; draft: DraftedTile };
type DragState = {
  source: DragSource;
  x: number;
  y: number;
  hoverCell: { r: number; c: number } | null;
  overRackIdx: number | null;
};

/**
 * Touch drag wrapper cloning the web room's drag paths: claim the responder
 * only after an 8px move (web pointer threshold) so taps still work, and
 * never let the scroll view steal the gesture once claimed.
 */
function Draggable({
  disabled,
  style,
  onDragStart,
  onDragMove,
  onDragEnd,
  children,
}: {
  disabled?: boolean;
  style?: React.ComponentProps<typeof View>['style'];
  onDragStart: (x: number, y: number) => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number, terminated: boolean) => void;
  children: React.ReactNode;
}) {
  const cbRef = useRef({ onDragStart, onDragMove, onDragEnd });
  cbRef.current = { onDragStart, onDragMove, onDragEnd };
  const disabledRef = useRef(Boolean(disabled));
  disabledRef.current = Boolean(disabled);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponderCapture: (_e, g) => !disabledRef.current && Math.hypot(g.dx, g.dy) > 8,
        onPanResponderGrant: (evt) => cbRef.current.onDragStart(evt.nativeEvent.pageX, evt.nativeEvent.pageY),
        onPanResponderMove: (evt) => cbRef.current.onDragMove(evt.nativeEvent.pageX, evt.nativeEvent.pageY),
        onPanResponderRelease: (evt) => cbRef.current.onDragEnd(evt.nativeEvent.pageX, evt.nativeEvent.pageY, false),
        onPanResponderTerminate: (evt) => cbRef.current.onDragEnd(evt.nativeEvent.pageX, evt.nativeEvent.pageY, true),
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );
  return (
    <View style={style} {...pan.panHandlers}>
      {children}
    </View>
  );
}

function ShuffleIcon({ size = 16, color }: { size?: number; color?: string }) {
  const colors = useKoalaColors();
  const stroke = color ?? colors.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M16 4.5H20.5V9M20 5L14.2 10.8M4 18.5L9.8 12.7M16 19.5H20.5V15M20 19L4 5" stroke={stroke} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ArrowIcon({ size = 16, direction = 'down', color }: { size?: number; direction?: 'down' | 'left'; color?: string }) {
  const colors = useKoalaColors();
  const stroke = color ?? colors.ink;
  const rot = direction === 'down' ? 'rotate(90 12 12)' : 'rotate(180 12 12)';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <G transform={rot}>
        <Path d="M4.5 12H19M19 12L13.2 6.2M19 12L13.2 17.8" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </G>
    </Svg>
  );
}

export function GameScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: winW } = useWindowDimensions();

  const bootGame = useMemo(
    () => getCachedApi<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`),
    [gameId],
  );
  const [game, setGame] = useState<GameState | null>(() => bootGame?.game ?? null);
  const [loading, setLoading] = useState(() => !bootGame);
  const [syncDegraded, setSyncDegraded] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [localRack, setLocalRack] = useState<RackTile[] | null>(null);
  const [drafted, setDrafted] = useState<DraftedTile[]>([]);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [aimCell, setAimCell] = useState<AimCell | null>(null);
  const aimClickRef = useRef<{ r: number; c: number; clicks: number }>({ r: -1, c: -1, clicks: 0 });
  const [blankPrompt, setBlankPrompt] = useState<{ r: number; c: number; tileId: string; advanceAim: boolean } | null>(null);

  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchangeSelectedIds, setExchangeSelectedIds] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [blindfold, setBlindfold] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmChallenge, setConfirmChallenge] = useState(false);

  const [liveEval, setLiveEval] = useState<LiveEval | null>(null);
  const evalSeqRef = useRef(0);

  const [mobileTab, setMobileTab] = useState<'moves' | 'chat' | 'notes'>('moves');
  const [detailedLog, setDetailedLog] = useState(true);
  const [bagView, setBagView] = useState<'alpha' | 'counts' | 'hidden'>('alpha');
  const [chatText, setChatText] = useState('');
  const [unreadChat, setUnreadChat] = useState(false);
  const [notes, setNotes] = useState('');
  const [spreadSeat, setSpreadSeat] = useState<0 | 1 | null>(null);
  const [prefs, setPrefs] = useState<KoalaPreferences>({ ...DEFAULT_PREFERENCES });
  const theme = BOARD_THEMES[prefs.boardTheme];
  const bonusStyle = useMemo(() => bonusStyleFor(theme), [theme]);
  const tileMeta = TILE_STYLE_META[prefs.tileStyle];
  const spotifyEmbed = useMemo(() => {
    const m = prefs.musicPlaylistUri.match(/spotify:(playlist|album):([A-Za-z0-9]{22})/);
    return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=koala&theme=0` : null;
  }, [prefs.musicPlaylistUri]);
  const [confirmArmed, setConfirmArmed] = useState(false);
  const [spotifyOpen, setSpotifyOpen] = useState(false);

  // Lock-screen scoreboard: sync on meaningful state changes, end when leaving.
  const liveDepsKey = game ? `${game.id}:${game.status}:${game.turnIndex}:${game.turnCount}:${game.updatedAt}` : '';
  useEffect(() => {
    if (!game || (game.status !== 'live' && game.status !== 'done')) return;
    const snapshot = buildClientLiveSnapshot(game);
    const t = setTimeout(() => { void syncLiveGameActivity(snapshot, 'playing'); }, 200);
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

  // Drag state (web rackDrag/draft drag) + measured geometry for hit-testing
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<{ source: DragSource } | null>(null);
  const geomRef = useRef<{
    grid: { x: number; y: number; w: number } | null;
    rack: { x: number; y: number; w: number; h: number; colW: number; gap: number } | null;
  }>({ grid: null, rack: null });
  const gridRef = useRef<any>(null);
  const rackRef = useRef<any>(null);
  const displayedLenRef = useRef(0);

  // Typing mode (web keyboard controller): on-screen pad + hidden input for
  // hardware keyboards. Off by default; toggle in Options.
  const [typeMode, setTypeMode] = useState(false);
  const [forceBlank, setForceBlank] = useState(false);
  const hiddenInputRef = useRef<any>(null);
  const typeHandledRef = useRef<{ k: string; t: number }>({ k: '', t: 0 });

  const doneNavRef = useRef<string>('');
  const [newBadges, setNewBadges] = useState<Array<{ badgeId: string; earnedAt: number }>>([]);
  const badgesClaimedRef = useRef<string>('');
  const timeoutCheckRef = useRef<string>('');
  const movesScrollRef = useRef<any>(null);
  const chatScrollRef = useRef<any>(null);
  const notesSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thinkDot = useRef(new Animated.Value(1)).current;

  // Live refs for effects that must read fresh draft/rack state.
  const draftedRef = useRef(drafted);
  draftedRef.current = drafted;
  const localRackRef = useRef(localRack);
  localRackRef.current = localRack;
  const serverMyRackRef = useRef<RackTile[]>([]);
  // Pre-move tiles displaced by an opponent play, kept so they can be restored
  // if that play is later challenged off the board (web parity).
  const premoveBackupRef = useRef<Record<string, DraftedTile>>({});
  const prevBoardRef = useRef<BoardMap>({});
  const premoveGameIdRef = useRef<string>('');

  const mySeat: 0 | 1 | null = game && game.viewerSeat !== 'spectator' ? game.viewerSeat : null;
  const analyzer = useInlineAnalyzer({
    gameId,
    totalMoves: game?.moves.length ?? 0,
    canAnalyze: Boolean(game && !game.vegasScoring && !game.boutMeta),
    watchMode: false,
  });
  const serverMyRack: RackTile[] = useMemo(() => {
    if (!game || mySeat === null) return [];
    return mySeat === 1 ? game.playerTwo.rack : game.playerOne.rack;
  }, [game, mySeat]);
  const serverRackKey = useMemo(() => serverMyRack.map((t) => t.id).sort().join(','), [serverMyRack]);
  serverMyRackRef.current = serverMyRack;

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`);
      setGame(data.game);
      setSyncDegraded(false);
    } catch {
      setSyncDegraded(true);
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => { void load(); }, [load]);

  // Preferences (board theme/tile style/coords/highlight/audio/spotify) sync from the account.
  useEffect(() => {
    let active = true;
    void apiFetch<any>('/api/auth/me?lite=1&players=0')
      .then((data) => { if (active && data.user?.preferences) setPrefs(mergePreferences(data.user.preferences)); })
      .catch(() => { /* keep defaults */ });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const t = setInterval(() => { void load(); }, 2500);
    return () => clearInterval(t);
  }, [load]);

  // Notes (web: localStorage koala-notes-<id>, debounced save)
  useEffect(() => {
    SecureStore.getItemAsync(`koala-notes-${gameId}`).then((v) => { if (v) setNotes(v); }).catch(() => null);
  }, [gameId]);

  // Finished games stay in the room and show the web PostGameCard below the
  // rack. autoOpenAnalyzer enters the inline web-style analyzer in the same
  // room (never for Vegas/bout games).
  useEffect(() => {
    if (!game || game.status !== 'done' || !prefs.autoOpenAnalyzer) return;
    if (game.vegasScoring || game.boutMeta) return;
    if (doneNavRef.current === game.id) return;
    doneNavRef.current = game.id;
    const total = game.moves.length;
    const myRack = mySeat === 0 ? game.playerOne.rack : mySeat === 1 ? game.playerTwo.rack : [];
    analyzer.start(total > 0 && myRack.length === 0 ? total - 1 : total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, game?.status, game?.vegasScoring, game?.boutMeta, prefs.autoOpenAnalyzer, mySeat]);

  // Award/sync stat badges for this finished game (web PlayerRoomClient parity)
  // and feed the post-game "New in your case" strip.
  useEffect(() => {
    if (!game || game.status !== 'done' || mySeat === null) return;
    const key = `${game.id}:${mySeat}`;
    if (badgesClaimedRef.current === key) return;
    badgesClaimedRef.current = key;
    setNewBadges([]);
    void apiFetch<{ badges?: Array<{ badgeId: string; earnedAt: number }> }>('/api/badges/game-end', {
      method: 'POST',
      body: JSON.stringify({ gameId: game.id }),
    })
      .then((d) => { if (Array.isArray(d.badges)) setNewBadges(d.badges); })
      .catch(() => { /* optional moment; profile sync catches up */ });
  }, [game?.id, game?.status, mySeat]);

  // Bot thinking pulse dot
  useEffect(() => {
    if (!game?.isBotThinking) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(thinkDot, { toValue: 0.45, duration: 900, useNativeDriver: true }),
        Animated.timing(thinkDot, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [game?.isBotThinking, thinkDot]);

  // Rack sync: adopt the server rack when its tile set changes (preserving the
  // player's local order + any pre-move drafts), exactly like the web room.
  useEffect(() => {
    if (!game || mySeat === null) return;
    const rack = localRackRef.current;
    if (rack === null) {
      setLocalRack(serverMyRack);
      return;
    }
    const currentIds = [...rack.map((t) => t.id), ...draftedRef.current.map((d) => d.tileId)].sort().join(',');
    const serverIds = [...serverMyRack.map((t) => t.id)].sort().join(',');
    if (currentIds === serverIds) return;
    const serverById = new Map(serverMyRack.map((t) => [t.id, t]));
    const keptDrafts = draftedRef.current.filter((d) => serverById.has(d.tileId));
    const keptIds = new Set(keptDrafts.map((d) => d.tileId));
    const prevDisplayed = buildRackSlots(rack, draftedRef.current).filter(Boolean) as RackTile[];
    const ordered: RackTile[] = [];
    for (const t of prevDisplayed) {
      const fresh = serverById.get(t.id);
      if (fresh && !keptIds.has(t.id)) ordered.push(fresh);
    }
    for (const t of serverMyRack) {
      if (!keptIds.has(t.id) && !ordered.some((o) => o.id === t.id)) ordered.push(t);
    }
    setDrafted(keptDrafts);
    setLocalRack(ordered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, serverRackKey]);

  // Pre-move conflict cleanup (web parity): if the opponent occupies a square
  // we pre-drafted on, return that tile to its rack slot and snapshot it so it
  // can be restored if the square clears again (e.g. successful challenge).
  useEffect(() => {
    if (!game) return;
    // New game in a reused screen (rematch replace): drop stale premove state.
    // Tile ids repeat across games (e.g. "p1-3"), so a leftover backup could
    // otherwise spuriously "restore" into the new game.
    if (premoveGameIdRef.current !== game.id) {
      premoveGameIdRef.current = game.id;
      premoveBackupRef.current = {};
      prevBoardRef.current = game.board;
    }
    if (game.status !== 'live') return;
    const board = game.board;
    const prevBoard = prevBoardRef.current;
    prevBoardRef.current = board;
    const currentDrafted = draftedRef.current;
    const tileFor = (d: DraftedTile): RackTile => ({
      id: d.tileId,
      letter: d.isBlank ? '?' : d.letter,
      points: d.points,
    });

    const removed = currentDrafted.filter((d) => Boolean(board[`${d.r},${d.c}`]));
    if (removed.length > 0) {
      const nextBackup = { ...premoveBackupRef.current };
      for (const d of removed) nextBackup[`${d.r},${d.c}`] = d;
      premoveBackupRef.current = nextBackup;
      setLocalRack((prev) => {
        if (!prev) return prev;
        let slots = buildRackSlots(prev, currentDrafted);
        for (const d of removed) slots = fillRackSlot(slots, d.slot, tileFor(d));
        return compactRack(slots);
      });
      const ids = new Set(removed.map((d) => `${d.r},${d.c}`));
      setDrafted((prev) => prev.filter((d) => !ids.has(`${d.r},${d.c}`)));
    }

    // Restore a queued pre-move when the contested square clears again.
    const rackIds = new Set((localRackRef.current ?? []).map((t) => t.id));
    const restorable: DraftedTile[] = [];
    const nextBackup = { ...premoveBackupRef.current };
    for (const [key, d] of Object.entries(nextBackup)) {
      if (prevBoard[key] && !board[key] && rackIds.has(d.tileId)) {
        restorable.push(d);
        delete nextBackup[key];
      }
    }
    if (restorable.length > 0) {
      premoveBackupRef.current = nextBackup;
      const restoreIds = new Set(restorable.map((d) => d.tileId));
      setLocalRack((prev) => (prev ? prev.filter((t) => !restoreIds.has(t.id)) : prev));
      setDrafted((prev) => [...prev, ...restorable]);
      setNotice('Pre-move restored after the challenge.');
    }
    // Include `drafted` so a collision is cleaned up even if the board object
    // identity is preserved by the API cache/clock ticks; the guards above
    // (occupied squares / cleared squares) keep this from looping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, drafted]);

  // Bot turn: fire bot_tick once the server's think deadline passes (web timing).
  const botThinkUntil = game?.botThinkUntil ?? null;
  const botThinking = Boolean(game?.isBotThinking);
  useEffect(() => {
    if (!game || game.status !== 'live' || !botThinking || !botThinkUntil) return;
    const waitMs = Math.max(80, botThinkUntil - Date.now() + 90);
    const t = setTimeout(async () => {
      try {
        const data = await apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`, {
          method: 'POST',
          body: JSON.stringify({ action: 'bot_tick' }),
        });
        setGame(data.game);
      } catch {
        void load();
      }
    }, waitMs);
    return () => clearTimeout(t);
  }, [game?.status, botThinking, botThinkUntil, gameId, load]);

  // Local clock countdown (web: 100ms below 10s, else 1s; paused while submitting)
  const activeClockSec = game ? (game.turnIndex === 0 ? game.playerOne.clockSec : game.playerTwo.clockSec) : 0;
  const useFastTick = activeClockSec < 10 && activeClockSec > -10;
  const gameStatus = game?.status;
  const turnIndex = game?.turnIndex;
  useEffect(() => {
    if (!gameStatus || gameStatus !== 'live' || submitting) return;
    const step = useFastTick ? 0.1 : 1;
    const ms = useFastTick ? 100 : 1000;
    const t = setInterval(() => {
      setGame((prev) => {
        if (!prev || prev.status !== 'live') return prev;
        const ot = prev.overtimeMaxSec ?? OVERTIME_MAX_SEC;
        if (prev.turnIndex === 0) {
          return { ...prev, playerOne: { ...prev.playerOne, clockSec: Math.max(-ot, Number((prev.playerOne.clockSec - step).toFixed(1))) } };
        }
        return { ...prev, playerTwo: { ...prev.playerTwo, clockSec: Math.max(-ot, Number((prev.playerTwo.clockSec - step).toFixed(1))) } };
      });
    }, ms);
    return () => clearInterval(t);
  }, [gameStatus, turnIndex, useFastTick, submitting]);

  // Timeout adjudication when the active clock runs into overtime (web check_timeout)
  useEffect(() => {
    if (!game || game.status !== 'live' || activeClockSec >= 0 || submitting) return;
    const key = `${game.id}:${game.turnCount}`;
    if (timeoutCheckRef.current === key) return;
    timeoutCheckRef.current = key;
    apiFetch<{ game: GameState }>(`/api/games/${encodeURIComponent(gameId)}`, {
      method: 'POST',
      body: JSON.stringify({ action: 'check_timeout' }),
    }).then((d) => setGame(d.game)).catch(() => null);
  }, [game?.id, game?.turnCount, game?.status, activeClockSec, submitting, gameId]);

  // Live word-check preview for drafted placements (web: /validate, newest wins)
  useEffect(() => {
    if (drafted.length === 0) {
      evalSeqRef.current += 1;
      setLiveEval(null);
      return;
    }
    const seq = ++evalSeqRef.current;
    const t = setTimeout(async () => {
      try {
        const placements: TilePlacement[] = drafted.map((d) => ({ r: d.r, c: d.c, letter: d.letter, isBlank: d.isBlank }));
        const data = await apiFetch<LiveEval>(`/api/games/${encodeURIComponent(gameId)}/validate`, {
          method: 'POST',
          body: JSON.stringify({ placements }),
        });
        if (seq === evalSeqRef.current) setLiveEval({ ...data, tiles: placements.length });
      } catch {
        // transient; next draft change re-validates
      }
    }, 150);
    return () => clearTimeout(t);
  }, [drafted, gameId, game?.board, game?.updatedAt]);

  useEffect(() => {
    setConfirmChallenge(false);
  }, [game?.moves?.length, game?.turnCount]);

  // Auto-scroll move log + chat to the newest entry
  useEffect(() => {
    if (mobileTab === 'moves') movesScrollRef.current?.scrollToEnd({ animated: true });
  }, [game?.moves?.length, mobileTab]);
  useEffect(() => {
    if (mobileTab === 'chat') chatScrollRef.current?.scrollToEnd({ animated: true });
  }, [game?.playerChat?.length, mobileTab]);

  const isMyTurn = Boolean(game && game.status === 'live' && mySeat !== null && game.turnIndex === mySeat);
  const canDraft = Boolean(game && game.status === 'live' && mySeat !== null);
  const awaitingOutplay = Boolean(game && game.status === 'live' && isMyTurn && game.pendingOutplay);
  const pausedForReady = Boolean(
    game && game.status === 'live' && (game.mode === 'friend' || game.mode === 'seek') &&
    game.moves.length === 0 && game.readySeats && (!game.readySeats[0] || !game.readySeats[1]),
  );
  const iAmReady = Boolean(game && mySeat !== null && game.readySeats?.[mySeat]);
  const lastMove: MoveLogItem | undefined = game?.moves?.[game.moves.length - 1];

  // Gameplay audio (web PlayerRoomClient parity).
  const gameStartSoundIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!game || game.status !== 'live') return;
    if (gameStartSoundIdRef.current === game.id) return;
    gameStartSoundIdRef.current = game.id;
    if (game.moves.length <= 1) void playSound('gameStart', { enabled: prefs.soundEnabled, volume: prefs.soundVolume });
  }, [game?.id, game?.status, game?.moves.length, prefs.soundEnabled, prefs.soundVolume]);

  const lastMoveSoundKey = lastMove
    ? [game?.id ?? '', game?.moves.length ?? 0, lastMove.turn, lastMove.kind, lastMove.challengeResult ?? '', lastMove.challenged ? '1' : '0'].join(':')
    : null;
  const lastMoveSoundKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lastMove || !lastMoveSoundKey) return;
    if (lastMoveSoundKeyRef.current === null) { lastMoveSoundKeyRef.current = lastMoveSoundKey; return; }
    if (lastMoveSoundKeyRef.current === lastMoveSoundKey) return;
    lastMoveSoundKeyRef.current = lastMoveSoundKey;
    const opts = { enabled: prefs.soundEnabled, volume: prefs.soundVolume };
    if (game?.status === 'done') void playSound('endGame', opts);
    else if (lastMove.challengeResult === 'upheld') void playSound('challengeUpheld', opts);
    else if (lastMove.challengeResult === 'denied') void playSound('challengeDenied', opts);
    else if (lastMove.kind === 'play' && (lastMove.tilesPlaced?.length ?? 0) === 7 && !(lastMove.challenged && lastMove.challengeResult === 'upheld')) void playSound('bingo', opts);
    else void playSound(lastMove.playerIndex === mySeat ? 'makeMove' : 'oppMove', opts);
  }, [lastMove, lastMoveSoundKey, game?.status, mySeat, prefs.soundEnabled, prefs.soundVolume]);

  const prevChatLenRef = useRef(-1);
  useEffect(() => {
    if (!game) return;
    const prevLen = prevChatLenRef.current;
    const curLen = game.playerChat.length;
    if (curLen > prevLen && prevLen >= 0) {
      const newest = game.playerChat[curLen - 1];
      const myHandle = mySeat === 0 ? game.playerOne.handle : mySeat === 1 ? game.playerTwo.handle : null;
      if (newest && newest.handle !== myHandle) void playSound('chat', { enabled: prefs.soundEnabled, volume: prefs.soundVolume });
      if (mobileTab !== 'chat') setUnreadChat(true);
    }
    prevChatLenRef.current = curLen;
  }, [game?.playerChat.length, game, mySeat, mobileTab, prefs.soundEnabled, prefs.soundVolume]);

  const lowTimeSoundRef = useRef('');
  useEffect(() => {
    if (!game || game.status !== 'live' || pausedForReady || !isMyTurn) return;
    if (!isLowTimeClock(activeClockSec, game.minutesPerSide)) return;
    const key = `${game.id}:${game.turnCount}`;
    if (lowTimeSoundRef.current === key) return;
    lowTimeSoundRef.current = key;
    void playSound('lowTime', { enabled: prefs.soundEnabled, volume: prefs.soundVolume });
  }, [game?.id, game?.status, game?.turnCount, game?.minutesPerSide, pausedForReady, isMyTurn, activeClockSec, prefs.soundEnabled, prefs.soundVolume]);

  const prevDraftLenRef = useRef(0);
  useEffect(() => {
    if (drafted.length > prevDraftLenRef.current) {
      void playSound('tile', { enabled: prefs.soundEnabled, volume: prefs.soundVolume });
    }
    prevDraftLenRef.current = drafted.length;
  }, [drafted.length, prefs.soundEnabled, prefs.soundVolume]);
  const canChallenge = Boolean(
    game && game.status === 'live' && isMyTurn && lastMove && lastMove.kind === 'play' &&
    !lastMove.challenged && lastMove.playerIndex !== mySeat,
  );

  const replay = useMemo(() => {
    if (!game || !analyzer.analyzing || analyzer.viewPly === null) return null;
    // Web parity: at the live/final ply the room shows its current state.
    if (analyzer.viewPly >= game.moves.length) return null;
    return buildGameRoomReplay(game, analyzer.viewPly);
  }, [game, analyzer.analyzing, analyzer.viewPly]);

  const displayedRack = useMemo(
    () => (replay ? replay.rackTiles : buildRackSlots(localRack ?? serverMyRack, drafted)),
    [replay, localRack, serverMyRack, drafted],
  );
  displayedLenRef.current = displayedRack.length;

  // Web mobile room: main padding p-4 (16px each side), max board 540.
  const boardW = Math.min(winW - 32, 540);
  const isSm = winW >= 640;
  // Web mobile behaviour: one page scroll (board, rack, actions, bag and
  // tabs all scroll together), so the board is sized by width only.
  const widthCell = Math.max(14, Math.floor((boardW - 12 - 12 - 2) / 15));
  const cellPx = widthCell;
  // Woogles rack row: Recall + 7-column CSS grid + Shuffle. Side buttons are
  // h-9/w-9 (36) on mobile and h-10/w-10 (40) from sm; grid gap 4 (sm 6).
  const rackSide = isSm ? 40 : 36;
  const rackGap = isSm ? 6 : 4;
  const rackGridW = Math.max(0, boardW - rackSide * 2 - 16);
  const rackColW = rackGridW > 0 ? (rackGridW - rackGap * 6) / 7 : 0;
  const rackTileSize = Math.min(44, Math.max(16, Math.floor(rackColW || 28)));
  const draftedByKey = useMemo(() => {
    const m = new Map<string, DraftedTile>();
    for (const d of drafted) {
      const key = `${d.r},${d.c}`;
      // Never overlay/act on a premove tile over a committed square; the
      // cleanup effect returns those tiles to the rack.
      if (game?.board?.[key]) continue;
      m.set(key, d);
    }
    return m;
  }, [drafted, game?.board]);
  const lastSet = useMemo(
    () => new Set(replay ? replay.lastWordKeys : game?.lastWordKeys ?? []),
    [replay, game?.lastWordKeys],
  );

  const bagDisplay = useMemo(() => {
    const source = replay ? replay.bagLetters : game?.unseenLetters ?? [];
    let vowels = 0, consonants = 0, blanks = 0;
    for (const ch of source) {
      if (ch === '?') blanks++;
      else if (VOWELS.has(ch)) vowels++;
      else consonants++;
    }
    return { count: source.length, groups: groupAlphabetical(source), vowels, consonants, blanks };
  }, [replay, game?.unseenLetters]);

  const isCellOccupied = useCallback(
    (r: number, c: number) => Boolean(game?.board?.[`${r},${c}`]) || draftedByKey.has(`${r},${c}`),
    [game?.board, draftedByKey],
  );

  const advanceAimFrom = useCallback(
    (r: number, c: number, dir: 'H' | 'V'): AimCell | null => {
      let nr = dir === 'H' ? r : r + 1;
      let nc = dir === 'H' ? c + 1 : c;
      while (nr < 15 && nc < 15 && (isCellOccupied(nr, nc) || (nr === r && nc === c))) {
        if (dir === 'H') nc++; else nr++;
      }
      return nr < 15 && nc < 15 ? { r: nr, c: nc, dir } : null;
    },
    [isCellOccupied],
  );

  const tileForDraft = useCallback((d: DraftedTile): RackTile => ({
    id: d.tileId,
    letter: d.isBlank ? '?' : d.letter,
    points: d.points,
  }), []);

  const placeRackTileAt = useCallback(
    (tile: RackTile, r: number, c: number, chosenLetter?: string, advanceAim = false, dir: 'H' | 'V' = 'H') => {
      if (!canDraft || isCellOccupied(r, c)) return;
      if (tile.letter === '?' && !chosenLetter) {
        setBlankPrompt({ r, c, tileId: tile.id, advanceAim });
        return;
      }
      const isBlank = tile.letter === '?';
      const letter = (chosenLetter ?? tile.letter).toUpperCase();
      const rackNow = localRackRef.current ?? serverMyRackRef.current;
      const slots = buildRackSlots(rackNow, draftedRef.current);
      const slot = Math.max(0, slots.findIndex((e) => e?.id === tile.id));
      setLocalRack((prev) => (prev ?? serverMyRackRef.current).filter((t) => t.id !== tile.id));
      setDrafted((prev) => [...prev, { r, c, letter, points: isBlank ? 0 : tile.points, isBlank, tileId: tile.id, slot }]);
      setSelectedRackId(null);
      setBlankPrompt(null);
      if (advanceAim) setAimCell(advanceAimFrom(r, c, dir));
    },
    [canDraft, isCellOccupied, advanceAimFrom],
  );

  const recallDraftAt = useCallback(
    (r: number, c: number) => {
      const removed = draftedRef.current.find((d) => d.r === r && d.c === c);
      if (!removed) return;
      setLocalRack((prev) => {
        if (!prev) return prev;
        return compactRack(fillRackSlot(buildRackSlots(prev, draftedRef.current), removed.slot, tileForDraft(removed)));
      });
      setDrafted((prev) => prev.filter((d) => !(d.r === r && d.c === c)));
      setAimCell((prev) => ({ r, c, dir: prev?.dir ?? 'H' }));
    },
    [tileForDraft],
  );

  const handleRecall = useCallback(() => {
    setSelectedRackId(null);
    setAimCell(null);
    aimClickRef.current = { r: -1, c: -1, clicks: 0 };
    if (draftedRef.current.length === 0) return;
    setLocalRack((prev) => restoreRackSlots(prev ?? serverMyRackRef.current, draftedRef.current, tileForDraft));
    setDrafted([]);
    setNotice(null);
  }, [tileForDraft]);

  const handleShuffle = useCallback(() => {
    setLocalRack((prev) => shuffleRackSlots(buildRackSlots(prev ?? serverMyRackRef.current, draftedRef.current)));
  }, []);

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (!game || !canDraft) return;
      setNotice(null);
      if (draftedByKey.has(`${r},${c}`)) {
        recallDraftAt(r, c);
        return;
      }
      if (game.board[`${r},${c}`]) return;
      if (selectedRackId) {
        const tile = (localRackRef.current ?? []).find((t) => t.id === selectedRackId);
        if (tile) {
          placeRackTileAt(tile, r, c);
          return;
        }
      }
      // Woogles aim cursor: 1st tap aims, 2nd flips H/V, 3rd clears.
      const last = aimClickRef.current;
      const same = last.r === r && last.c === c;
      const clicks = same ? last.clicks + 1 : 1;
      aimClickRef.current = { r, c, clicks };
      if (same && clicks >= 3) {
        aimClickRef.current = { r: -1, c: -1, clicks: 0 };
        setAimCell(null);
        return;
      }
      setAimCell((prev) => (prev && prev.r === r && prev.c === c ? { r, c, dir: prev.dir === 'H' ? 'V' : 'H' } : { r, c, dir: prev?.dir ?? 'H' }));
    },
    [game, canDraft, draftedByKey, recallDraftAt, selectedRackId, placeRackTileAt],
  );

  const handleRackPress = useCallback(
    (tile: RackTile) => {
      if (canDraft && aimCell) {
        placeRackTileAt(tile, aimCell.r, aimCell.c, undefined, true, aimCell.dir);
        return;
      }
      setSelectedRackId((prev) => (prev === tile.id ? null : tile.id));
    },
    [canDraft, aimCell, placeRackTileAt],
  );

  // ---- Drag & drop (web paths: rack->board, draft->rack/cell, rack reorder) ----
  const measureGeom = useCallback(() => {
    gridRef.current?.measureInWindow?.((x: number, y: number, w: number) => {
      geomRef.current.grid = { x, y, w };
    });
    rackRef.current?.measureInWindow?.((x: number, y: number, w: number, h: number) => {
      const colW = Math.max(1, (w - rackGap * 6) / 7);
      geomRef.current.rack = { x, y, w, h, colW, gap: rackGap };
    });
  }, [rackTileSize, rackGap]);

  const cellFromPoint = useCallback((x: number, y: number): { r: number; c: number } | null => {
    const g = geomRef.current.grid;
    if (!g || g.w <= 0) return null;
    const cell = g.w / 15;
    const c = Math.floor((x - g.x) / cell);
    const r = Math.floor((y - g.y) / cell);
    if (r < 0 || r > 14 || c < 0 || c > 14) return null;
    return { r, c };
  }, []);

  const rackIdxFromPoint = useCallback(
    (x: number, y: number): number | null => {
      const rk = geomRef.current.rack;
      if (!rk || rk.w <= 0) return null;
      if (y < rk.y - 8 || y > rk.y + rk.h + 8) return null;
      const n = Math.max(1, displayedLenRef.current);
      const idx = Math.floor((x - rk.x) / (rk.colW + rk.gap));
      if (idx < 0 || idx >= n) return null;
      return idx;
    },
    [],
  );

  const dragHoverFor = useCallback(
    (source: DragSource, x: number, y: number) => {
      const cell = cellFromPoint(x, y);
      const rackIdx = rackIdxFromPoint(x, y);
      if (source.kind === 'rack') {
        const hoverCell = cell && !game?.board?.[`${cell.r},${cell.c}`] && !draftedByKey.has(`${cell.r},${cell.c}`) ? cell : null;
        return { hoverCell, overRackIdx: hoverCell ? null : rackIdx };
      }
      return { hoverCell: cell, overRackIdx: rackIdx !== null ? -1 : null };
    },
    [cellFromPoint, rackIdxFromPoint, game?.board, draftedByKey],
  );

  const makeDragCallbacks = useCallback(
    (source: DragSource) => ({
      onDragStart: (x: number, y: number) => {
        measureGeom();
        dragRef.current = { source };
        setDrag({ source, x, y, hoverCell: null, overRackIdx: null });
      },
      onDragMove: (x: number, y: number) => {
        const s = dragRef.current?.source;
        if (!s) return;
        const hov = dragHoverFor(s, x, y);
        setDrag({ source: s, x, y, hoverCell: hov.hoverCell, overRackIdx: hov.overRackIdx });
      },
      onDragEnd: (x: number, y: number, terminated: boolean) => {
        const s = dragRef.current?.source;
        dragRef.current = null;
        setDrag(null);
        if (!s || terminated) return;
        const cell = cellFromPoint(x, y);
        const rackIdx = rackIdxFromPoint(x, y);
        if (s.kind === 'rack') {
          if (cell && !game?.board?.[`${cell.r},${cell.c}`] && !draftedByKey.has(`${cell.r},${cell.c}`)) {
            placeRackTileAt(s.tile, cell.r, cell.c);
          } else if (rackIdx !== null && rackIdx !== s.idx) {
            setLocalRack((prev) =>
              reorderRackSlots(buildRackSlots(prev ?? serverMyRackRef.current, draftedRef.current), s.idx, rackIdx),
            );
          }
          return;
        }
        // Draft tile drag: drop on rack recalls it; drop on a free cell moves it.
        if (rackIdx !== null) {
          recallDraftAt(s.r, s.c);
          return;
        }
        if (
          cell &&
          !(cell.r === s.r && cell.c === s.c) &&
          !game?.board?.[`${cell.r},${cell.c}`] &&
          !draftedByKey.has(`${cell.r},${cell.c}`)
        ) {
          setDrafted((prev) =>
            prev.map((d) => (d.r === s.r && d.c === s.c ? { ...d, r: cell.r, c: cell.c } : d)),
          );
        }
      },
    }),
    [measureGeom, dragHoverFor, cellFromPoint, rackIdxFromPoint, game?.board, draftedByKey, placeRackTileAt, recallDraftAt],
  );

  const postAction = useCallback(
    async (body: Record<string, unknown>) => {
      const data = await apiFetch<{ game: GameState; notice?: string }>(`/api/games/${encodeURIComponent(gameId)}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setGame(data.game);
      return data;
    },
    [gameId],
  );

  const submitPlayMove = useCallback(async () => {
    if (!game || !isMyTurn || drafted.length === 0 || submitting || awaitingOutplay) return;
    if (prefs.confirmMoves && !confirmArmed) {
      setConfirmArmed(true);
      setNotice('Press Play again to confirm your move.');
      return;
    }
    setConfirmArmed(false);
    setSubmitting(true);
    setNotice(null);
    try {
      const placements: TilePlacement[] = drafted.map((d) => ({ r: d.r, c: d.c, letter: d.letter, isBlank: d.isBlank }));
      const data = await postAction({ action: 'play', placements });
      const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
      setLocalRack(nextMy.rack);
      setDrafted([]);
      setAimCell(null);
      setSelectedRackId(null);
      setNotice(data.notice ?? null);
    } catch (e: any) {
      setNotice(e?.message || 'Invalid move.');
      void load();
    } finally {
      setSubmitting(false);
    }
  }, [game, isMyTurn, drafted, submitting, awaitingOutplay, postAction, load, prefs.confirmMoves, confirmArmed]);

  // Any draft change disarms the confirm-move second tap.
  useEffect(() => { setConfirmArmed(false); }, [drafted]);

  const handlePass = useCallback(async () => {
    if (!isMyTurn || submitting) return;
    handleRecall();
    setSubmitting(true);
    try {
      const data = await postAction({ action: 'pass' });
      const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
      setLocalRack(nextMy.rack);
      setNotice(data.notice ?? null);
    } catch (e: any) {
      setNotice(e?.message || 'Network error passing turn.');
      void load();
    } finally {
      setSubmitting(false);
    }
  }, [isMyTurn, submitting, handleRecall, postAction, load]);

  const handleChallenge = useCallback(async () => {
    if (!canChallenge || submitting) return;
    if (!confirmChallenge) {
      setConfirmChallenge(true);
      return;
    }
    setConfirmChallenge(false);
    setSubmitting(true);
    try {
      const data = await postAction({ action: 'challenge' });
      const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
      setLocalRack(nextMy.rack);
      setDrafted([]);
      setAimCell(null);
      setNotice(data.notice ?? null);
    } catch (e: any) {
      setNotice(e?.message || 'Network error challenging.');
      void load();
    } finally {
      setSubmitting(false);
    }
  }, [canChallenge, confirmChallenge, submitting, postAction, load]);

  const handleConfirmExchange = useCallback(async () => {
    if (!isMyTurn || exchangeSelectedIds.length === 0 || submitting) return;
    handleRecall();
    setSubmitting(true);
    try {
      const data = await postAction({ action: 'swap', tileIds: exchangeSelectedIds });
      const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
      setLocalRack(nextMy.rack);
      setExchangeOpen(false);
      setExchangeSelectedIds([]);
      setNotice(data.notice ?? null);
    } catch (e: any) {
      setNotice(e?.message || 'Network error exchanging tiles.');
      void load();
    } finally {
      setSubmitting(false);
    }
  }, [isMyTurn, exchangeSelectedIds, submitting, handleRecall, postAction, load]);

  // ---- Woogles keyboard controller (web parity): letters place tiles along
  // the aim, Backspace recalls last, Esc/↓ recall all, ↑ shuffle, Space
  // advances aim (or shuffles), Enter plays, 2/3/4/$/6/; are power hotkeys.
  const handleTypeKey = useCallback(
    (rawKey: string, opts?: { shift?: boolean }) => {
      const key = rawKey;
      if (exchangeOpen) {
        const rack = localRackRef.current ?? serverMyRackRef.current;
        if (key === 'Enter') { void handleConfirmExchange(); return; }
        if (key === '-' || key === '_') {
          setExchangeSelectedIds((prev) => (prev.length === rack.length ? [] : rack.map((t) => t.id)));
          return;
        }
        if (key === 'Backspace') { setExchangeSelectedIds([]); return; }
        const up0 = key.toUpperCase();
        if (/^[A-Z]$/.test(up0)) {
          const match = rack.find((t) => t.letter === up0);
          if (match) {
            setExchangeSelectedIds((prev) =>
              prev.includes(match.id) ? prev.filter((id) => id !== match.id) : [...prev, match.id],
            );
          }
        }
        return;
      }
      if (blankPrompt) {
        if (key === 'Escape') { setBlankPrompt(null); return; }
        const up0 = key.toUpperCase();
        if (/^[A-Z]$/.test(up0)) {
          const tile = (localRackRef.current ?? []).find((t) => t.id === blankPrompt.tileId);
          if (tile) placeRackTileAt(tile, blankPrompt.r, blankPrompt.c, up0, blankPrompt.advanceAim, aimCell?.dir ?? 'H');
          setBlankPrompt(null);
        }
        return;
      }
      if (confirmChallenge && key === 'Escape') { setConfirmChallenge(false); return; }
      if (!canDraft) return;
      if (key === 'Backspace') {
        const drafts = draftedRef.current;
        if (drafts.length === 0) return;
        const last = drafts[drafts.length - 1];
        setLocalRack((prev) => {
          if (!prev) return prev;
          return compactRack(fillRackSlot(buildRackSlots(prev, drafts), last.slot, tileForDraft(last)));
        });
        setDrafted((prev) => prev.slice(0, -1));
        setAimCell((prev) => ({ r: last.r, c: last.c, dir: prev?.dir ?? 'H' }));
        return;
      }
      if (key === 'Escape' || key === 'ArrowDown') { handleRecall(); return; }
      if (key === 'ArrowUp') { handleShuffle(); return; }
      if (key === ' ') {
        if (aimCell) setAimCell(advanceAimFrom(aimCell.r, aimCell.c, aimCell.dir) ?? aimCell);
        else handleShuffle();
        return;
      }
      if (key === 'Enter') { void submitPlayMove(); return; }
      if (key === '2' && isMyTurn) { void handlePass(); return; }
      if (key === '3' && isMyTurn) { setConfirmChallenge(true); return; }
      const rackNow = localRackRef.current ?? serverMyRackRef.current;
      if (key === '4' && isMyTurn && rackNow.length > 0) { setExchangeSelectedIds([]); setExchangeOpen(true); return; }
      if (key === '$' && isMyTurn && rackNow.length > 0) { setExchangeSelectedIds(rackNow.map((t) => t.id)); setExchangeOpen(true); return; }
      if (key === '6') { setBoardFlipped((v) => !v); return; }
      if (key === ';') { setBlindfold((v) => !v); return; }
      const upper = key.toUpperCase();
      if (!/^[A-Z]$/.test(upper)) return;
      let r = aimCell ? aimCell.r : 7;
      let c = aimCell ? aimCell.c : 7;
      const dir = aimCell ? aimCell.dir : 'H';
      while (r < 15 && c < 15 && isCellOccupied(r, c)) {
        if (dir === 'H') c++; else r++;
      }
      if (r >= 15 || c >= 15) return;
      const exactTile = rackNow.find((t) => t.letter === upper);
      const blankTile = rackNow.find((t) => t.letter === '?');
      const chosenTile = (opts?.shift || forceBlank) && blankTile ? blankTile : (exactTile ?? blankTile);
      if (!chosenTile) return;
      placeRackTileAt(chosenTile, r, c, upper, true, dir);
      setForceBlank(false);
    },
    [
      exchangeOpen, handleConfirmExchange, blankPrompt, aimCell, canDraft, isMyTurn, forceBlank,
      placeRackTileAt, handleRecall, handleShuffle, advanceAimFrom, submitPlayMove, handlePass, tileForDraft, confirmChallenge,
    ],
  );

  const onHiddenKeyPress = useCallback(
    (e: { nativeEvent?: { key?: string } }) => {
      const k = e?.nativeEvent?.key;
      if (!k) return;
      typeHandledRef.current = { k: k.toUpperCase(), t: Date.now() };
      handleTypeKey(k);
    },
    [handleTypeKey],
  );

  const onHiddenChange = useCallback(
    (text: string) => {
      if (text.includes('\n')) { handleTypeKey('Enter'); return; }
      const ch = text.slice(-1);
      if (!ch) return;
      const now = Date.now();
      const last = typeHandledRef.current;
      if (last.k === ch.toUpperCase() && now - last.t < 200) return;
      if (/^[A-Za-z ]$/.test(ch)) {
        typeHandledRef.current = { k: ch.toUpperCase(), t: now };
        handleTypeKey(ch);
      }
    },
    [handleTypeKey],
  );

  // Focus the hidden key-capture input while typing mode is on (hardware
  // keyboards then drive the game; on touch phones the software keyboard
  // itself becomes the letter entry, with the pad above it).
  useEffect(() => {
    if (!typeMode) return;
    const t = setTimeout(() => hiddenInputRef.current?.focus?.(), 80);
    return () => clearTimeout(t);
  }, [typeMode]);

  const handleResign = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await postAction({ action: 'resign' });
    } catch (e: any) {
      setNotice(e?.message || 'Could not resign.');
    } finally {
      setSubmitting(false);
      setConfirmResign(false);
      setOptionsOpen(false);
    }
  }, [submitting, postAction]);

  const handleAbort = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const data = await postAction({ action: 'abort' });
      setNotice(data.notice ?? null);
    } catch (e: any) {
      setNotice(e?.message || 'Could not abort game.');
    } finally {
      setSubmitting(false);
      setOptionsOpen(false);
    }
  }, [submitting, postAction]);

  const handleGiftTime = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const data = await postAction({ action: 'gift_time' });
      setNotice(data.notice ?? null);
    } catch (e: any) {
      setNotice(e?.message || 'Could not gift time.');
    } finally {
      setSubmitting(false);
      setOptionsOpen(false);
    }
  }, [submitting, postAction]);

  const handleExitGame = useCallback(() => {
    if (!game) return;
    if (game.tournamentMeta?.slug) {
      (navigation as any).navigate('TournamentDetail', { slug: game.tournamentMeta.slug });
      return;
    }
    if (game.boutMeta) {
      navigation.goBack();
      return;
    }
    const parent = (navigation as any).getParent?.();
    if (parent?.navigate) parent.navigate('Play', { screen: 'PlayHub' });
    else navigation.navigate('PlayHub' as any);
  }, [game, navigation]);

  const handleRematch = useCallback(async () => {
    if (!game) return;
    if (game.boutMeta) { navigation.goBack(); return; }
    try {
      const data = await apiFetch<{ gameId?: string; error?: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({ rematchFromGameId: game.id }),
      });
      if (data.gameId) navigation.replace('Game', { gameId: data.gameId });
      else if (data.error) setNotice(data.error);
    } catch (e: any) {
      if (e?.data?.gameId) navigation.replace('Game', { gameId: e.data.gameId });
      else setNotice(e?.message || 'Could not create rematch.');
    }
  }, [game, navigation]);

  const nextLadderBot = useMemo(() => {
    if (!game || game.mode !== 'bot' || game.status !== 'done' || game.winnerIndex !== mySeat) return null;
    const opp = mySeat === 0 ? game.playerTwo : game.playerOne;
    const botId = opp.botId;
    if (!botId) return null;
    // Santa belongs to his own event, not the practice ladder.
    const ladder = BOTS.filter((b) => b.id !== 'santa');
    const idx = ladder.findIndex((b) => b.id === botId);
    if (idx === -1 || idx + 1 >= ladder.length) return null;
    return ladder[idx + 1];
  }, [game, mySeat]);

  const handleChallengeNextBot = useCallback(async () => {
    if (!game || !nextLadderBot) return;
    try {
      const data = await apiFetch<{ gameId?: string; error?: string }>('/api/games', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'bot',
          botId: nextLadderBot.id,
          dictionary: game.dictionary,
          minutesPerSide: game.minutesPerSide,
          incrementSec: game.incrementSec ?? 0,
          maxOvertimeMin: Math.max(1, Math.round((game.overtimeMaxSec ?? OVERTIME_MAX_SEC) / 60)),
          challengeRule: game.challengeRule,
        }),
      });
      if (data.gameId) navigation.replace('Game', { gameId: data.gameId });
      else if (data.error) setNotice(data.error);
    } catch (e: any) {
      if (e?.data?.gameId) navigation.replace('Game', { gameId: e.data.gameId });
      else setNotice(e?.message || 'Could not start next bot match.');
    }
  }, [game, nextLadderBot, navigation]);

  const isSantaSeries = Boolean(game?.seriesId && String(game.seriesId).startsWith('santa'));
  const rematchAvailable = Boolean(game && !game.tournamentMeta && !game.boutMeta && !isSantaSeries);
  const rematchLabel = game?.boutMeta
    ? 'Continue bout →'
    : isSantaSeries
      ? 'Next game →'
      : game && game.mode !== 'bot' && game.rematchGameId
        ? 'Accept Rematch →'
        : 'Rematch';

  const sendChat = useCallback(async () => {
    const text = chatText.trim();
    if (!text || !game || submitting) return;
    setChatText('');
    try {
      const data = await postAction({ action: 'player_chat', text });
      setGame(data.game);
    } catch {
      void load();
    }
  }, [chatText, game, submitting, postAction, load]);

  const onNotesChange = useCallback(
    (v: string) => {
      setNotes(v);
      if (notesSaveRef.current) clearTimeout(notesSaveRef.current);
      notesSaveRef.current = setTimeout(() => {
        SecureStore.setItemAsync(`koala-notes-${gameId}`, v).catch(() => null);
        // Index note game ids so Settings can clear local notes (SecureStore has no key listing).
        SecureStore.getItemAsync('koala-notes-index')
          .then((raw) => {
            const ids: string[] = raw ? (JSON.parse(raw) as string[]) : [];
            if (!ids.includes(gameId)) ids.push(gameId);
            return SecureStore.setItemAsync('koala-notes-index', JSON.stringify(ids));
          })
          .catch(() => null);
      }, 400);
    },
    [gameId],
  );

  if (loading && !game) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.mutedText}>Loading game…</Text>
      </View>
    );
  }
  if (!game) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={styles.errText}>Game not found.</Text>
        <Pressable onPress={() => navigation.replace('BotSelect')}><Text style={styles.linkText}>Back to lobby</Text></Pressable>
      </View>
    );
  }

  const startInlineAnalyze = () => {
    const total = game.moves.length;
    const myRack = mySeat === 0 ? game.playerOne.rack : mySeat === 1 ? game.playerTwo.rack : [];
    analyzer.start(total > 0 && myRack.length === 0 ? total - 1 : total);
  };
  const playedAnalyzerMove = game.moves[analyzer.curPly] ?? game.moves[analyzer.curPly - 1] ?? null;
  const seats: Array<{ seat: 0 | 1; player: Seat; isSelf: boolean; turnLabel: string }> = [
    { seat: 0, player: game.playerOne, isSelf: mySeat === 0, turnLabel: '1st' },
    { seat: 1, player: game.playerTwo, isSelf: mySeat === 1, turnLabel: '2nd' },
  ];
  const opp = mySeat === 1 ? game.playerOne : game.playerTwo;
  const myHandle = mySeat === 0 ? game.playerOne.handle : mySeat === 1 ? game.playerTwo.handle : null;
  const playMoves = game.moves.filter((m) => m.kind === 'play').length;
  const cols = Array.from({ length: 15 }, (_, i) => String.fromCharCode(65 + i));
  const displayCols = boardFlipped ? [...cols].reverse() : cols;
  const activeBoard = replay ? replay.board : game.board;
  const analyzerGhostByKey = new Map<string, AnalysisTilePlacement>();
  if (analyzer.analyzing && analyzer.pinnedIdx !== null) {
    const cand = analyzer.candidates[analyzer.pinnedIdx];
    if (cand) for (const tp of cand.tilesPlaced) analyzerGhostByKey.set(`${tp.r},${tp.c}`, tp);
  }

  const renderCell = (displayR: number, displayC: number) => {
    const r = boardFlipped ? 14 - displayR : displayR;
    const c = boardFlipped ? 14 - displayC : displayC;
    const key = `${r},${c}`;
    const committed = activeBoard[key];
    const ghost = analyzer.analyzing ? analyzerGhostByKey.get(key) : undefined;
    const draft = analyzer.analyzing || committed ? undefined : draftedByKey.get(key);
    const bonus = BONUS_MAP[key];
    const isGhostOnly = !committed && !draft && Boolean(ghost);
    const showTile = draft ?? committed ?? (ghost ? {
      letter: ghost.letter,
      points: ghost.isBlank ? 0 : (LETTER_SCORES[ghost.letter.toUpperCase()] ?? 0),
      isBlank: ghost.isBlank,
    } : undefined);
    const isDraft = Boolean(draft) || isGhostOnly;
    const sharedBest = Boolean(ghost && committed && ghost.letter.toUpperCase() === committed.letter.toUpperCase());
    const conflict = Boolean(ghost && committed && ghost.letter.toUpperCase() !== committed.letter.toUpperCase());
    const isLast = !isDraft && lastSet.has(key);
    const isAim = Boolean(canDraft && aimCell && aimCell.r === r && aimCell.c === c && !committed && !draft);

    let tileBg: string = tileMeta.bg;
    let tileBorder: string = tileMeta.border;
    let tileEdge: string = tileMeta.border;
    let tileFg: string = tileMeta.text;
    if (isDraft) {
      tileBg = tileColors.draftBg; tileBorder = tileColors.draftBorder; tileEdge = tileColors.draftEdge; tileFg = tileColors.draftText;
    } else if (isLast && prefs.highlightLastMove) {
      tileBg = tileColors.goldBg; tileBorder = tileColors.goldBorder; tileEdge = tileColors.goldEdge; tileFg = tileColors.goldText;
    }

    const isHover = Boolean(drag?.hoverCell && drag.hoverCell.r === r && drag.hoverCell.c === c);
    const tileView = showTile ? (
      <View
        style={[
          styles.boardTile,
          showTile.isBlank ? styles.tileRound : styles.tileSquare,
          { backgroundColor: tileBg, borderColor: tileBorder, borderBottomColor: tileEdge },
        ]}
      >
        <Text style={{ fontFamily: fonts.extraBold, fontSize: Math.max(9, cellPx * 0.44), color: tileFg, lineHeight: Math.max(10, cellPx * 0.46) }}>
          {blindfold ? '•' : showTile.letter}
        </Text>
        {!showTile.isBlank && !blindfold ? (
          <Text style={[styles.tilePoints, { color: tileFg }]}>{showTile.points}</Text>
        ) : null}
        {sharedBest ? <View style={styles.sharedRing} pointerEvents="none" /> : null}
        {conflict && ghost ? (
          <View style={styles.conflictBadge} pointerEvents="none">
            <Text style={styles.conflictBadgeText}>{ghost.letter}</Text>
          </View>
        ) : null}
      </View>
    ) : null;

    return (
      <Pressable
        key={`${displayR}-${displayC}`}
        onPress={() => handleCellClick(r, c)}
        style={[
          styles.cell,
          {
            width: cellPx,
            height: cellPx,
            backgroundColor: showTile ? theme.gridBg : bonus ? bonusStyle[bonus].bg : theme.cellBg,
          },
        ]}
        accessibilityLabel={`${key} ${showTile ? showTile.letter : ''}`}
      >
        {showTile ? (
          isDraft && draft ? (
            <Draggable
              disabled={!canDraft}
              style={{ width: cellPx, height: cellPx, alignItems: 'center', justifyContent: 'center' }}
              {...makeDragCallbacks({ kind: 'draft', r, c, draft: draft as DraftedTile })}
            >
              {tileView}
            </Draggable>
          ) : (
            tileView
          )
        ) : isAim ? (
          <View style={styles.aimBox}>
            <Text style={styles.aimText}>{aimCell?.dir === 'V' ? '↓' : '→'}</Text>
          </View>
        ) : bonus === 'STAR' ? (
          <StarIcon size={cellPx * 0.52} color="#5C1B1B" />
        ) : bonus ? (
          <Text style={[styles.bonusLabel, { color: bonusStyle[bonus].fg }]}>{bonusStyle[bonus].label}</Text>
        ) : null}
        {isHover ? <View style={styles.cellHover} pointerEvents="none" /> : null}
      </Pressable>
    );
  };

  const renderRackSlot = (idx: number) => {
    const hasSlot = idx < displayedRack.length;
    const tile = hasSlot ? displayedRack[idx] : undefined;
    if (!hasSlot) {
      return <View key={`slot-${idx}`} style={styles.rackSlot} />;
    }
    if (!tile) {
      return (
        <View key={`slot-${idx}`} style={styles.rackSlot}>
          <View style={[styles.rackHole, { width: rackTileSize, height: rackTileSize }]} />
        </View>
      );
    }
    const selected = tile.id === selectedRackId;
    const isDragging = drag?.source.kind === 'rack' && drag.source.tile.id === tile.id;
    const isDropTarget = Boolean(drag && drag.source.kind === 'rack' && drag.source.tile.id !== tile.id && drag.overRackIdx === idx);
    const dragCb = makeDragCallbacks({ kind: 'rack', tile, idx });
    return (
      <View key={`slot-${idx}`} style={styles.rackSlot}>
        <Draggable
          disabled={!canDraft}
          style={{ width: rackTileSize, height: rackTileSize }}
          onDragStart={dragCb.onDragStart}
          onDragMove={dragCb.onDragMove}
          onDragEnd={dragCb.onDragEnd}
        >
          <Pressable
            onPress={() => handleRackPress(tile)}
            style={[
              styles.rackTilePress,
              isDragging ? styles.rackTileDragging : selected ? styles.rackTileSelected : isDropTarget ? styles.rackTileDropTarget : null,
            ]}
            accessibilityLabel={`Tile ${tile.letter === '?' ? 'blank' : tile.letter}`}
          >
            <GameTile
              tileStyle={prefs.tileStyle}
              size={rackTileSize}
              letter={tile.letter}
              points={tile.points}
              radius={10}
              letterSize={isSm ? 16 : 14}
              pointsSize={isSm ? 8 : 7}
              ring={isDragging || selected || isDropTarget}
            />
          </Pressable>
        </Draggable>
      </View>
    );
  };

  const renderMoveRow = (m: MoveLogItem, idx: number) => {
    const isOvertime = m.kind === 'overtime';
    const isNegative = m.points < 0;
    const isBingo = (m.tilesPlaced?.length ?? 0) === 7;
    return (
      <View key={`${m.turn}-${m.kind}-${idx}`} style={styles.moveRow}>
        <PlayerAvatar src={m.avatarUrl} name={m.playerName || '?'} size={32} />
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
          {detailedLog && m.rackStr ? (
            <Text numberOfLines={1} style={styles.moveRack}>{rackNotation(m)}</Text>
          ) : null}
        </View>
        <View style={styles.moveScoreCol}>
          <Text style={[styles.movePoints, isNegative ? { color: colors.crimsonInk } : null]}>
            {isNegative ? `-${Math.abs(m.points)}` : `+${m.points}`}
          </Text>
          <Text style={styles.moveTotal}>{m.totalScore}</Text>
        </View>
      </View>
    );
  };

  const exchangeTile = (tile: RackTile, active: boolean) => (
    <Pressable
      key={tile.id}
      onPress={() =>
        setExchangeSelectedIds((prev) => (prev.includes(tile.id) ? prev.filter((id) => id !== tile.id) : [...prev, tile.id]))
      }
      style={[styles.exchangeTile, { backgroundColor: tileMeta.bg, borderColor: tileMeta.border, borderBottomColor: tileMeta.border }, active ? styles.exchangeTileActive : styles.exchangeTileIdle]}
    >
      <Text style={[styles.exchangeTileLetter, { color: tileMeta.text }]}>{tile.letter === '?' ? '' : tile.letter}</Text>
      {tile.letter !== '?' ? <Text style={[styles.exchangeTilePoints, { color: tileMeta.text }]}>{tile.points}</Text> : null}
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.pageScroll}
        contentContainerStyle={[styles.pageContent, { paddingTop: insets.top + 8 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEnabled={!drag}
      >
        <View style={styles.fixedSection}>
          <View style={styles.column}>
          {syncDegraded ? (
            <View style={styles.syncBanner}>
              <View style={styles.syncDot} />
              <Text style={styles.syncText}>Reconnecting to live table…</Text>
            </View>
          ) : null}

          {/* HUD (web mobile top HUD: 1st left, 2nd right) */}
          <View style={styles.hudGrid}>
            {seats.map(({ seat, player: pl, isSelf, turnLabel }) => {
              const isTurn = game.status === 'live' && game.turnIndex === seat;
              const activeBorder = isSelf ? styles.hudActiveSelf : styles.hudActiveOpp;
              const scoreTone = isSelf ? styles.hudScoreSelf : styles.hudScoreOpp;
              const shownScore = replay ? (seat === 0 ? replay.p1Score : replay.p2Score) : pl.score;
              const oppScore = replay ? (seat === 0 ? replay.p2Score : replay.p1Score) : (seat === 0 ? game.playerTwo.score : game.playerOne.score);
              const spread = shownScore - oppScore;
              const spreadText = spread === 0 ? 'Level' : spread > 0 ? `Spread +${spread}` : `Spread −${Math.abs(spread)}`;
              const spreadOpen = spreadSeat === seat;
              return (
                <View key={`hud-${seat}`} style={[styles.hudCard, isTurn ? activeBorder : styles.hudIdle]}>
                  <View style={styles.hudTop}>
                    <View style={styles.hudIdent}>
                      <Pressable onPress={isSelf ? undefined : () => navigation.navigate('PublicProfile', { handle: pl.handle })} disabled={isSelf}>
                        <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={24} />
                      </Pressable>
                      <View style={{ minWidth: 0, flexShrink: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Text
                            numberOfLines={1}
                            style={[styles.hudName, { flexShrink: 1 }]}
                            onPress={isSelf ? undefined : () => navigation.navigate('PublicProfile', { handle: pl.handle })}
                          >
                            {pl.name}
                          </Text>
                          <PlayerFlair isFoundingPlayer={pl.isFoundingPlayer} highestBadgeId={pl.highestBadgeId} badgeSize={15} foundingSize={17} />
                        </View>
                        <View style={styles.hudSubRow}>
                          {isTurn && !isSelf && game.isBotThinking ? (
                            <>
                              <Animated.View style={[styles.thinkDot, { opacity: thinkDot }]} />
                              <Text style={styles.thinkingText}>Thinking…</Text>
                            </>
                          ) : (
                            <Text style={styles.hudSub}>{turnLabel} · {pl.rating}</Text>
                          )}
                        </View>
                      </View>
                    </View>
                  </View>
                  <View style={styles.hudScoreRow}>
                    <Pressable
                      style={[styles.hudScore, scoreTone, game.status === 'done' && styles.hudScoreWide]}
                      onPress={() => setSpreadSeat((s) => (s === seat ? null : seat))}
                    >
                      <Text style={[styles.hudScoreText, scoreTone]}>{spreadOpen ? spreadText : shownScore}</Text>
                    </Pressable>
                    {game.status !== 'done' ? (
                      <ClockPill
                        clockSec={pl.clockSec}
                        minutesPerSide={game.minutesPerSide}
                        overtimeMaxSec={game.overtimeMaxSec ?? OVERTIME_MAX_SEC}
                        isActive={isTurn}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>

          {/* Board frame: classic "Tournament Linen" (web default) */}
          <View style={[styles.boardFrame, { backgroundColor: theme.frameBg }]}>
            {prefs.showBoardCoords ? (
              <View style={styles.coordRow}>
                <View style={{ width: 14 }} />
                {displayCols.map((c) => (
                  <Text key={c} style={[styles.coordLabel, { width: cellPx }]}>{c}</Text>
                ))}
              </View>
            ) : null}
            <View style={styles.boardBodyRow}>
              {prefs.showBoardCoords ? (
                <View style={styles.rowCoordCol}>
                  {Array.from({ length: 15 }, (_, displayR) => (
                    <Text key={displayR} style={[styles.rowCoord, { height: cellPx, lineHeight: cellPx }]}>
                      {boardFlipped ? 15 - displayR : displayR + 1}
                    </Text>
                  ))}
                </View>
              ) : null}
              <View style={[styles.grid, { backgroundColor: theme.gridBg }]} ref={gridRef}>
                {Array.from({ length: 15 }, (_, displayR) => (
                  <View key={displayR} style={styles.gridRow}>
                    {Array.from({ length: 15 }, (_, displayC) => renderCell(displayR, displayC))}
                  </View>
                ))}
              </View>
            </View>
          </View>

          {prefs.musicEnabled && spotifyEmbed ? (
            <View style={styles.spotifyBox}>
              <View style={styles.spotifyHead}>
                <Text style={styles.spotifyTitle}>Music</Text>
                <Pressable onPress={() => setSpotifyOpen((v) => !v)} hitSlop={8}>
                  <Text style={styles.spotifyToggle}>{spotifyOpen ? 'Hide player' : 'Show player'}</Text>
                </Pressable>
              </View>
              {spotifyOpen ? (
                <View style={styles.spotifyWebWrap}>
                  <WebView
                    source={{ uri: spotifyEmbed }}
                    style={styles.spotifyWeb}
                    javaScriptEnabled
                    domStorageEnabled
                    allowsInlineMediaPlayback
                    startInLoadingState
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {notice ? (
            <View style={styles.noticeBanner}><Text style={styles.noticeText}>{notice}</Text></View>
          ) : null}

          {awaitingOutplay ? (
            <View style={styles.outplayBanner}>
              <Text style={styles.outplayText}>
                <Text style={styles.outplayStrong}>{opp.name} played their last tiles. </Text>
                Pass to finish the game, or challenge the last play.
              </Text>
            </View>
          ) : null}

          {pausedForReady ? (
            <View style={styles.readyBanner}>
              <Text style={styles.readyText}>
                Waiting for both players to load, Turn 1 clock starts automatically once ready.
              </Text>
              {!iAmReady ? (
                <Pressable
                  style={[styles.readyBtn, submitting && styles.btnDisabled]}
                  disabled={submitting}
                  onPress={async () => {
                    setSubmitting(true);
                    try {
                      const data = await postAction({ action: 'ready' });
                      setNotice(data.notice ?? null);
                    } catch (e: any) {
                      setNotice(e?.message || 'Could not ready up.');
                    } finally { setSubmitting(false); }
                  }}
                >
                  <Text style={styles.readyBtnText}>READY</Text>
                </Pressable>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={styles.readyDone}>You&rsquo;re ready</Text><CheckIcon size={13} color={colors.emeraldInk} /></View>
              )}
            </View>
          ) : null}

          {canDraft && !isMyTurn && game.status === 'live' ? (
            <View style={styles.premoveBanner}>
              <Text style={styles.premoveText}>
                Pre-move: place tiles now, press Play on your turn{drafted.length > 0 ? ` (${drafted.length} queued)` : ''}
              </Text>
            </View>
          ) : null}

          {/* Woogles Rack Row: Recall + 7-slot grid + Shuffle (web) */}
          <View style={styles.rackRow}>
            <Pressable
              disabled={analyzer.analyzing}
              style={({ pressed }) => [
                styles.rackSideBtn, { width: rackSide, height: rackSide },
                analyzer.analyzing && { opacity: 0.4 },
                pressed && styles.rackSideBtnPressed,
              ]}
              onPress={handleRecall}
              accessibilityLabel="Recall all drafted tiles"
            >
              <ArrowIcon size={16} direction="down" />
            </Pressable>
            <View style={[styles.rackTiles, { gap: rackGap }]} ref={rackRef}>
              {Array.from({ length: 7 }, (_, idx) => renderRackSlot(idx))}
            </View>
            <Pressable
              disabled={analyzer.analyzing}
              style={({ pressed }) => [
                styles.rackSideBtn, { width: rackSide, height: rackSide },
                analyzer.analyzing && { opacity: 0.4 },
                pressed && styles.rackSideBtnPressed,
              ]}
              onPress={handleShuffle}
              accessibilityLabel="Shuffle rack"
            >
              <ShuffleIcon size={16} />
            </Pressable>
          </View>
          {canDraft && drafted.length > 0 ? (
            <Text style={styles.rackHint}>Tap or drag a placed tile to take it back.</Text>
          ) : null}
          {prefs.showLiveWordCheck && liveEval && drafted.length > 0 ? (
            <Text style={[styles.evalLine, liveEval.ok ? styles.evalOk : styles.evalBad]} numberOfLines={2}>
              {liveEval.ok
                ? `${liveEval.word ? `${liveEval.word} ` : ''}+${liveEval.score ?? 0}`
                : liveEval.reason || 'Not a valid play'}
            </Text>
          ) : null}

          {game.status === 'done' ? (
            <PostGameCard
              game={game}
              viewerSeat={mySeat ?? 'spectator'}
              newBadges={newBadges}
              canAnalyze={!game.vegasScoring && !game.boutMeta}
              exitLabel={game.boutMeta ? 'Back to bout' : 'Exit'}
              onExit={handleExitGame}
              onStartAnalyze={startInlineAnalyze}
              onRematch={rematchAvailable ? handleRematch : undefined}
              rematchLabel={rematchLabel}
              extraLabel={nextLadderBot ? `Next: ${nextLadderBot.name} →` : undefined}
              onExtra={nextLadderBot ? handleChallengeNextBot : undefined}
              onOpenProfile={() => navigation.navigate('Profile')}
              analyzing={analyzer.analyzing}
              curPly={analyzer.curPly}
              totalMoves={game.moves.length}
              onStepFirst={analyzer.stepFirst}
              onStepPrev={analyzer.stepPrev}
              onStepNext={analyzer.stepNext}
              onStepLast={analyzer.stepLast}
              onExitAnalyze={analyzer.exit}
            />
          ) : (
          <>
          {/* Typing pad (web keyboard controller, touch equivalent) */}
          {typeMode ? (
            <View style={styles.typePad}>
              <View style={styles.typePadHead}>
                <Text style={styles.typePadTitle}>
                  Type letters{aimCell ? `, aim ${String.fromCharCode(65 + aimCell.c)}${aimCell.r + 1} ${aimCell.dir === 'H' ? '→' : '↓'}` : ', tap board to aim'}
                </Text>
                <Pressable onPress={() => setTypeMode(false)} hitSlop={8}>
                  <Text style={styles.typePadDone}>Done</Text>
                </Pressable>
              </View>
              <View style={styles.typePadGrid}>
                {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => (
                  <Pressable key={ch} style={[styles.typeKey, { backgroundColor: tileMeta.bg, borderColor: tileMeta.border, borderBottomColor: tileMeta.border }]} onPress={() => handleTypeKey(ch)}>
                    <Text style={[styles.typeKeyText, { color: tileMeta.text }]}>{ch}</Text>
                  </Pressable>
                ))}
                <Pressable
                  style={[styles.typeKey, { backgroundColor: tileMeta.bg, borderColor: tileMeta.border, borderBottomColor: tileMeta.border }, forceBlank ? styles.typeKeyActive : null]}
                  onPress={() => setForceBlank((v) => !v)}
                  accessibilityLabel="Force blank for next letter"
                >
                  <Text style={[styles.typeKeyText, { color: tileMeta.text }]}>?</Text>
                </Pressable>
              </View>
              <View style={styles.typePadControls}>
                <Pressable style={styles.typeCtrl} onPress={() => handleTypeKey('Backspace')}><BackspaceIcon size={18} color={colors.ink} /></Pressable>
                <Pressable style={styles.typeCtrl} onPress={() => handleTypeKey(' ')}><Text style={styles.typeCtrlText}>{aimCell ? 'Advance' : 'Shuffle'}</Text></Pressable>
                <Pressable style={styles.typeCtrl} onPress={handleRecall}><Text style={styles.typeCtrlText}>Recall</Text></Pressable>
                <Pressable style={[styles.typeCtrl, styles.typeCtrlAmber]} onPress={() => void submitPlayMove()}><Text style={[styles.typeCtrlText, { color: '#181715' }]}>Play</Text></Pressable>
              </View>
              <View style={styles.typePadChips}>
                <Pressable style={styles.typeChip} onPress={() => void handlePass()}><Text style={styles.typeChipText}>Pass</Text></Pressable>
                <Pressable style={styles.typeChip} onPress={() => void handleChallenge()}><Text style={styles.typeChipText}>{confirmChallenge ? 'Confirm challenge' : 'Challenge'}</Text></Pressable>
                <Pressable style={styles.typeChip} onPress={() => { setExchangeSelectedIds([]); setExchangeOpen(true); }}><Text style={styles.typeChipText}>Exchange</Text></Pressable>
                <Pressable style={styles.typeChip} onPress={handleShuffle}><Text style={styles.typeChipText}>Shuffle</Text></Pressable>
                <Pressable style={styles.typeChip} onPress={() => setBoardFlipped((v) => !v)}><Text style={styles.typeChipText}>Flip</Text></Pressable>
                <Pressable style={styles.typeChip} onPress={() => setBlindfold((v) => !v)}><Text style={styles.typeChipText}>Blindfold</Text></Pressable>
              </View>
              <Text style={styles.typePadHint}>? forces the blank for the next letter · Backspace takes back the last tile</Text>
            </View>
          ) : null}

          {/* Action grid (web mobile Woogles grid) */}
          <View style={styles.actionGrid}>
            <View style={styles.actionCol}>
              <Pressable style={[styles.slateBtn, styles.actionBtn]} onPress={() => setOptionsOpen(true)} disabled={submitting}>
                <Text style={styles.slateBtnText}>Options</Text>
              </Pressable>
              <Pressable
                style={[styles.slateBtn, styles.actionBtn, awaitingOutplay && styles.actionBtnGoldRing, (!isMyTurn || submitting) && styles.btnDisabled]}
                onPress={handlePass}
                disabled={!isMyTurn || submitting}
              >
                <Text style={[styles.slateBtnText, awaitingOutplay && { color: colors.goldInk }]}>{awaitingOutplay ? 'Pass to finish' : 'Pass'}</Text>
              </Pressable>
            </View>
            <Pressable
              style={[styles.playBtn, (!isMyTurn || drafted.length === 0 || submitting || awaitingOutplay) && styles.btnDisabled]}
              onPress={submitPlayMove}
              disabled={!isMyTurn || drafted.length === 0 || submitting || awaitingOutplay}
            >
              <Text style={styles.playBtnText}>{prefs.confirmMoves && confirmArmed ? 'Confirm?' : 'Play'}</Text>
              {prefs.showLiveWordCheck && liveEval?.ok && drafted.length > 0 && liveEval.tiles === drafted.length ? (
                <Text style={styles.playBtnScore}>+{liveEval.score}</Text>
              ) : null}
            </Pressable>
            <View style={styles.actionCol}>
              <Pressable
                style={[styles.slateBtn, styles.actionBtn, !canChallenge && styles.btnDisabled]}
                onPress={handleChallenge}
                disabled={!canChallenge || submitting}
              >
                <Text style={styles.slateBtnText}>{confirmChallenge ? 'Confirm?' : 'Challenge'}</Text>
              </Pressable>
              <Pressable
                style={[styles.slateBtn, styles.actionBtn, (!isMyTurn || game.bagCount < 7 || submitting || awaitingOutplay) && styles.btnDisabled]}
                onPress={() => { setExchangeSelectedIds([]); setExchangeOpen(true); }}
                disabled={!isMyTurn || game.bagCount < 7 || submitting || awaitingOutplay}
              >
                <Text style={styles.slateBtnText}>Exchange</Text>
              </Pressable>
            </View>
          </View>
          </>
          )}

          </View>
        </View>

        <View style={styles.deckWrap}>
          <View style={styles.column}>
            {/* Below-board deck (web mobile), same page scroll as the board */}
          <View style={styles.infoStrip}>
            <View style={{ minWidth: 0 }}>
              <Text style={styles.infoLine}>
                {formatGameFormatLine({
                  dictionary: game.dictionary,
                  minutesPerSide: game.minutesPerSide,
                  overtimeMaxSec: game.overtimeMaxSec,
                  incrementSec: game.incrementSec,
                  variant: 'Classic',
                })}
              </Text>
              <Text style={styles.infoSub}>{formatChallengeRuleLabel(game.challengeRule)} · {game.rated ? 'Rated' : 'Casual'}</Text>
            </View>
            {submitting ? <ActivityIndicator color={colors.gold} size="small" /> : null}
          </View>

          <View style={styles.deckCard}>
            <View style={styles.bagHeader}>
              <Text style={styles.bagTitle} numberOfLines={1}>
                {game.status === 'done' ? `${game.bagCount} tiles in bag` : `${game.unseenCount} unseen (${game.bagCount} in bag)`}
              </Text>
              <View style={styles.segment}>
                {([['alpha', 'A-Z'], ['counts', 'V/C'], ['hidden', 'Hide']] as const).map(([id, label]) => (
                  <Pressable
                    key={id}
                    onPress={() => setBagView(id)}
                    style={[styles.segmentBtn, bagView === id && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, bagView === id && styles.segmentTextActive]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            {bagView === 'alpha' ? (
              <View style={styles.bagAlpha}>
                {bagDisplay.groups.map((grp) => (
                  <View key={grp[0]} style={styles.bagChip}>
                    <Text style={styles.bagChipLetter}>{grp[0]}</Text>
                    <Text style={styles.bagChipCount}>{grp.length}</Text>
                  </View>
                ))}
              </View>
            ) : bagView === 'counts' ? (
              <View style={styles.bagBar}>
                <View style={[styles.bagBarVowels, { width: `${Math.max(24, Math.round((bagDisplay.vowels / Math.max(1, game.unseenLetters.length)) * 100))}%` }]}>
                  <Text style={styles.bagBarTextSky}>{bagDisplay.vowels}V</Text>
                </View>
                <View style={styles.bagBarCons}>
                  <Text style={styles.bagBarTextInk}>{bagDisplay.consonants}C</Text>
                </View>
                {bagDisplay.blanks > 0 ? (
                  <View style={styles.bagBarBlanks}><Text style={styles.bagBarTextMuted}>{bagDisplay.blanks}?</Text></View>
                ) : null}
              </View>
            ) : (
              <Text style={styles.bagHidden}>Pool hidden, count {bagDisplay.count} still shown above.</Text>
            )}
          </View>

          <Pressable style={styles.backCard} onPress={() => navigation.replace('BotSelect')}>
            <ArrowIcon size={14} direction="left" color={colors.ink} />
            <Text style={styles.backCardText}>Back to lobby</Text>
          </Pressable>

          {analyzer.analyzing ? (
            <View style={styles.analyzerDeckWrap}>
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

          <View style={styles.deckCard}>
            <View style={styles.tabsBar}>
              {([['moves', 'Moves'], ['chat', `Chat (${game.playerChat.length})`], ['notes', 'Notes']] as const).map(([id, label]) => (
                <Pressable
                  key={id}
                  onPress={() => {
                    setMobileTab(id);
                    if (id === 'chat') setUnreadChat(false);
                  }}
                  style={[styles.tabBtn, mobileTab === id && styles.tabBtnActive]}
                >
                  <Text style={[styles.tabText, mobileTab === id && styles.tabTextActive]}>{label}</Text>
                  {id === 'chat' && unreadChat ? <View style={styles.tabDot} /> : null}
                </Pressable>
              ))}
            </View>

            {mobileTab === 'moves' ? (
              <View style={{ marginTop: 12 }}>
                <View style={styles.movesHeader}>
                  <Text style={styles.movesTitle}>
                    {analyzer.analyzing ? `Turn ${analyzer.curPly} of ${game.moves.length}` : `Turn ${game.turnCount}`}
                  </Text>
                  <Pressable onPress={() => setDetailedLog((v) => !v)}>
                    <Text style={styles.movesToggle}>{detailedLog ? 'Detailed' : 'Compact'}</Text>
                  </Pressable>
                </View>
                <ScrollView
                  ref={movesScrollRef}
                  style={styles.movesScroll}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  {game.moves.length === 0 ? (
                    <Text style={styles.emptyText}>Waiting for first word.</Text>
                  ) : (
                    game.moves.map((m, idx) => renderMoveRow(m, idx))
                  )}
                </ScrollView>
              </View>
            ) : mobileTab === 'chat' ? (
              <View style={{ marginTop: 10 }}>
                <ScrollView ref={chatScrollRef} style={styles.chatScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                  {game.playerChat.length === 0 ? (
                    <View style={styles.chatEmpty}>
                      <BadgeArt badgeId="first_win" size={52} />
                      <Text style={styles.chatEmptyText}>No messages yet, say hi to {opp.name}.</Text>
                    </View>
                  ) : (
                    game.playerChat.map((c, idx) => {
                      const mine = c.handle === myHandle;
                      const prev = game.playerChat[idx - 1];
                      const grouped = Boolean(prev && prev.handle === c.handle);
                      return (
                        <View key={c.id} style={[styles.chatItemRow, mine && styles.chatItemRowMine, grouped && { marginTop: 2 }]}>
                          {!grouped ? (
                            <PlayerAvatar src={c.avatarUrl} name={c.sender} size={28} />
                          ) : (
                            <View style={{ width: 28 }} />
                          )}
                          <View style={[styles.chatBubble, mine ? styles.chatBubbleMine : styles.chatBubbleTheirs]}>
                            {!grouped ? (
                              <View style={styles.chatHead}>
                                <Text numberOfLines={1} style={[styles.chatSender, mine && { color: colors.goldInk }]}>{c.sender}</Text>
                                <PlayerFlair isFoundingPlayer={c.isFoundingPlayer} highestBadgeId={c.highestBadgeId} badgeSize={14} foundingSize={14} />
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
                <View style={styles.chatForm}>
                  <TextInput
                    value={chatText}
                    onChangeText={setChatText}
                    placeholder={`Message ${opp.name}...`}
                    placeholderTextColor={colors.muted2}
                    style={styles.chatInput}
                    returnKeyType="send"
                    onSubmitEditing={() => { void sendChat(); }}
                  />
                  <Pressable style={[styles.chatSend, (!chatText.trim() || submitting) && styles.btnDisabled]} onPress={() => void sendChat()} disabled={!chatText.trim() || submitting}>
                    <Text style={styles.chatSendText}>Send</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <TextInput
                value={notes}
                onChangeText={onNotesChange}
                placeholder="Track words or racks..."
                placeholderTextColor={colors.muted2}
                style={styles.notesInput}
                multiline
                textAlignVertical="top"
              />
            )}
          </View>
          </View>
        </View>
      </ScrollView>

      {/* Drag ghost tile following the finger */}
      {drag ? (
        (() => {
          const s = drag.source;
          const size = s.kind === 'rack' ? rackTileSize : cellPx;
          const letter = s.kind === 'rack' ? s.tile.letter : s.draft.letter;
          const pts = s.kind === 'rack' ? s.tile.points : s.draft.points;
          const isBlank = s.kind === 'rack' ? letter === '?' : s.draft.isBlank;
          const isDraftLike = s.kind === 'draft';
          return (
            <View
              pointerEvents="none"
              style={[
                styles.dragGhost,
                {
                  left: drag.x - size / 2,
                  top: drag.y - size / 2,
                  width: size,
                  height: size,
                  borderRadius: s.kind === 'rack' ? 10 : isBlank ? 999 : 4,
                  backgroundColor: isDraftLike ? tileColors.draftBg : tileMeta.bg,
                  borderBottomColor: isDraftLike ? tileColors.draftEdge : tileMeta.border,
                },
              ]}
            >
              <Text style={{ fontFamily: fonts.extraBold, fontSize: Math.max(9, size * 0.4), color: isDraftLike ? tileColors.draftText : tileMeta.text }}>
                {blindfold ? '•' : letter === '?' ? '' : letter}
              </Text>
              {!isBlank && !blindfold ? (
                <Text style={{ position: 'absolute', right: 3, bottom: 2, fontSize: 7, fontFamily: fonts.bold, color: isDraftLike ? tileColors.draftText : tileMeta.text, opacity: 0.65 }}>
                  {pts}
                </Text>
              ) : null}
            </View>
          );
        })()
      ) : null}

      {/* Hidden key-capture input for hardware keyboards while typing mode is on */}
      {typeMode ? (
        <TextInput
          ref={hiddenInputRef}
          style={styles.hiddenInput}
          value=""
          onChangeText={onHiddenChange}
          onKeyPress={onHiddenKeyPress}
          autoCorrect={false}
          autoCapitalize="none"
          blurOnSubmit={false}
          accessibilityLabel="Game keyboard input"
        />
      ) : null}

      {/* Exchange tiles modal (web) */}
      {exchangeOpen ? (
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setExchangeOpen(false)} accessibilityLabel="Close exchange" />
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Exchange tiles</Text>
              <Pressable style={styles.modalClose} onPress={() => setExchangeOpen(false)} accessibilityLabel="Close">
                <Text style={styles.modalCloseText}>×</Text>
              </Pressable>
            </View>
            <Text style={styles.modalSub}>Pick 1-7 tiles to swap. Tap tiles to move them between piles.</Text>
            <View style={{ marginTop: 16, gap: 10 }}>
              <View>
                <View style={styles.pileHead}>
                  <Text style={styles.pileHeadBad}>Exchange ({exchangeSelectedIds.length})</Text>
                  <Text style={styles.pileHeadMuted}>back to bag</Text>
                </View>
                <View style={styles.pileBad}>
                  {exchangeSelectedIds.length === 0 ? (
                    <Text style={styles.pileHintBad}>Tap tiles below to move them here.</Text>
                  ) : (
                    (localRack ?? []).filter((t) => exchangeSelectedIds.includes(t.id)).map((t) => exchangeTile(t, true))
                  )}
                </View>
              </View>
              <View>
                <View style={styles.pileHead}>
                  <Text style={styles.pileHeadGood}>Keep ({(localRack ?? []).filter((t) => !exchangeSelectedIds.includes(t.id)).length})</Text>
                  <Text style={styles.pileHeadMuted}>stays on rack</Text>
                </View>
                <View style={styles.pileGood}>
                  {(localRack ?? []).filter((t) => !exchangeSelectedIds.includes(t.id)).length === 0 ? (
                    <Text style={styles.pileHintMuted}>No tiles kept.</Text>
                  ) : (
                    (localRack ?? []).filter((t) => !exchangeSelectedIds.includes(t.id)).map((t) => exchangeTile(t, false))
                  )}
                </View>
              </View>
            </View>
            <View style={styles.exchangeBagLine}>
              <Text style={styles.exchangeBagText}>Bag <Text style={styles.exchangeBagStrong}>{game.bagCount}</Text> left</Text>
              <Text style={styles.exchangeBagGroups} numberOfLines={1}>{bagDisplay.groups.slice(0, 10).join(' ')}</Text>
            </View>
            <View style={styles.exchangeActions}>
              <Pressable
                style={styles.slateBtnModal}
                onPress={() => setExchangeSelectedIds((prev) => (prev.length === (localRack ?? []).length ? [] : (localRack ?? []).map((t) => t.id)))}
              >
                <Text style={styles.slateBtnText}>{exchangeSelectedIds.length === (localRack ?? []).length && (localRack ?? []).length > 0 ? 'Keep all' : 'Exchange all'}</Text>
              </Pressable>
              <Pressable
                style={[styles.amberBtnModal, (exchangeSelectedIds.length === 0 || submitting) && styles.btnDisabled]}
                onPress={() => void handleConfirmExchange()}
                disabled={exchangeSelectedIds.length === 0 || submitting}
              >
                <Text style={styles.amberBtnText}>Swap {exchangeSelectedIds.length || ''}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* Blank picker (web mobile blank sheet) */}
      {blankPrompt ? (
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setBlankPrompt(null)} accessibilityLabel="Cancel blank" />
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <View>
                <Text style={styles.modalTitle}>Pick blank letter</Text>
                <Text style={styles.modalSubSmall}>
                  Square {String.fromCharCode(65 + blankPrompt.c)}{blankPrompt.r + 1} · Tap a letter for the blank
                </Text>
              </View>
              <Pressable style={styles.modalClose} onPress={() => setBlankPrompt(null)} accessibilityLabel="Cancel blank">
                <Text style={styles.modalCloseText}>×</Text>
              </Pressable>
            </View>
            <View style={styles.blankGrid}>
              {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => {
                const tile = (localRackRef.current ?? []).find((t) => t.id === blankPrompt.tileId);
                return (
                  <Pressable
                    key={ch}
                    style={[styles.blankTile, { backgroundColor: tileMeta.bg, borderColor: tileMeta.border, borderBottomColor: tileMeta.border }]}
                    onPress={() => {
                      if (tile) placeRackTileAt(tile, blankPrompt.r, blankPrompt.c, ch, blankPrompt.advanceAim, aimCell?.dir ?? 'H');
                      setBlankPrompt(null);
                    }}
                  >
                    <Text style={[styles.blankTileLetter, { color: tileMeta.text }]}>{ch}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}

      {/* Options sheet */}
      {optionsOpen ? (
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOptionsOpen(false)} accessibilityLabel="Close options" />
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Options</Text>
              <Pressable style={styles.modalClose} onPress={() => setOptionsOpen(false)} accessibilityLabel="Close options">
                <Text style={styles.modalCloseText}>×</Text>
              </Pressable>
            </View>
            <View style={styles.optionsRow}>
              <Pressable style={[styles.optionToggle, boardFlipped && styles.optionToggleOn]} onPress={() => setBoardFlipped((v) => !v)}>
                <Text style={[styles.optionToggleText, boardFlipped && styles.optionToggleTextOn]}>Flip board</Text>
              </Pressable>
              <Pressable style={[styles.optionToggle, blindfold && styles.optionToggleOn]} onPress={() => setBlindfold((v) => !v)}>
                <Text style={[styles.optionToggleText, blindfold && styles.optionToggleTextOn]}>Blindfold</Text>
              </Pressable>
              <Pressable style={[styles.optionToggle, typeMode && styles.optionToggleOn]} onPress={() => setTypeMode((v) => !v)}>
                <Text style={[styles.optionToggleText, typeMode && styles.optionToggleTextOn]}>Type letters</Text>
              </Pressable>
            </View>
            {!game.rated && game.status === 'live' ? (
              <Pressable style={styles.optionLink} onPress={() => void handleGiftTime()} disabled={submitting}>
                <Text style={[styles.optionLinkText, { color: colors.skyInk }]}>Gift opponent +15s</Text>
              </Pressable>
            ) : null}
            {game.status === 'live' && playMoves <= 6 ? (
              <Pressable style={styles.optionLink} onPress={() => void handleAbort()} disabled={submitting}>
                <Text style={[styles.optionLinkText, { color: colors.goldInk }]}>Abort game</Text>
              </Pressable>
            ) : null}
            {game.status === 'live' ? (
              confirmResign ? (
                <View style={styles.resignConfirm}>
                  <Text style={styles.resignConfirmText}>Resign this game?</Text>
                  <Pressable style={styles.resignYes} onPress={() => void handleResign()} disabled={submitting}>
                    <Text style={styles.resignYesText}>Yes, resign</Text>
                  </Pressable>
                  <Pressable onPress={() => setConfirmResign(false)}>
                    <Text style={styles.resignCancel}>Cancel</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable style={styles.optionLink} onPress={() => setConfirmResign(true)}>
                  <Text style={[styles.optionLinkText, { color: colors.crimsonInk }]}>Resign match</Text>
                </Pressable>
              )
            ) : null}
            <Pressable style={styles.optionLink} onPress={() => { setOptionsOpen(false); navigation.replace('BotSelect'); }}>
              <Text style={styles.optionLinkText}>Back to lobby</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ClockPill({ clockSec, minutesPerSide, overtimeMaxSec, isActive }: { clockSec: number; minutesPerSide: number; overtimeMaxSec: number; isActive: boolean }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const inOvertime = clockSec < 0;
  const lowTime = isLowTimeClock(clockSec, minutesPerSide);
  return (
    <View
      style={[
        styles.clockPill,
        inOvertime ? styles.clockPillOT : lowTime ? styles.clockPillLow : isActive ? styles.clockPillActive : styles.clockPillIdle,
      ]}
    >
      <Text
        style={[
          styles.clockPillText,
          inOvertime ? { color: colors.crimsonInk } : lowTime ? { color: colors.goldInk } : isActive ? { color: colors.ink } : { color: colors.muted },
        ]}
      >
        {formatClockPrecise(clockSec, overtimeMaxSec, isActive)}
      </Text>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  pageScroll: { flex: 1 },
  pageContent: { paddingHorizontal: 16, paddingBottom: 28 },
  fixedSection: {},
  deckWrap: {},
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  mutedText: { color: colors.muted, fontSize: 15, fontFamily: fonts.regular },
  errText: { color: colors.crimsonInk, fontSize: 15, fontFamily: fonts.bold },
  linkText: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.bold, marginTop: 8 },

  syncBanner: {
    marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.4)', backgroundColor: 'rgba(224,62,82,0.15)',
    paddingHorizontal: 12, paddingVertical: 6,
  },
  syncDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.crimson },
  syncText: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.bold },

  hudGrid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  hudCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12, justifyContent: 'space-between' },
  hudIdle: { borderColor: colors.line, backgroundColor: colors.surface },
  hudActiveSelf: { borderColor: colors.emerald, backgroundColor: 'rgba(34,153,104,0.1)' },
  hudActiveOpp: { borderColor: colors.sky, backgroundColor: 'rgba(59,120,168,0.1)' },
  hudTop: { flexDirection: 'row' },
  hudIdent: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, flex: 1, minWidth: 0 },
  hudAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface3 },
  hudAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  hudAvatarText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  hudName: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold, lineHeight: 16 },
  hudSubRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  hudSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
  thinkDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.sky },
  thinkingText: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },
  hudScoreRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  hudScore: {
    flex: 1, height: 28, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)',
  },
  hudScoreWide: { flex: 2 },
  hudScoreText: { fontSize: 14, fontFamily: fonts.extraBold },
  hudScoreSelf: { backgroundColor: 'rgba(34,153,104,0.15)', color: colors.emeraldInk },
  hudScoreOpp: { backgroundColor: 'rgba(59,120,168,0.15)', color: colors.skyInk },
  clockPill: {
    flex: 1, height: 28, borderRadius: 7, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },
  clockPillIdle: { borderColor: colors.line, backgroundColor: colors.surface2 },
  clockPillActive: { borderColor: colors.lineStrong, backgroundColor: colors.surface2 },
  clockPillLow: { borderColor: 'rgba(245,184,0,0.28)', backgroundColor: 'rgba(245,184,0,0.1)' },
  clockPillOT: { borderColor: 'rgba(224,62,82,0.28)', backgroundColor: 'rgba(224,62,82,0.1)' },
  clockPillText: { fontSize: 12, fontFamily: fonts.bold, letterSpacing: -0.3 },

  boardFrame: {
    backgroundColor: boardTheme.frameBg, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    padding: 6, marginBottom: 6,
  },
  coordRow: { flexDirection: 'row', marginBottom: 2 },
  coordLabel: { textAlign: 'center', fontSize: 8, fontFamily: fonts.bold, color: 'rgba(255,255,255,0.45)' },
  boardBodyRow: { flexDirection: 'row', gap: 2 },
  rowCoordCol: { width: 12, justifyContent: 'flex-start' },
  rowCoord: { textAlign: 'right', fontSize: 7.5, fontFamily: fonts.bold, color: 'rgba(255,255,255,0.45)', paddingRight: 2 },
  grid: {
    flex: 1, backgroundColor: boardTheme.gridBg, borderRadius: 8, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.3)',
  },
  spotifyBox: {
    marginBottom: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 12,
  },
  spotifyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  spotifyTitle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  spotifyToggle: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold, textDecorationLine: 'underline' },
  spotifyWebWrap: { marginTop: 8, height: 152, borderRadius: 12, overflow: 'hidden' },
  spotifyWeb: { flex: 1, width: '100%' },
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
  aimBox: {
    width: '74%', height: '74%', borderRadius: 3, backgroundColor: 'rgba(24,23,21,0.85)',
    alignItems: 'center', justifyContent: 'center',
  },
  aimText: { color: colors.gold, fontSize: 11, fontFamily: fonts.extraBold },
  cellHover: {
    position: 'absolute', top: 1, left: 1, right: 1, bottom: 1,
    borderWidth: 2, borderColor: colors.gold, borderRadius: 4,
  },
  dragGhost: {
    position: 'absolute', zIndex: 60, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.gold, transform: [{ scale: 1.05 }],
  },

  noticeBanner: {
    marginTop: 6, borderRadius: 10, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: colors.line, alignItems: 'center',
  },
  noticeText: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 16 },
  outplayBanner: {
    marginTop: 6, borderRadius: 12, backgroundColor: 'rgba(245,184,0,0.12)', paddingHorizontal: 14, paddingVertical: 10,
    borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
  },
  outplayText: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.medium, lineHeight: 16 },
  outplayStrong: { color: colors.ink, fontFamily: fonts.extraBold },
  readyBanner: {
    marginTop: 6, borderRadius: 10, backgroundColor: 'rgba(59,120,168,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1, borderColor: 'rgba(59,120,168,0.35)', alignItems: 'center', gap: 10,
  },
  readyText: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 16 },
  readyBtn: {
    backgroundColor: colors.gold, borderRadius: 10, paddingHorizontal: 22, paddingVertical: 10,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
  },
  readyBtnText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  readyDone: { color: colors.emeraldInk, fontSize: 12, fontFamily: fonts.bold },
  premoveBanner: {
    marginTop: 6, borderRadius: 10, backgroundColor: 'rgba(59,120,168,0.2)', paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: 'rgba(59,120,168,0.3)', alignItems: 'center',
  },
  premoveText: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 15 },

  rackRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 },
  rackSideBtn: {
    borderRadius: 10, backgroundColor: colors.surface3, flexShrink: 0,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  rackSideBtnPressed: { transform: [{ translateY: 2 }], borderBottomWidth: 1 },
  rackTiles: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  rackSlot: { flex: 1, alignItems: 'center' },
  rackHole: { borderRadius: 10, backgroundColor: colors.wash },
  rackTilePress: { width: '100%', height: '100%' },
  rackTileSelected: { transform: [{ translateY: -6 }] },
  rackTileDragging: { opacity: 0.9, transform: [{ scale: 1.05 }] },
  rackTileDropTarget: { transform: [{ translateY: -4 }] },
  rackHint: { marginTop: 4, textAlign: 'center', color: colors.muted2, fontSize: 11, fontFamily: fonts.medium },
  evalLine: { marginTop: 4, textAlign: 'center', fontSize: 12, fontFamily: fonts.bold },
  evalOk: { color: colors.emeraldInk },
  evalBad: { color: colors.crimsonInk },

  actionGrid: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionCol: { flex: 1, gap: 8 },
  slateBtn: {
    backgroundColor: colors.surface3, borderBottomWidth: 3, borderBottomColor: colors.surface4,
    borderRadius: 10, paddingVertical: 10, alignItems: 'center', justifyContent: 'center',
  },
  slateBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  actionBtn: { minHeight: 38 },
  actionBtnGoldRing: { borderWidth: 2, borderColor: colors.gold },
  playBtn: {
    flex: 1, backgroundColor: colors.gold, borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 8,
  },
  playBtnText: { color: '#181715', fontSize: 15, fontFamily: fonts.extraBold },
  playBtnScore: { color: '#181715', fontSize: 11, fontFamily: fonts.extraBold, marginTop: 2 },
  btnDisabled: { opacity: 0.4 },

  infoStrip: {
    marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    paddingHorizontal: 16, paddingVertical: 10,
  },
  infoLine: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  infoSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },

  analyzerDeckWrap: { marginTop: 12 },
  sharedRing: {
    position: 'absolute', left: 1, right: 1, top: 1, bottom: 1,
    borderWidth: 2, borderColor: colors.emerald, borderRadius: 3,
  },
  conflictBadge: {
    position: 'absolute', right: 0, top: 0, minWidth: 14, height: 14, borderRadius: 7,
    backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2,
  },
  conflictBadgeText: { color: '#ffffff', fontSize: 6.5, fontFamily: fonts.extraBold },
  deckCard: {
    marginTop: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 14,
  },
  bagHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bagTitle: { flex: 1, color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  segment: { flexDirection: 'row', gap: 2, borderRadius: 7, backgroundColor: colors.rail, padding: 2 },
  segmentBtn: { minHeight: 26, borderRadius: 5, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  segmentBtnActive: { backgroundColor: colors.surface4 },
  segmentText: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
  segmentTextActive: { color: colors.ink },
  bagAlpha: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8 },
  bagChip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    width: '10.7%', borderRadius: 5, backgroundColor: colors.surface2, paddingHorizontal: 4, paddingVertical: 4,
  },
  bagChipLetter: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  bagChipCount: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular },
  bagBar: { flexDirection: 'row', marginTop: 10, borderRadius: 999, overflow: 'hidden', backgroundColor: colors.rail, height: 20 },
  bagBarVowels: { backgroundColor: 'rgba(59,120,168,0.35)', alignItems: 'center', justifyContent: 'center' },
  bagBarCons: { flex: 1, backgroundColor: colors.surface4, alignItems: 'center', justifyContent: 'center' },
  bagBarBlanks: { backgroundColor: colors.surface3, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  bagBarTextSky: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },
  bagBarTextInk: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
  bagBarTextMuted: { color: colors.ink3, fontSize: 11, fontFamily: fonts.bold },
  bagHidden: { marginTop: 10, color: colors.muted2, fontSize: 11, fontFamily: fonts.regular },

  backCard: {
    marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingVertical: 12,
  },
  backCardText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },

  tabsBar: { flexDirection: 'row', gap: 4, borderRadius: 10, backgroundColor: colors.rail, padding: 4 },
  tabBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    borderRadius: 8, paddingVertical: 6,
  },
  tabBtnActive: { backgroundColor: colors.surface4 },
  tabText: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
  tabTextActive: { color: colors.ink },
  tabDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  movesHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 4, paddingBottom: 8, marginBottom: 8,
  },
  movesTitle: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  movesToggle: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold },
  movesScroll: { maxHeight: 256 },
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

  chatScroll: { maxHeight: 248 },
  chatEmpty: { borderRadius: 14, backgroundColor: colors.surface2, paddingHorizontal: 16, paddingVertical: 22, alignItems: 'center', gap: 6 },
  chatEmptyEmoji: { fontSize: 22 },
  chatEmptyText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 18 },
  chatItemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 10, maxWidth: '88%' },
  chatItemRowMine: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  chatBubble: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '100%' },
  chatBubbleTheirs: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, borderTopLeftRadius: 4 },
  chatBubbleMine: { backgroundColor: 'rgba(245,184,0,0.12)', borderWidth: 1, borderColor: 'rgba(245,184,0,0.35)', borderTopRightRadius: 4 },
  chatHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  chatSender: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold, flexShrink: 1 },
  chatTime: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
  chatBody: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular, lineHeight: 19 },
  chatForm: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, marginTop: 4 },
  chatInput: {
    flex: 1, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 16, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },
  chatSend: {
    minHeight: 42, borderRadius: 999, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 18, justifyContent: 'center',
  },
  chatSendText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  notesInput: {
    marginTop: 12, height: 112, borderRadius: 10, backgroundColor: colors.rail, padding: 10,
    color: colors.ink, fontSize: 12, fontFamily: fonts.regular,
  },

  modalOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50,
    backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 16,
  },
  modalCard: {
    width: '100%', maxWidth: 380, borderRadius: 20, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, padding: 24,
  },
  modalHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  modalTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
  modalSub: { marginTop: 4, color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 18 },
  modalSubSmall: { marginTop: 2, color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  modalClose: {
    width: 32, height: 32, borderRadius: 9, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center',
  },
  modalCloseText: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, lineHeight: 20 },
  pileHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  pileHeadBad: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.4 },
  pileHeadGood: { color: colors.emeraldInk, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.4 },
  pileHeadMuted: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
  pileBad: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, minHeight: 54,
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)', backgroundColor: 'rgba(224,62,82,0.1)', padding: 8,
  },
  pileGood: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, minHeight: 54,
    borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 8,
  },
  pileHintBad: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.regular, paddingHorizontal: 4 },
  pileHintMuted: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, paddingHorizontal: 4 },
  exchangeTile: {
    width: 40, height: 44, borderRadius: 9, backgroundColor: tileColors.ivoryBg,
    borderWidth: 1, borderColor: tileColors.ivoryBorder, borderBottomWidth: 2, borderBottomColor: tileColors.ivoryEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  exchangeTileActive: { borderWidth: 2, borderColor: colors.gold },
  exchangeTileIdle: { opacity: 0.8 },
  exchangeTileLetter: { color: tileColors.ivoryText, fontSize: 16, fontFamily: fonts.extraBold },
  exchangeTilePoints: { position: 'absolute', right: 4, bottom: 2, fontSize: 7, fontFamily: fonts.bold, color: tileColors.ivoryText },
  exchangeBagLine: {
    marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderRadius: 9, backgroundColor: colors.rail, paddingHorizontal: 10, paddingVertical: 8,
  },
  exchangeBagText: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  exchangeBagStrong: { color: colors.ink, fontFamily: fonts.bold },
  exchangeBagGroups: { flex: 1, textAlign: 'right', color: colors.ink3, fontSize: 11, fontFamily: fonts.regular },
  exchangeActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  slateBtnModal: {
    flex: 1, minHeight: 38, borderRadius: 10, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  amberBtnModal: {
    flex: 1, minHeight: 38, borderRadius: 10, backgroundColor: colors.gold,
    borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
  },
  amberBtnText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  blankGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  blankTile: {
    width: '13.2%', minHeight: 44, borderRadius: 10, backgroundColor: tileColors.ivoryBg,
    borderWidth: 1, borderColor: tileColors.ivoryBorder, borderBottomWidth: 2, borderBottomColor: tileColors.ivoryEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  blankTileLetter: { color: tileColors.ivoryText, fontSize: 16, fontFamily: fonts.extraBold },

  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 12 },
  optionToggle: {
    flexGrow: 1, flexBasis: '45%', minHeight: 32, borderRadius: 7, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center',
  },
  typePad: {
    marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, padding: 12,
  },
  typePadHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  typePadTitle: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  typePadDone: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
  typePadGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 10 },
  typeKey: {
    width: '11.8%', minHeight: 36, borderRadius: 8, backgroundColor: tileColors.ivoryBg,
    borderWidth: 1, borderColor: tileColors.ivoryBorder, borderBottomWidth: 2, borderBottomColor: tileColors.ivoryEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  typeKeyActive: { borderWidth: 2, borderColor: colors.gold },
  typeKeyText: { color: tileColors.ivoryText, fontSize: 14, fontFamily: fonts.extraBold },
  typePadControls: { flexDirection: 'row', gap: 6, marginTop: 10 },
  typeCtrl: {
    flex: 1, minHeight: 36, borderRadius: 9, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  typeCtrlAmber: { backgroundColor: colors.gold, borderBottomColor: colors.goldEdge },
  typeCtrlText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  typePadChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  typeChip: {
    borderRadius: 999, backgroundColor: colors.surface3, paddingHorizontal: 10, paddingVertical: 5,
  },
  typeChipText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  typePadHint: { marginTop: 8, color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
  hiddenInput: { position: 'absolute', left: 0, top: 0, width: 8, height: 8, opacity: 0 },
  optionToggleOn: { backgroundColor: colors.gold },
  optionToggleText: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
  optionToggleTextOn: { color: '#181715' },
  optionLink: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginTop: 4 },
  optionLinkText: { color: colors.ink, fontSize: 12, fontFamily: fonts.medium },
  resignConfirm: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8,
    backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 8, marginTop: 4,
  },
  resignConfirmText: { flex: 1, color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.medium },
  resignYes: { borderRadius: 6, backgroundColor: colors.crimson, paddingHorizontal: 8, paddingVertical: 2 },
  resignYesText: { color: '#fff', fontSize: 12, fontFamily: fonts.bold },
  resignCancel: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
  });
}
