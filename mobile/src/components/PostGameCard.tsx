// React Native port of web src/components/PostGameCard.tsx: calm centered
// result header, rating changes, new badge showcase, Vegas export, primary
// actions (Analyze / Rematch / extra) and the 2x2 utility row
// (Export .gcg / Export GIF / Share / Exit).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ActivityIndicator, Image, Modal, Dimensions, ScrollView, Alert,
} from 'react-native';
import Canvas from 'react-native-canvas';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { BADGES } from '@/lib/badgeCatalog';
import { BadgeArt } from '@/components/BadgeArt';
import { API_BASE } from '@/api/client';
import { exportGameToGcg, type GcgExportGame } from '@/lib/gcg';
import { buildPostGameShareText, formatRatingDelta } from '@/lib/gameFormat';
import { saveAndShareBase64File, saveAndShareTextFile, sharePlainText } from '@/lib/shareFile';
import {
  computeVegasSettlement, drawVegasScorecard, getVegasScorecardSize,
  type VegasScorecardModel, type VegasScorecardRow,
} from '@/lib/vegasScorecard';
import { buildBoardGifHtml, shareBoardGifBase64 } from '@/lib/boardGif';
import { BoardGifRunner } from '@/components/BoardGifRunner';
import { AnalyzerStepper } from '@/components/AnalyzerStepper';

export type PostGameCardGame = {
  id: string;
  mode: string;
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  incrementSec?: number;
  challengeRule: string;
  rated: boolean;
  status: string;
  winnerIndex?: 0 | 1 | 'draw' | null;
  endReason?: string;
  p1RatingAfter?: number;
  p2RatingAfter?: number;
  p1RatingDelta?: number;
  p2RatingDelta?: number;
  playerOne: {
    name: string; handle: string; score: number; rating: number;
    botId?: string | null; userId?: string;
  };
  playerTwo: {
    name: string; handle: string; score: number; rating: number;
    botId?: string | null; userId?: string;
  };
  moves: Array<{
    kind: string; points: number; challenged?: boolean; challengeResult?: string;
    word?: string; hookedWord?: string; wordsFormed?: string[];
    tilesPlaced?: Array<{ r: number; c: number; letter: string; isBlank?: boolean }>;
  }>;
  vegasScoring?: boolean;
  boutMeta?: unknown;
  tournamentMeta?: { slug: string } | null;
  rematchGameId?: string;
  seriesId?: string;
};

interface NewBadgeEntry { badgeId: string; earnedAt: number; }

type VegasAward = { category: string; seriesPlayerIndex: number; resolutionType: string; sourceTurn?: number };
interface VegasGameData {
  gameStatus: string;
  finished: boolean;
  seriesDecided: boolean;
  terms: {
    bestOf: number;
    gamesRequiredToWin: number;
    stakeKobo: number;
    biggieValueKobo: number;
  } | null;
  players: [
    { handle: string; fullName?: string | null; userId?: string | null } | null,
    { handle: string; fullName?: string | null; userId?: string | null } | null,
  ];
  gamesWon: [number, number];
  totals: [number, number];
  currentGame: { gameNumber: number; awards: VegasAward[] };
  games: {
    gameId: string;
    gameNumber: number;
    status: string;
    scoreLabel: string;
    winnerSeriesIndex: number | null;
    awards: VegasAward[];
  }[];
  categoryBreakdown: { key: string; label: string; counts: [number, number] }[];
}

