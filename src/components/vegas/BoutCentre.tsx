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

const CATEGORIES: { key: string; label: string; face: string; points?: number }[] = [
  { key: "J", label: "J tile", face: "J", points: 10 },
  { key: "K", label: "K tile", face: "K", points: 5 },
  { key: "Q", label: "Q tile", face: "Q", points: 10 },
  { key: "X", label: "X tile", face: "X", points: 8 },
  { key: "Z", label: "Z tile", face: "Z", points: 10 },
  { key: "FIRST_BLANK", label: "First blank", face: "?" },
  { key: "SECOND_BLANK", label: "Second blank", face: "?" },
  { key: "FIRST_BINGO", label: "First bingo", face: "7" },
  { key: "SECOND_BINGO", label: "Second bingo", face: "7" },
];

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(kobo / 100)}`;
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
      return award.sourceTurn ? `Played · turn ${award.sourceTurn}` : "Played";
    case "REMAINING_ON_RACK":
      return "Held at game end";
    case "FORFEIT_RESOLUTION":
      return "Awarded on forfeit";
    default:
      return award.resolutionType.replace(/_/g, " ").toLowerCase();
  }
}

function ScorebugSide({
  player,
  align,
}: {
  player: CentrePlayer;
  align: "left" | "right";
}) {
  const right = align === "right";
  if (!player) {
    return (
      <div className={`min-w-0 ${right ? "text-right" : "text-left"}`}>
        <p className="text-[13px] leading-snug font-semibold text-muted [overflow-wrap:anywhere]">Waiting for an opponent…</p>
      </div>
    );
  }
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${right ? "items-end text-right" : "items-start text-left"}`}>
      <span className={`flex items-center gap-1.5 ${right ? "flex-row-reverse" : ""}`}>
        <PlayerAvatar src={player.avatarUrl} name={player.fullName || player.handle} size={30} />
        {player.countryCode ? <CountryFlag code={player.countryCode} size={13} /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] leading-[1.15] font-extrabold text-ink [overflow-wrap:anywhere]">@{player.handle}</span>
        {player.fullName && player.fullName !== player.handle ? (
          <span className="mt-0.5 hidden text-[11.5px] leading-snug text-muted [overflow-wrap:anywhere] sm:block">{player.fullName}</span>
        ) : null}
      </span>
    </div>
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

  const handle0 = players[0]?.handle ?? "Player 1";
  const handle1 = players[1]?.handle ?? "Player 2";
  const matchupTitle = players[0] || players[1] ? `@${handle0} vs @${handle1}` : "Koala Vegas bout";
  const heading = bout.title?.trim() ? bout.title : matchupTitle;

  // Money sentences, in plain words with names instead of "P1 view" jargon.
  const biggieDiff = totals[0] - totals[1];
  let moneySentence: string | null = null;
  if (bout.status === "cancelled") {
    moneySentence = "This bout was cancelled, so no money moves.";
  } else if (completed && winnerBoutPlayer !== null) {
    const winnerHandle = winnerBoutPlayer === 0 ? handle0 : handle1;
    const loserHandle = winnerBoutPlayer === 0 ? handle1 : handle0;
    const biggieToWinnerKobo = winnerBoutPlayer === 0 ? biggieAdvantageP1Kobo : -biggieAdvantageP1Kobo;
    const biggiePart =
      biggieDiff === 0
        ? `Biggies finished ${totals[0]}–${totals[1]}, so no Biggie money moves.`
        : biggieToWinnerKobo > 0
          ? `On Biggies (${totals[0]}–${totals[1]}), ${fmtNaira(biggieToWinnerKobo)} moves from @${loserHandle} to @${winnerHandle}.`
          : `On Biggies (${totals[0]}–${totals[1]}), ${fmtNaira(-biggieToWinnerKobo)} moves from @${winnerHandle} to @${loserHandle}.`;
    const netPart =
      combinedP1Kobo === null || combinedP1Kobo === 0
        ? "Net: nothing moves."
        : combinedP1Kobo > 0
          ? `Net: ${fmtNaira(combinedP1Kobo)} moves from @${handle1} to @${handle0}.`
          : `Net: ${fmtNaira(-combinedP1Kobo)} moves from @${handle0} to @${handle1}.`;
    moneySentence = `@${winnerHandle} wins the bout. The stake moves ${fmtNaira(bout.matchStakeKobo)} from @${loserHandle} to @${winnerHandle}. ${biggiePart} ${netPart}`;
  } else if (bout.status === "in_progress") {
    if (biggieDiff === 0) {
      moneySentence = `Biggies are level at ${totals[0]}–${totals[1]}, so no Biggie money has moved yet.`;
    } else {
      const leader = biggieDiff > 0 ? handle0 : handle1;
      const trailer = biggieDiff > 0 ? handle1 : handle0;
      moneySentence = `@${leader} leads on Biggies ${totals[0]}–${totals[1]} — that is ${fmtNaira(Math.abs(biggieDiff) * bout.biggieValueKobo)} from @${trailer} to @${leader} so far.`;
    }
  } else if (preStart) {
    moneySentence = "Biggie money is counted as each game is played, game by game.";
  }

  const termsNote =
    bout.status === "cancelled"
      ? "This bout was cancelled before it started."
      : preStart
        ? bout.status === "ready"
          ? "Both players have accepted these terms."
          : "These terms lock once both players accept them."
        : "Both players accepted these terms.";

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
  const cardCls = "rounded-[20px] border border-line-strong bg-surface p-5 shadow-card";
  const currentGameNumber = Math.min(currentGame?.gameNumber ?? bout.currentGameNumber, bout.formatBestOf);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 pt-5 sm:px-6 sm:pt-8">
      {/* Heading */}
      <p className="text-[12px] font-bold text-faint">Koala Vegas bout</p>
      <h1 className="mt-1.5 text-[28px] leading-[1.12] font-black tracking-tight text-ink [overflow-wrap:anywhere] sm:text-[34px]">
        {heading}
      </h1>
      {bout.title?.trim() ? (
        <p className="mt-1.5 text-[14px] font-semibold text-muted [overflow-wrap:anywhere]">{matchupTitle}</p>
      ) : null}
      {bout.description ? <p className="mt-2 text-[15px] leading-relaxed text-muted">{bout.description}</p> : null}

      {/* Scorebug */}
      <div className="sticky top-[60px] z-30 mt-5 rounded-[20px] border border-line-strong bg-surface px-4 py-3.5 shadow-card sm:px-5 lg:top-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
          <ScorebugSide player={players[0]} align="left" />
          <div className="shrink-0 text-center leading-none">
            <div className="text-[28px] font-black tabular-nums text-ink">
              {bout.playerOneWins}
              <span className="mx-1 text-faint">–</span>
              {bout.playerTwoWins}
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold whitespace-nowrap text-muted">
              {bout.status === "in_progress" ? (
                <span className="animate-live-breath inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald" aria-hidden="true" />
              ) : null}
              <span>
                {preStart
                  ? statusWord(bout.status)
                  : bout.formatBestOf === 1
                    ? `Game ${currentGameNumber}`
                    : `Game ${currentGameNumber} · First to ${bout.gamesRequiredToWin}`}
              </span>
            </div>
          </div>
          <ScorebugSide player={players[1]} align="right" />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12.5px] font-semibold text-muted">
          <span className="min-w-0">
            <span className="font-extrabold tabular-nums text-ink">{totals[0]}</span> Biggies
          </span>
          <span className="flex min-w-0 items-center justify-center gap-1.5 text-center">
            {completed && winnerBoutPlayer !== null ? (
              <span className="font-bold text-gold-ink [overflow-wrap:anywhere]">
                @{winnerBoutPlayer === 0 ? handle0 : handle1} wins the bout
              </span>
            ) : bout.status === "in_progress" ? (
              biggieDiff === 0 ? (
                <span>Level on Biggies</span>
              ) : (
                <span className="font-bold text-gold-ink tabular-nums [overflow-wrap:anywhere]">
                  {fmtNaira(Math.abs(biggieDiff) * bout.biggieValueKobo)} to @{biggieDiff > 0 ? handle0 : handle1} on Biggies
                </span>
              )
            ) : (
              <span>{statusWord(bout.status)}</span>
            )}
          </span>
          <span className="min-w-0 text-right">
            Biggies <span className="font-extrabold tabular-nums text-ink">{totals[1]}</span>
          </span>
        </div>
      </div>

      {/* Agreed terms */}
      <section className={`${cardCls} mt-4`} aria-label="Agreed terms">
        <h2 className="text-[17px] font-extrabold text-ink">Agreed terms</h2>
        <dl className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3.5">
          {[
            ["Format", bout.formatBestOf === 1 ? "One game" : `Best of ${bout.formatBestOf}`],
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
      </section>

      {error ? (
        <p role="alert" className="mt-4 rounded-2xl border border-crimson/30 bg-surface px-4 py-3 text-[14px] font-semibold text-crimson-ink">
          {error}
        </p>
      ) : null}

      {/* Status actions */}
      {bout.status === "awaiting_opponent" ? (
        <section className={`${cardCls} mt-4`}>
          <h2 className="text-[17px] font-extrabold text-ink">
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
          <h2 className="text-[17px] font-extrabold text-ink">Both players are in</h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">The terms are locked. Start Game 1 when you are both ready.</p>
          <button type="button" disabled={busy} onClick={() => void act("start")} className="koala-btn-amber mt-4 min-h-[50px] w-full cursor-pointer rounded-full px-6 text-[15px] font-extrabold disabled:opacity-50 sm:w-auto">
            {busy ? "Starting…" : "Start Game 1"}
          </button>
        </section>
      ) : null}

      {isCreator && preStart ? (
        <details className={`${cardCls} mt-4`}>
          <summary className="cursor-pointer text-[15px] font-extrabold text-ink">Change the terms</summary>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
            Saving creates a new version of the terms. Your opponent has to accept the new version before the bout can start.
          </p>
          <form onSubmit={onEdit} className="mt-4 grid gap-3.5 sm:grid-cols-2">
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
        </details>
      ) : null}

      {isPlayer && preStart ? (
        <button type="button" disabled={busy} onClick={() => void act("cancel")} className="mt-3 cursor-pointer text-sm font-semibold text-crimson-ink underline underline-offset-4 disabled:opacity-50">
          Cancel this bout
        </button>
      ) : null}

      {completed && isPlayer ? (
        <section className={`${cardCls} mt-4`}>
          <h2 className="text-[17px] font-extrabold text-ink">Play again?</h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
            Start a friendly rematch — no Vegas scoring this time, just another game between you.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void friendlyRematch()}
            className="koala-btn-slate mt-4 min-h-[48px] w-full cursor-pointer rounded-full px-6 text-sm font-extrabold disabled:opacity-50 sm:w-auto"
          >
            {busy ? "Starting…" : "Start friendly rematch"}
          </button>
        </section>
      ) : null}

      {/* Current game */}
      {currentGame ? (
        <section className={`${cardCls} mt-4`}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-[17px] font-extrabold text-ink">
              Game {currentGame.gameNumber}
              <span className="ml-2 text-[13.5px] font-semibold text-muted">
                {currentGame.status === "live"
                  ? "Live now"
                  : currentGame.status === "pending"
                    ? "Setting up"
                    : (currentGame.endReason ?? statusWord(currentGame.status))}
              </span>
            </h2>
            {currentGame.gameId ? (
              isPlayer ? (
                <a href={`/game/${currentGame.gameId}`} className="koala-btn-amber inline-flex min-h-[48px] items-center justify-center rounded-full px-6 text-sm font-extrabold sm:shrink-0">
                  {currentGame.status === "live" ? `Open Game ${currentGame.gameNumber}` : `View Game ${currentGame.gameNumber}`}
                </a>
              ) : (
                <a href={`/watch/${currentGame.gameId}`} className="koala-btn-slate inline-flex min-h-[48px] items-center justify-center rounded-full px-6 text-sm font-extrabold sm:shrink-0">
                  Watch Game {currentGame.gameNumber}
                </a>
              )
            ) : null}
          </div>
          {typeof currentGame.playerOneScore === "number" && typeof currentGame.playerTwoScore === "number" ? (
            <p className="mt-2 text-[15px] leading-relaxed font-semibold text-muted tabular-nums">
              Score in this game: @{handle0} {currentGame.playerOneScore} – {currentGame.playerTwoScore} @{handle1}
            </p>
          ) : currentGame.status === "live" ? (
            <p className="mt-2 text-[14.5px] text-muted">The board is live. Scores and Biggies update here as the game goes.</p>
          ) : currentGame.status === "pending" ? (
            <p className="mt-2 text-[14.5px] text-muted">Setting up the board…</p>
          ) : (
            <p className="mt-2 text-[14.5px] text-muted">This game has no score to show.</p>
          )}
        </section>
      ) : null}

      {/* Biggies grid */}
      <section className={`${cardCls} mt-4`} aria-label="Biggies scorecard">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-[17px] font-extrabold text-ink">Biggies in this game</h2>
          <span className="text-[13px] font-semibold text-muted tabular-nums">
            @{handle0} {totals[0]} · @{handle1} {totals[1]}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {CATEGORIES.map(({ key, label, face, points }) => {
            const award = currentAwards.get(key);
            const holder = award?.boutPlayerIndex === 0 || award?.boutPlayerIndex === 1 ? (award.boutPlayerIndex as 0 | 1) : null;
            const holderPlayer = holder !== null ? players[holder] : null;
            return (
              <div
                key={key}
                className="flex min-h-[118px] flex-col items-center rounded-2xl border border-line-strong bg-surface-2 px-2 py-3 text-center sm:min-h-[126px] sm:py-3.5"
              >
                <span className="koala-tile-ivory relative grid h-10 w-10 place-items-center rounded-[9px] text-[17px] leading-none font-black">
                  {face}
                  {points ? (
                    <span className="absolute right-1 bottom-0.5 text-[8px] font-bold text-[#7a6d53]">{points}</span>
                  ) : null}
                </span>
                <span className="mt-2 text-[11px] leading-tight font-bold tracking-wide text-muted">{label}</span>
                {award && holder !== null ? (
                  <>
                    <span className={`mt-1.5 flex min-w-0 items-center gap-1.5 ${holderPlayer ? "" : "justify-center"}`}>
                      {holderPlayer ? (
                        <PlayerAvatar src={holderPlayer.avatarUrl} name={holderPlayer.fullName || holderPlayer.handle} size={18} />
                      ) : null}
                      <span className="min-w-0 text-[12px] leading-tight font-extrabold text-ink [overflow-wrap:anywhere]">
                        @{holderPlayer?.handle ?? (holder === 0 ? handle0 : handle1)}
                      </span>
                    </span>
                    <span className="mt-1 text-[10.5px] leading-tight font-semibold text-faint">{resolutionLabel(award)}</span>
                  </>
                ) : (
                  <span className="mt-1.5 text-[11px] font-semibold text-faint">{completed ? "Not won" : "Not won yet"}</span>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3.5 text-[12.5px] leading-relaxed text-faint">
          A Biggie is won the moment its tile is played. A tile still on your rack counts too — but only once the game ends.
          Spectators never see racks in a Vegas bout.
        </p>
      </section>

      {/* Money */}
      <section className={`${cardCls} mt-4`} aria-label="Money scorecard">
        <h2 className="text-[17px] font-extrabold text-ink">Money, as agreed</h2>
        <dl className="mt-3 space-y-2.5 text-[14.5px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-muted">Stake, each player</dt>
            <dd className="shrink-0 text-right font-bold tabular-nums text-ink">{fmtNaira(bout.matchStakeKobo)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-muted">Each Biggie</dt>
            <dd className="shrink-0 text-right font-bold tabular-nums text-ink">{fmtNaira(bout.biggieValueKobo)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-muted">
              Biggies so far <span className="text-faint">(all games)</span>
            </dt>
            <dd className="shrink-0 text-right font-bold tabular-nums text-ink">
              {totals[0]} – {totals[1]}
            </dd>
          </div>
        </dl>
        {moneySentence ? (
          <p className={`mt-3.5 text-[14.5px] leading-relaxed ${completed ? "font-semibold text-ink" : "text-muted"}`}>{moneySentence}</p>
        ) : null}
        <p className="mt-2.5 text-[12.5px] leading-relaxed text-faint">
          Koala records the terms and the Biggie count. Koala does not hold, move, or guarantee stake money — players settle between
          themselves.
        </p>
      </section>

      {/* Games history */}
      {centre.games.length > 0 ? (
        <section className="mt-6" aria-label="Games">
          <h2 className="text-[17px] font-extrabold text-ink">Games</h2>
          <div className="mt-3 space-y-2">
            {centre.games.map((g) => {
              const p1Biggies = g.awards.filter((a) => a.boutPlayerIndex === 0).length;
              const p2Biggies = g.awards.filter((a) => a.boutPlayerIndex === 1).length;
              const hasForfeit = g.awards.some((a) => a.resolutionType === "FORFEIT_RESOLUTION");
              const winnerHandle =
                g.winnerBoutPlayer === 0 ? handle0 : g.winnerBoutPlayer === 1 ? handle1 : null;
              const biggiesLine =
                p1Biggies === p2Biggies
                  ? `Biggies ${p1Biggies}–${p2Biggies}`
                  : `Biggies ${p1Biggies}–${p2Biggies} to @${p1Biggies > p2Biggies ? handle0 : handle1}`;
              return (
                <div key={g.id} className="flex items-center gap-3 rounded-2xl border border-line-strong bg-surface px-4 py-3 shadow-card">
                  <span className="w-[64px] shrink-0 text-[13.5px] font-extrabold text-ink">Game {g.gameNumber}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-ink tabular-nums [overflow-wrap:anywhere]">
                      {typeof g.playerOneScore === "number"
                        ? `${g.playerOneScore} – ${g.playerTwoScore}`
                        : g.status === "live"
                          ? "Live now"
                          : g.status === "pending"
                            ? "Setting up"
                            : "No score"}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-muted [overflow-wrap:anywhere]">
                      {winnerHandle ? `@${winnerHandle} won · ` : ""}
                      {biggiesLine}
                      {hasForfeit ? " · includes a forfeit award" : ""}
                    </span>
                  </span>
                  {g.gameId ? (
                    <a href={isPlayer ? `/game/${g.gameId}` : `/watch/${g.gameId}`} className="shrink-0 text-[13px] font-extrabold text-gold-ink underline-offset-4 hover:underline">
                      {g.status === "live" && isPlayer ? "Play →" : "Watch →"}
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
