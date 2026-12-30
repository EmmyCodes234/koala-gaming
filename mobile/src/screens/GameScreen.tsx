import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert, Dimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Game'>;

type Tile = { id: string; letter: string; value: number; isBlank?: boolean };
type Cell = { letter: string; value: number; isBlank?: boolean } | null;
type Move = { kind: string; playerIndex: 0 | 1; score?: number; totalScore?: number; word?: string; tilesPlaced?: Array<{ r: number; c: number; letter: string; isBlank?: boolean; tileId?: string }>; challenged?: boolean; challengeResult?: string };
type Seat = { name: string; handle: string; score: number; rack: Tile[]; botId?: string | null; userId?: string | null };
type GameState = {
  id: string;
  status: 'waiting' | 'live' | 'done';
  turnIndex: 0 | 1;
  dictionary: string;
  playerOne: Seat;
  playerTwo: Seat;
  board: Cell[][];
  moves: Move[];
  bagCount: number;
  endReason?: string | null;
  winnerIndex?: 0 | 1 | null;
};

const BONUS: Record<string, string> = {};
function addBonus(coords: [number, number][], t: string) {
  for (const [r, c] of coords) {
    for (const [sr, sc] of [[r,c],[r,14-c],[14-r,c],[14-r,14-c]]) BONUS[`${sr},${sc}`] = t;
  }
}
addBonus([[0,0],[0,7],[7,0]], 'TW');
addBonus([[1,1],[2,2],[3,3],[4,4]], 'DW');
addBonus([[1,5],[5,1],[5,5]], 'TL');
addBonus([[0,3],[2,6],[3,0],[3,7],[6,2],[6,6],[7,3]], 'DL');
BONUS['7,7'] = 'STAR';

const BONUS_COLORS: Record<string, string> = { TW:'#c74848', DW:'#d98a8a', TL:'#3a86b8', DL:'#8fc0dc', STAR:'#d98a8a' };
const BONUS_LABEL: Record<string, string> = { TW:'TW', DW:'DW', TL:'TL', DL:'DL', STAR:'★' };

