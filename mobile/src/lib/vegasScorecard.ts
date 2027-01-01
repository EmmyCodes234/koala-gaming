// Ported from src/lib/vegasScorecard.ts + src/components/tournaments/VegasLeaderboard.tsx
// (handleExport) for the mobile Vegas Biggies scorecard export.
//
// The VegasScorecardRow / VegasScorecardModel types and buildVegasScorecardModel
// are pure ports of the web implementation. drawVegasScorecard is a verbatim
// port of the web downloadVegasScorecard canvas drawing; it takes a 2D
// context (react-native-canvas supplies one via canvas.getContext('2d')).
// downloadVegasScorecard dispatches to a listener that presents the PNG in a
// modal (see components/VegasScorecardExport.tsx).

import type { VegasPlayer, LeaderboardData } from '../components/VegasLeaderboard';

export interface VegasScorecardRow {
  round: number;
  opponent: string;
  result: 'W' | 'L' | 'D' | 'live' | 'pending';
  scoreOwn: number | null;
  scoreOpp: number | null;
  biggiesOwn: number | null;
  biggiesOpp: number | null;
}

export interface VegasScorecardModel {
  /** Display name for the "{player}'s scorecard" header (first name or handle). */
  playerName: string;
  subjectHandle: string;
  opponentHandle: string;
  stateLine: string;
  description?: string | null;
  gamesWonOwn: number;
  gamesWonOpp: number;
  stakeKobo: number;
  biggieValueKobo: number;
  totalsOwn: number;
  totalsOpp: number;
  rows: VegasScorecardRow[];
  categoryRows: { label: string; own: number; opp: number }[];
  termsRows: [string, string][];
  termsNote: string;
  termsVersion?: number | null;
  boutUrlPath: string;
  net:
    | { kind: 'final'; amountKobo: number; receiver: string; payer: string; winner: string; loser: string }
    | { kind: 'live'; amountKobo: number; leader: string; trailer: string }
    | { kind: 'none'; message: string };
}

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

export interface VegasSettlement {
  gamesDiff: number;
  biggieDiff: number;
  stakeToPlayerZeroKobo: number;
  biggieToPlayerZeroKobo: number;
  netToPlayerZeroKobo: number;
  winnerIdx: 0 | 1 | null;
  stakeToWinnerKobo: number;
  biggieToWinnerKobo: number;
  netToWinnerKobo: number;
}

/** Final Vegas settlement. The stake is charged per game: game wins and losses offset at one stake per game. */
export function computeVegasSettlement(input: {
  stakePerGameKobo: number;
  biggieValueKobo: number;
  gamesWon: readonly [number, number];
  biggieTotals: readonly [number, number];
}): VegasSettlement {
  const gamesDiff = input.gamesWon[0] - input.gamesWon[1];
  const biggieDiff = input.biggieTotals[0] - input.biggieTotals[1];
  const stakeToPlayerZeroKobo = gamesDiff * input.stakePerGameKobo;
  const biggieToPlayerZeroKobo = biggieDiff * input.biggieValueKobo;
  const netToPlayerZeroKobo = stakeToPlayerZeroKobo + biggieToPlayerZeroKobo;
  const winnerIdx: 0 | 1 | null = gamesDiff > 0 ? 0 : gamesDiff < 0 ? 1 : null;
  const sign = winnerIdx === 0 ? 1 : winnerIdx === 1 ? -1 : 0;
  return {
    gamesDiff,
    biggieDiff,
    stakeToPlayerZeroKobo,
    biggieToPlayerZeroKobo,
    netToPlayerZeroKobo,
    winnerIdx,
    stakeToWinnerKobo: sign * stakeToPlayerZeroKobo,
    biggieToWinnerKobo: sign * biggieToPlayerZeroKobo,
    netToWinnerKobo: sign * netToPlayerZeroKobo,
  };
}

/** Canvas geometry for the scorecard poster (W=1080, scale=2, HERO_H=216, ROW_H=56). */
interface VegasScorecardGeometry {
  W: number;
  PAD: number;
  ROW_H: number;
  HERO_H: number;
  tableTop: number;
  tableHeaderH: number;
  tableH: number;
  avgY: number;
  dividerY: number;
  finLabelY: number;
  finAmountY: number;
  finDirY: number;
  finMsgY: number;
  H: number;
}

function computeGeometry(model: VegasScorecardModel): VegasScorecardGeometry {
  const W = 1080;
  const PAD = 64;
  const ROW_H = 56;
  const rows = model.rows;
  const HERO_H = 216;
  const tableTop = HERO_H + 52;
  const tableHeaderH = 36;
  const tableH = tableHeaderH + rows.length * ROW_H;
  const avgY = tableTop + tableH + 40;
  const dividerY = avgY + 34;
  const finLabelY = dividerY + 52;
  const finAmountY = finLabelY + 76;
  const finDirY = finAmountY + 44;
  const finMsgY = finLabelY + 52;
  const H = model.net.kind === 'none' ? finMsgY + 58 : finDirY + 58;
  return { W, PAD, ROW_H, HERO_H, tableTop, tableHeaderH, tableH, avgY, dividerY, finLabelY, finAmountY, finDirY, finMsgY, H };
}

