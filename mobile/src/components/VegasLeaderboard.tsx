import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Image, Modal, Dimensions,
} from 'react-native';
import Canvas from 'react-native-canvas';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayerFlair } from '@/components/PlayerFlair';
import { CountryFlag } from '@/components/CountryFlag';
import { CloseIcon } from '@/components/UiIcons';
import {
  buildVegasScorecardModel, downloadVegasScorecard, setVegasScorecardExportListener,
  getVegasScorecardSize, drawVegasScorecard,
  type VegasScorecardModel,
} from '@/lib/vegasScorecard';
import { saveAndShareBase64File } from '@/lib/shareFile';

/** Insert zero-width spaces so long handles wrap instead of truncating. */
export function wrapHandle(text: string): string {
  return text.replace(/(.{8})/g, '$1\u200b');
}

type VegasRoundResult = 'W' | 'L' | 'D' | 'live' | 'pending';
interface VegasRound {
  round: number;
  opponentHandle: string | null;
  result: VegasRoundResult;
  scoreOwn: number | null;
  scoreOpp: number | null;
  biggiesOwn: number | null;
  biggiesOpp: number | null;
  gameId: string | null;
}
export interface VegasPlayer {
  userId: string;
  handle: string;
  name: string;
  firstName: string;
  avatarUrl: string;
  countryCode: string;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  rating: number;
  seed: number;
  wins: number;
  losses: number;
  draws: number;
  spread: number;
  biggiesWon: number;
  biggiesConceded: number;
  diff: number;
  rank: number;
  tied: boolean;
  categories: Array<{ key: string; label: string; own: number; opp: number }>;
  rounds: VegasRound[];
}
export interface LeaderboardData {
  tournament: { slug: string; name: string; status: string; kind: string; totalRounds: number; currentRound: number };
  rules: { dictionary: string; minutesPerSide: number; challengeRule: string; rated: boolean };
  players: VegasPlayer[];
}

function ResultPill({ result }: { result: VegasRoundResult }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (result === 'W') return <View style={[styles.pill, styles.pillWin]}><Text style={[styles.pillText, { color: colors.emeraldInk }]}>Won</Text></View>;
  if (result === 'L') return <View style={[styles.pill, styles.pillLoss]}><Text style={[styles.pillText, { color: colors.crimsonInk }]}>Lost</Text></View>;
  if (result === 'D') return <View style={[styles.pill, styles.pillDraw]}><Text style={[styles.pillText, { color: colors.muted }]}>Drew</Text></View>;
  if (result === 'live') return <View style={[styles.pill, styles.pillLive]}><Text style={[styles.pillText, { color: colors.skyInk }]}>Live</Text></View>;
  return <Text style={styles.pillDash}>, </Text>;
}

function rankMedalStyle(rank: number, tied: boolean, colors: ThemeColors) {
  if (!tied && rank === 1) return { backgroundColor: colors.gold };
  if (!tied && rank === 2) return { backgroundColor: '#dcdcdc' };
  if (!tied && rank === 3) return { backgroundColor: '#e3a76f' };
  return { backgroundColor: 'transparent' };
}
function rankMedalTextStyle(rank: number, tied: boolean, colors: ThemeColors) {
  if (!tied && rank === 1) return { color: '#201806' };
  if (!tied && rank === 2) return { color: '#333333' };
  if (!tied && rank === 3) return { color: '#3a2110' };
  return { color: colors.ink };
}

