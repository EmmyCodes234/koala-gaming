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
} from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import * as SecureStore from 'expo-secure-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { API_BASE, apiFetch } from '@/api/client';
import { colors, fonts, boardTheme, tileColors } from '@/theme/tokens';
import {
  buildRackSlots,
  compactRack,
  fillRackSlot,
  restoreRackSlots,
  shuffleRackSlots,
} from '@/lib/rack';
import { formatClock, formatClockPrecise, isLowTimeClock, OVERTIME_MAX_SEC } from '@/lib/clock';
import { formatChallengeRuleLabel, formatGameFormatLine } from '@/lib/gameFormat';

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
type ChatItem = { id: string; sender: string; handle: string; avatarUrl: string; text: string; time: string };
type Seat = {
  userId?: string; botId?: string | null; name: string; handle: string; avatarUrl: string;
  countryCode: string; rating: number; score: number; clockSec: number;
  rack: RackTile[]; rackCount: number;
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

const BONUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  TW: { bg: boardTheme.twBg, fg: '#FFF8F7', label: '3W' },
  DW: { bg: boardTheme.dwBg, fg: '#5C1B1B', label: '2W' },
  STAR: { bg: boardTheme.dwBg, fg: '#5C1B1B', label: '★' },
  TL: { bg: boardTheme.tlBg, fg: '#F4F9FD', label: '3L' },
  DL: { bg: boardTheme.dlBg, fg: '#143752', label: '2L' },
};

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

function ShuffleIcon({ size = 16, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M16 4.5H20.5V9M20 5L14.2 10.8M4 18.5L9.8 12.7M16 19.5H20.5V15M20 19L4 5" stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ArrowIcon({ size = 16, direction = 'down', color = colors.ink }: { size?: number; direction?: 'down' | 'left'; color?: string }) {
  const rot = direction === 'down' ? 'rotate(90 12 12)' : 'rotate(180 12 12)';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <G transform={rot}>
        <Path d="M4.5 12H19M19 12L13.2 6.2M19 12L13.2 17.8" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </G>
    </Svg>
  );
}

