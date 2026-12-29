"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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

const CATEGORIES: { key: string; label: string; face: string; points?: number; bingo?: boolean }[] = [
  { key: "J", label: "J tile", face: "J", points: 10 },
  { key: "K", label: "K tile", face: "K", points: 5 },
  { key: "Q", label: "Q tile", face: "Q", points: 10 },
  { key: "X", label: "X tile", face: "X", points: 8 },
  { key: "Z", label: "Z tile", face: "Z", points: 10 },
  { key: "FIRST_BLANK", label: "First blank", face: "?" },
  { key: "SECOND_BLANK", label: "Second blank", face: "?" },
  { key: "FIRST_BINGO", label: "First bingo", face: "★", bingo: true },
  { key: "SECOND_BINGO", label: "Second bingo", face: "★", bingo: true },
];

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.abs(kobo) / 100)}`;
}

function fmtDate(ms?: number): string {
  if (!ms) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}

function statusWord(status: string): string {
  switch (status) {
    case "in_progress":
      return "Live now";
    case "awaiting_opponent":
      return "Waiting for opponent";
    case "ready":
      return "Ready to start";
    case "completed":
      return "Finished";
    case "cancelled":
      return "Cancelled";
    default:
      return status.replace(/_/g, " ");
  }
}

function resolutionLabel(award: CentreAward): string {
  switch (award.resolutionType) {
    case "PLAYED":
      return award.sourceTurn ? `Played · Turn ${award.sourceTurn}` : "Played";
    case "REMAINING_ON_RACK":
      return "Rack at game end";
    case "FORFEIT_RESOLUTION":
      return "Forfeit award";
    default:
      return award.resolutionType.replace(/_/g, " ").toLowerCase();
  }
}

function awardDetail(award: CentreAward, gameNumber: number, holderHandle: string): string {
  switch (award.resolutionType) {
    case "PLAYED":
      return award.sourceTurn
        ? `Played on turn ${award.sourceTurn} of Game ${gameNumber}.`
        : `Played in Game ${gameNumber}.`;
    case "REMAINING_ON_RACK":
      return `Still on @${holderHandle}’s rack when Game ${gameNumber} ended.`;
    case "FORFEIT_RESOLUTION":
      return `Awarded to @${holderHandle} because the opponent forfeited Game ${gameNumber}.`;
    default:
      return resolutionLabel(award);
  }
}

function BiggieTile({ face, points, bingo, size = 36 }: { face: string; points?: number; bingo?: boolean; size?: number }) {
  return (
    <span
      className={`${
        bingo ? "koala-tile-gold" : "koala-tile-ivory"
      } relative grid shrink-0 place-items-center rounded-[8px] leading-none font-black`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }}
      aria-hidden="true"
    >
      {face}
      {points ? (
        <span className="absolute right-0.5 bottom-0 text-[7px] font-bold text-[#7a6d53]">{points}</span>
      ) : null}
    </span>
  );
}

function Chevron({ open }: { open?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 text-faint transition-transform ${open ? "rotate-180" : ""}`}
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function BarSide({ player, align }: { player: CentrePlayer; align: "left" | "right" }) {
  const right = align === "right";
  if (!player) {
    return (
      <div className={`min-w-0 ${right ? "text-right" : "text-left"}`}>
        <p className="text-[12.5px] leading-snug font-semibold text-muted [overflow-wrap:anywhere]">Waiting for an opponent…</p>
      </div>
    );
  }
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${right ? "flex-row-reverse text-right" : ""}`}>
      <PlayerAvatar src={player.avatarUrl} name={player.fullName || player.handle} size={24} />
      <span className="min-w-0 leading-tight">
        <span className="block text-[13.5px] font-extrabold text-ink [overflow-wrap:anywhere]">@{player.handle}</span>
        {player.fullName && player.fullName !== player.handle ? (
          <span className="mt-0.5 hidden text-[10.5px] leading-snug text-muted [overflow-wrap:anywhere] sm:block">
            {player.fullName}
            {player.countryCode ? (
              <span className="ml-1 inline-block align-[-1px]">
                <CountryFlag code={player.countryCode} size={11} />
              </span>
            ) : null}
          </span>
        ) : null}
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
  const router = useRouter();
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
  const [barOpen, setBarOpen] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [openBiggie, setOpenBiggie] = useState<string | null>(null);

  const isPlayer = viewerBoutPlayerIndex !== null;
  const isCreator = viewerBoutPlayerIndex === 0;
  const preStart = bout.status === "awaiting_opponent" || bout.status === "ready";
  const [termsOpen, setTermsOpen] = useState(preStart);

  // Edit form state (creator, pre-start only).
  const [editTitle, setEditTitle] = useState(bout.title ?? "");
  const [editFormat, setEditFormat] = useState(String(bout.formatBestOf));
  const [editStake, setEditStake] = useState(String(bout.matchStakeKobo / 100));
  const [editBiggie, setEditBiggie] = useState(String(bout.biggieValueKobo / 100));
  const [editVisibility, setEditVisibility] = useState(bout.visibility);
  const [editScheduled, setEditScheduled] = useState(
    bout.scheduledStartAt ? new Date(bout.scheduledStartAt).toISOString().slice(0, 16) : "",
  );

  const currentGame =
    centre.games.find((g) => g.status === "pending" || g.status === "live") ??
    [...centre.games].reverse().find((g) => g.status === "resolved" || g.status === "drawn" || g.status === "void") ??
    centre.games[centre.games.length - 1];
  const currentGameNumber = Math.min(currentGame?.gameNumber ?? bout.currentGameNumber, bout.formatBestOf);

  const totals: [number, number] = (() => {
    const t: [number, number] = [centre.biggieTotals[0] ?? 0, centre.biggieTotals[1] ?? 0];
    if (centre.liveAwards) {
      for (const a of centre.liveAwards.awards) {
        if (a.boutPlayerIndex === 0 || a.boutPlayerIndex === 1) t[a.boutPlayerIndex] += 1;
      }
    }
    return t;
  })();
  const totalAwards = totals[0] + totals[1];
  const pct0 = totalAwards > 0 ? (totals[0] / totalAwards) * 100 : 0;
  const biggieAdvantageP1Kobo = (totals[0] - totals[1]) * bout.biggieValueKobo;
  const biggieDiff = totals[0] - totals[1];
  const completed = bout.status === "completed";
  const stakeOutcomeP1Kobo = completed ? (bout.playerOneWins > bout.playerTwoWins ? bout.matchStakeKobo : -bout.matchStakeKobo) : null;
  const combinedP1Kobo = stakeOutcomeP1Kobo !== null ? stakeOutcomeP1Kobo + biggieAdvantageP1Kobo : null;
  const winnerBoutPlayer: 0 | 1 | null = completed ? (bout.playerOneWins > bout.playerTwoWins ? 0 : 1) : null;

  const handle0 = players[0]?.handle ?? "Player 1";
  const handle1 = players[1]?.handle ?? "Player 2";
  const matchupTitle = players[0] || players[1] ? `@${handle0} vs @${handle1}` : "Koala Vegas bout";
  const heading = bout.title?.trim() ? bout.title : matchupTitle;
  const gamesPlayed = centre.games.filter((g) => g.status === "resolved" || g.status === "drawn").length;

  // Recorded awards for a game, merged with live awards for the in-progress game.
  function awardsForGame(g: CentreGame): Map<string, CentreAward> {
    const map = new Map<string, CentreAward>();
    for (const a of g.awards ?? []) map.set(a.category, a);
    if (centre.liveAwards && centre.liveAwards.boutGameId === g.id) {
      for (const a of centre.liveAwards.awards) {
        if (!map.has(a.category)) map.set(a.category, a);
      }
    }
    return map;
  }

  const selectedGame = centre.games.find((g) => g.id === selectedGameId) ?? currentGame;
  const selectedAwards = selectedGame ? awardsForGame(selectedGame) : new Map<string, CentreAward>();
  const selectedCounts: [number, number] = [0, 0];
  for (const a of selectedAwards.values()) {
    if (a.boutPlayerIndex === 0 || a.boutPlayerIndex === 1) selectedCounts[a.boutPlayerIndex] += 1;
  }

  // Cumulative by-category breakdown across every game (live awards included).
  const categoryBreakdown = CATEGORIES.map((cat) => {
    const perGame = centre.games.map((g) => ({ game: g, award: awardsForGame(g).get(cat.key) ?? null }));
    const counts: [number, number] = [0, 0];
    for (const { award } of perGame) {
      if (award && (award.boutPlayerIndex === 0 || award.boutPlayerIndex === 1)) counts[award.boutPlayerIndex] += 1;
    }
    return { cat, perGame, counts };
  });

  // Money focal points (visual result first, breakdown underneath).
  const winnerHandle = winnerBoutPlayer === 0 ? handle0 : winnerBoutPlayer === 1 ? handle1 : null;
  const loserHandle = winnerBoutPlayer === 0 ? handle1 : handle0;
  const biggieToWinnerKobo =
    winnerBoutPlayer === null ? 0 : winnerBoutPlayer === 0 ? biggieAdvantageP1Kobo : -biggieAdvantageP1Kobo;
  const netAmountKobo = combinedP1Kobo === null ? 0 : Math.abs(combinedP1Kobo);
  const netReceiverHandle = combinedP1Kobo !== null && combinedP1Kobo < 0 ? handle1 : handle0;
  const netPayerHandle = combinedP1Kobo !== null && combinedP1Kobo < 0 ? handle0 : handle1;
  const biggieLeaderHandle = biggieDiff > 0 ? handle0 : handle1;
  const biggieTrailerHandle = biggieDiff > 0 ? handle1 : handle0;

  const formatLabel = bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf}`;
  const summaryLine = completed
    ? winnerHandle
      ? `@${winnerHandle} wins the bout · ${formatLabel} · ${gamesPlayed} ${gamesPlayed === 1 ? "game" : "games"} played`
      : `Bout complete · ${formatLabel}`
    : bout.status === "in_progress"
      ? bout.formatBestOf === 1
        ? "Live now · One game"
        : `Live now · Game ${currentGameNumber} · First to ${bout.gamesRequiredToWin}`
      : `${statusWord(bout.status)} · ${formatLabel}`;

  const termsNote =
    bout.status === "cancelled"
      ? "This bout was cancelled before it started."
      : preStart
        ? bout.status === "ready"
          ? "Both players have accepted these terms."
          : "These terms lock once both players accept them."
        : "Both players accepted these terms.";
  const termsSummary = `${formatLabel} · ${fmtNaira(bout.matchStakeKobo)} each · ${fmtNaira(bout.biggieValueKobo)} per Biggie`;
  const barBalance =
    bout.status === "in_progress"
      ? biggieDiff === 0
        ? "Level"
        : `${fmtNaira(Math.abs(biggieDiff) * bout.biggieValueKobo)} to @${biggieLeaderHandle}`
      : completed
        ? biggieDiff === 0
          ? "Level"
          : `${fmtNaira(Math.abs(biggieDiff) * bout.biggieValueKobo)} to @${biggieLeaderHandle}`
        : "Not counted yet";

  function inspectGame(gameId: string) {
    setSelectedGameId(gameId);
    setOpenBiggie(null);
    document.getElementById("vegas-biggies")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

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

  async function friendlyRematch() {
    const source = [...centre.games].reverse().find((g) => g.gameId);
    if (!source?.gameId) {
      setError("There is no finished game to rematch from yet.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rematchFromGameId: source.gameId }),
      });
      const data = (await res.json().catch(() => null)) as { gameId?: string; error?: string } | null;
      if (!res.ok || !data?.gameId) throw new Error(data?.error ?? "Could not start the rematch. Try again in a moment.");
      router.push(`/game/${data.gameId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the rematch. Try again in a moment.");
      setBusy(false);
    }
  }

  const inputCls =
    "min-h-[46px] w-full rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-[15px] text-ink outline-none placeholder:text-faint focus:border-gold";
  const labelCls = "block text-[13px] font-semibold text-muted";
  const cardCls = "rounded-2xl border border-line-strong bg-surface p-4 shadow-[0_1px_3px_rgba(35,31,26,0.06)] sm:p-5";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7">
      {/* Heading + one-line bout summary */}
      <p className="text-[12px] font-bold text-faint">Koala Vegas bout</p>
      <h1 className="mt-1 text-[26px] leading-[1.12] font-black tracking-tight text-ink [overflow-wrap:anywhere] sm:text-[32px]">
        {heading}
      </h1>
      {bout.title?.trim() ? (
        <p className="mt-1 text-[14px] font-semibold text-muted [overflow-wrap:anywhere]">{matchupTitle}</p>
      ) : null}
      <p className={`mt-1.5 text-[14px] leading-snug font-semibold ${completed ? "text-gold-ink" : "text-muted"}`}>{summaryLine}</p>
      {bout.description ? <p className="mt-2 text-[15px] leading-relaxed text-muted">{bout.description}</p> : null}

      {/* Compact sticky match bar */}
      <div className="sticky top-[60px] z-30 mt-4 rounded-2xl border border-line-strong bg-surface/95 px-3.5 py-2.5 shadow-[0_2px_10px_rgba(35,31,26,0.08)] backdrop-blur sm:px-4 lg:top-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <BarSide player={players[0]} align="left" />
          <div className="shrink-0 text-center leading-none">
            <div className="text-[24px] font-black tabular-nums text-ink">
              {bout.playerOneWins}
              <span className="mx-0.5 text-faint">–</span>
              {bout.playerTwoWins}
            </div>
            <div className="mt-1 flex items-center justify-center gap-1 text-[10.5px] font-semibold whitespace-nowrap text-muted">
              {bout.status === "in_progress" ? (
                <span className="animate-live-breath inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald" aria-hidden="true" />
              ) : null}
              <span>
                {preStart
                  ? statusWord(bout.status)
                  : `Game ${currentGameNumber}${bout.formatBestOf > 1 ? ` · Best of ${bout.formatBestOf}` : ""}`}
              </span>
            </div>
          </div>
          <BarSide player={players[1]} align="right" />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2 text-[12px]">
          <span className="shrink-0 font-semibold text-muted">{statusWord(bout.status)}</span>
          <span className={`min-w-1 flex-1 text-center leading-tight [overflow-wrap:anywhere] ${biggieDiff !== 0 ? "font-extrabold text-gold-ink" : "font-semibold text-muted"}`}>
            {biggieDiff !== 0 ? `+${Math.abs(biggieDiff)} Biggies to @${biggieLeaderHandle}` : "Level on Biggies"}
          </span>
          <span className="shrink-0 font-semibold text-muted tabular-nums">
            Biggies {totals[0]}–{totals[1]}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setBarOpen((v) => !v)}
          aria-expanded={barOpen}
          className="mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1 py-0.5 text-[11px] font-bold text-faint"
        >
          {barOpen ? "Hide match details" : "Match details"}
          <Chevron open={barOpen} />
        </button>
        {barOpen ? (
          <dl className="mt-1 space-y-1.5 border-t border-line pt-2.5 text-[12.5px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Biggies, all games</dt>
              <dd className="shrink-0 font-bold tabular-nums text-ink">
                {totals[0]}–{totals[1]}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Biggie balance</dt>
              <dd className="max-w-[60%] text-right font-bold text-ink [overflow-wrap:anywhere]">{barBalance}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Stake each · per Biggie</dt>
              <dd className="shrink-0 font-bold tabular-nums text-ink">
                {fmtNaira(bout.matchStakeKobo)} · {fmtNaira(bout.biggieValueKobo)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Format</dt>
              <dd className="shrink-0 font-bold text-ink">
                {bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf} · First to ${bout.gamesRequiredToWin}`}
              </dd>
            </div>
          </dl>
        ) : null}
      </div>

      {/* Straight into the current game */}
      {currentGame?.gameId ? (
        <div className="mt-3">
          {isPlayer ? (
            <a
              href={`/game/${currentGame.gameId}`}
              className="koala-btn-amber flex min-h-[48px] w-full items-center justify-center rounded-full px-6 text-sm font-extrabold sm:w-auto sm:justify-start"
            >
              {currentGame.status === "live" ? `Open Game ${currentGame.gameNumber}` : `View Game ${currentGame.gameNumber}`}
            </a>
          ) : (
            <a
              href={`/watch/${currentGame.gameId}`}
              className="koala-btn-slate flex min-h-[48px] w-full items-center justify-center rounded-full px-6 text-sm font-extrabold sm:w-auto sm:justify-start"
            >
              Watch Game {currentGame.gameNumber}
            </a>
          )}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 rounded-2xl border border-crimson/30 bg-surface px-4 py-3 text-[14px] font-semibold text-crimson-ink">
          {error}
        </p>
      ) : null}

      {/* Status actions (pre-start only) */}
      {bout.status === "awaiting_opponent" ? (
        <section className={`${cardCls} mt-4`}>
          <h2 className="text-[16px] font-extrabold text-ink">
            {players[1] ? `Waiting for @${handle1}` : "Waiting for an opponent"}
          </h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
            {players[1]
              ? `@${handle0} invited @${handle1}. The bout starts when they accept these terms.`
              : "Share your invite link. The first player who accepts takes the other seat."}{" "}
            The invite expires {fmtDate(bout.expiresAt)}.
          </p>
          {isCreator && localToken ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={copyLink} className="koala-btn-amber min-h-[46px] cursor-pointer rounded-full px-5 text-sm font-extrabold">
                {copied ? "Link copied ✓" : "Copy invite link"}
              </button>
              <button type="button" disabled={busy} onClick={() => void act("regenerate-link")} className="koala-btn-slate min-h-[46px] cursor-pointer rounded-full px-5 text-sm font-bold disabled:opacity-50">
                Make a new link
              </button>
            </div>
          ) : null}
          {!isCreator && viewerUserId ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void act("accept", { token: localToken })} className="koala-btn-amber min-h-[46px] cursor-pointer rounded-full px-5 text-sm font-extrabold disabled:opacity-50">
                Accept these terms
              </button>
              <button type="button" disabled={busy} onClick={() => void act("decline")} className="koala-btn-slate min-h-[46px] cursor-pointer rounded-full px-5 text-sm font-bold disabled:opacity-50">
                Decline
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {bout.status === "ready" && isPlayer ? (
        <section className={`${cardCls} mt-4`}>
          <h2 className="text-[16px] font-extrabold text-ink">Both players are in</h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">The terms are locked. Start Game 1 when you are both ready.</p>
          <button type="button" disabled={busy} onClick={() => void act("start")} className="koala-btn-amber mt-4 min-h-[50px] w-full cursor-pointer rounded-full px-6 text-[15px] font-extrabold disabled:opacity-50 sm:w-auto">
            {busy ? "Starting…" : "Start Game 1"}
          </button>
        </section>
      ) : null}

      {/* Biggies: bout-wide first, then by category, then per game */}
      <section id="vegas-biggies" className={`${cardCls} mt-4 scroll-mt-[150px]`} aria-label="Biggies">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-[16px] font-extrabold text-ink">Biggies</h2>
          <span className="text-[12.5px] font-semibold text-muted">
            {centre.games.length > 0 ? `${totalAwards} awarded · ${centre.games.length} ${centre.games.length === 1 ? "game" : "games"}` : "Not started yet"}
          </span>
        </div>

        <p className="mt-3.5 text-[12px] font-bold text-muted">Bout-wide — all games</p>
        <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <p className="min-w-0 text-[14px] leading-tight font-extrabold text-ink [overflow-wrap:anywhere]">@{handle0}</p>
          <p className="text-[30px] leading-none font-black tabular-nums text-ink">
            {totals[0]}
            <span className="mx-1 text-faint">–</span>
            {totals[1]}
          </p>
          <p className="min-w-0 text-right text-[14px] leading-tight font-extrabold text-ink [overflow-wrap:anywhere]">@{handle1}</p>
        </div>
        {totalAwards > 0 ? (
          <>
            <div
              className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-surface-3"
              role="img"
              aria-label={`Biggies split: ${totals[0]} to @${handle0}, ${totals[1]} to @${handle1}`}
            >
              <div className="bg-[#229968]" style={{ width: `${pct0}%` }} />
              <div className="flex-1 bg-[#e03e52]" />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-muted tabular-nums">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {pct0.toFixed(1)}% · @{handle0}
              </span>
              <span className="min-w-0 text-right [overflow-wrap:anywhere]">
                @{handle1} · {(100 - pct0).toFixed(1)}%
              </span>
            </div>
            <p className="mt-2 text-[13.5px] font-semibold text-ink">
              {biggieDiff === 0
                ? "Level overall — no Biggie advantage."
                : `+${Math.abs(biggieDiff)} Biggies to @${biggieLeaderHandle}${
                    bout.biggieValueKobo > 0 ? ` · ${fmtNaira(Math.abs(biggieDiff) * bout.biggieValueKobo)} advantage` : ""
                  }`}
            </p>
          </>
        ) : (
          <p className="mt-2 text-[13.5px] text-faint">
            {centre.games.length > 0 ? "No Biggies awarded yet in this bout." : "Biggies appear here once Game 1 starts."}
          </p>
        )}

        {centre.games.length > 0 ? (
          <>
            <h3 className="mt-5 text-[13px] font-extrabold text-ink">By category — all games</h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-bold text-muted">
              <span className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
                <PlayerAvatar src={players[0]?.avatarUrl} name={players[0]?.fullName || handle0} size={18} /> @{handle0}
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
                <PlayerAvatar src={players[1]?.avatarUrl} name={players[1]?.fullName || handle1} size={18} /> @{handle1}
              </span>
              <span className="font-semibold text-faint">Counts read left to right. Tap a category for its games.</span>
            </div>
            <div className="mt-2 divide-y divide-line rounded-xl border border-line px-3">
              {categoryBreakdown.map(({ cat, perGame, counts }) => (
                <details key={cat.key} className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2 [&::-webkit-details-marker]:hidden">
                    <BiggieTile face={cat.face} points={cat.points} bingo={cat.bingo} size={28} />
                    <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-ink [overflow-wrap:anywhere]">{cat.label}</span>
                    <span className="w-[58px] shrink-0 text-right text-[13.5px] font-extrabold tabular-nums">
                      <span className={counts[0] > 0 ? "text-ink" : "text-faint"}>{counts[0]}</span>
                      <span className="mx-0.5 font-semibold text-faint">–</span>
                      <span className={counts[1] > 0 ? "text-ink" : "text-faint"}>{counts[1]}</span>
                    </span>
                    <span className="group-open:hidden">
                      <Chevron />
                    </span>
                    <span className="hidden group-open:block">
                      <Chevron open />
                    </span>
                  </summary>
                  <div className="space-y-1 pb-2.5 pl-[38px] text-[12.5px] leading-snug text-muted">
                    {perGame.filter((p) => p.award).length === 0 ? (
                      <p>Not awarded in any game yet.</p>
                    ) : (
                      perGame
                        .filter((p) => p.award)
                        .map(({ game, award }) => (
                          <p key={game.id} className="[overflow-wrap:anywhere]">
                            Game {game.gameNumber} — @{award!.boutPlayerIndex === 0 ? handle0 : handle1} · {resolutionLabel(award!)}
                          </p>
                        ))
                    )}
                  </div>
                </details>
              ))}
            </div>
          </>
        ) : null}

        {selectedGame ? (
          <>
            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-[13px] font-extrabold text-ink">Biggies in Game {selectedGame.gameNumber}</h3>
              <span className="text-[12.5px] font-semibold text-muted tabular-nums">
                {selectedGame.status === "live"
                  ? "Live now · "
                  : selectedGame.status === "pending"
                    ? "Setting up · "
                    : ""}
                {selectedCounts[0]}–{selectedCounts[1]} in this game
              </span>
            </div>
            {centre.games.length > 1 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Choose a game">
                {centre.games.map((g) => {
                  const active = g.id === selectedGame.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedGameId(g.id);
                        setOpenBiggie(null);
                      }}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-bold transition ${
                        active ? "border-ink bg-ink text-surface" : "border-line-strong bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      {g.status === "live" ? <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden="true" /> : null}
                      Game {g.gameNumber}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-2.5">
              {CATEGORIES.map(({ key, label, face, points, bingo }) => {
                const award = selectedAwards.get(key);
                const holder = award && (award.boutPlayerIndex === 0 || award.boutPlayerIndex === 1) ? (award.boutPlayerIndex as 0 | 1) : null;
                const holderPlayer = holder !== null ? players[holder] : null;
                const isOpen = openBiggie === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenBiggie(isOpen ? null : key)}
                    className="flex min-h-[110px] cursor-pointer flex-col items-center rounded-[14px] border border-line bg-surface-2 px-2 py-2.5 text-center"
                  >
                    <BiggieTile face={face} points={points} bingo={bingo} size={36} />
                    <span className="mt-1.5 text-[10.5px] leading-tight font-bold text-muted">{label}</span>
                    {award && holder !== null ? (
                      <>
                        <span className="mt-1 flex min-w-0 items-center gap-1.5">
                          {holderPlayer ? (
                            <PlayerAvatar src={holderPlayer.avatarUrl} name={holderPlayer.fullName || holderPlayer.handle} size={18} />
                          ) : null}
                          <span className="min-w-0 text-[11.5px] leading-tight font-extrabold text-ink [overflow-wrap:anywhere]">
                            @{holderPlayer?.handle ?? (holder === 0 ? handle0 : handle1)}
                          </span>
                        </span>
                        <span className="mt-0.5 text-[10px] leading-tight font-semibold text-faint">{resolutionLabel(award)}</span>
                      </>
                    ) : (
                      <span className="mt-1 text-[11px] font-semibold text-faint">{completed ? "Not won" : "Not won yet"}</span>
                    )}
                    {isOpen ? (
                      <span className="mt-1.5 w-full border-t border-line pt-1.5 text-[10.5px] leading-snug font-medium text-muted">
                        {award && holder !== null
                          ? awardDetail(award, selectedGame.gameNumber, holder === 0 ? handle0 : handle1)
                          : selectedGame.status === "live"
                            ? `Still to be decided in Game ${selectedGame.gameNumber}.`
                            : `Not won in Game ${selectedGame.gameNumber}.`}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          A Biggie is won the moment its tile is played. A tile still on your rack counts too — but only once the game ends. Spectators
          never see racks in a Vegas bout. Tap any Biggie for its record.
        </p>
      </section>

      {/* Money */}
      <section className={`${cardCls} mt-4`} aria-label="Money scorecard">
        <h2 className="text-[16px] font-extrabold text-ink">Money, as agreed</h2>
        {completed && winnerBoutPlayer !== null ? (
          <>
            <p className="mt-3.5 text-[12px] font-bold text-muted">Net result</p>
            <p className="mt-1 text-[34px] leading-none font-black tabular-nums text-ink">{fmtNaira(netAmountKobo)}</p>
            <p className="mt-1.5 text-[15px] font-bold text-ink">
              {netAmountKobo === 0 ? "Nothing moves — the stake and Biggies cancel out." : `@${netReceiverHandle} receives from @${netPayerHandle}`}
            </p>
            <dl className="mt-4 space-y-2.5 border-t border-line pt-3.5 text-[14.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">
                  Bout stake
                  <span className="block text-[12px] font-medium text-faint [overflow-wrap:anywhere]">
                    from @{loserHandle} to @{winnerHandle}
                  </span>
                </dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">{fmtNaira(bout.matchStakeKobo)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">
                  {biggieDiff === 0 ? "Biggies advantage" : `Biggies advantage (${Math.abs(biggieDiff)} × ${fmtNaira(bout.biggieValueKobo)})`}
                  <span className="block text-[12px] font-medium text-faint [overflow-wrap:anywhere]">
                    {biggieDiff === 0
                      ? `Level at ${totals[0]}–${totals[1]} — no Biggie money moves`
                      : biggieToWinnerKobo > 0
                        ? `from @${loserHandle} to @${winnerHandle}`
                        : `from @${winnerHandle} to @${loserHandle}`}
                  </span>
                </dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">{fmtNaira(Math.abs(biggieToWinnerKobo))}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
                <dt className="min-w-0 font-extrabold text-ink">Total</dt>
                <dd className="shrink-0 text-[16px] font-extrabold tabular-nums text-ink">{fmtNaira(netAmountKobo)}</dd>
              </div>
            </dl>
          </>
        ) : bout.status === "in_progress" ? (
          <>
            <p className="mt-3.5 text-[12px] font-bold text-muted">Biggie balance so far</p>
            <p className="mt-1 text-[26px] leading-none font-black tabular-nums text-ink">
              {fmtNaira(Math.abs(biggieDiff) * bout.biggieValueKobo)}
            </p>
            <p className="mt-1.5 text-[14px] font-semibold text-ink">
              {biggieDiff === 0 ? "Level — no Biggie money has moved yet." : `from @${biggieTrailerHandle} to @${biggieLeaderHandle} so far`}
            </p>
            <dl className="mt-4 space-y-2.5 border-t border-line pt-3.5 text-[14.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">Stake, each player</dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">{fmtNaira(bout.matchStakeKobo)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">Each Biggie</dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">{fmtNaira(bout.biggieValueKobo)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">
                  Biggies so far <span className="text-faint">(all games)</span>
                </dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">
                  {totals[0]}–{totals[1]}
                </dd>
              </div>
            </dl>
          </>
        ) : bout.status === "cancelled" ? (
          <p className="mt-2 text-[14.5px] leading-relaxed text-muted">
            This bout was cancelled, so no money moves. The agreed stake was {fmtNaira(bout.matchStakeKobo)} each, with{" "}
            {fmtNaira(bout.biggieValueKobo)} per Biggie.
          </p>
        ) : (
          <>
            <dl className="mt-3 space-y-2.5 text-[14.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">Stake, each player</dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">{fmtNaira(bout.matchStakeKobo)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="min-w-0 text-muted">Each Biggie</dt>
                <dd className="shrink-0 font-bold tabular-nums text-ink">{fmtNaira(bout.biggieValueKobo)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[14px] leading-relaxed text-muted">Biggie money is counted as each game is played, game by game.</p>
          </>
        )}
        <p className="mt-3.5 text-[12px] leading-relaxed text-faint">
          Koala records the terms and counts the Biggies. Koala does not hold, move, or guarantee stake money — players settle between
          themselves.
        </p>
      </section>

      {/* Games history */}
      {centre.games.length > 0 ? (
        <section className="mt-6" aria-label="Games">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-[16px] font-extrabold text-ink">Games</h2>
            <span className="text-[12.5px] font-semibold text-muted">
              {gamesPlayed > 0 ? `${gamesPlayed} of ${bout.formatBestOf} played` : `${centre.games.length} ${centre.games.length === 1 ? "game" : "games"} · ${statusWord(bout.status)}`}
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {centre.games.map((g) => {
              const awards = awardsForGame(g);
              const p1Biggies = [...awards.values()].filter((a) => a.boutPlayerIndex === 0).length;
              const p2Biggies = [...awards.values()].filter((a) => a.boutPlayerIndex === 1).length;
              const hasForfeit = [...awards.values()].some((a) => a.resolutionType === "FORFEIT_RESOLUTION");
              const winnerHandle = g.winnerBoutPlayer === 0 ? handle0 : g.winnerBoutPlayer === 1 ? handle1 : null;
              const biggiesFor = p1Biggies === p2Biggies ? `Biggies ${p1Biggies}–${p2Biggies}` : `Biggies ${p1Biggies}–${p2Biggies} to @${p1Biggies > p2Biggies ? handle0 : handle1}`;
              return (
                <div key={g.id} className="flex items-center gap-3 rounded-2xl border border-line-strong bg-surface px-4 py-3 shadow-[0_1px_3px_rgba(35,31,26,0.06)]">
                  <span className="w-[62px] shrink-0 text-[13.5px] font-extrabold text-ink">Game {g.gameNumber}</span>
                  <button
                    type="button"
                    onClick={() => inspectGame(g.id)}
                    aria-label={`Inspect Biggies from Game ${g.gameNumber}`}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <span className="block text-[15px] font-bold text-ink tabular-nums [overflow-wrap:anywhere]">
                      {typeof g.playerOneScore === "number"
                        ? `${g.playerOneScore}–${g.playerTwoScore}`
                        : g.status === "live"
                          ? "Live now"
                          : g.status === "pending"
                            ? "Setting up"
                            : (g.endReason ?? "No score")}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-muted [overflow-wrap:anywhere]">
                      {winnerHandle ? `@${winnerHandle} won · ` : ""}
                      {biggiesFor}
                      {hasForfeit ? " · includes a forfeit award" : ""}
                    </span>
                  </button>
                  {g.gameId ? (
                    <a href={isPlayer ? `/game/${g.gameId}` : `/watch/${g.gameId}`} className="shrink-0 text-[13px] font-extrabold text-gold-ink underline-offset-4 hover:underline">
                      {g.status === "live" && isPlayer ? "Play →" : "Watch →"}
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
          {completed && isPlayer ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-strong bg-surface px-4 py-3 shadow-[0_1px_3px_rgba(35,31,26,0.06)]">
              <p className="max-w-md flex-1 text-[13.5px] leading-snug text-muted">
                Want another game? A friendly rematch has no Vegas scoring.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void friendlyRematch()}
                className="koala-btn-slate min-h-[42px] shrink-0 cursor-pointer rounded-full px-4 text-[13px] font-extrabold disabled:opacity-50"
              >
                {busy ? "Starting…" : "Start friendly rematch"}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Agreed terms (collapsible) */}
      <details
        open={termsOpen}
        onToggle={(e) => setTermsOpen(e.currentTarget.open)}
        className={`${cardCls} group mt-4`}
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
          <span className="text-[16px] font-extrabold text-ink">Agreed terms</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="text-[12.5px] font-semibold text-muted tabular-nums [overflow-wrap:anywhere]">{termsSummary}</span>
            <span className="group-open:hidden">
              <Chevron />
            </span>
            <span className="hidden group-open:block">
              <Chevron open />
            </span>
          </span>
        </summary>
        <dl className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3.5">
          {[
            ["Format", formatLabel],
            ["Stake, each player", fmtNaira(bout.matchStakeKobo)],
            ["Each Biggie", fmtNaira(bout.biggieValueKobo)],
            ["Clock and dictionary", `${bout.minutesPerSide} min · ${bout.dictionary}`],
            ["Rated games", bout.rated ? "Yes" : "No"],
            ["Who can watch", bout.visibility === "public" ? "Anyone" : "Invite only"],
          ].map(([dt, dd]) => (
            <div key={dt} className="min-w-0">
              <dt className="text-[12.5px] font-semibold text-muted">{dt}</dt>
              <dd className="mt-0.5 text-[14.5px] font-bold text-ink [overflow-wrap:anywhere]">{dd}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3.5 text-[13px] leading-relaxed text-faint">{termsNote}</p>

        {isCreator && preStart ? (
          <div className="mt-4 border-t border-line pt-4">
            <h3 className="text-[14px] font-extrabold text-ink">Change the terms</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Saving creates a new version of the terms. Your opponent has to accept the new version before the bout can start.
            </p>
            <form onSubmit={onEdit} className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="vegas-edit-title">Title</label>
                <input id="vegas-edit-title" className={`${inputCls} mt-1.5`} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={80} />
              </div>
              <div>
                <label className={labelCls} htmlFor="vegas-edit-format">Format, best of (odd, 1–15)</label>
                <input id="vegas-edit-format" className={`${inputCls} mt-1.5`} inputMode="numeric" value={editFormat} onChange={(e) => setEditFormat(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="vegas-edit-stake">Stake per player (₦)</label>
                <input id="vegas-edit-stake" className={`${inputCls} mt-1.5`} inputMode="numeric" value={editStake} onChange={(e) => setEditStake(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="vegas-edit-biggie">Value per Biggie (₦)</label>
                <input id="vegas-edit-biggie" className={`${inputCls} mt-1.5`} inputMode="numeric" value={editBiggie} onChange={(e) => setEditBiggie(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="vegas-edit-visibility">Who can watch</label>
                <select id="vegas-edit-visibility" className={`${inputCls} mt-1.5`} value={editVisibility} onChange={(e) => setEditVisibility(e.target.value)}>
                  <option value="public">Anyone</option>
                  <option value="unlisted">Invite only</option>
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="vegas-edit-scheduled">Start time (optional)</label>
                <input id="vegas-edit-scheduled" type="datetime-local" className={`${inputCls} mt-1.5`} value={editScheduled} onChange={(e) => setEditScheduled(e.target.value)} />
              </div>
              <button type="submit" disabled={busy} className="koala-btn-slate min-h-[48px] cursor-pointer rounded-full px-5 text-sm font-extrabold disabled:opacity-50 sm:col-span-2">
                Save new terms
              </button>
            </form>
          </div>
        ) : null}
      </details>

      {isPlayer && preStart ? (
        <button type="button" disabled={busy} onClick={() => void act("cancel")} className="mt-3 cursor-pointer text-sm font-semibold text-crimson-ink underline underline-offset-4 disabled:opacity-50">
          Cancel this bout
        </button>
      ) : null}
    </div>
  );
}
