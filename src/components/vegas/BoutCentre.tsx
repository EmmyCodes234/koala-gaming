"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";

export type CentrePlayer = {
  id: string;
  handle: string;
  fullName: string;
  countryCode: string;
  avatarUrl: string;
} | null;

export type CentreAward = {
  category: string;
  boutPlayerIndex: number;
  resolutionType: string;
  sourceTurn?: number;
};

export type CentreGame = {
  id: string;
  gameId?: string;
  gameNumber: number;
  seatPlayerIds: string[];
  status: string;
  playerOneScore?: number;
  playerTwoScore?: number;
  winnerBoutPlayer?: number;
  resolutionType?: string;
  endReason?: string;
  startedAt?: number;
  completedAt?: number;
  awards: CentreAward[];
};

export type CentreBout = {
  id: string;
  title?: string;
  description?: string;
  formatBestOf: number;
  gamesRequiredToWin: number;
  matchStakeKobo: number;
  biggieValueKobo: number;
  rated: boolean;
  dictionary: string;
  minutesPerSide: number;
  challengeRule: string;
  visibility: string;
  status: string;
  conditionsVersion: number;
  acceptedVersionP1: number;
  acceptedVersionP2: number;
  firstPlayerIndex?: number;
  currentGameNumber: number;
  playerOneWins: number;
  playerTwoWins: number;
  scheduledStartAt?: number;
  expiresAt: number;
  startedAt?: number;
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
};

export type CentreData = {
  bout: CentreBout;
  players: [CentrePlayer, CentrePlayer];
  games: CentreGame[];
  biggieTotals: [number, number];
  liveAwards?: { boutGameId: string; awards: CentreAward[] } | null;
};