export function GameScreen({ navigation, route }: Props) {
  const { gameId } = route.params;
  const { user } = useAuth();
  const [game, setGame] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [placements, setPlacements] = useState<Record<string, { r: number; c: number; tile: Tile }>>({}); // key r,c
  const [busy, setBusy] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickingRef = useRef(false);

  const mySeatIndex: 0 | 1 | null = useMemo(() => {
    if (!game || !user) return null;
    if (game.playerOne.userId === user.id) return 0;
    if (game.playerTwo.userId === user.id) return 1;
    return null;
  }, [game, user]);

  const myTurn = !!game && game.status === 'live' && mySeatIndex === game.turnIndex;
  const myRack = mySeatIndex === 0 ? game?.playerOne.rack ?? [] : mySeatIndex === 1 ? game?.playerTwo.rack ?? [] : [];
  const placedTileIds = useMemo(() => new Set(Object.values(placements).map(p => p.tile.id)), [placements]);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ game: GameState }>(`/api/games/${gameId}`);
      setGame(data.game);
      setError(null);
      if (data.game.status === 'done') {
        if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        navigation.replace('Result', { gameId });
      }
    } catch (e: any) {
      setError(e?.message || 'Could not load game.');
    } finally {
      setLoading(false);
    }
  }, [gameId, navigation]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    pollRef.current = setInterval(load, 2000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [load]);

  // Bot tick when it's bot's turn
  useEffect(() => {
    if (!game || game.status !== 'live' || mySeatIndex === null) return;
    const botTurn = game.turnIndex !== mySeatIndex;
    if (!botTurn || tickingRef.current) return;
    tickingRef.current = true;
    (async () => {
      try { await apiFetch(`/api/games/${gameId}`, { method: 'POST', body: JSON.stringify({ action: 'bot_tick' }) }); await load(); }
      catch {}
      finally { tickingRef.current = false; }
    })();
  }, [game?.turnIndex, game?.status, game?.moves?.length]);

  function onRackPress(tile: Tile) {
    if (placedTileIds.has(tile.id)) {
      // remove placement
      setPlacements(prev => {
        const next = { ...prev };
        for (const k of Object.keys(next)) if (next[k].tile.id === tile.id) delete next[k];
        return next;
      });
      return;
    }
    setSelectedRackId(id => id === tile.id ? null : tile.id);
  }

  function onCellPress(r: number, c: number) {
    if (!game) return;
    if (game.board[r]?.[c]) return; // occupied
    const key = `${r},${c}`;
    if (placements[key]) {
      // pick it back up
      setPlacements(prev => { const n = { ...prev }; delete n[key]; return n; });
      return;
    }
    if (!selectedRackId) return;
    const tile = myRack.find(t => t.id === selectedRackId);
    if (!tile || placedTileIds.has(tile.id)) return;
    setPlacements(prev => ({ ...prev, [key]: { r, c, tile } }));
    setSelectedRackId(null);
  }

  function clearPlacements() { setPlacements({}); setSelectedRackId(null); }

  async function submitPlay() {
    if (!game || !myTurn) return;
    const items = Object.values(placements);
    if (items.length === 0) { setError('Place at least one tile.'); return; }
    setBusy(true); setError(null);
    try {
      const body = {
        action: 'play',
        placements: items.map(p => ({ r: p.r, c: p.c, letter: p.tile.letter, isBlank: !!p.tile.isBlank, tileId: p.tile.id })),
      };
      const res = await apiFetch<{ game: GameState; notice?: string }>(`/api/games/${gameId}`, { method: 'POST', body: JSON.stringify(body) });
      if ((res as any).error) throw new Error((res as any).error);
      clearPlacements();
      await load();
    } catch (e: any) {
      setError(e?.message || 'Move rejected.');
    } finally { setBusy(false); }
  }

  async function doAction(action: 'pass' | 'resign') {
    if (action === 'resign') {
      Alert.alert('Resign game?', 'This will end the game.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Resign', style: 'destructive', onPress: () => actuallyAct('resign') },
      ]);
      return;
    }
    actuallyAct(action);
  }
  async function actuallyAct(action: 'pass' | 'resign') {
    setBusy(true); setError(null);
    try {
      await apiFetch(`/api/games/${gameId}`, { method: 'POST', body: JSON.stringify({ action }) });
      clearPlacements();
      await load();
    } catch (e: any) { setError(e?.message || 'Action failed.'); }
    finally { setBusy(false); }
  }

  if (loading && !game) return <View style={styles.center}><ActivityIndicator color={colors.gold} /><Text style={styles.muted}>Loading game…</Text></View>;
  if (!game) return <View style={styles.center}><Text style={styles.err}>{error || 'Game not found.'}</Text><Pressable onPress={() => navigation.replace('BotSelect')}><Text style={styles.link}>Back to bots</Text></Pressable></View>;

  const boardPx = Dimensions.get('window').width - 16;
  const cell = Math.floor(boardPx / 15);
  const turnName = game.turnIndex === 0 ? game.playerOne.name : game.playerTwo.name;
  const iAmTurn = mySeatIndex === game.turnIndex;

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.replace('BotSelect')}><Text style={styles.back}>← Bots</Text></Pressable>
        <Text style={styles.dict}>{game.dictionary}</Text>
        <Text style={styles.bag}>Bag {game.bagCount}</Text>
      </View>

      <View style={styles.scoreRow}>
        <View style={[styles.scoreCard, game.turnIndex === 0 && styles.scoreCardOn]}>
          <Text style={styles.scoreName} numberOfLines={1}>{game.playerOne.name}</Text>
          <Text style={styles.scoreNum}>{game.playerOne.score}</Text>
        </View>
        <Text style={styles.vs}>vs</Text>
        <View style={[styles.scoreCard, game.turnIndex === 1 && styles.scoreCardOn]}>
          <Text style={styles.scoreName} numberOfLines={1}>{game.playerTwo.name}</Text>
          <Text style={styles.scoreNum}>{game.playerTwo.score}</Text>
        </View>
      </View>

      <Text style={styles.turnLine}>{game.status === 'done' ? (game.endReason || 'Game over') : (iAmTurn ? 'Your turn' : `${turnName} is thinking…`)}</Text>
      {error ? <Text style={styles.errInline}>{error}</Text> : null}

      <ScrollView maximumZoomScale={2} minimumZoomScale={1} contentContainerStyle={{ alignItems: 'center' }}>
        <View style={{ width: cell * 15, height: cell * 15, backgroundColor: '#1e5a3e', borderRadius: 6, overflow: 'hidden' }}>
          {Array.from({ length: 15 }).map((_, r) => (
            <View key={r} style={{ flexDirection: 'row' }}>
              {Array.from({ length: 15 }).map((__, c) => {
                const key = `${r},${c}`;
                const placed = placements[key];
                const committed = game.board[r]?.[c];
                const bonus = BONUS[key];
                const showTile = placed || committed;
                return (
                  <Pressable key={c} onPress={() => onCellPress(r, c)} style={[styles.cell, { width: cell, height: cell, backgroundColor: showTile ? '#f2e4b3' : (bonus ? BONUS_COLORS[bonus] : '#1f6b49') }]}>
                    {showTile ? (
                      <>
                        <Text style={[styles.tileLetter, { fontSize: Math.max(10, cell * 0.45) }]}>{(placed ? placed.tile.letter : committed!.letter).toUpperCase()}</Text>
                        <Text style={[styles.tileVal, { fontSize: Math.max(6, cell * 0.2) }]}>{placed ? (placed.tile.isBlank ? '' : placed.tile.value) : (committed!.isBlank ? '' : committed!.value)}</Text>
                      </>
                    ) : bonus ? (
                      <Text style={[styles.bonus, { fontSize: Math.max(6, cell * 0.24) }]}>{BONUS_LABEL[bonus]}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.rackArea}>
        <Text style={styles.rackLabel}>YOUR RACK</Text>
        <View style={styles.rackRow}>
          {myRack.map((t) => {
            const used = placedTileIds.has(t.id);
            const sel = selectedRackId === t.id;
            return (
              <Pressable key={t.id} onPress={() => onRackPress(t)} style={[styles.rackTile, used && styles.rackUsed, sel && styles.rackSel]}>
                <Text style={styles.rackLetter}>{t.letter.toUpperCase()}</Text>
                <Text style={styles.rackVal}>{t.isBlank ? '' : t.value}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable style={[styles.btn, styles.btnGhost]} onPress={clearPlacements} disabled={busy}><Text style={styles.btnGhostText}>Clear</Text></Pressable>
        <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => doAction('pass')} disabled={busy || !myTurn}><Text style={styles.btnGhostText}>Pass</Text></Pressable>
        <Pressable style={[styles.btn, styles.btnGold, (!myTurn || busy) && { opacity: 0.5 }]} onPress={submitPlay} disabled={busy || !myTurn}>
          {busy ? <ActivityIndicator color="#1a2a16" /> : <Text style={styles.btnGoldText}>Play</Text>}
        </Pressable>
      </View>
      <Pressable onPress={() => doAction('resign')} disabled={busy} style={{ alignSelf: 'center', padding: 8 }}>
        <Text style={{ color: '#9b7a7a', fontSize: 13, fontWeight: '600' }}>Resign</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingTop: 58, paddingHorizontal: 8 },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { color: colors.muted, fontSize: 15 },
  err: { color: '#ff8a98', fontSize: 15, textAlign: 'center', paddingHorizontal: 24 },
  link: { color: colors.goldInk, marginTop: 12, fontWeight: '700' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6, marginBottom: 8 },
  back: { color: '#9bb8a9', fontSize: 15, fontWeight: '600' },
  dict: { color: colors.ink2, fontSize: 13, fontWeight: '800', letterSpacing: 0.8 },
  bag: { color: '#9bb8a9', fontSize: 13, fontWeight: '700' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, marginBottom: 6 },
  scoreCard: { flex: 1, backgroundColor: colors.surface2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.lineStrong },
  scoreCardOn: { borderColor: 'rgba(245,184,0,0.6)', backgroundColor: 'rgba(245,184,0,0.08)' },
  scoreName: { color: colors.ink3, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  scoreNum: { color: colors.ink, fontSize: 24, fontWeight: '800' },
  vs: { color: colors.faint, fontWeight: '800' },
  turnLine: { color: colors.goldInk, textAlign: 'center', fontSize: 13, fontWeight: '700', marginBottom: 6, minHeight: 18 },
  errInline: { color: '#ff8a98', textAlign: 'center', fontSize: 12, marginBottom: 4 },
  cell: { borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.18)', alignItems: 'center', justifyContent: 'center' },
  tileLetter: { fontWeight: '800', color: '#2a2418' },
  tileVal: { position: 'absolute', right: 1, bottom: 0, fontWeight: '700', color: '#5a4a2a' },
  bonus: { color: 'rgba(255,255,255,0.85)', fontWeight: '800' },
  rackArea: { paddingHorizontal: 8, paddingTop: 10 },
  rackLabel: { color: '#9bb8a9', fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginBottom: 8, textAlign: 'center' },
  rackRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, flexWrap: 'wrap' },
  rackTile: { width: 42, height: 46, borderRadius: 8, backgroundColor: '#f2e4b3', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d8c98f' },
  rackUsed: { opacity: 0.28 },
  rackSel: { borderColor: colors.gold, borderWidth: 2, transform: [{ translateY: -4 }] },
  rackLetter: { color: '#2a2418', fontSize: 20, fontWeight: '800' },
  rackVal: { position: 'absolute', right: 4, bottom: 2, fontSize: 9, fontWeight: '700', color: '#5a4a2a' },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 4 },
  btn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnGhost: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.lineStrong },
  btnGhostText: { color: colors.ink2, fontWeight: '700', fontSize: 15 },
  btnGold: { backgroundColor: colors.gold },
  btnGoldText: { color: '#1a2a16', fontWeight: '800', fontSize: 16 },
});
