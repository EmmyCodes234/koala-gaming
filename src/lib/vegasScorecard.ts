/**
 * Shared Vegas scoring types + the branded cumulative scorecard document.
 * Per-player scorecard in the manual/Woogles style: round-by-round rows from
 * the subject player's perspective, then money, category totals, and terms.
 * Pure and dependency-free so it can run in the browser (exports), in API
 * routes (term validation), and on the server (archived scorecard pages).
 */

export interface VegasTerms {
  stakeKobo: number;
  biggieValueKobo: number;
  bestOf: number;
  gamesRequiredToWin: number;
}

/** Validate client-supplied Vegas series terms. Null = absent, "invalid" = malformed. */
export function parseVegasTerms(raw: unknown): VegasTerms | null | "invalid" {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object") return "invalid";
  const r = raw as Record<string, unknown>;
  const bestOf = r.bestOf;
  const stakeKobo = r.stakeKobo;
  const biggieValueKobo = r.biggieValueKobo;
  if (
    typeof bestOf !== "number" ||
    !Number.isInteger(bestOf) ||
    bestOf < 1 ||
    bestOf > 15 ||
    bestOf % 2 === 0 ||
    typeof stakeKobo !== "number" ||
    !Number.isInteger(stakeKobo) ||
    stakeKobo < 0 ||
    stakeKobo > 1_000_000_000 ||
    typeof biggieValueKobo !== "number" ||
    !Number.isInteger(biggieValueKobo) ||
    biggieValueKobo < 0 ||
    biggieValueKobo > 1_000_000_000
  ) {
    return "invalid";
  }
  return { bestOf, gamesRequiredToWin: (bestOf + 1) / 2, stakeKobo, biggieValueKobo };
}

export const BIGGIE_META: { key: string; label: string; short: string }[] = [
  { key: "J", label: "J tile", short: "J" },
  { key: "K", label: "K tile", short: "K" },
  { key: "Q", label: "Q tile", short: "Q" },
  { key: "X", label: "X tile", short: "X" },
  { key: "Z", label: "Z tile", short: "Z" },
  { key: "FIRST_BLANK", label: "First blank", short: "Blank 1" },
  { key: "SECOND_BLANK", label: "Second blank", short: "Blank 2" },
  { key: "FIRST_BINGO", label: "First bingo", short: "Bingo 1" },
  { key: "SECOND_BINGO", label: "Second bingo", short: "Bingo 2" },
];

export function biggieResolutionLabel(resolutionType: string, sourceTurn?: number): string {
  switch (resolutionType) {
    case "PLAYED":
      return sourceTurn ? `Played · Turn ${sourceTurn}` : "Played";
    case "REMAINING_ON_RACK":
      return "Rack at game end";
    case "FORFEIT_RESOLUTION":
      return "Forfeit award";
    default:
      return resolutionType.replace(/_/g, " ").toLowerCase();
  }
}