/** Pixel size (device pixels) of the rendered scorecard canvas for a model. */
export function getVegasScorecardSize(model: VegasScorecardModel): { width: number; height: number } {
  const g = computeGeometry(model);
  return { width: g.W * 2, height: g.H * 2 };
}

function roundRectPath(ctx: any, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Render the scorecard as a minimalist PNG poster, wordmark, round table,
 * one averages line, then brief financials. No prose.
 */
export function drawVegasScorecard(ctx: any, model: VegasScorecardModel): void {
  const g = computeGeometry(model);
  const W = g.W;
  const PAD = g.PAD;
  const ROW_H = g.ROW_H;
  const rows = model.rows;
  const tableTop = g.tableTop;
  const tableHeaderH = g.tableHeaderH;
  const avgY = g.avgY;
  const dividerY = g.dividerY;
  const finLabelY = g.finLabelY;
  const finAmountY = g.finAmountY;
  const finDirY = g.finDirY;
  const finMsgY = g.finMsgY;
  const H = g.H;

  const font = (weight: number, size: number) => `${weight} ${size}px Allo, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const fitSize = (text: string, maxW: number, base: number, weight: number) => {
    let s = base;
    ctx.font = font(weight, s);
    while (s > 14 && ctx.measureText(text).width > maxW) {
      s -= 2;
      ctx.font = font(weight, s);
    }
    return s;
  };

  // Paper background + deep-green hero band (tournament felt)
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, g.HERO_H);
  ctx.clip();
  ctx.fillStyle = '#12352b';
  ctx.fillRect(0, 0, W, g.HERO_H);
  const grad = ctx.createRadialGradient(W * 0.88, 0, 40, W * 0.88, 0, 560);
  grad.addColorStop(0, 'rgba(245,184,0,0.20)');
  grad.addColorStop(1, 'rgba(245,184,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, g.HERO_H);
  ctx.restore();

  // Wordmark (text only)
  ctx.font = font(900, 52);
  ctx.fillStyle = '#f5f3ee';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Koala', PAD, 82);
  const wordmarkW = ctx.measureText('Koala').width;
  ctx.fillStyle = '#f5b800';
  ctx.fillText('.', PAD + wordmarkW, 82);

  // Title + state line
  const title = `${model.playerName}’s scorecard`;
  fitSize(title, W - PAD * 2, 46, 800);
  ctx.fillStyle = '#f5f3ee';
  ctx.fillText(title, PAD, 146);
  fitSize(model.stateLine, W - PAD * 2, 26, 400);
  ctx.fillStyle = 'rgba(245,243,238,0.75)';
  ctx.fillText(model.stateLine, PAD, 186);

  // Table header
  const colRound = PAD + 86;
  const colOpp = PAD + 108;
  const colResult = 470;
  const colScore = 792;
  const colBiggies = 922;
  const colNet = W - PAD;
  ctx.font = font(800, 19);
  ctx.fillStyle = '#7c7365';
  ctx.textAlign = 'right';
  ctx.fillText('ROUND', colRound, tableTop);
  ctx.textAlign = 'left';
  ctx.fillText('OPPONENT', colOpp, tableTop);
  ctx.textAlign = 'center';
  ctx.fillText('RESULT', colResult, tableTop);
  ctx.textAlign = 'right';
  ctx.fillText('SCORE', colScore, tableTop);
  ctx.fillText('BIGGIES', colBiggies, tableTop);
  ctx.fillText('NET', colNet, tableTop);
  ctx.strokeStyle = '#e3dccb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, tableTop + 14);
  ctx.lineTo(W - PAD, tableTop + 14);
  ctx.stroke();

  // Rows
  let runningNet = 0;
  rows.forEach((r, i) => {
    const y = tableTop + tableHeaderH + i * ROW_H + 36;
    ctx.strokeStyle = '#f0ead9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, y + 20);
    ctx.lineTo(W - PAD, y + 20);
    ctx.stroke();

    ctx.font = font(700, 26);
    ctx.fillStyle = '#6f675a';
    ctx.textAlign = 'right';
    ctx.fillText(String(r.round), colRound, y);

    const oppText = r.opponent === ', ' ? ', ' : `@${r.opponent}`;
    fitSize(oppText, colResult - colOpp - 86, 27, 600);
    ctx.fillStyle = '#231f1a';
    ctx.textAlign = 'left';
    ctx.fillText(oppText, colOpp, y);

    // Result pill
    const pill = { W: 'Won', L: 'Lost', D: 'Drew', live: 'Live', pending: ', ' }[r.result];
    const pillStyle = {
      W: ['#dcf2d3', '#1e6b34'],
      L: ['#f8d7d7', '#9c2b2b'],
      D: ['#ece7da', '#6f675a'],
      live: ['#d9ebf7', '#12507a'],
      pending: null,
    }[r.result];
    if (pillStyle && pill !== ', ') {
      ctx.font = font(800, 21);
      const pw = ctx.measureText(pill).width + 28;
      roundRectPath(ctx, colResult - pw / 2, y - 24, pw, 34, 8);
      ctx.fillStyle = pillStyle[0];
      ctx.fill();
      ctx.fillStyle = pillStyle[1];
      ctx.textAlign = 'center';
      ctx.fillText(pill, colResult, y);
    } else {
      ctx.font = font(600, 24);
      ctx.fillStyle = '#a39a86';
      ctx.textAlign = 'center';
      ctx.fillText(', ', colResult, y);
    }

    // Score (own-opp + spread)
    ctx.textAlign = 'right';
    if (r.scoreOwn !== null && r.scoreOpp !== null) {
      const spread = r.scoreOwn - r.scoreOpp;
      const spreadTxt = ` (${spread > 0 ? '+' : ''}${spread})`;
      const scoreTxt = `${r.scoreOwn}-${r.scoreOpp}`;
      ctx.font = font(700, 27);
      const scoreW = ctx.measureText(scoreTxt).width;
      const spreadW = ctx.measureText(spreadTxt).width;
      ctx.fillStyle = '#231f1a';
      ctx.fillText(scoreTxt, colScore - spreadW, y);
      ctx.fillStyle = spread > 0 ? '#1e7a34' : spread < 0 ? '#b02a3d' : '#6f675a';
      ctx.fillText(spreadTxt, colScore, y);
    } else {
      ctx.font = font(600, 24);
      ctx.fillStyle = '#a39a86';
      ctx.fillText(', ', colScore, y);
    }

    // Biggies + running net
    const hasBiggies = r.biggiesOwn !== null && r.biggiesOpp !== null;
    if (hasBiggies) runningNet += (r.biggiesOwn as number) - (r.biggiesOpp as number);
    ctx.font = font(700, 27);
    ctx.fillStyle = '#231f1a';
    ctx.fillText(hasBiggies ? `${r.biggiesOwn}-${r.biggiesOpp}` : ', ', colBiggies, y);
    ctx.fillStyle = !hasBiggies ? '#a39a86' : runningNet > 0 ? '#1e7a34' : runningNet < 0 ? '#b02a3d' : '#6f675a';
    ctx.fillText(hasBiggies ? `${runningNet > 0 ? '+' : ''}${runningNet}` : ', ', colNet, y);
  });

  // Averages line
  const played = rows.filter((r) => r.scoreOwn !== null && r.scoreOpp !== null);
  ctx.font = font(400, 23);
  ctx.fillStyle = '#6f675a';
  ctx.textAlign = 'left';
  const avgTxt =
    played.length > 0
      ? `Average score ${(played.reduce((s, r) => s + (r.scoreOwn as number), 0) / played.length).toFixed(2)}, average opponent score ${(played.reduce((s, r) => s + (r.scoreOpp as number), 0) / played.length).toFixed(2)}, over ${played.length} ${played.length === 1 ? 'game' : 'games'}.`
      : 'No games played yet.';
  fitSize(avgTxt, W - PAD * 2, 23, 400);
  ctx.fillText(avgTxt, PAD, avgY);

  // Divider + brief financials (no prose)
  ctx.strokeStyle = '#eee5d3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, dividerY);
  ctx.lineTo(W - PAD, dividerY);
  ctx.stroke();

  ctx.textAlign = 'left';
  if (model.net.kind === 'final') {
    ctx.font = font(800, 20);
    ctx.fillStyle = '#8a5a00';
    ctx.fillText('NET RESULT', PAD, finLabelY);
    ctx.font = font(900, 68);
    ctx.fillStyle = '#231f1a';
    ctx.fillText(fmtNaira(model.net.amountKobo), PAD, finAmountY);
    ctx.font = font(700, 29);
    ctx.fillStyle = '#231f1a';
    const dir =
      model.net.amountKobo === 0
        ? 'Nothing moves, stake and Biggies cancel out.'
        : `@${model.net.receiver} receives from @${model.net.payer}`;
    fitSize(dir, W - PAD * 2, 29, 700);
    ctx.fillText(dir, PAD, finDirY);
  } else if (model.net.kind === 'live') {
    ctx.font = font(800, 20);
    ctx.fillStyle = '#8a5a00';
    ctx.fillText('BIGGIE BALANCE SO FAR', PAD, finLabelY);
    ctx.font = font(900, 52);
    ctx.fillStyle = '#231f1a';
    ctx.fillText(fmtNaira(model.net.amountKobo), PAD, finAmountY);
    ctx.font = font(700, 29);
    const dir =
      model.net.amountKobo === 0
        ? 'Level, no Biggie money has moved yet.'
        : `from @${model.net.trailer} to @${model.net.leader} so far`;
    fitSize(dir, W - PAD * 2, 29, 700);
    ctx.fillText(dir, PAD, finDirY);
  } else {
    ctx.font = font(800, 20);
    ctx.fillStyle = '#8a5a00';
    ctx.fillText('FINANCIALS', PAD, finLabelY);
    fitSize(model.net.message, W - PAD * 2, 30, 700);
    ctx.fillStyle = '#231f1a';
    ctx.fillText(model.net.message, PAD, finMsgY);
  }

  // Footer strip
  ctx.font = font(400, 19);
  ctx.fillStyle = '#a39a86';
  ctx.textAlign = 'left';
  const dateTxt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  ctx.fillText(dateTxt, PAD, H - 26);
  const urlTxt = `koalas.lol${model.boutUrlPath}`;
  ctx.textAlign = 'right';
  ctx.fillText(urlTxt, W - PAD, H - 26);
}

/** Build the VegasScorecardModel for a mobile player + leaderboard data (port of web handleExport). */
export function buildVegasScorecardModel(player: VegasPlayer, data: LeaderboardData): VegasScorecardModel {
  const kindLabels: Record<string, string> = { swiss: 'Swiss', round_robin: 'Round robin', arena: 'Arena' };
  const challengeLabels: Record<string, string> = {
    void: 'Void',
    single: 'Single',
    double: 'Double challenge',
    five: '5-point',
    ten: '10-point',
    triple: 'Triple',
  };
  const statusWord =
    data.tournament.status === 'final' || data.tournament.status === 'archived'
      ? 'Final standings'
      : data.tournament.status === 'live'
        ? 'Live now'
        : data.tournament.status;
  const playedRounds = player.rounds.filter((r) => r.result !== 'pending');
  return {
    playerName: player.firstName,
    subjectHandle: player.handle,
    opponentHandle: '',
    stateLine: `${data.tournament.name} · ${statusWord} · ${playedRounds.length} ${playedRounds.length === 1 ? 'game' : 'games'} played`,
    description: null,
    gamesWonOwn: player.wins,
    gamesWonOpp: player.losses,
    stakeKobo: 0,
    biggieValueKobo: 0,
    totalsOwn: player.biggiesWon,
    totalsOpp: player.biggiesConceded,
    rows: player.rounds.map((r) => ({
      round: r.round,
      opponent: r.opponentHandle ?? ', ',
      result: r.result,
      scoreOwn: r.scoreOwn,
      scoreOpp: r.scoreOpp,
      biggiesOwn: r.biggiesOwn,
      biggiesOpp: r.biggiesOpp,
    })),
    categoryRows: player.categories.map((c) => ({ label: c.label, own: c.own, opp: c.opp })),
    termsRows: [
      ['Format', `${kindLabels[data.tournament.kind] ?? data.tournament.kind} · ${data.tournament.totalRounds} rounds`],
      ['Clock', `${data.rules.minutesPerSide} min`],
      ['Dictionary', data.rules.dictionary],
      ['Challenge', challengeLabels[data.rules.challengeRule] ?? data.rules.challengeRule],
      ['Rated games', data.rules.rated ? 'Yes' : 'No'],
      ['Vegas scoring', 'On, every table game'],
    ],
    termsNote: 'Biggies are tracked automatically in every table game. Tournament standings remain score-based.',
    termsVersion: null,
    boutUrlPath: `/tournaments/${data.tournament.slug}`,
    net: { kind: 'none', message: 'Scoring only · No stake agreed' },
  };
}

// ---- Export presentation -------------------------------------------------------
// downloadVegasScorecard(model) is invoked from the Biggies modal footer. It
// hands the model to a listener registered by the modal (see
// setVegasScorecardExportListener); the listener renders the PNG in a modal
// via react-native-canvas and shows it with a "Done" pressable.

type VegasScorecardExportListener = (model: VegasScorecardModel) => void;
let vegasScorecardExportListener: VegasScorecardExportListener | null = null;

/** Register (or clear) the listener that presents an exported scorecard PNG. */
export function setVegasScorecardExportListener(listener: VegasScorecardExportListener | null): void {
  vegasScorecardExportListener = listener;
}

/** Trigger the export flow: present the scorecard PNG for this model. */
export function downloadVegasScorecard(model: VegasScorecardModel): void {
  vegasScorecardExportListener?.(model);
}
