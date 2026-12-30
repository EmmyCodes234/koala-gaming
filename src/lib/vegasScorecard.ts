/**
 * Shared Vegas scoring types + the branded cumulative scorecard document.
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

export interface VegasScorecardModel {
  title: string;
  stateLine: string;
  matchupLine?: string | null;
  description?: string | null;
  handle0: string;
  handle1: string;
  fullName0?: string | null;
  fullName1?: string | null;
  gamesWon: [number, number];
  stakeKobo: number;
  biggieValueKobo: number;
  totals: [number, number];
  categoryRows: { label: string; counts: [number, number] }[];
  games: {
    gameNumber: number;
    scoreLabel: string;
    winnerHandle: string | null;
    wonBy: [string, string];
  }[];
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
td{padding:8px;border-bottom:1px solid #f0ead9;vertical-align:top}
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
.terms{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:14px}
.terms dt{font-size:12px;font-weight:700;color:#7c7365}
.terms dd{margin:2px 0 0;font-weight:700}
.footer{padding:16px 28px;background:#fbf9f4;color:#8a8072;font-size:12px;line-height:1.65;border-top:1px solid #eee5d3}
@media print{body{background:#fff}.wrap{padding:0}.card{border:none;border-radius:0}}`;

/**
 * Render the branded cumulative scorecard. "document" = standalone HTML file
 * for download; "fragment" = style + card markup for embedding in a page
 * (the archived-scorecard route).
 */