export interface VegasScorecardRow {
  round: number;
  opponent: string;
  result: "W" | "L" | "D" | "live" | "pending";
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
    | { kind: "final"; amountKobo: number; receiver: string; payer: string; winner: string; loser: string }
    | { kind: "live"; amountKobo: number; leader: string; trailer: string }
    | { kind: "none"; message: string };
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

export interface VegasSettlement {
  gamesDiff: number;
  biggieDiff: number;
  /** Signed amount owed to player 0 from player 1 (negative reverses direction). */
  stakeToPlayerZeroKobo: number;
  biggieToPlayerZeroKobo: number;
  netToPlayerZeroKobo: number;
  winnerIdx: 0 | 1 | null;
  stakeToWinnerKobo: number;
  biggieToWinnerKobo: number;
  netToWinnerKobo: number;
}

/**
 * Final Vegas settlement. The stake is charged per game: each player stakes
 * `stakePerGameKobo` on every game, so a game win nets one stake from the
 * opponent and a loss offsets it. Drawn games net zero stake money.
 */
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

const CSS = `*{box-sizing:border-box}body{margin:0;background:#f3efe6;font-family:Allo,system-ui,-apple-system,"Segoe UI",sans-serif;color:#231f1a}
.wrap{max-width:780px;margin:0 auto;padding:28px 16px 44px}
.card{background:#fff;border:1px solid #e3dccb;border-radius:14px;overflow:hidden}
.hero{background:radial-gradient(120% 120% at 85% 0%,rgba(245,184,0,.18) 0%,transparent 55%),#12352b;color:#f5f3ee;padding:28px 28px 24px}
.wordmark{font-size:30px;font-weight:900;letter-spacing:-.02em;line-height:1}
.wordmark .dot{color:#f5b800}
.kicker{margin-top:12px;font-size:11px;font-weight:800;letter-spacing:.22em;color:#f5c642}
.hero h1{font-size:27px;line-height:1.15;margin:8px 0 0}
.hero .sub{color:rgba(245,243,238,.75);font-size:14px;line-height:1.55;margin-top:6px}
.hero .score{margin-top:16px;font-size:15px;font-weight:700}
section{padding:22px 28px;border-top:1px solid #eee5d3}
h2{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#8a5a00;margin:0 0 14px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#7c7365;padding:8px;border-bottom:2px solid #e3dccb}
td{padding:8px;border-bottom:1px solid #f0ead9;vertical-align:middle}
td.num,th.num{text-align:right}
.num{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}
tr.total td{border-bottom:none;border-top:2px solid #e3dccb;font-weight:800}
.sub{display:block;font-size:12px;font-weight:400;color:#8a8072;margin-top:2px}
.netlabel{font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#7c7365}
.netamt{font-size:42px;font-weight:900;line-height:1.05;margin-top:4px;font-variant-numeric:tabular-nums}
.netamt.small{font-size:28px}
.netdir{font-size:15px;font-weight:700;margin-top:4px}
.split{height:8px;border-radius:99px;overflow:hidden;display:flex;background:#e03e52;margin-top:10px}
.split>div{background:#229968}
.splitlabels{display:flex;justify-content:space-between;font-size:11px;font-weight:600;color:#7c7365;margin-top:5px;font-variant-numeric:tabular-nums}
.bigscore{font-size:34px;font-weight:900;font-variant-numeric:tabular-nums}
.muted{color:#6f675a;font-size:13.5px;line-height:1.6}
.pill{display:inline-block;padding:2px 9px;border-radius:6px;font-size:11px;font-weight:800;white-space:nowrap}
.pill.win{background:#dcf2d3;color:#1e6b34}
.pill.loss{background:#f8d7d7;color:#9c2b2b}
.pill.draw{background:#ece7da;color:#6f675a}
.pill.livep{background:#d9ebf7;color:#12507a}
.pill.pend{background:#f3efe6;color:#a39a86}
.pos{color:#1e7a34;font-weight:700}
.neg{color:#b02a3d;font-weight:700}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:14px}
.terms dt{font-size:12px;font-weight:700;color:#7c7365}
.terms dd{margin:2px 0 0;font-weight:700}
.footer{padding:16px 28px;background:#fbf9f4;color:#8a8072;font-size:12px;line-height:1.65;border-top:1px solid #eee5d3}
@media print{body{background:#fff}.wrap{padding:0}.card{border:none;border-radius:0}}`;

/**
 * Render the branded per-player scorecard. "document" = standalone HTML file
 * for download; "fragment" = style + card markup for embedding in a page
 * (the archived-scorecard route).
 */
export function buildVegasScorecardHtml(model: VegasScorecardModel, mode: "document" | "fragment" = "document"): string {
  const diff = model.totalsOwn - model.totalsOpp;
  const totalAwards = model.totalsOwn + model.totalsOpp;
  const leader = diff > 0 ? model.subjectHandle : model.opponentHandle;
  const trailer = diff > 0 ? model.opponentHandle : model.subjectHandle;

  const netBlock =
    model.net.kind === "final"
      ? `<div class="netlabel">Net result</div><div class="netamt">${fmtNaira(model.net.amountKobo)}</div><div class="netdir">${model.net.amountKobo === 0 ? "Nothing moves, the stake and Biggies cancel out." : `@${esc(model.net.receiver)} receives from @${esc(model.net.payer)}`}</div>`
      : model.net.kind === "live"
        ? `<div class="netlabel">Biggie balance so far</div><div class="netamt small">${fmtNaira(model.net.amountKobo)}</div><div class="netdir">${model.net.amountKobo === 0 ? "Level, no Biggie money has moved yet." : `from @${esc(model.net.trailer)} to @${esc(model.net.leader)} so far`}</div>`
        : `<p class="muted">${esc(model.net.message)}</p>`;

  const biggieToWinnerKobo =
    model.net.kind === "final" ? (model.net.winner === model.subjectHandle ? diff : -diff) * model.biggieValueKobo : 0;
  const stakeToWinnerKobo =
    model.net.kind === "final"
      ? ((model.gamesWonOwn - model.gamesWonOpp) * model.stakeKobo) *
        (model.net.winner === model.subjectHandle ? 1 : -1)
      : 0;
  const stakeDirection =
    stakeToWinnerKobo > 0
      ? `from @${esc(model.net.kind === "final" ? model.net.loser : "")} to @${esc(model.net.kind === "final" ? model.net.winner : "")}`
      : stakeToWinnerKobo < 0
        ? `from @${esc(model.net.kind === "final" ? model.net.winner : "")} to @${esc(model.net.kind === "final" ? model.net.loser : "")}`
        : `Level at ${model.gamesWonOwn}-${model.gamesWonOpp}`;
  const moneyRows =
    model.net.kind === "final"
      ? `<tr><td>Game stakes<span class="sub">${model.gamesWonOwn}-${model.gamesWonOpp} at ${fmtNaira(model.stakeKobo)} per game · ${stakeDirection}</span></td><td class="num">${fmtNaira(Math.abs(stakeToWinnerKobo))}</td></tr>
<tr><td>Biggies advantage<span class="sub">${diff === 0 ? `Level at ${model.totalsOwn}-${model.totalsOpp}` : `${Math.abs(diff)} × ${fmtNaira(model.biggieValueKobo)} · ${biggieToWinnerKobo > 0 ? `from @${esc(model.net.loser)} to @${esc(model.net.winner)}` : `from @${esc(model.net.winner)} to @${esc(model.net.loser)}`}`}</span></td><td class="num">${fmtNaira(Math.abs(biggieToWinnerKobo))}</td></tr>
`
      : model.stakeKobo === 0 && model.biggieValueKobo === 0
        ? `<tr><td>Stake per game, each player</td><td class="num">No stake agreed</td></tr>
<tr><td>Biggies so far (all games)</td><td class="num">${model.totalsOwn}-${model.totalsOpp}</td></tr>`
        : `<tr><td>Stake per game, each player</td><td class="num">${fmtNaira(model.stakeKobo)}</td></tr>
<tr><td>Each Biggie</td><td class="num">${fmtNaira(model.biggieValueKobo)}</td></tr>
<tr><td>Biggies so far (all games)</td><td class="num">${model.totalsOwn}-${model.totalsOpp}</td></tr>`;

  const pillFor = (r: VegasScorecardRow) => {
    switch (r.result) {
      case "W":
        return `<span class="pill win">Won</span>`;
      case "L":
        return `<span class="pill loss">Lost</span>`;
      case "D":
        return `<span class="pill draw">Drew</span>`;
      case "live":
        return `<span class="pill livep">Live</span>`;
      default:
        return `<span class="pill pend">, </span>`;
    }
  };

  let runningNet = 0;
  const scoreRows = model.rows
    .map((r) => {
      const hasScore = r.scoreOwn !== null && r.scoreOpp !== null;
      const spread = hasScore ? (r.scoreOwn as number) - (r.scoreOpp as number) : null;
      const spreadTxt =
        spread === null ? "" : ` <span class="${spread > 0 ? "pos" : spread < 0 ? "neg" : ""}">(${spread > 0 ? "+" : ""}${spread})</span>`;
      const hasBiggies = r.biggiesOwn !== null && r.biggiesOpp !== null;
      if (hasBiggies) runningNet += (r.biggiesOwn as number) - (r.biggiesOpp as number);
      const netTxt = hasBiggies ? `${runningNet > 0 ? "+" : ""}${runningNet}` : ", ";
      return `<tr><td class="num">${r.round}</td><td>${r.opponent === ", " ? ", " : `@${esc(r.opponent)}`}</td><td>${pillFor(r)}</td><td class="num">${hasScore ? `${r.scoreOwn}-${r.scoreOpp}${spreadTxt}` : ", "}</td><td class="num">${hasBiggies ? `${r.biggiesOwn}-${r.biggiesOpp}` : ", "}</td><td class="num">${netTxt}</td></tr>`;
    })
    .join("");

  const playedRows = model.rows.filter((r) => r.scoreOwn !== null && r.scoreOpp !== null);
  const avgOwn = playedRows.length > 0 ? playedRows.reduce((s, r) => s + (r.scoreOwn as number), 0) / playedRows.length : null;
  const avgOpp = playedRows.length > 0 ? playedRows.reduce((s, r) => s + (r.scoreOpp as number), 0) / playedRows.length : null;
  const roundsPlayed = model.rows.filter((r) => r.result !== "pending").length;
  const avgLine =
    avgOwn !== null && avgOpp !== null
      ? `Average score ${avgOwn.toFixed(2)}, average opponent score ${avgOpp.toFixed(2)}, over ${playedRows.length} ${playedRows.length === 1 ? "game" : "games"}.`
      : "No games played yet.";

  const categoryRows = model.categoryRows
    .map(({ label, own, opp }) => `<tr><td>${esc(label)}</td><td class="num">${own}</td><td class="num">${opp}</td></tr>`)
    .join("");

  const termsRows = model.termsRows.map(([dt, dd]) => `<div><dt>${esc(dt)}</dt><dd>${esc(dd)}</dd></div>`).join("");

  const bodyInner = `<div class="wrap"><div class="card">
<div class="hero">
<div class="wordmark">Koala<span class="dot">.</span></div>
<h1>${esc(model.playerName)}’s scorecard</h1>
<div class="sub">${esc(model.stateLine)}</div>
${model.description ? `<div class="sub">${esc(model.description)}</div>` : ""}
</div>
<section><h2>${esc(model.playerName)}, rounds 1 to ${roundsPlayed}</h2>
<table><tr><th class="num">Round</th><th>Opponent</th><th>Result</th><th class="num">Score</th><th class="num">Biggies</th><th class="num">Net</th></tr>${scoreRows}</table>
<p class="muted" style="margin-top:10px">${esc(avgLine)}</p></section>
<section><h2>Money, as agreed</h2>${netBlock}
<table style="margin-top:14px">${moneyRows}</table>
<p class="muted" style="margin-top:12px">Koala records the terms and counts the Biggies. Koala does not hold, move, or guarantee stake money, players settle between themselves.</p></section>
<section><h2>Biggies by category</h2>
${totalAwards === 0 ? `<p class="muted">No Biggies awarded yet.</p>` : ""}
<table style="margin-top:4px"><tr><th>Category</th><th class="num">@${esc(model.subjectHandle)}</th><th class="num">${model.opponentHandle ? `@${esc(model.opponentHandle)}` : "Opponents"}</th></tr>${categoryRows}<tr class="total"><td>Total</td><td class="num">${model.totalsOwn}</td><td class="num">${model.totalsOpp}</td></tr></table></section>
<section><h2>Agreed terms</h2>
<dl class="terms">${termsRows}</dl>
<p class="muted" style="margin-top:12px">${esc(model.termsNote)}${model.termsVersion ? ` Terms version ${model.termsVersion}.` : ""}</p></section>
<div class="footer">Generated ${esc(new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date()))} · koalas.lol${esc(model.boutUrlPath)}<br>Koala Vegas calculates the conditions both players agree to and the Biggies advantage from the games themselves. Koala never holds stakes, moves money, or guarantees settlement between players.</div>
</div></div>`;

  if (mode === "fragment") {
    return `<style>${CSS}</style>${bodyInner}`;
  }
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(model.playerName)}’s Vegas scorecard, Koala</title>
<style>${CSS}</style></head>
<body>${bodyInner}</body></html>`;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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
 * one averages line, then brief financials. No prose. Triggers download.
 */
export function downloadVegasScorecard(model: VegasScorecardModel): void {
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
  const H = model.net.kind === "none" ? finMsgY + 58 : finDirY + 58;

  const canvas = document.createElement("canvas");
  const scale = 2;
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);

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
  ctx.fillStyle = "#f3efe6";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, HERO_H);
  ctx.clip();
  ctx.fillStyle = "#12352b";
  ctx.fillRect(0, 0, W, HERO_H);
  const grad = ctx.createRadialGradient(W * 0.88, 0, 40, W * 0.88, 0, 560);
  grad.addColorStop(0, "rgba(245,184,0,0.20)");
  grad.addColorStop(1, "rgba(245,184,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, HERO_H);
  ctx.restore();

  // Wordmark (text only)
  ctx.font = font(900, 52);
  ctx.fillStyle = "#f5f3ee";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Koala", PAD, 82);
  const wordmarkW = ctx.measureText("Koala").width;
  ctx.fillStyle = "#f5b800";
  ctx.fillText(".", PAD + wordmarkW, 82);

  // Title + state line
  const title = `${model.playerName}’s scorecard`;
  fitSize(title, W - PAD * 2, 46, 800);
  ctx.fillStyle = "#f5f3ee";
  ctx.fillText(title, PAD, 146);
  fitSize(model.stateLine, W - PAD * 2, 26, 400);
  ctx.fillStyle = "rgba(245,243,238,0.75)";
  ctx.fillText(model.stateLine, PAD, 186);

  // Table header
  const colRound = PAD + 86;
  const colOpp = PAD + 108;
  const colResult = 470;
  const colScore = 792;
  const colBiggies = 922;
  const colNet = W - PAD;
  ctx.font = font(800, 19);
  ctx.fillStyle = "#7c7365";
  ctx.textAlign = "right";
  ctx.fillText("ROUND", colRound, tableTop);
  ctx.textAlign = "left";
  ctx.fillText("OPPONENT", colOpp, tableTop);
  ctx.textAlign = "center";
  ctx.fillText("RESULT", colResult, tableTop);
  ctx.textAlign = "right";
  ctx.fillText("SCORE", colScore, tableTop);
  ctx.fillText("BIGGIES", colBiggies, tableTop);
  ctx.fillText("NET", colNet, tableTop);
  ctx.strokeStyle = "#e3dccb";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, tableTop + 14);
  ctx.lineTo(W - PAD, tableTop + 14);
  ctx.stroke();

  // Rows
  let runningNet = 0;
  rows.forEach((r, i) => {
    const y = tableTop + tableHeaderH + i * ROW_H + 36;
    ctx.strokeStyle = "#f0ead9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, y + 20);
    ctx.lineTo(W - PAD, y + 20);
    ctx.stroke();

    ctx.font = font(700, 26);
    ctx.fillStyle = "#6f675a";
    ctx.textAlign = "right";
    ctx.fillText(String(r.round), colRound, y);

    const oppText = r.opponent === ", " ? ", " : `@${r.opponent}`;
    fitSize(oppText, colResult - colOpp - 86, 27, 600);
    ctx.fillStyle = "#231f1a";
    ctx.textAlign = "left";
    ctx.fillText(oppText, colOpp, y);

    // Result pill
    const pill = { W: "Won", L: "Lost", D: "Drew", live: "Live", pending: ", " }[r.result];
    const pillStyle = {
      W: ["#dcf2d3", "#1e6b34"],
      L: ["#f8d7d7", "#9c2b2b"],
      D: ["#ece7da", "#6f675a"],
      live: ["#d9ebf7", "#12507a"],
      pending: null,
    }[r.result];
    if (pillStyle && pill !== ", ") {
      ctx.font = font(800, 21);
      const pw = ctx.measureText(pill).width + 28;
      roundRectPath(ctx, colResult - pw / 2, y - 24, pw, 34, 8);
      ctx.fillStyle = pillStyle[0];
      ctx.fill();
      ctx.fillStyle = pillStyle[1];
      ctx.textAlign = "center";
      ctx.fillText(pill, colResult, y);
    } else {
      ctx.font = font(600, 24);
      ctx.fillStyle = "#a39a86";
      ctx.textAlign = "center";
      ctx.fillText(", ", colResult, y);
    }

    // Score (own-opp + spread)
    ctx.textAlign = "right";
    if (r.scoreOwn !== null && r.scoreOpp !== null) {
      const spread = r.scoreOwn - r.scoreOpp;
      const spreadTxt = ` (${spread > 0 ? "+" : ""}${spread})`;
      const scoreTxt = `${r.scoreOwn}-${r.scoreOpp}`;
      ctx.font = font(700, 27);
      const scoreW = ctx.measureText(scoreTxt).width;
      const spreadW = ctx.measureText(spreadTxt).width;
      ctx.fillStyle = "#231f1a";
      ctx.fillText(scoreTxt, colScore - spreadW, y);
      ctx.fillStyle = spread > 0 ? "#1e7a34" : spread < 0 ? "#b02a3d" : "#6f675a";
      ctx.fillText(spreadTxt, colScore, y);
    } else {
      ctx.font = font(600, 24);
      ctx.fillStyle = "#a39a86";
      ctx.fillText(", ", colScore, y);
    }

    // Biggies + running net
    const hasBiggies = r.biggiesOwn !== null && r.biggiesOpp !== null;
    if (hasBiggies) runningNet += (r.biggiesOwn as number) - (r.biggiesOpp as number);
    ctx.font = font(700, 27);
    ctx.fillStyle = "#231f1a";
    ctx.fillText(hasBiggies ? `${r.biggiesOwn}-${r.biggiesOpp}` : ", ", colBiggies, y);
    ctx.fillStyle = !hasBiggies ? "#a39a86" : runningNet > 0 ? "#1e7a34" : runningNet < 0 ? "#b02a3d" : "#6f675a";
    ctx.fillText(hasBiggies ? `${runningNet > 0 ? "+" : ""}${runningNet}` : ", ", colNet, y);
  });

  // Averages line
  const played = rows.filter((r) => r.scoreOwn !== null && r.scoreOpp !== null);
  ctx.font = font(400, 23);
  ctx.fillStyle = "#6f675a";
  ctx.textAlign = "left";
  const avgTxt =
    played.length > 0
      ? `Average score ${(played.reduce((s, r) => s + (r.scoreOwn as number), 0) / played.length).toFixed(2)}, average opponent score ${(played.reduce((s, r) => s + (r.scoreOpp as number), 0) / played.length).toFixed(2)}, over ${played.length} ${played.length === 1 ? "game" : "games"}.`
      : "No games played yet.";
  fitSize(avgTxt, W - PAD * 2, 23, 400);
  ctx.fillText(avgTxt, PAD, avgY);

  // Divider + brief financials (no prose)
  ctx.strokeStyle = "#eee5d3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, dividerY);
  ctx.lineTo(W - PAD, dividerY);
  ctx.stroke();

  ctx.textAlign = "left";
  if (model.net.kind === "final") {
    ctx.font = font(800, 20);
    ctx.fillStyle = "#8a5a00";
    ctx.fillText("NET RESULT", PAD, finLabelY);
    ctx.font = font(900, 68);
    ctx.fillStyle = "#231f1a";
    ctx.fillText(fmtNaira(model.net.amountKobo), PAD, finAmountY);
    ctx.font = font(700, 29);
    ctx.fillStyle = "#231f1a";
    const dir =
      model.net.amountKobo === 0
        ? "Nothing moves, stake and Biggies cancel out."
        : `@${model.net.receiver} receives from @${model.net.payer}`;
    fitSize(dir, W - PAD * 2, 29, 700);
    ctx.fillText(dir, PAD, finDirY);
  } else if (model.net.kind === "live") {
    ctx.font = font(800, 20);
    ctx.fillStyle = "#8a5a00";
    ctx.fillText("BIGGIE BALANCE SO FAR", PAD, finLabelY);
    ctx.font = font(900, 52);
    ctx.fillStyle = "#231f1a";
    ctx.fillText(fmtNaira(model.net.amountKobo), PAD, finAmountY);
    ctx.font = font(700, 29);
    const dir =
      model.net.amountKobo === 0
        ? "Level, no Biggie money has moved yet."
        : `from @${model.net.trailer} to @${model.net.leader} so far`;
    fitSize(dir, W - PAD * 2, 29, 700);
    ctx.fillText(dir, PAD, finDirY);
  } else {
    ctx.font = font(800, 20);
    ctx.fillStyle = "#8a5a00";
    ctx.fillText("FINANCIALS", PAD, finLabelY);
    fitSize(model.net.message, W - PAD * 2, 30, 700);
    ctx.fillStyle = "#231f1a";
    ctx.fillText(model.net.message, PAD, finMsgY);
  }

  // Footer strip
  ctx.font = font(400, 19);
  ctx.fillStyle = "#a39a86";
  ctx.textAlign = "left";
  const dateTxt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  ctx.fillText(dateTxt, PAD, H - 26);
  const urlTxt = `koalas.lol${model.boutUrlPath}`;
  ctx.textAlign = "right";
  ctx.fillText(urlTxt, W - PAD, H - 26);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `koala-vegas-scorecard-${model.boutUrlPath.split("/").pop() ?? "game"}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}