const CATEGORIES: { key: string; label: string }[] = [
  { key: "J", label: "J" },
  { key: "K", label: "K" },
  { key: "Q", label: "Q" },
  { key: "X", label: "X" },
  { key: "Z", label: "Z" },
  { key: "FIRST_BLANK", label: "Blank 1" },
  { key: "SECOND_BLANK", label: "Blank 2" },
  { key: "FIRST_BINGO", label: "Bingo 1" },
  { key: "SECOND_BINGO", label: "Bingo 2" },
];

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(kobo / 100)}`;
}

function fmtDate(ms?: number): string {
  if (!ms) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}

function ScorebugPlayer({
  player,
  align = "left",
  ring,
}: {
  player: CentrePlayer;
  align?: "left" | "right";
  ring: string;
}) {
  if (!player) {
    return (
      <span className={`min-w-0 truncate text-[13px] font-semibold text-white/55 ${align === "right" ? "text-right" : ""}`}>
        Waiting for opponent…
      </span>
    );
  }
  return (
    <span className={`flex min-w-0 items-center gap-2 ${align === "right" ? "flex-row-reverse text-right" : ""}`}>
      <span className="inline-flex shrink-0 rounded-full" style={{ boxShadow: `0 0 0 2px ${ring}` }}>
        <PlayerAvatar src={player.avatarUrl} name={player.fullName || player.handle} size={34} />
      </span>
      <span className="min-w-0 leading-tight">
        <span className={`flex items-center gap-1.5 ${align === "right" ? "flex-row-reverse" : ""}`}>
          <span className="truncate text-[15px] font-extrabold text-white">@{player.handle}</span>
          {player.countryCode ? <CountryFlag code={player.countryCode} size={13} /> : null}
        </span>
        <span className="hidden truncate text-[11px] text-white/55 sm:block">{player.fullName}</span>
      </span>
    </span>
  );
}

export function BoutCentre({
  boutId,
  token,
  viewerUserId,
  viewerBoutPlayerIndex,
  initialCentre,
  initialPlayers,
}: {
  boutId: Id<"bouts">;
  token?: string;
  viewerUserId?: string;
  viewerBoutPlayerIndex: 0 | 1 | null;
  initialCentre: CentreData;
  initialPlayers: [CentrePlayer, CentrePlayer];
}) {
  const live = useQuery(api.vegas.getBoutPublic, { boutId, token, viewerUserId }) as CentreData | undefined;
  const [polled, setPolled] = useState<CentreData | null>(null);
  const centre: CentreData = {
    ...(live ?? initialCentre),
    liveAwards: polled?.liveAwards ?? live?.liveAwards ?? initialCentre.liveAwards ?? null,
  };
  const bout = centre.bout;
  const players = (live?.players ?? initialPlayers) as [CentrePlayer, CentrePlayer];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [localToken, setLocalToken] = useState<string | undefined>(token);

  // Edit form state (creator, pre-start only), reset per conditions version.
  const [editTitle, setEditTitle] = useState(bout.title ?? "");
  const [editFormat, setEditFormat] = useState(String(bout.formatBestOf));
  const [editStake, setEditStake] = useState(String(bout.matchStakeKobo / 100));
  const [editBiggie, setEditBiggie] = useState(String(bout.biggieValueKobo / 100));
  const [editVisibility, setEditVisibility] = useState(bout.visibility);
  const [editScheduled, setEditScheduled] = useState(
    bout.scheduledStartAt ? new Date(bout.scheduledStartAt).toISOString().slice(0, 16) : "",
  );

  const isPlayer = viewerBoutPlayerIndex !== null;
  const isCreator = viewerBoutPlayerIndex === 0;
  const preStart = bout.status === "awaiting_opponent" || bout.status === "ready";
  const currentGame =
    centre.games.find((g) => g.status === "pending" || g.status === "live") ??
    [...centre.games].reverse().find((g) => g.status === "resolved" || g.status === "drawn" || g.status === "void") ??
    centre.games[centre.games.length - 1];
  const currentAwards = new Map<string, CentreAward>();
  for (const a of currentGame?.awards ?? []) currentAwards.set(a.category, a);
  if (centre.liveAwards && currentGame && centre.liveAwards.boutGameId === currentGame.id) {
    for (const a of centre.liveAwards.awards) {
      if (!currentAwards.has(a.category)) currentAwards.set(a.category, a);
    }
  }

  const totals: [number, number] = (() => {
    const t: [number, number] = [centre.biggieTotals[0] ?? 0, centre.biggieTotals[1] ?? 0];
    if (centre.liveAwards) {
      for (const a of centre.liveAwards.awards) {
        if (a.boutPlayerIndex === 0 || a.boutPlayerIndex === 1) t[a.boutPlayerIndex] += 1;
      }
    }
    return t;
  })();
  const biggieAdvantageP1Kobo = (totals[0] - totals[1]) * bout.biggieValueKobo;
  const completed = bout.status === "completed";
  const stakeOutcomeP1Kobo = completed
    ? bout.playerOneWins > bout.playerTwoWins
      ? bout.matchStakeKobo
      : -bout.matchStakeKobo
    : null;
  const combinedP1Kobo = stakeOutcomeP1Kobo !== null ? stakeOutcomeP1Kobo + biggieAdvantageP1Kobo : null;

  const winnerBoutPlayer: 0 | 1 | null = completed
    ? bout.playerOneWins > bout.playerTwoWins
      ? 0
      : 1
    : null;

  // Live Biggies are derived server-side from the in-progress game; poll the
  // centre endpoint while the bout runs so stamps land within seconds.
  useEffect(() => {
    if (bout.status !== "in_progress") return;
    let alive = true;
    const tick = async () => {
      try {
        const qs = token ? `?t=${encodeURIComponent(token)}` : "";
        const res = await fetch(`/api/vegas/bout/${boutId}/centre${qs}`, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok || !alive) return;
        const data = (await res.json().catch(() => null)) as { centre?: CentreData } | null;
        if (alive && data?.centre) setPolled(data.centre);
      } catch {
        // next tick retries
      }
    };
    void tick();
    const timer = window.setInterval(tick, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [bout.status, boutId, token]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/vegas/bout/${boutId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; inviteToken?: string } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "That didn’t work. Try again in a moment.");
      if (data.inviteToken) setLocalToken(data.inviteToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn’t work. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  async function onEdit(event: FormEvent) {
    event.preventDefault();
    await act("edit", {
      title: editTitle.trim() || undefined,
      formatBestOf: Number(editFormat),
      stakeNaira: Number(editStake),
      biggieValueNaira: Number(editBiggie),
      rated: bout.rated,
      visibility: editVisibility,
      scheduledStartAt: editScheduled ? new Date(editScheduled).getTime() : undefined,
    });
  }

  async function copyLink() {
    const url = `${window.location.origin}/vegas/bout/${boutId}${localToken ? `?t=${localToken}` : ""}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed — the link is in your address bar.");
    }
  }

  const inputCls =
    "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-[15px] text-ink outline-none placeholder:text-faint focus:border-gold";
  const labelCls = "block text-[11px] font-bold tracking-[0.14em] text-muted-2";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 pt-6 sm:px-6">
      {/* Scorebug */}
      <div className="sticky top-[60px] z-30 rounded-[20px] bg-[#08251A] px-3.5 py-3 shadow-[0_10px_28px_rgba(8,37,26,0.35)] sm:px-5 lg:top-4">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <ScorebugPlayer player={players[0]} ring="#F1D100" />
          <div className="shrink-0 text-center leading-none">
            <div className="lg-num text-[26px] font-black tabular-nums text-[#F1D100]">
              {bout.playerOneWins}
              <span className="mx-0.5 text-white/40">—</span>
              {bout.playerTwoWins}
            </div>
            <div className="mt-1 text-[9.5px] font-bold tracking-[0.16em] whitespace-nowrap text-white/55">
              BEST OF {bout.formatBestOf} · GAME {Math.min(currentGame?.gameNumber ?? bout.currentGameNumber, bout.formatBestOf)}
            </div>
          </div>
          <ScorebugPlayer player={players[1]} align="right" ring="#FF3980" />
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[12px] font-semibold text-white/65">
          <span className="min-w-0 truncate">
            <span className="lg-num font-extrabold tabular-nums text-white">{totals[0]}</span> Biggies
          </span>
          <span className={`shrink-0 px-2 text-center text-[11px] tracking-[0.12em] ${completed ? "font-bold text-[#F1D100]" : ""}`}>
            {completed
              ? `🏆 ${winnerBoutPlayer !== null ? `@${players[winnerBoutPlayer]?.handle ?? "Winner"} takes the bout` : "Bout complete"}`
              : bout.status === "in_progress"
                ? "● LIVE"
                : bout.status.toUpperCase().replace("_", " ")}
          </span>
          <span className="min-w-0 truncate text-right">
            Biggies <span className="lg-num font-extrabold tabular-nums text-white">{totals[1]}</span>
          </span>
        </div>
      </div>

      {bout.title ? <h1 className="mt-6 text-3xl font-black tracking-tight text-ink">{bout.title}</h1> : null}
      {bout.description ? <p className="mt-2 text-[15px] leading-relaxed text-muted">{bout.description}</p> : null}

      {/* Conditions */}
      <div className="mt-5 flex flex-wrap gap-2">
        {[
          "Koala Vegas bout",
          `Best of ${bout.formatBestOf}`,
          `Stake ${fmtNaira(bout.matchStakeKobo)} each`,
          `Biggie ${fmtNaira(bout.biggieValueKobo)}`,
          bout.rated ? "Rated" : "Unrated",
          `${bout.dictionary} · ${bout.minutesPerSide} min`,
          bout.visibility === "public" ? "Public" : "Unlisted",
          `Conditions v${bout.conditionsVersion}`,
        ].map((label) => (
          <span key={label} className="rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-bold text-muted">
            {label}
          </span>
        ))}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-crimson/30 bg-surface px-4 py-3 text-[14px] font-semibold text-crimson-ink">
          {error}
        </p>
      ) : null}

      {/* Status actions */}
      {bout.status === "awaiting_opponent" ? (
        <section className="lg-card mt-6 border border-line bg-surface p-5">
          <h2 className="text-lg font-extrabold text-ink">Waiting for the opponent</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            {players[1]
              ? `@${players[1].handle} has been challenged. Acceptance is recorded against conditions version ${bout.conditionsVersion}.`
              : "This bout is waiting for a player to claim the open seat with the invite link."}{" "}
            Invitation expires {fmtDate(bout.expiresAt)}.
          </p>
          {isCreator && localToken ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={copyLink} className="koala-btn-amber min-h-[44px] cursor-pointer rounded-full px-5 text-sm font-extrabold">
                {copied ? "Link copied ✓" : "Copy invite link"}
              </button>
              <button type="button" disabled={busy} onClick={() => void act("regenerate-link")} className="min-h-[44px] cursor-pointer rounded-full border border-line px-5 text-sm font-bold text-muted disabled:opacity-50">
                New link
              </button>
            </div>
          ) : null}
          {!isCreator && viewerUserId ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void act("accept", { token: localToken })} className="koala-btn-amber min-h-[44px] cursor-pointer rounded-full px-5 text-sm font-extrabold disabled:opacity-50">
                Accept these conditions
              </button>
              <button type="button" disabled={busy} onClick={() => void act("decline")} className="min-h-[44px] cursor-pointer rounded-full border border-line px-5 text-sm font-bold text-muted disabled:opacity-50">
                Decline
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {bout.status === "ready" && isPlayer ? (
        <section className="lg-card mt-6 border border-gold/40 bg-surface p-5">
          <h2 className="text-lg font-extrabold text-ink">Both players accepted — it’s on</h2>
          <button type="button" disabled={busy} onClick={() => void act("start")} className="koala-btn-amber mt-4 min-h-[48px] cursor-pointer rounded-full px-6 text-[15px] font-extrabold disabled:opacity-50">
            {busy ? "Starting…" : "Start Game 1"}
          </button>
        </section>
      ) : null}

      {isCreator && preStart ? (
        <details className="mt-4 rounded-[18px] border border-line bg-surface p-4">
          <summary className="cursor-pointer text-sm font-bold text-muted">Edit conditions (resets opponent acceptance)</summary>
          <form onSubmit={onEdit} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="lg-edit-title">TITLE</label>
              <input id="lg-edit-title" className={`${inputCls} mt-1.5`} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={80} />
            </div>
            <div>
              <label className={labelCls} htmlFor="lg-edit-format">BEST OF (ODD 1–15)</label>
              <input id="lg-edit-format" className={`${inputCls} mt-1.5`} inputMode="numeric" value={editFormat} onChange={(e) => setEditFormat(e.target.value)} />
            </div>
            <div>
              <label className={labelCls} htmlFor="lg-edit-stake">STAKE PER PLAYER (₦)</label>
              <input id="lg-edit-stake" className={`${inputCls} mt-1.5`} inputMode="numeric" value={editStake} onChange={(e) => setEditStake(e.target.value)} />
            </div>
            <div>
              <label className={labelCls} htmlFor="lg-edit-biggie">VALUE PER BIGGIE (₦)</label>
              <input id="lg-edit-biggie" className={`${inputCls} mt-1.5`} inputMode="numeric" value={editBiggie} onChange={(e) => setEditBiggie(e.target.value)} />
            </div>
            <div>
              <label className={labelCls} htmlFor="lg-edit-visibility">VISIBILITY</label>
              <select id="lg-edit-visibility" className={`${inputCls} mt-1.5`} value={editVisibility} onChange={(e) => setEditVisibility(e.target.value)}>
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="lg-edit-scheduled">SCHEDULED START</label>
              <input id="lg-edit-scheduled" type="datetime-local" className={`${inputCls} mt-1.5`} value={editScheduled} onChange={(e) => setEditScheduled(e.target.value)} />
            </div>
            <button type="submit" disabled={busy} className="min-h-[44px] cursor-pointer rounded-full bg-gold px-5 text-sm font-extrabold text-black disabled:opacity-50 sm:col-span-2">
              Save conditions (new version)
            </button>
          </form>
        </details>
      ) : null}

      {isPlayer && preStart ? (
        <button type="button" disabled={busy} onClick={() => void act("cancel")} className="mt-3 text-sm font-semibold text-crimson-ink underline underline-offset-4 disabled:opacity-50">
          Cancel this bout
        </button>
      ) : null}

      {/* Current game */}
      {currentGame ? (
        <section className="lg-card mt-6 border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-ink">
              Game {currentGame.gameNumber}
              <span className="ml-2 text-sm font-semibold text-muted">
                {currentGame.status === "live" ? "LIVE" : currentGame.status === "pending" ? "Setting up…" : (currentGame.endReason ?? currentGame.status)}
              </span>
            </h2>
            {currentGame.gameId ? (
              <div className="flex gap-2">
                {isPlayer ? (
                  <a href={`/game/${currentGame.gameId}`} className="koala-btn-amber inline-flex min-h-[42px] items-center rounded-full px-5 text-sm font-extrabold">
                    {currentGame.status === "live" ? "Open game" : "View game"}
                  </a>
                ) : (
                  <a href={`/watch/${currentGame.gameId}`} className="inline-flex min-h-[42px] items-center rounded-full border border-line px-5 text-sm font-bold text-ink">
                    Watch board
                  </a>
                )}
              </div>
            ) : null}
          </div>
          {typeof currentGame.playerOneScore === "number" && typeof currentGame.playerTwoScore === "number" ? (
            <p className="lg-num mt-2 text-[15px] font-semibold tabular-nums text-muted">
              @{players[0]?.handle ?? "P1"} {currentGame.playerOneScore} — {currentGame.playerTwoScore} @{players[1]?.handle ?? "P2"}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Biggies grid */}
      <section className="lg-card mt-4 border border-line bg-surface p-5" aria-label="Biggies scorecard">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-extrabold text-ink">Biggies — this game</h2>
          <span className="text-[12px] font-semibold text-muted">
            Bout total @{players[0]?.handle ?? "P1"} {totals[0]} · {totals[1]} @{players[1]?.handle ?? "P2"}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {CATEGORIES.map(({ key, label }) => {
            const award = currentAwards.get(key);
            const holder = award?.boutPlayerIndex;
            return (
              <div
                key={key}
                className={`rounded-[14px] border px-2 py-2.5 text-center sm:px-3 sm:py-3 ${
                  holder === 0
                    ? "border-[#005A37] bg-[#005A37] text-white"
                    : holder === 1
                      ? "border-[#FF3980] bg-[#FF3980] text-white"
                      : "border-dashed border-line bg-surface text-muted"
                }`}
              >
                <div className="text-[11px] font-bold tracking-[0.14em]">{label}</div>
                <div className="mt-1 truncate text-[13px] font-extrabold">
                  {award ? `@${players[holder as 0 | 1]?.handle ?? (holder === 0 ? "P1" : "P2")}` : "—"}
                </div>
                {award?.resolutionType === "FORFEIT_RESOLUTION" ? (
                  <div className="mt-0.5 text-[10px] font-bold tracking-wide text-[#F1D100]">FORFEIT</div>
                ) : null}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          Racks are never shown to spectators in Vegas bouts. Biggies stamp here the moment the server resolves them.
        </p>
      </section>

      {/* Financials */}
      <section className="lg-card mt-4 border border-line bg-surface p-5" aria-label="Financial scorecard">
        <h2 className="text-lg font-extrabold text-ink">The money line</h2>
        <dl className="mt-3 space-y-2 text-[15px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-muted">Match stake (each)</dt>
            <dd className="lg-num shrink-0 text-right font-bold tabular-nums text-ink">{fmtNaira(bout.matchStakeKobo)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-muted">Biggie value</dt>
            <dd className="lg-num shrink-0 text-right font-bold tabular-nums text-ink">{fmtNaira(bout.biggieValueKobo)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-muted">
              Biggies — @{players[0]?.handle ?? "P1"} {totals[0]} · @{players[1]?.handle ?? "P2"} {totals[1]}
            </dt>
            <dd className={`lg-num shrink-0 text-right font-bold tabular-nums ${biggieAdvantageP1Kobo === 0 ? "text-muted" : biggieAdvantageP1Kobo > 0 ? "text-emerald-ink" : "text-crimson-ink"}`}>
              {biggieAdvantageP1Kobo > 0 ? "+" : ""}{fmtNaira(biggieAdvantageP1Kobo)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
            <dt className="min-w-0 font-semibold text-ink">Combined indicative (P1 view)</dt>
            <dd className="lg-num shrink-0 text-right font-extrabold whitespace-nowrap tabular-nums text-ink">
              {combinedP1Kobo === null ? "Pending result" : `${combinedP1Kobo > 0 ? "+" : ""}${fmtNaira(combinedP1Kobo)}`}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          Stake and Biggies advantage are shown separately because they settle separately. Koala does not hold,
          move, or guarantee any money — figures are the conditions both players agreed.
        </p>
      </section>

      {/* Games history */}
      {centre.games.length > 0 ? (
        <section className="mt-6" aria-label="Games">
          <h2 className="text-lg font-extrabold text-ink">Games</h2>
          <div className="mt-3 space-y-2">
            {centre.games.map((g) => {
              const p1Biggies = g.awards.filter((a) => a.boutPlayerIndex === 0).length;
              const p2Biggies = g.awards.filter((a) => a.boutPlayerIndex === 1).length;
              const hasForfeit = g.awards.some((a) => a.resolutionType === "FORFEIT_RESOLUTION");
              return (
                <div key={g.id} className="flex items-center gap-3 rounded-[14px] border border-line bg-surface px-4 py-3">
                  <span className="min-w-[58px] text-[13px] font-bold text-muted">G{g.gameNumber}</span>
                  <span className="lg-num flex-1 text-[14px] font-semibold tabular-nums text-ink">
                    {typeof g.playerOneScore === "number"
                      ? `${g.playerOneScore} — ${g.playerTwoScore}`
                      : g.status === "live"
                        ? "Live now"
                        : g.status === "pending"
                          ? "Setting up…"
                          : "No score"}
                    <span className="ml-2 text-[12px] font-semibold text-muted">
                      Biggies {p1Biggies}·{p2Biggies}{hasForfeit ? " · forfeit" : ""}
                    </span>
                  </span>
                  {g.gameId ? (
                    <a href={isPlayer ? `/game/${g.gameId}` : `/watch/${g.gameId}`} className="text-[13px] font-bold text-gold-ink underline-offset-4 hover:underline">
                      {g.status === "live" && isPlayer ? "Play →" : "Watch →"}
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {bout.description ? null : null}
    </div>
  );
}
