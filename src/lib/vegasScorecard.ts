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
  const pctOwn = totalAwards > 0 ? (model.totalsOwn / totalAwards) * 100 : 0;
  const leader = diff > 0 ? model.subjectHandle : model.opponentHandle;
  const trailer = diff > 0 ? model.opponentHandle : model.subjectHandle;

  const netBlock =
    model.net.kind === "final"
      ? `<div class="netlabel">Net result</div><div class="netamt">${fmtNaira(model.net.amountKobo)}</div><div class="netdir">${model.net.amountKobo === 0 ? "Nothing moves — the stake and Biggies cancel out." : `@${esc(model.net.receiver)} receives from @${esc(model.net.payer)}`}</div>`
      : model.net.kind === "live"
        ? `<div class="netlabel">Biggie balance so far</div><div class="netamt small">${fmtNaira(model.net.amountKobo)}</div><div class="netdir">${model.net.amountKobo === 0 ? "Level — no Biggie money has moved yet." : `from @${esc(model.net.trailer)} to @${esc(model.net.leader)} so far`}</div>`
        : `<p class="muted">${esc(model.net.message)}</p>`;

  const biggieToWinnerKobo =
    model.net.kind === "final" ? (model.net.winner === model.subjectHandle ? diff : -diff) * model.biggieValueKobo : 0;
  const moneyRows =
    model.net.kind === "final"
      ? `<tr><td>Bout stake<span class="sub">from @${esc(model.net.loser)} to @${esc(model.net.winner)}</span></td><td class="num">${fmtNaira(model.stakeKobo)}</td></tr>
<tr><td>Biggies advantage<span class="sub">${diff === 0 ? `Level at ${model.totalsOwn}–${model.totalsOpp}` : `${Math.abs(diff)} × ${fmtNaira(model.biggieValueKobo)} · ${biggieToWinnerKobo > 0 ? `from @${esc(model.net.loser)} to @${esc(model.net.winner)}` : `from @${esc(model.net.winner)} to @${esc(model.net.loser)}`}`}</span></td><td class="num">${fmtNaira(Math.abs(biggieToWinnerKobo))}</td></tr>
<tr class="total"><td>Total</td><td class="num">${fmtNaira(model.net.amountKobo)}</td></tr>`
      : `<tr><td>Stake, each player</td><td class="num">${fmtNaira(model.stakeKobo)}</td></tr>
<tr><td>Each Biggie</td><td class="num">${fmtNaira(model.biggieValueKobo)}</td></tr>
<tr><td>Biggies so far (all games)</td><td class="num">${model.totalsOwn}–${model.totalsOpp}</td></tr>`;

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
        return `<span class="pill pend">—</span>`;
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
      const netTxt = hasBiggies ? `${runningNet > 0 ? "+" : ""}${runningNet}` : "—";
      return `<tr><td class="num">${r.round}</td><td>@${esc(r.opponent)}</td><td>${pillFor(r)}</td><td class="num">${hasScore ? `${r.scoreOwn}–${r.scoreOpp}${spreadTxt}` : "—"}</td><td class="num">${hasBiggies ? `${r.biggiesOwn}–${r.biggiesOpp}` : "—"}</td><td class="num">${netTxt}</td></tr>`;
    })
    .join("");

  const playedRows = model.rows.filter((r) => r.scoreOwn !== null && r.scoreOpp !== null);
  const avgOwn = playedRows.length > 0 ? playedRows.reduce((s, r) => s + (r.scoreOwn as number), 0) / playedRows.length : null;
  const avgOpp = playedRows.length > 0 ? playedRows.reduce((s, r) => s + (r.scoreOpp as number), 0) / playedRows.length : null;
  const roundsPlayed = model.rows.filter((r) => r.result !== "pending").length;
  const avgLine =
    avgOwn !== null && avgOpp !== null
      ? `Average score ${avgOwn.toFixed(2)}, average opponent score ${avgOpp.toFixed(2)}, over ${playedRows.length} ${playedRows.length === 1 ? "game" : "games"}. Biggies won ${model.totalsOwn}–${model.totalsOpp} (net ${diff > 0 ? "+" : ""}${diff}).`
      : "No games played yet.";

  const categoryRows = model.categoryRows
    .map(({ label, own, opp }) => `<tr><td>${esc(label)}</td><td class="num">${own}</td><td class="num">${opp}</td></tr>`)
    .join("");

  const termsRows = model.termsRows.map(([dt, dd]) => `<div><dt>${esc(dt)}</dt><dd>${esc(dd)}</dd></div>`).join("");

  const bodyInner = `<div class="wrap"><div class="card">
<div class="hero">
<div class="wordmark">Koala<span class="dot">.</span></div>
<div class="kicker">Koala Vegas · Official scorecard</div>
<h1>${esc(model.playerName)}’s scorecard</h1>
<div class="sub">${esc(model.stateLine)}</div>
${model.description ? `<div class="sub">${esc(model.description)}</div>` : ""}
<div class="score">Games ${model.gamesWonOwn}–${model.gamesWonOpp} · Biggies ${model.totalsOwn}–${model.totalsOpp} vs @${esc(model.opponentHandle)}</div>
</div>
<section><h2>${esc(model.playerName)} — rounds 1 to ${roundsPlayed}</h2>
<table><tr><th class="num">Round</th><th>Opponent</th><th>Result</th><th class="num">Score</th><th class="num">Biggies</th><th class="num">Net</th></tr>${scoreRows}</table>
<p class="muted" style="margin-top:10px">${esc(avgLine)}</p></section>
<section><h2>Money, as agreed</h2>${netBlock}
<table style="margin-top:14px">${moneyRows}</table>
<p class="muted" style="margin-top:12px">Koala records the terms and counts the Biggies. Koala does not hold, move, or guarantee stake money — players settle between themselves.</p></section>
<section><h2>Biggies — bout-wide</h2>
<div class="bigscore">@${esc(model.subjectHandle)} ${model.totalsOwn}–${model.totalsOpp} @${esc(model.opponentHandle)}</div>
${totalAwards > 0 ? `<div class="split"><div style="width:${pctOwn.toFixed(1)}%"></div></div><div class="splitlabels"><span>${pctOwn.toFixed(1)}% · @${esc(model.subjectHandle)}</span><span>@${esc(model.opponentHandle)} · ${(100 - pctOwn).toFixed(1)}%</span></div><p class="muted" style="margin-top:8px">${diff === 0 ? "Level overall — no Biggie advantage." : `+${Math.abs(diff)} Biggies to @${esc(leader)}${model.biggieValueKobo > 0 ? ` · ${fmtNaira(Math.abs(diff) * model.biggieValueKobo)} advantage` : ""}`}</p>` : `<p class="muted">No Biggies awarded yet.</p>`}
<table style="margin-top:16px"><tr><th>Category</th><th class="num">@${esc(model.subjectHandle)}</th><th class="num">@${esc(model.opponentHandle)}</th></tr>${categoryRows}<tr class="total"><td>Total</td><td class="num">${model.totalsOwn}</td><td class="num">${model.totalsOpp}</td></tr></table></section>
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
<title>${esc(model.playerName)}’s Vegas scorecard — Koala</title>
<style>${CSS}</style></head>
<body>${bodyInner}</body></html>`;
}

/** Trigger a browser download of the standalone scorecard document. */
export function downloadVegasScorecard(model: VegasScorecardModel): void {
  const blob = new Blob([buildVegasScorecardHtml(model, "document")], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `koala-vegas-scorecard-${model.boutUrlPath.split("/").pop() ?? "game"}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