function fmtNairaAbs(kobo: number): string {
  return `₦${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

function buildVegasModelFromGame(
  vdata: VegasGameData,
  game: PostGameCardGame,
  viewerSeat: 0 | 1 | 'spectator',
): VegasScorecardModel {
  const scoringHandles: [string, string] = [
    vdata.players[0]?.handle ?? game.playerOne.handle,
    vdata.players[1]?.handle ?? game.playerTwo.handle,
  ];
  const scoringDiff = vdata.totals[0] - vdata.totals[1];
  const seatUserId = viewerSeat === 0 ? game.playerOne.userId : viewerSeat === 1 ? game.playerTwo.userId : undefined;
  let subjectIdx = 0;
  if (seatUserId) {
    const i = vdata.players.findIndex((p) => p?.userId === seatUserId);
    if (i >= 0) subjectIdx = i;
  } else if (typeof viewerSeat === 'number') {
    subjectIdx = viewerSeat;
  }
  const oppIdx = subjectIdx === 0 ? 1 : 0;
  const subjectHandle = scoringHandles[subjectIdx];
  const opponentHandle = scoringHandles[oppIdx];
  const subjectPlayer = vdata.players[subjectIdx];
  const playerName = subjectPlayer?.fullName?.trim().split(/\s+/)[0] || subjectHandle;
  const terms = vdata.terms;
  const formatLabel = terms ? (terms.bestOf === 1 ? 'One game' : `Best of ${terms.bestOf}`) : 'Single game';
  const winnerIdx = vdata.gamesWon[0] > vdata.gamesWon[1] ? 0 : 1;
  const winnerHandle = scoringHandles[winnerIdx];
  const loserHandle = scoringHandles[winnerIdx === 0 ? 1 : 0];
  let net: VegasScorecardModel['net'];
  if (terms && vdata.seriesDecided) {
    const netToWinner = computeVegasSettlement({
      stakePerGameKobo: terms.stakeKobo,
      biggieValueKobo: terms.biggieValueKobo,
      gamesWon: vdata.gamesWon,
      biggieTotals: vdata.totals,
    }).netToWinnerKobo;
    net = {
      kind: 'final',
      amountKobo: Math.abs(netToWinner),
      receiver: netToWinner >= 0 ? winnerHandle : loserHandle,
      payer: netToWinner >= 0 ? loserHandle : winnerHandle,
      winner: winnerHandle,
      loser: loserHandle,
    };
  } else if (terms) {
    net = {
      kind: 'live',
      amountKobo: Math.abs(scoringDiff) * terms.biggieValueKobo,
      leader: scoringHandles[scoringDiff > 0 ? 0 : 1],
      trailer: scoringHandles[scoringDiff > 0 ? 1 : 0],
    };
  } else {
    net = { kind: 'none', message: 'Scoring only · No stake agreed' };
  }
  const rows: VegasScorecardRow[] = vdata.games.map((g) => {
    const pair = g.scoreLabel.split('-').map((s) => parseInt(s.trim(), 10));
    const ownScore = Number.isFinite(pair[subjectIdx]) ? pair[subjectIdx] : null;
    const oppScore = Number.isFinite(pair[oppIdx]) ? pair[oppIdx] : null;
    const ownBiggies = g.awards.filter((a) => a.seriesPlayerIndex === subjectIdx).length;
    const oppBiggies = g.awards.filter((a) => a.seriesPlayerIndex === oppIdx).length;
    return {
      round: g.gameNumber,
      opponent: opponentHandle,
      result: (g.winnerSeriesIndex === null
        ? g.status === 'done'
          ? 'D'
          : g.status === 'live'
            ? 'live'
            : 'pending'
        : g.winnerSeriesIndex === subjectIdx
          ? 'W'
          : 'L') as VegasScorecardRow['result'],
      scoreOwn: ownScore,
      scoreOpp: oppScore,
      biggiesOwn: g.status === 'waiting' ? null : ownBiggies,
      biggiesOpp: g.status === 'waiting' ? null : oppBiggies,
    };
  });
  const totalRounds = terms?.bestOf ?? vdata.games.length;
  for (let n = vdata.games.length + 1; n <= totalRounds; n++) {
    rows.push({
      round: n, opponent: opponentHandle, result: 'pending',
      scoreOwn: null, scoreOpp: null, biggiesOwn: null, biggiesOpp: null,
    });
  }
  const challengeLabels: Record<string, string> = {
    void: 'Void', single: 'Single', double: 'Double challenge', five: '5-point', ten: '10-point', triple: 'Triple',
  };
  return {
    playerName,
    subjectHandle,
    opponentHandle,
    stateLine: vdata.seriesDecided ? `@${winnerHandle} wins the series · ${formatLabel}` : `Final · ${formatLabel}`,
    description: null,
    gamesWonOwn: vdata.gamesWon[subjectIdx],
    gamesWonOpp: vdata.gamesWon[oppIdx],
    stakeKobo: terms?.stakeKobo ?? 0,
    biggieValueKobo: terms?.biggieValueKobo ?? 0,
    totalsOwn: vdata.totals[subjectIdx],
    totalsOpp: vdata.totals[oppIdx],
    rows,
    categoryRows: vdata.categoryBreakdown.map((c) => ({
      label: c.label, own: c.counts[subjectIdx], opp: c.counts[oppIdx],
    })),
    termsRows: [
      ['Format', terms ? (terms.bestOf === 1 ? 'One game' : `Best of ${terms.bestOf} · First to ${terms.gamesRequiredToWin}`) : 'Single game'],
      ['Stake per game, each player', terms ? fmtNairaAbs(terms.stakeKobo) : 'No stake agreed'],
      ['Each Biggie', terms ? fmtNairaAbs(terms.biggieValueKobo) : 'Scoring only'],
      ['Clock', `${game.minutesPerSide} min`],
      ['Dictionary', game.dictionary],
      ['Challenge', challengeLabels[game.challengeRule] ?? game.challengeRule],
      ['Rated games', game.rated ? 'Yes' : 'No'],
    ],
    termsNote: terms
      ? 'Both players accepted these terms when they joined the series.'
      : 'Vegas scoring was enabled for this game; no stake was agreed.',
    termsVersion: null,
    boutUrlPath: `/game/${game.id}`,
    net,
  };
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

export function PostGameCard({
  game,
  viewerSeat,
  newBadges,
  canAnalyze = true,
  exitLabel = 'Exit',
  onExit,
  onStartAnalyze,
  onRematch,
  rematchLabel,
  extraLabel,
  onExtra,
  onOpenProfile,
  analyzing = false,
  curPly = 0,
  totalMoves = 0,
  onStepFirst,
  onStepPrev,
  onStepNext,
  onStepLast,
  onExitAnalyze,
}: {
  game: PostGameCardGame;
  viewerSeat: 0 | 1 | 'spectator';
  newBadges?: NewBadgeEntry[];
  canAnalyze?: boolean;
  exitLabel?: string;
  onExit: () => void;
  onStartAnalyze?: () => void;
  onRematch?: () => void;
  rematchLabel?: string;
  extraLabel?: string;
  onExtra?: () => void;
  onOpenProfile?: () => void;
  analyzing?: boolean;
  curPly?: number;
  totalMoves?: number;
  onStepFirst?: () => void;
  onStepPrev?: () => void;
  onStepNext?: () => void;
  onStepLast?: () => void;
  onExitAnalyze?: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [exportingGif, setExportingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);
  const [gifHtml, setGifHtml] = useState<string | null>(null);
  const [gifPreview, setGifPreview] = useState<{
    base64: string; width: number; height: number; frameCount: number; byteLength: number;
  } | null>(null);
  const [vdata, setVdata] = useState<VegasGameData | null>(null);
  const [exportModel, setExportModel] = useState<VegasScorecardModel | null>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (shareTimer.current) clearTimeout(shareTimer.current); }, []);

  const scoringGame = Boolean(game.vegasScoring && !game.boutMeta);
  useEffect(() => {
    if (!scoringGame || game.status !== 'done') return;
    let alive = true;
    void fetch(`${API_BASE}/api/games/${encodeURIComponent(game.id)}/vegas`, { cache: 'no-store' })
      .then(async (res) => (res.ok ? ((await res.json().catch(() => null)) as VegasGameData | null) : null))
      .then((data) => { if (alive && data) setVdata(data); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [scoringGame, game.id, game.status]);

  const p1 = game.playerOne;
  const p2 = game.playerTwo;

  let outcomeTitle = '';
  let scoreSummary = '';
  if (game.winnerIndex === 'draw') {
    outcomeTitle = 'Match drawn';
    scoreSummary = `${p1.score} - ${p2.score}`;
  } else if (typeof viewerSeat === 'number') {
    const myPl = viewerSeat === 0 ? p1 : p2;
    const oppPl = viewerSeat === 0 ? p2 : p1;
    outcomeTitle = game.winnerIndex === viewerSeat ? 'You won' : `${oppPl.name} won`;
    scoreSummary = game.winnerIndex === viewerSeat
      ? `${myPl.score} - ${oppPl.score}`
      : `${oppPl.score} - ${myPl.score}`;
  } else {
    outcomeTitle = game.winnerIndex === 0 ? `${p1.name} won` : `${p2.name} won`;
    scoreSummary = game.winnerIndex === 0 ? `${p1.score} - ${p2.score}` : `${p2.score} - ${p1.score}`;
  }

  const p1RatingInfo = {
    name: p1.name,
    ratingAfter: game.p1RatingAfter ?? p1.rating,
    ratingDelta: game.p1RatingDelta ?? 0,
    isBot: !!p1.botId,
  };
  const p2RatingInfo = {
    name: p2.name,
    ratingAfter: game.p2RatingAfter ?? p2.rating,
    ratingDelta: game.p2RatingDelta ?? 0,
    isBot: !!p2.botId,
  };
  const showRatings =
    game.rated &&
    game.mode !== 'arena' &&
    (typeof game.p1RatingAfter === 'number' || typeof game.p2RatingAfter === 'number');

  const badgeEntries = (newBadges ?? [])
    .map((entry) => ({ entry, badge: BADGES[entry.badgeId] }))
    .filter((item) => Boolean(item.badge))
    .sort((a, b) => (b.badge?.priority ?? 0) - (a.badge?.priority ?? 0));
  const badgeShowcase = badgeEntries.slice(0, 2);
  const badgeOverflow = badgeEntries.length - badgeShowcase.length;
  const showBadges = typeof viewerSeat === 'number' && badgeShowcase.length > 0;

  const handleExportScorecard = () => {
    if (!vdata) return;
    setExportModel(buildVegasModelFromGame(vdata, game, viewerSeat));
  };

  const handleShare = async () => {
    const bestPlay = game.moves
      .filter((m) => m.kind === 'play' && !(m.challenged && m.challengeResult === 'upheld'))
      .sort((a, b) => b.points - a.points)[0];
    const text = buildPostGameShareText({
      gameId: game.id,
      p1Name: p1.name,
      p2Name: p2.name,
      p1Score: p1.score,
      p2Score: p2.score,
      winnerIndex: game.winnerIndex ?? undefined,
      dictionary: game.dictionary,
      minutesPerSide: game.minutesPerSide,
      overtimeMaxSec: game.overtimeMaxSec,
      bestWord: bestPlay ? { word: bestPlay.word ?? bestPlay.hookedWord ?? '', points: bestPlay.points } : null,
    });
    try {
      await sharePlainText(text, 'Koala game');
      setSharedCopied(true);
      if (shareTimer.current) clearTimeout(shareTimer.current);
      shareTimer.current = setTimeout(() => setSharedCopied(false), 2000);
    } catch { /* dismissed share sheet */ }
  };

  const handleExportGif = () => {
    if (exportingGif) return;
    setExportingGif(true);
    setGifProgress(0);
    setGifHtml(buildBoardGifHtml(
      game.moves as unknown[],
      { handle: p1.handle, name: p1.name },
      { handle: p2.handle, name: p2.name },
    ));
  };
  const finishGif = (
    base64: string,
    meta: { width: number; height: number; frameCount: number; byteLength: number },
  ) => {
    setGifHtml(null);
    setExportingGif(false);
    setGifProgress(0);
    setGifPreview({ base64, ...meta });
  };
  const failGif = () => {
    setGifHtml(null);
    setExportingGif(false);
    setGifProgress(0);
    Alert.alert('Export GIF', 'Could not build that GIF. Please try again.');
  };

  if (analyzing) {
    return (
      <AnalyzerStepper
        variant="card"
        curPly={curPly}
        totalMoves={totalMoves}
        onFirst={() => onStepFirst?.()}
        onPrev={() => onStepPrev?.()}
        onNext={() => onStepNext?.()}
        onLast={() => onStepLast?.()}
        onDone={() => onExitAnalyze?.()}
      />
    );
  }

  const exitTournament = (game as unknown as { tournamentMeta?: { slug: string } | null }).tournamentMeta;

  const hasAnalyze = Boolean(canAnalyze && onStartAnalyze);
  const hasRematch = Boolean(onRematch);
  const hasExtra = Boolean(extraLabel && onExtra);
  const extraFullWidth = (hasAnalyze && hasRematch) || (!hasAnalyze && !hasRematch);
  const showPrimaryRow = hasAnalyze || hasRematch || (hasExtra && !extraFullWidth);
  const innerWidth = Math.max(0, cardWidth - 32);
  const halfWidth = innerWidth > 0 ? (innerWidth - 6) / 2 : undefined;

  return (
    <View style={styles.card} onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}>
      {/* Calm result header */}
      <View style={{ alignItems: 'center' }}>
        <View style={styles.headerRow}>
          <Text style={styles.outcome}>{outcomeTitle}</Text>
          <Text style={styles.score}>{scoreSummary}</Text>
        </View>
        {game.endReason ? <Text style={styles.endReason}>{game.endReason}</Text> : null}
        {showRatings ? (
          <View style={styles.ratingsRow}>
            <Text style={styles.ratingsLabel}>New ratings:</Text>
            {[p1RatingInfo, p2RatingInfo].map((side, idx) => (
              <View key={side.name + idx} style={styles.ratingSide}>
                {idx > 0 ? <Text style={styles.ratingSep}>·</Text> : null}
                <Text style={styles.ratingName} numberOfLines={1}>{side.name}</Text>
                <Text style={styles.ratingAfter}>{side.ratingAfter}</Text>
                {!side.isBot && side.ratingDelta !== 0 ? (
                  <Text style={[styles.ratingDelta, { color: side.ratingDelta > 0 ? colors.emeraldInk : colors.crimsonInk }]}>
                    ({formatRatingDelta(side.ratingDelta)})
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {showBadges ? (
        <View style={styles.badgesSection}>
          <View style={styles.badgesHead}>
            <Text style={styles.badgesLabel}>New in your case</Text>
            {onOpenProfile ? (
              <Pressable onPress={onOpenProfile} hitSlop={6}>
                <Text style={styles.badgesLink}>Open your case →</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.badgeChips}>
            {badgeShowcase.map(({ entry, badge }) => (
              <View key={entry.badgeId} style={styles.badgeChip}>
                <BadgeArt badgeId={badge!.id} size={24} />
                <Text style={styles.badgeChipText}>{badge!.name}</Text>
              </View>
            ))}
            {badgeOverflow > 0 ? <Text style={styles.badgeOverflow}>+{badgeOverflow} more</Text> : null}
          </View>
        </View>
      ) : null}

      {scoringGame && vdata ? (
        <View style={styles.vegasSection}>
          <View style={styles.vegasRow}>
            <Text style={styles.vegasLabel}>VEGAS SCORING</Text>
            <Pressable onPress={handleExportScorecard} hitSlop={6}>
              <Text style={styles.vegasExport}>Export PNG</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Primary actions */}
      {(hasAnalyze || hasRematch || hasExtra) ? (
        <View style={styles.primaryWrap}>
          {showPrimaryRow ? (
            <View style={styles.primaryRow}>
              {hasAnalyze ? (
                <Pressable
                  onPress={onStartAnalyze}
                  style={({ pressed }) => [styles.btnAmber, styles.primaryBtn, pressed && styles.btnPressed]}
                >
                  <Text style={styles.btnAmberText}>Analyze</Text>
                </Pressable>
              ) : null}
              {hasRematch ? (
                <Pressable
                  onPress={onRematch}
                  style={({ pressed }) => [styles.btnSlate, styles.primaryBtn, pressed && styles.btnPressed]}
                >
                  <Text style={styles.btnSlateText}>{rematchLabel ?? 'Rematch'}</Text>
                </Pressable>
              ) : null}
              {hasExtra && !extraFullWidth ? (
                <Pressable
                  onPress={onExtra}
                  style={({ pressed }) => [styles.btnSlate, styles.primaryBtn, pressed && styles.btnPressed]}
                >
                  <Text style={styles.btnSlateText}>{extraLabel}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {hasExtra && extraFullWidth ? (
            <View style={[styles.primaryRow, showPrimaryRow && { marginTop: 8 }]}>
              <Pressable
                onPress={onExtra}
                style={({ pressed }) => [styles.btnSlate, styles.primaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.btnSlateText}>{extraLabel}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Calm secondary utility row (2x2) */}
      <View style={styles.utilityRow}>
        <Pressable
          onPress={() => {
            const g = game as unknown as GcgExportGame;
            void saveAndShareTextFile(`koala-${game.id}.gcg`, exportGameToGcg(g), 'text/plain').catch(() => {});
          }}
          style={({ pressed }) => [styles.utilityBtn, halfWidth ? { width: halfWidth } : styles.utilityHalf, pressed && styles.utilityBtnPressed]}
        >
          <Text style={styles.utilityText}>Export .gcg</Text>
        </Pressable>
        <Pressable
          onPress={handleExportGif}
          disabled={exportingGif}
          style={({ pressed }) => [
            styles.utilityBtn,
            halfWidth ? { width: halfWidth } : styles.utilityHalf,
            pressed && styles.utilityBtnPressed,
            exportingGif && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.utilityText} numberOfLines={1}>
            {exportingGif ? `Building GIF… ${Math.round(gifProgress * 100)}%` : 'Export GIF'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => [styles.utilityBtn, halfWidth ? { width: halfWidth } : styles.utilityHalf, pressed && styles.utilityBtnPressed]}
        >
          <Text style={styles.utilityText}>{sharedCopied ? 'Shared!' : 'Share'}</Text>
        </Pressable>
        <Pressable
          onPress={onExit}
          style={({ pressed }) => [styles.utilityBtn, halfWidth ? { width: halfWidth } : styles.utilityHalf, pressed && styles.utilityBtnPressed]}
        >
          <Text style={styles.utilityText}>
            {exitTournament ? 'Return to room' : exitLabel}
          </Text>
        </Pressable>
      </View>

      {exportModel ? (
        <VegasScorecardExportModal model={exportModel} onClose={() => setExportModel(null)} />
      ) : null}
      <BoardGifRunner
        html={gifHtml}
        onProgress={(v) => setGifProgress(Math.min(1, v))}
        onDone={(base64, meta) => finishGif(base64, meta)}
        onError={failGif}
      />
      {gifPreview ? (
        <GifPreviewModal
          preview={gifPreview}
          p1Name={p1.name}
          p2Name={p2.name}
          colors={colors}
          onClose={() => setGifPreview(null)}
        />
      ) : null}
    </View>
  );
}

function formatGifBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function GifPreviewModal({
  preview, p1Name, p2Name, colors, onClose,
}: {
  preview: { base64: string; width: number; height: number; frameCount: number; byteLength: number };
  p1Name: string; p2Name: string; colors: ThemeColors; onClose: () => void;
}) {
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.gifOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close GIF preview" />
        <View style={styles.gifCard}>
          <View style={styles.gifHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.gifTitle}>GIF preview</Text>
              <Text style={styles.gifMeta}>
                {preview.width} × {preview.height} · {preview.frameCount} frames · {formatGifBytes(preview.byteLength)}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={styles.gifClose}>Close</Text>
            </Pressable>
          </View>
          <Image
            source={{ uri: `data:image/gif;base64,${preview.base64}` }}
            style={[styles.gifImage, { aspectRatio: preview.width / preview.height }]}
            resizeMode="contain"
          />
          <View style={styles.gifActions}>
            <Pressable
              onPress={() => { void shareBoardGifBase64(preview.base64, p1Name, p2Name).catch(() => {}); }}
              style={({ pressed }) => [styles.gifDownloadBtn, pressed && styles.btnPressed]}
            >
              <Text style={styles.btnAmberText}>Download GIF</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.gifCancelBtn}>
              <Text style={styles.gifCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      marginTop: 12,
      width: '100%',
      maxWidth: 540,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      padding: 16,
      alignSelf: 'center',
    },
    headerRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'center',
      columnGap: 8,
      rowGap: 2,
    },
    outcome: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
    score: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    endReason: { marginTop: 2, fontSize: 12, lineHeight: 16.5, color: colors.muted, textAlign: 'center' },
    ratingsRow: {
      marginTop: 8,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      columnGap: 8,
      rowGap: 2,
    },
    ratingsLabel: { color: colors.muted, fontSize: 11.5 },
    ratingSide: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    ratingSep: { color: colors.muted2, marginRight: 4, fontSize: 11.5 },
    ratingName: { color: colors.ink2, fontSize: 11.5, maxWidth: 140 },
    ratingAfter: { color: colors.ink, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    ratingDelta: { fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    badgesSection: { marginTop: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
    badgesHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    badgesLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.medium },
    badgesLink: { color: colors.ink3, fontSize: 11.5, fontFamily: fonts.bold },
    badgeChips: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    badgeChip: {
      flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
      borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
      paddingVertical: 2, paddingLeft: 2, paddingRight: 10,
    },
    badgeChipText: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
    badgeOverflow: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },

    vegasSection: { marginTop: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
    vegasRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    vegasLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 1.35 },
    vegasExport: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold },

    primaryWrap: { marginTop: 12 },
    primaryRow: { flexDirection: 'row', gap: 8 },
    primaryBtn: {
      flex: 1, borderRadius: 10, paddingHorizontal: 20,
      alignItems: 'center', justifyContent: 'center',
    },
    btnAmber: { backgroundColor: colors.gold, minHeight: 42, borderBottomWidth: 4, borderBottomColor: colors.goldEdge },
    btnSlate: { backgroundColor: colors.surface3, minHeight: 41, borderBottomWidth: 3, borderBottomColor: colors.surface4 },
    btnPressed: { transform: [{ translateY: 2 }] },
    btnAmberText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
    btnSlateText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },

    utilityRow: {
      marginTop: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10,
      flexDirection: 'row', flexWrap: 'wrap', gap: 6,
    },
    utilityBtn: {
      minHeight: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.rail, paddingHorizontal: 12,
      alignItems: 'center', justifyContent: 'center',
    },
    utilityHalf: { width: '48.3%' },
    utilityBtnPressed: { backgroundColor: colors.surface2 },
    utilityText: { color: colors.ink3, fontSize: 11.5, fontFamily: fonts.bold },

    gifOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 16 },
    gifCard: {
      width: '100%', maxWidth: 420, maxHeight: '92%', borderRadius: 18, borderWidth: 1,
      borderColor: colors.line, backgroundColor: colors.surface, padding: 16,
      shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
    },
    gifHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    gifTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold },
    gifMeta: { marginTop: 2, color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    gifClose: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    gifImage: { marginTop: 12, width: '100%', borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: '#07271b' },
    gifActions: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
    gifDownloadBtn: {
      flex: 1, minHeight: 42, borderRadius: 11, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
    },
    gifCancelBtn: {
      minHeight: 42, borderRadius: 11, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
    },
    gifCancelText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  });
}