export function buildVegasScorecardHtml(model: VegasScorecardModel, mode: "document" | "fragment" = "document"): string {
  const { handle0, handle1 } = model;
  const diff = model.totals[0] - model.totals[1];
  const totalAwards = model.totals[0] + model.totals[1];
  const pct0 = totalAwards > 0 ? (model.totals[0] / totalAwards) * 100 : 0;
  const leader = diff > 0 ? handle0 : handle1;
  const trailer = diff > 0 ? handle1 : handle0;
  const fullName = (name: string | null | undefined, handle: string) => (name && name !== handle ? ` (${esc(name)})` : "");

  const netBlock =
    model.net.kind === "final"
      ? `<div class="netlabel">Net result</div><div class="netamt">${fmtNaira(model.net.amountKobo)}</div><div class="netdir">${model.net.amountKobo === 0 ? "Nothing moves — the stake and Biggies cancel out." : `@${esc(model.net.receiver)} receives from @${esc(model.net.payer)}`}</div>`
      : model.net.kind === "live"
        ? `<div class="netlabel">Biggie balance so far</div><div class="netamt small">${fmtNaira(model.net.amountKobo)}</div><div class="netdir">${model.net.amountKobo === 0 ? "Level — no Biggie money has moved yet." : `from @${esc(model.net.trailer)} to @${esc(model.net.leader)} so far`}</div>`
        : `<p class="muted">${esc(model.net.message)}</p>`;

  const biggieToWinnerKobo =
    model.net.kind === "final" ? (model.net.winner === handle0 ? diff : -diff) * model.biggieValueKobo : 0;
  const moneyRows =
    model.net.kind === "final"
      ? `<tr><td>Bout stake<span class="sub">from @${esc(model.net.loser)} to @${esc(model.net.winner)}</span></td><td class="num">${fmtNaira(model.stakeKobo)}</td></tr>
<tr><td>Biggies advantage<span class="sub">${diff === 0 ? `Level at ${model.totals[0]}–${model.totals[1]}` : `${Math.abs(diff)} × ${fmtNaira(model.biggieValueKobo)} · ${biggieToWinnerKobo > 0 ? `from @${esc(model.net.loser)} to @${esc(model.net.winner)}` : `from @${esc(model.net.winner)} to @${esc(model.net.loser)}`}`}</span></td><td class="num">${fmtNaira(Math.abs(biggieToWinnerKobo))}</td></tr>
<tr class="total"><td>Total</td><td class="num">${fmtNaira(model.net.amountKobo)}</td></tr>`
      : `<tr><td>Stake, each player</td><td class="num">${fmtNaira(model.stakeKobo)}</td></tr>
<tr><td>Each Biggie</td><td class="num">${fmtNaira(model.biggieValueKobo)}</td></tr>
<tr><td>Biggies so far (all games)</td><td class="num">${model.totals[0]}–${model.totals[1]}</td></tr>`;

  const categoryRows = model.categoryRows
    .map(({ label, counts }) => `<tr><td>${esc(label)}</td><td class="num">${counts[0]}</td><td class="num">${counts[1]}</td></tr>`)
    .join("");

  const gameRows = model.games
    .map(
      (g) =>
        `<tr><td>Game ${g.gameNumber}</td><td class="num">${esc(g.scoreLabel)}</td><td>${g.winnerHandle ? `@${esc(g.winnerHandle)}` : "—"}</td><td>@${esc(handle0)}: ${esc(g.wonBy[0] || "—")}<br>@${esc(handle1)}: ${esc(g.wonBy[1] || "—")}</td></tr>`,
    )
    .join("");

  const termsRows = model.termsRows
    .map(([dt, dd]) => `<div><dt>${esc(dt)}</dt><dd>${esc(dd)}</dd></div>`)
    .join("");

  const heroScore = `@${esc(handle0)}${fullName(model.fullName0, handle0)} ${model.gamesWon[0]}–${model.gamesWon[1]} @${esc(handle1)}${fullName(model.fullName1, handle1)}`;

  const bodyInner = `<div class="wrap"><div class="card">
<div class="hero">
<div class="wordmark">Koala<span class="dot">.</span></div>
<div class="kicker">Koala Vegas · Official scorecard</div>
<h1>${esc(model.title)}</h1>
<div class="sub">${esc(model.stateLine)}</div>
${model.matchupLine ? `<div class="sub">${esc(model.matchupLine)}</div>` : ""}
${model.description ? `<div class="sub">${esc(model.description)}</div>` : ""}
<div class="score">${heroScore}</div>
</div>
<section><h2>Money, as agreed</h2>${netBlock}
<table style="margin-top:14px">${moneyRows}</table>
<p class="muted" style="margin-top:12px">Koala records the terms and counts the Biggies. Koala does not hold, move, or guarantee stake money — players settle between themselves.</p></section>
<section><h2>Biggies — bout-wide</h2>
<div class="bigscore">@${esc(handle0)} ${model.totals[0]}–${model.totals[1]} @${esc(handle1)}</div>
${totalAwards > 0 ? `<div class="split"><div style="width:${pct0.toFixed(1)}%"></div></div><div class="splitlabels"><span>${pct0.toFixed(1)}% · @${esc(handle0)}</span><span>@${esc(handle1)} · ${(100 - pct0).toFixed(1)}%</span></div><p class="muted" style="margin-top:8px">${diff === 0 ? "Level overall — no Biggie advantage." : `+${Math.abs(diff)} Biggies to @${esc(leader)}${model.biggieValueKobo > 0 ? ` · ${fmtNaira(Math.abs(diff) * model.biggieValueKobo)} advantage` : ""}`}</p>` : `<p class="muted">No Biggies awarded yet.</p>`}
<table style="margin-top:16px"><tr><th>Category</th><th class="num">@${esc(handle0)}</th><th class="num">@${esc(handle1)}</th></tr>${categoryRows}<tr class="total"><td>Total</td><td class="num">${model.totals[0]}</td><td class="num">${model.totals[1]}</td></tr></table></section>
${model.games.length > 0 ? `<section><h2>Games</h2><table><tr><th>Game</th><th class="num">Score</th><th>Winner</th><th>Biggies won</th></tr>${gameRows}</table></section>` : ""}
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
<title>Koala Vegas scorecard — @${esc(handle0)} vs @${esc(handle1)}</title>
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