export function PlayerBiggiesModal({
  player, data, onClose,
}: {
  player: VegasPlayer;
  data: LeaderboardData;
  onClose: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [exportModel, setExportModel] = useState<VegasScorecardModel | null>(null);
  useEffect(() => {
    setVegasScorecardExportListener((model) => setExportModel(model));
    return () => setVegasScorecardExportListener(null);
  }, []);
  const playedRounds = player.rounds.filter((r) => r.result !== 'pending');
  const scoredRounds = player.rounds.filter((r) => r.scoreOwn !== null && r.scoreOpp !== null);
  const avgMine = scoredRounds.length > 0
    ? scoredRounds.reduce((s, r) => s + (r.scoreOwn ?? 0), 0) / scoredRounds.length
    : null;
  const avgOpp = scoredRounds.length > 0
    ? scoredRounds.reduce((s, r) => s + (r.scoreOpp ?? 0), 0) / scoredRounds.length
    : null;
  const stats = [
    { label: 'Rank', value: player.tied ? `${player.rank}=` : String(player.rank), color: colors.ink },
    { label: 'Record', value: `${player.wins}-${player.losses}${player.draws > 0 ? `-${player.draws}` : ''}`, color: colors.ink },
    { label: 'Biggies', value: `${player.biggiesWon}-${player.biggiesConceded}`, color: colors.ink },
    {
      label: 'Net Biggies',
      value: `${player.diff > 0 ? '+' : ''}${player.diff}`,
      color: player.diff > 0 ? colors.emeraldInk : player.diff < 0 ? colors.crimsonInk : colors.ink,
    },
  ];

  let runningNet = 0;

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.modalCard}>
        <View style={styles.modalHead}>
          <PlayerAvatar src={player.avatarUrl} name={player.name} size={44} />
          <View style={styles.modalTitleArea}>
            <Text style={styles.modalTitleText}>{`${player.firstName}’s scorecard`}</Text>
            <Text style={styles.modalSub}>{wrapHandle(`@${player.handle}`)} · {playedRounds.length} of {data.tournament.totalRounds} rounds played</Text>
          </View>
          <Pressable onPress={onClose} style={styles.modalClose} hitSlop={6}>
            <CloseIcon size={16} color={colors.muted} />
          </Pressable>
        </View>

        <View style={styles.statsRow}>
          {stats.map((s) => (
            <View key={s.label} style={styles.statCell}>
              <Text style={styles.statLabel}>{s.label}</Text>
              <Text style={[styles.statValue, { color: s.color }]} numberOfLines={1}>{s.value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.roundsHead}>
          <Text style={[styles.roundsHeadText, { width: 26, textAlign: 'right' }]}>Rnd</Text>
          <Text style={styles.roundsHeadText}>Opponent</Text>
          <Text style={[styles.roundsHeadText, { width: 54, textAlign: 'center' }]}>Result</Text>
          <Text style={[styles.roundsHeadText, { flex: 1, minWidth: 84, textAlign: 'right' }]}>Score</Text>
          <Text style={[styles.roundsHeadText, { width: 46, textAlign: 'right' }]}>Biggies</Text>
          <Text style={[styles.roundsHeadText, { width: 38, textAlign: 'right' }]}>Net</Text>
        </View>

        <ScrollView style={styles.roundsScroll} showsVerticalScrollIndicator={false}>
          {player.rounds.map((r) => {
            const hasBiggies = r.biggiesOwn !== null && r.biggiesOpp !== null;
            if (hasBiggies) runningNet += (r.biggiesOwn as number) - (r.biggiesOpp as number);
            const margin = r.scoreOwn !== null && r.scoreOpp !== null ? r.scoreOwn - r.scoreOpp : null;
            return (
              <View key={r.round} style={styles.roundRow}>
                <Text style={[styles.roundCellRnd, { width: 26, textAlign: 'right' }]}>{r.round}</Text>
                <Text numberOfLines={2} style={[styles.roundCellOpp, { flex: 1, minWidth: 0 }]}>
                  {r.opponentHandle ? wrapHandle(`@${r.opponentHandle}`) : ', '}
                </Text>
                <View style={styles.roundCellResult}>
                  <ResultPill result={r.result} />
                </View>
                <Text style={[styles.roundCellScore, { flex: 1, minWidth: 84, textAlign: 'right' }]}>
                  {margin !== null ? (
                    <>
                      {r.scoreOwn}-{r.scoreOpp}{' '}
                      <Text style={{ color: margin > 0 ? colors.emeraldInk : margin < 0 ? colors.crimsonInk : colors.muted, fontFamily: fonts.bold }}>
                        {margin > 0 ? `+${margin}` : String(margin)}
                      </Text>
                    </>
                  ) : ', '}
                </Text>
                <Text style={[styles.roundCellBig, { width: 46, textAlign: 'right' }]}>
                  {hasBiggies ? `${r.biggiesOwn}-${r.biggiesOpp}` : ', '}
                </Text>
                <Text
                  style={[
                    styles.roundCellNet,
                    {
                      width: 38,
                      textAlign: 'right',
                      color: !hasBiggies ? colors.muted2 : runningNet > 0 ? colors.emeraldInk : runningNet < 0 ? colors.crimsonInk : colors.muted,
                    },
                  ]}
                >
                  {hasBiggies ? `${runningNet > 0 ? '+' : ''}${runningNet}` : ', '}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.modalFoot}>
          <Text style={styles.modalFootText}>
            {avgMine !== null && avgOpp !== null
              ? `Average score ${avgMine.toFixed(2)}, average opponent score ${avgOpp.toFixed(2)}, over ${scoredRounds.length} games.`
              : 'No games played yet.'}
          </Text>
          <Pressable
            style={styles.exportBtn}
            onPress={() => { const model = buildVegasScorecardModel(player, data); void downloadVegasScorecard(model); }}
          >
            <Text style={styles.exportBtnText}>Export PNG</Text>
          </Pressable>
        </View>
        {exportModel ? <VegasScorecardExportModal model={exportModel} onClose={() => setExportModel(null)} /> : null}
      </View>
    </View>
  );
}

function VegasScorecardExportModal({ model, onClose }: { model: VegasScorecardModel; onClose: () => void }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [canvasNode, setCanvasNode] = useState<any>(null);
  const size = getVegasScorecardSize(model);

  useEffect(() => {
    const canvas: any = canvasNode;
    if (!canvas) return;
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(2, 2);
    drawVegasScorecard(ctx, model);
    let alive = true;
    Promise.resolve(canvas.toDataURL('image/png')).then((url: string) => {
      if (alive && typeof url === 'string') setDataUrl(url.startsWith('data:') ? url : `data:image/png;base64,${url}`);
    }).catch(() => {});
    return () => { alive = false; };
  }, [canvasNode, model, size.width, size.height]);

  const displayW = Math.min(Dimensions.get('window').width - 32, 560);
  const displayH = Math.round((size.height / size.width) * displayW);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
        <View style={{ width: displayW, maxHeight: '92%', backgroundColor: '#f3efe6', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
          <ScrollView contentContainerStyle={{ alignItems: 'center' }} showsVerticalScrollIndicator={false}>
            {dataUrl ? <Image source={{ uri: dataUrl }} style={{ width: displayW, height: displayH }} resizeMode="contain" /> : (
              <View style={{ width: displayW, height: Math.min(displayH, 320), alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator color="#f5b800" />
                <Text style={{ marginTop: 10, color: '#6f675a', fontSize: 12, fontFamily: fonts.regular }}>Rendering scorecard…</Text>
              </View>
            )}
          </ScrollView>
          <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#e3dccb', flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Pressable
              disabled={!dataUrl}
              onPress={() => {
                if (!dataUrl) return;
                const base64 = dataUrl.includes(',') ? dataUrl.split(',').pop() ?? dataUrl : dataUrl;
                const slugPart = model.boutUrlPath.split('/').pop() ?? 'game';
                void saveAndShareBase64File(`koala-vegas-scorecard-${slugPart}.png`, base64, 'image/png').catch(() => {});
              }}
              style={{ minHeight: 38, paddingHorizontal: 16, borderRadius: 10, backgroundColor: '#262421', borderWidth: 1, borderColor: '#e3dccb', alignItems: 'center', justifyContent: 'center', opacity: dataUrl ? 1 : 0.5 }}
            >
              <Text style={{ color: '#f5f3ee', fontSize: 12.5, fontFamily: fonts.extraBold }}>Save / Share</Text>
            </Pressable>
            <Pressable onPress={onClose} style={{ minHeight: 38, paddingHorizontal: 16, borderRadius: 10, backgroundColor: '#f5b800', borderBottomWidth: 3, borderBottomColor: '#b88600', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#201806', fontSize: 12.5, fontFamily: fonts.extraBold }}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <Canvas
        ref={(c: any) => { if (c && c !== canvasNode) setCanvasNode(c); }}
        style={{ position: 'absolute', left: -9999, top: -9999, width: size.width, height: size.height, opacity: 0 }}
      />
    </Modal>
  );
}

export function VegasLeaderboard({
  slug, viewerUserId, onSelectPlayer,
}: {
  slug: string;
  viewerUserId?: string;
  onSelectPlayer?: (player: VegasPlayer, data: LeaderboardData) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const json = await apiFetch<LeaderboardData>(
          `/api/tournaments/${encodeURIComponent(slug)}/vegas-leaderboard`,
        );
        if (alive && json) setData(json);
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    };
    void tick();
    const timer = setInterval(() => { void tick(); }, 20_000);
    return () => { alive = false; clearInterval(timer); };
  }, [slug]);

  if (failed) {
    return (
      <View style={styles.panelCenter}>
        <Text style={styles.panelCenterText}>Biggies leaderboard could not load.</Text>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={styles.panelLeft}>
        {loading ? <ActivityIndicator color={colors.gold} size="small" /> : null}
        <Text style={styles.panelLeftText}>Counting Biggies…</Text>
      </View>
    );
  }

  const isComplete = data.tournament.status === 'final' || data.tournament.status === 'archived';
  const selected = selectedUserId ? (data.players.find((p) => p.userId === selectedUserId) ?? null) : null;

  return (
    <View>
      {!isComplete ? (
        <Text style={styles.provisionalNote}>Provisional, updates as tables finish. Tap a player for their scorecard.</Text>
      ) : null}
      {data.players.length === 0 ? (
        <View style={styles.panelCenter}>
          <Text style={styles.emptyTitle}>No Biggies yet</Text>
          <Text style={styles.emptySub}>They appear here once scored games finish.</Text>
        </View>
      ) : (
        <View style={styles.rowsPanel}>
          <View style={styles.rowsHead}>
            <Text style={[styles.rowsHeadText, { width: 34 }]} />
            <Text style={[styles.rowsHeadText, { flex: 1 }]}>Player</Text>
            <Text style={[styles.rowsHeadText, { width: 84, textAlign: 'center' }]}>Biggies</Text>
            <Text style={[styles.rowsHeadText, { width: 64, textAlign: 'center' }]}>Net</Text>
            <Text style={[styles.rowsHeadText, { width: 20 }]} />
          </View>
          {data.players.map((p) => {
            const isMe = Boolean(viewerUserId && p.userId === viewerUserId);
            const medalBg = rankMedalStyle(p.rank, p.tied, colors);
            const medalFg = rankMedalTextStyle(p.rank, p.tied, colors);
            const isMedal = !p.tied && (p.rank === 1 || p.rank === 2 || p.rank === 3);
            return (
              <Pressable
                key={p.userId}
                style={[styles.playerRow, isMe && styles.playerRowMe]}
                onPress={() => {
                  if (onSelectPlayer) onSelectPlayer(p, data);
                  else setSelectedUserId(p.userId);
                }}
                accessibilityLabel={`${p.firstName}’s Biggies scorecard`}
              >
                <View style={{ width: 34, alignItems: 'center' }}>
                  {isMedal ? (
                    <View style={[styles.medal, medalBg]}>
                      <Text style={[styles.medalText, medalFg]}>{p.rank}</Text>
                    </View>
                  ) : (
                    <Text style={styles.rankPlain}>{p.tied ? `${p.rank}=` : p.rank}</Text>
                  )}
                </View>
                <View style={styles.playerCell}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text numberOfLines={2} style={styles.playerHandle}>{wrapHandle(`@${p.handle}`)}</Text>
                    {p.countryCode ? <CountryFlag code={p.countryCode} size={10} /> : null}
                    <PlayerFlair isFoundingPlayer={p.isFoundingPlayer} highestBadgeId={p.highestBadgeId} badgeSize={15} foundingSize={15} />
                  </View>
                </View>
                <Text style={[styles.bigCell, { width: 84, textAlign: 'center' }]}>{p.biggiesWon}-{p.biggiesConceded}</Text>
                <Text
                  style={[
                    styles.bigCell,
                    {
                      width: 64,
                      textAlign: 'center',
                      color: p.diff > 0 ? colors.emeraldInk : p.diff < 0 ? colors.crimsonInk : colors.muted,
                    },
                  ]}
                >
                  {p.diff > 0 ? `+${p.diff}` : p.diff}
                </Text>
                <Text style={[styles.chevron, { width: 20, textAlign: 'center' }]}>›</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {selected ? (
        <PlayerBiggiesModal player={selected} data={data} onClose={() => setSelectedUserId(null)} />
      ) : null}
    </View>
  );
}

function withAlpha(hex: string, alpha: number): string {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    panelCenter: { margin: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 24, alignItems: 'center' },
    panelCenterText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, textAlign: 'center' },
    panelLeft: { margin: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
    panelLeftText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
    provisionalNote: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, paddingHorizontal: 16, paddingTop: 12 },
    emptyTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
    emptySub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, marginTop: 4 },
    rowsPanel: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: 14, overflow: 'hidden', marginTop: 10 },
    rowsHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    rowsHeadText: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
    playerRow: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line, minHeight: 48 },
    playerRowMe: { backgroundColor: 'rgba(245,184,0,0.06)' },
    medal: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
    medalText: { fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    rankPlain: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'], textAlign: 'center', minWidth: 24 },
    playerCell: { flex: 1, justifyContent: 'center', paddingRight: 8, minWidth: 0 },
    playerHandle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold, flexShrink: 1 },
    bigCell: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'], alignSelf: 'center', borderLeftWidth: 1, borderLeftColor: colors.line, paddingLeft: 4 },
    chevron: { color: colors.muted2, fontSize: 16, alignSelf: 'center' },
    pill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignItems: 'center', justifyContent: 'center', minWidth: 44 },
    pillWin: { backgroundColor: 'rgba(34,153,104,0.2)' },
    pillLoss: { backgroundColor: 'rgba(224,62,82,0.15)' },
    pillDraw: { backgroundColor: colors.wash },
    pillLive: { backgroundColor: 'rgba(59,120,168,0.2)' },
    pillText: { fontSize: 10.5, fontFamily: fonts.extraBold },
    pillDash: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
    overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 55, justifyContent: 'flex-end' },
    backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
    modalCard: {
      width: '100%', maxHeight: '92%', borderTopLeftRadius: 20, borderTopRightRadius: 20,
      borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    },
    modalHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
    modalTitle: { color: colors.ink, fontSize: 19, fontFamily: fonts.extraBold },
    modalTitleText: { color: colors.ink, fontSize: 19, fontFamily: fonts.extraBold },
    modalTitleArea: { flex: 1, minWidth: 0 },
    modalSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2 },
    modalClose: { width: 40, height: 40, borderRadius: 999, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    modalCloseText: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
    statsRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: withAlpha(colors.rail, 0.6), paddingHorizontal: 8, paddingVertical: 12 },
    statCell: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 4 },
    statLabel: { color: colors.muted2, fontSize: 10, fontFamily: fonts.extraBold, letterSpacing: 0.8, textTransform: 'uppercase' },
    statValue: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold, marginTop: 2, fontVariant: ['tabular-nums'] },
    roundsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    roundsHeadText: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
    roundsScroll: { maxHeight: 320 },
    roundRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
    roundCellRnd: { width: 26, textAlign: 'right', color: colors.muted, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    roundCellOpp: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 13.5, fontFamily: fonts.medium },
    roundCellResult: { width: 54, alignItems: 'center' },
    roundCellScore: { flex: 1, minWidth: 84, textAlign: 'right', color: colors.ink2, fontSize: 12.5, fontVariant: ['tabular-nums'] },
    roundCellBig: { width: 46, textAlign: 'right', color: colors.ink, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    roundCellNet: { width: 38, textAlign: 'right', color: colors.muted, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    modalFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line },
    modalFootText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, flex: 1, lineHeight: 17 },
    exportBtn: { minHeight: 38, paddingHorizontal: 15, borderRadius: 10, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center' },
    exportBtnText: { color: '#201806', fontSize: 12.5, fontFamily: fonts.extraBold },
  });
}