export function GameScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();

  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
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
  const [notes, setNotes] = useState('');
  const [spreadSeat, setSpreadSeat] = useState<0 | 1 | null>(null);

  const doneNavRef = useRef(false);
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

  const mySeat: 0 | 1 | null = game && game.viewerSeat !== 'spectator' ? game.viewerSeat : null;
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
  useEffect(() => {
    const t = setInterval(() => { void load(); }, 2500);
    return () => clearInterval(t);
  }, [load]);

  // Notes (web: localStorage koala-notes-<id>, debounced save)
  useEffect(() => {
    SecureStore.getItemAsync(`koala-notes-${gameId}`).then((v) => { if (v) setNotes(v); }).catch(() => null);
  }, [gameId]);

  // Finished -> Result screen
  useEffect(() => {
    if (!game || game.status !== 'done' || doneNavRef.current) return;
    doneNavRef.current = true;
    const t = setTimeout(() => navigation.replace('Result', { gameId }), 700);
    return () => clearTimeout(t);
  }, [game?.status, gameId, navigation]);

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

  // Pre-move conflict cleanup: a drafted tile whose square was taken (e.g. by
  // the bot's move) goes back to its rack slot, like the web room.
  useEffect(() => {
    if (!game || game.status !== 'live') return;
    const drafts = draftedRef.current;
    if (drafts.length === 0) return;
    const restorable = drafts.filter((d) => Boolean(game.board[`${d.r},${d.c}`]));
    if (restorable.length === 0) return;
    const tileFor = (d: DraftedTile): RackTile => ({
      id: d.tileId,
      letter: d.isBlank ? '?' : d.letter,
      points: d.points,
    });
    setLocalRack((prev) => {
      if (!prev) return prev;
      let slots = buildRackSlots(prev, drafts);
      for (const d of restorable) slots = fillRackSlot(slots, d.slot, tileFor(d));
      return compactRack(slots);
    });
    const ids = new Set(restorable.map((d) => `${d.r},${d.c}`));
    setDrafted((prev) => prev.filter((d) => !ids.has(`${d.r},${d.c}`)));
    setNotice('Pre-move restored after the challenge.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.board, game?.updatedAt, game?.id]);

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
  const lastMove: MoveLogItem | undefined = game?.moves?.[game.moves.length - 1];
  const canChallenge = Boolean(
    game && game.status === 'live' && isMyTurn && lastMove && lastMove.kind === 'play' &&
    !lastMove.challenged && lastMove.playerIndex !== mySeat,
  );

  const displayedRack = useMemo(
    () => buildRackSlots(localRack ?? serverMyRack, drafted),
    [localRack, serverMyRack, drafted],
  );
  const draftedByKey = useMemo(() => {
    const m = new Map<string, DraftedTile>();
    for (const d of drafted) m.set(`${d.r},${d.c}`, d);
    return m;
  }, [drafted]);
  const lastSet = useMemo(() => new Set(game?.lastWordKeys ?? []), [game?.lastWordKeys]);

  const bagDisplay = useMemo(() => {
    const source = game?.unseenLetters ?? [];
    let vowels = 0, consonants = 0, blanks = 0;
    for (const ch of source) {
      if (ch === '?') blanks++;
      else if (VOWELS.has(ch)) vowels++;
      else consonants++;
    }
    return { count: source.length, groups: groupAlphabetical(source), vowels, consonants, blanks };
  }, [game?.unseenLetters]);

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
      if (!canDraft) return;
      if (aimCell) {
        placeRackTileAt(tile, aimCell.r, aimCell.c, undefined, true, aimCell.dir);
        return;
      }
      setSelectedRackId((prev) => (prev === tile.id ? null : tile.id));
    },
    [canDraft, aimCell, placeRackTileAt],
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
  }, [game, isMyTurn, drafted, submitting, awaitingOutplay, postAction, load]);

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
      }, 400);
    },
    [gameId],
  );

  const boardW = Math.min(winW - 24, 540);
  const cellPx = Math.max(14, Math.floor((boardW - 12 - 13) / 15));
  const rackTileSize = Math.min(44, Math.floor((boardW - 36 - 36 - 16) / 7));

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

  const seats: Array<{ seat: 0 | 1; player: Seat; isSelf: boolean; turnLabel: string }> = [
    { seat: 0, player: game.playerOne, isSelf: mySeat === 0, turnLabel: '1st' },
    { seat: 1, player: game.playerTwo, isSelf: mySeat === 1, turnLabel: '2nd' },
  ];
  const opp = mySeat === 1 ? game.playerOne : game.playerTwo;
  const playMoves = game.moves.filter((m) => m.kind === 'play').length;
  const cols = Array.from({ length: 15 }, (_, i) => String.fromCharCode(65 + i));
  const displayCols = boardFlipped ? [...cols].reverse() : cols;

  const renderCell = (displayR: number, displayC: number) => {
    const r = boardFlipped ? 14 - displayR : displayR;
    const c = boardFlipped ? 14 - displayC : displayC;
    const key = `${r},${c}`;
    const committed = game.board[key];
    const draft = draftedByKey.get(key);
    const bonus = BONUS_MAP[key];
    const showTile = draft ?? committed;
    const isDraft = Boolean(draft);
    const isLast = !isDraft && lastSet.has(key);
    const isAim = Boolean(canDraft && aimCell && aimCell.r === r && aimCell.c === c && !committed && !draft);

    let tileBg: string = tileColors.ivoryBg;
    let tileBorder: string = tileColors.ivoryBorder;
    let tileEdge: string = tileColors.ivoryEdge;
    let tileFg: string = tileColors.ivoryText;
    if (isDraft) {
      tileBg = tileColors.draftBg; tileBorder = tileColors.draftBorder; tileEdge = tileColors.draftEdge; tileFg = tileColors.draftText;
    } else if (isLast) {
      tileBg = tileColors.goldBg; tileBorder = tileColors.goldBorder; tileEdge = tileColors.goldEdge; tileFg = tileColors.goldText;
    }

    return (
      <Pressable
        key={`${displayR}-${displayC}`}
        onPress={() => handleCellClick(r, c)}
        style={[
          styles.cell,
          {
            width: cellPx,
            height: cellPx,
            backgroundColor: showTile ? boardTheme.gridBg : bonus ? BONUS_STYLE[bonus].bg : boardTheme.cellBg,
          },
        ]}
        accessibilityLabel={`${key} ${showTile ? showTile.letter : ''}`}
      >
        {showTile ? (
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
          </View>
        ) : isAim ? (
          <View style={styles.aimBox}>
            <Text style={styles.aimText}>{aimCell?.dir === 'V' ? '↓' : '→'}</Text>
          </View>
        ) : bonus === 'STAR' ? (
          <Text style={[styles.bonusIcon, { color: '#5C1B1B', fontSize: cellPx * 0.52 }]}>★</Text>
        ) : bonus ? (
          <Text style={[styles.bonusLabel, { color: BONUS_STYLE[bonus].fg }]}>{BONUS_STYLE[bonus].label}</Text>
        ) : null}
      </Pressable>
    );
  };

  const renderRackTile = (tile: RackTile | null, idx: number) => {
    if (!tile) {
      return <View key={`hole-${idx}`} style={[styles.rackHole, { width: rackTileSize, height: rackTileSize }]} />;
    }
    const selected = tile.id === selectedRackId;
    return (
      <Pressable
        key={tile.id}
        onPress={() => handleRackPress(tile)}
        style={[
          styles.rackTile,
          { width: rackTileSize, height: rackTileSize },
          selected ? styles.rackTileSelected : null,
        ]}
        accessibilityLabel={`Tile ${tile.letter === '?' ? 'blank' : tile.letter}`}
      >
        <Text style={styles.rackLetter}>{tile.letter === '?' ? '' : tile.letter}</Text>
        {tile.letter !== '?' ? <Text style={styles.rackPoints}>{tile.points}</Text> : null}
      </Pressable>
    );
  };

  const renderMoveRow = (m: MoveLogItem, idx: number) => {
    const isOvertime = m.kind === 'overtime';
    const isNegative = m.points < 0;
    const isBingo = (m.tilesPlaced?.length ?? 0) === 7;
    return (
      <View key={`${m.turn}-${m.kind}-${idx}`} style={styles.moveRow}>
        {resolveAvatar(m.avatarUrl) ? (
          <Image source={{ uri: resolveAvatar(m.avatarUrl) }} style={styles.moveAvatar} />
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
      style={[styles.exchangeTile, active ? styles.exchangeTileActive : styles.exchangeTileIdle]}
    >
      <Text style={styles.exchangeTileLetter}>{tile.letter === '?' ? '' : tile.letter}</Text>
      {tile.letter !== '?' ? <Text style={styles.exchangeTilePoints}>{tile.points}</Text> : null}
    </Pressable>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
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
              const spread = pl.score - (seat === 0 ? game.playerTwo.score : game.playerOne.score);
              const spreadText = spread === 0 ? 'Level' : spread > 0 ? `Spread +${spread}` : `Spread −${Math.abs(spread)}`;
              const spreadOpen = spreadSeat === seat;
              const avatar = resolveAvatar(pl.avatarUrl);
              return (
                <View key={`hud-${seat}`} style={[styles.hudCard, isTurn ? activeBorder : styles.hudIdle]}>
                  <View style={styles.hudTop}>
                    <View style={styles.hudIdent}>
                      {avatar ? (
                        <Image source={{ uri: avatar }} style={styles.hudAvatar} />
                      ) : (
                        <View style={[styles.hudAvatar, styles.hudAvatarFallback]}><Text style={styles.hudAvatarText}>{(pl.name || '?').slice(0, 1)}</Text></View>
                      )}
                      <View style={{ minWidth: 0, flexShrink: 1 }}>
                        <Text numberOfLines={1} style={styles.hudName}>{pl.name}</Text>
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
                      <Text style={[styles.hudScoreText, scoreTone]}>{spreadOpen ? spreadText : pl.score}</Text>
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
          <View style={styles.boardFrame}>
            <View style={styles.coordRow}>
              <View style={{ width: 13 }} />
              {displayCols.map((c) => (
                <Text key={c} style={[styles.coordLabel, { width: cellPx }]}>{c}</Text>
              ))}
            </View>
            <View style={styles.boardBodyRow}>
              <View style={styles.rowCoordCol}>
                {Array.from({ length: 15 }, (_, displayR) => (
                  <Text key={displayR} style={[styles.rowCoord, { height: cellPx, lineHeight: cellPx }]}>
                    {boardFlipped ? 15 - displayR : displayR + 1}
                  </Text>
                ))}
              </View>
              <View style={styles.grid}>
                {Array.from({ length: 15 }, (_, displayR) => (
                  <View key={displayR} style={styles.gridRow}>
                    {Array.from({ length: 15 }, (_, displayC) => renderCell(displayR, displayC))}
                  </View>
                ))}
              </View>
            </View>
          </View>

          {notice ? (
            <View style={styles.noticeBanner}><Text style={styles.noticeText}>{notice}</Text></View>
          ) : null}

          {awaitingOutplay ? (
            <View style={styles.outplayBanner}>
              <Text style={styles.outplayText}>
                <Text style={styles.outplayStrong}>{opp.name} played their last tiles. </Text>
                Pass to finish the game — or challenge the last play.
              </Text>
            </View>
          ) : null}

          {canDraft && !isMyTurn && game.status === 'live' ? (
            <View style={styles.premoveBanner}>
              <Text style={styles.premoveText}>
                Pre-move: place tiles now — press Play on your turn{drafted.length > 0 ? ` (${drafted.length} queued)` : ''}
              </Text>
            </View>
          ) : null}

          {/* Rack row: Recall | tiles | Shuffle (web) */}
          <View style={styles.rackRow}>
            <Pressable style={styles.rackSideBtn} onPress={handleRecall} accessibilityLabel="Recall all drafted tiles">
              <ArrowIcon size={16} direction="down" />
            </Pressable>
            <View style={styles.rackTiles}>
              {displayedRack.map((tile, idx) => renderRackTile(tile, idx))}
            </View>
            <Pressable style={styles.rackSideBtn} onPress={handleShuffle} accessibilityLabel="Shuffle rack">
              <ShuffleIcon size={16} />
            </Pressable>
          </View>
          {canDraft && drafted.length > 0 ? (
            <Text style={styles.rackHint}>Tap a placed tile to take it back.</Text>
          ) : null}
          {liveEval && drafted.length > 0 ? (
            <Text style={[styles.evalLine, liveEval.ok ? styles.evalOk : styles.evalBad]} numberOfLines={2}>
              {liveEval.ok
                ? `${liveEval.word ? `${liveEval.word} ` : ''}+${liveEval.score ?? 0}`
                : liveEval.reason || 'Not a valid play'}
            </Text>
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
              <Text style={styles.playBtnText}>Play</Text>
              {liveEval?.ok && drafted.length > 0 && liveEval.tiles === drafted.length ? (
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

          {/* Below-board deck (web mobile) */}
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
                {([['alpha', 'A–Z'], ['counts', 'V/C'], ['hidden', 'Hide']] as const).map(([id, label]) => (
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
              <Text style={styles.bagHidden}>Pool hidden — count {bagDisplay.count} still shown above.</Text>
            )}
          </View>

          <Pressable style={styles.backCard} onPress={() => navigation.replace('BotSelect')}>
            <ArrowIcon size={14} direction="left" color={colors.ink} />
            <Text style={styles.backCardText}>Back to lobby</Text>
          </Pressable>

          <View style={styles.deckCard}>
            <View style={styles.tabsBar}>
              {([['moves', 'Moves'], ['chat', `Chat (${game.playerChat.length})`], ['notes', 'Notes']] as const).map(([id, label]) => (
                <Pressable
                  key={id}
                  onPress={() => setMobileTab(id)}
                  style={[styles.tabBtn, mobileTab === id && styles.tabBtnActive]}
                >
                  <Text style={[styles.tabText, mobileTab === id && styles.tabTextActive]}>{label}</Text>
                  {id === 'chat' && game.playerChat.length > 0 ? <View style={styles.tabDot} /> : null}
                </Pressable>
              ))}
            </View>

            {mobileTab === 'moves' ? (
              <View style={{ marginTop: 12 }}>
                <View style={styles.movesHeader}>
                  <Text style={styles.movesTitle}>Turn {game.turnCount}</Text>
                  <Pressable onPress={() => setDetailedLog((v) => !v)}>
                    <Text style={styles.movesToggle}>{detailedLog ? 'Detailed' : 'Compact'}</Text>
                  </Pressable>
                </View>
                <ScrollView
                  ref={movesScrollRef}
                  style={styles.movesScroll}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator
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
                <ScrollView ref={chatScrollRef} style={styles.chatScroll} nestedScrollEnabled>
                  {game.playerChat.length === 0 ? (
                    <View style={styles.chatEmpty}>
                      <Text style={styles.chatEmptyText}>No messages yet — say hi to {opp.name}.</Text>
                    </View>
                  ) : (
                    game.playerChat.map((c) => (
                      <View key={c.id} style={styles.chatItem}>
                        <View style={styles.chatHead}>
                          <Text style={styles.chatSender}>{c.sender}</Text>
                          <Text style={styles.chatTime}>{c.time}</Text>
                        </View>
                        <Text style={styles.chatBody}>{c.text}</Text>
                      </View>
                    ))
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
      </ScrollView>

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
            <Text style={styles.modalSub}>Pick 1–7 tiles to swap. Tap tiles to move them between piles.</Text>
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
                    style={styles.blankTile}
                    onPress={() => {
                      if (tile) placeRackTileAt(tile, blankPrompt.r, blankPrompt.c, ch, blankPrompt.advanceAim, aimCell?.dir ?? 'H');
                      setBlankPrompt(null);
                    }}
                  >
                    <Text style={styles.blankTileLetter}>{ch}</Text>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 28 },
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
  boardBodyRow: { flexDirection: 'row' },
  rowCoordCol: { width: 13, justifyContent: 'flex-start' },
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
  aimBox: {
    width: '74%', height: '74%', borderRadius: 3, backgroundColor: 'rgba(24,23,21,0.85)',
    alignItems: 'center', justifyContent: 'center',
  },
  aimText: { color: colors.gold, fontSize: 11, fontFamily: fonts.extraBold },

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
  premoveBanner: {
    marginTop: 6, borderRadius: 10, backgroundColor: 'rgba(59,120,168,0.2)', paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: 'rgba(59,120,168,0.3)', alignItems: 'center',
  },
  premoveText: { color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 15 },

  rackRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  rackSideBtn: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, alignItems: 'center', justifyContent: 'center',
  },
  rackTiles: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  rackHole: { borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.07)' },
  rackTile: {
    borderRadius: 10, backgroundColor: tileColors.ivoryBg, borderWidth: 1, borderColor: tileColors.ivoryBorder,
    borderBottomWidth: 2, borderBottomColor: tileColors.ivoryEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  rackTileSelected: {
    borderWidth: 2, borderColor: colors.gold, borderBottomColor: colors.goldEdge,
    transform: [{ translateY: -6 }],
  },
  rackLetter: { color: tileColors.ivoryText, fontSize: 16, fontFamily: fonts.extraBold, lineHeight: 18 },
  rackPoints: { position: 'absolute', right: 3, bottom: 2, fontSize: 7, fontFamily: fonts.bold, color: tileColors.ivoryText, opacity: 0.65 },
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

  chatScroll: { maxHeight: 208 },
  chatEmpty: { borderRadius: 10, backgroundColor: colors.surface2, padding: 12, alignItems: 'center' },
  chatEmptyText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, textAlign: 'center' },
  chatItem: { borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8 },
  chatHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chatSender: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  chatTime: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular },
  chatBody: { marginTop: 4, color: colors.ink2, fontSize: 12, fontFamily: fonts.regular },
  chatForm: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, marginTop: 2 },
  chatInput: {
    flex: 1, borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 14, paddingVertical: 8, color: colors.ink, fontSize: 12, fontFamily: fonts.regular,
  },
  chatSend: {
    borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge,
    paddingHorizontal: 16, paddingVertical: 9,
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

  optionsRow: { flexDirection: 'row', gap: 4, marginTop: 12 },
  optionToggle: {
    flex: 1, minHeight: 32, borderRadius: 7, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center',
  },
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
