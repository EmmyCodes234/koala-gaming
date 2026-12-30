"use client";

import { useEffect, useRef, useState } from "react";
import type { TournamentVegasPlayer } from "@/lib/tournamentVegas";
import { downloadVegasScorecard, type VegasScorecardModel } from "@/lib/vegasScorecard";
import { PlayerAvatar } from "../PlayerAvatar";
import { CountryFlag } from "../CountryFlag";
import { BadgeMedal } from "../badges/BadgeMedal";
import { FoundingBadge } from "../badges/FoundingBadge";
import { useDialogFocus } from "../useDialogFocus";

interface LeaderboardData {
  tournament: { slug: string; name: string; status: string; kind: string; totalRounds: number; currentRound: number };
  rules: { dictionary: string; minutesPerSide: number; challengeRule: string; rated: boolean };
  players: TournamentVegasPlayer[];
}

function rankMedal(rank: number, tied: boolean) {
  if (!tied && rank === 1)
    return "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-gold px-1 text-[11px] font-extrabold tabular-nums text-[#201806]";
  if (!tied && rank === 2)
    return "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#dcdcdc] px-1 text-[11px] font-extrabold tabular-nums text-[#333333]";
  if (!tied && rank === 3)
    return "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#e3a76f] px-1 text-[11px] font-extrabold tabular-nums text-[#3a2110]";
  return "min-w-6 shrink-0 px-1 text-center text-[13.5px] font-bold tabular-nums text-ink";
}

function RoundResultPill({ result }: { result: TournamentVegasPlayer["rounds"][number]["result"] }) {
  if (result === "W")
    return (
      <span className="inline-flex items-center justify-center rounded-[6px] bg-emerald/20 px-2 py-[3px] text-[10.5px] leading-none font-extrabold text-emerald-ink">
        Won
      </span>
    );
  if (result === "L")
    return (
      <span className="inline-flex items-center justify-center rounded-[6px] bg-crimson/15 px-2 py-[3px] text-[10.5px] leading-none font-extrabold text-crimson-ink">
        Lost
      </span>
    );
  if (result === "D")
    return (
      <span className="inline-flex items-center justify-center rounded-[6px] bg-wash px-2 py-[3px] text-[10.5px] leading-none font-extrabold text-muted">
        Drew
      </span>
    );
  if (result === "live")
    return (
      <span className="inline-flex items-center justify-center rounded-[6px] bg-sky/20 px-2 py-[3px] text-[10.5px] leading-none font-extrabold text-sky-ink">
        Live
      </span>
    );
  return <span className="text-[11px] font-semibold text-muted-2">—</span>;
}

function PlayerBiggiesScorecardModal({
  player,
  data,
  onClose,
}: {
  player: TournamentVegasPlayer;
  data: LeaderboardData;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  useDialogFocus(dialogRef, { onEscape: onClose });

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const playedRounds = player.rounds.filter((r) => r.result !== "pending");
  const scoredRounds = player.rounds.filter((r) => r.scoreOwn !== null && r.scoreOpp !== null);
  const avgMine = scoredRounds.length > 0 ? scoredRounds.reduce((s, r) => s + (r.scoreOwn ?? 0), 0) / scoredRounds.length : null;
  const avgOpp = scoredRounds.length > 0 ? scoredRounds.reduce((s, r) => s + (r.scoreOpp ?? 0), 0) / scoredRounds.length : null;
  const kindLabels: Record<string, string> = { swiss: "Swiss", round_robin: "Round robin", arena: "Arena" };
  const challengeLabels: Record<string, string> = {
    void: "Void",
    single: "Single",
    double: "Double challenge",
    five: "5-point",
    ten: "10-point",
    triple: "Triple",
  };
  const statusWord =
    data.tournament.status === "final" || data.tournament.status === "archived"
      ? "Final standings"
      : data.tournament.status === "live"
        ? "Live now"
        : data.tournament.status;

  const handleExport = () => {
    const model: VegasScorecardModel = {
      playerName: player.firstName,
      subjectHandle: player.handle,
      opponentHandle: "",
      stateLine: `${data.tournament.name} · ${statusWord} · ${playedRounds.length} ${playedRounds.length === 1 ? "game" : "games"} played`,
      description: null,
      gamesWonOwn: player.wins,
      gamesWonOpp: player.losses,
      stakeKobo: 0,
      biggieValueKobo: 0,
      totalsOwn: player.biggiesWon,
      totalsOpp: player.biggiesConceded,
      rows: player.rounds.map((r) => ({
        round: r.round,
        opponent: r.opponentHandle ?? "—",
        result: r.result,
        scoreOwn: r.scoreOwn,
        scoreOpp: r.scoreOpp,
        biggiesOwn: r.biggiesOwn,
        biggiesOpp: r.biggiesOpp,
      })),
      categoryRows: player.categories.map((c) => ({ label: c.label, own: c.own, opp: c.opp })),
      termsRows: [
        ["Format", `${kindLabels[data.tournament.kind] ?? data.tournament.kind} · ${data.tournament.totalRounds} rounds`],
        ["Clock", `${data.rules.minutesPerSide} min`],
        ["Dictionary", data.rules.dictionary],
        ["Challenge", challengeLabels[data.rules.challengeRule] ?? data.rules.challengeRule],
        ["Rated games", data.rules.rated ? "Yes" : "No"],
        ["Vegas scoring", "On — every table game"],
      ],
      termsNote: "Biggies are tracked automatically in every table game. Tournament standings remain score-based.",
      termsVersion: null,
      boutUrlPath: `/tournaments/${data.tournament.slug}`,
      net: { kind: "none", message: "Scoring only · No stake agreed" },
    };
    downloadVegasScorecard(model);
  };

  const stats: { label: string; value: string; valueClass: string; sub?: string }[] = [
    { label: "Rank", value: player.tied ? `${player.rank}=` : String(player.rank), valueClass: "" },
    { label: "Record", value: `${player.wins}–${player.losses}${player.draws > 0 ? `–${player.draws}` : ""}`, valueClass: "" },
    { label: "Biggies", value: `${player.biggiesWon}–${player.biggiesConceded}`, valueClass: "", sub: "won–conceded" },
    {
      label: "Net",
      value: `${player.diff > 0 ? "+" : ""}${player.diff}`,
      valueClass: player.diff > 0 ? "text-emerald-ink" : player.diff < 0 ? "text-crimson-ink" : "",
    },
  ];

  let runningNet = 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close scorecard"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/45"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${player.firstName}’s Biggies scorecard`}
        className={`relative flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[20px] border border-line-strong bg-surface shadow-2xl transition-all duration-200 sm:rounded-[20px] ${
          entered ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <div className="flex items-center gap-3.5 border-b border-line px-5 py-4">
          <PlayerAvatar src={player.avatarUrl} name={player.name} size={44} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[19px] font-extrabold text-ink">{player.firstName}’s scorecard</div>
            <div className="mt-0.5 truncate text-[12.5px] text-muted">
              @{player.handle} · {playedRounds.length} of {data.tournament.totalRounds} rounds played
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rail text-[15px] font-bold text-muted transition hover:text-ink"
          >
            ✕
          </button>
        </div>

        <div className="grid shrink-0 grid-cols-4 border-b border-line bg-rail/60 px-2 py-3">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 px-1 text-center">
              <div className="text-[10px] font-bold tracking-[0.12em] text-muted-2 uppercase">{s.label}</div>
              <div className={`mt-0.5 truncate text-[16px] font-extrabold tabular-nums text-ink ${s.valueClass}`}>{s.value}</div>
              {s.sub ? (
                <div className="mt-0.5 text-[9px] leading-tight font-semibold whitespace-nowrap text-muted-2">{s.sub}</div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="grid shrink-0 grid-cols-[26px_minmax(0,1fr)_54px_auto_46px_38px] items-center gap-x-2 border-b border-line px-4 py-2.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-2 uppercase sm:grid-cols-[34px_minmax(0,1fr)_64px_minmax(96px,auto)_56px_38px] sm:px-5">
          <span className="text-right">Rnd</span>
          <span>Opponent</span>
          <span className="justify-self-center">Result</span>
          <span className="text-right">Score</span>
          <span className="text-right leading-tight">
            Biggies
            <span className="block text-[8.5px] font-semibold normal-case tracking-normal whitespace-nowrap text-muted-2">
              won–conceded
            </span>
          </span>
          <span className="text-right">Net</span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {player.rounds.map((r) => {
            const hasBiggies = r.biggiesOwn !== null && r.biggiesOpp !== null;
            if (hasBiggies) runningNet += (r.biggiesOwn as number) - (r.biggiesOpp as number);
            const margin = r.scoreOwn !== null && r.scoreOpp !== null ? r.scoreOwn - r.scoreOpp : null;
            return (
              <div
                key={r.round}
                className="grid grid-cols-[26px_minmax(0,1fr)_54px_auto_46px_38px] items-center gap-x-2 border-b border-line/70 px-4 py-2 last:border-b-0 sm:grid-cols-[34px_minmax(0,1fr)_64px_minmax(96px,auto)_56px_38px] sm:px-5"
              >
                <span className="text-right text-[13px] font-bold tabular-nums text-muted">{r.round}</span>
                <span
                  title={r.opponentHandle ? `@${r.opponentHandle}` : undefined}
                  className="min-w-0 text-[13.5px] leading-snug font-semibold break-all text-ink sm:text-[14px]"
                >
                  {r.opponentHandle ? `@${r.opponentHandle}` : <span className="font-medium text-muted-2">—</span>}
                </span>
                <span className="justify-self-center">
                  <RoundResultPill result={r.result} />
                </span>
                <span className="text-right text-[12.5px] whitespace-nowrap tabular-nums text-ink-2 sm:text-[13px]">
                  {margin !== null ? (
                    <>
                      {r.scoreOwn}–{r.scoreOpp}{" "}
                      <span className={margin > 0 ? "font-semibold text-emerald-ink" : margin < 0 ? "font-semibold text-crimson-ink" : "text-muted"}>
                        ({margin > 0 ? "+" : ""}
                        {margin})
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-2">—</span>
                  )}
                </span>
                <span className="text-right text-[13px] font-semibold tabular-nums text-ink">
                  {hasBiggies ? `${r.biggiesOwn}–${r.biggiesOpp}` : <span className="text-muted-2">—</span>}
                </span>
                <span
                  className={`text-right text-[13px] font-semibold tabular-nums ${
                    !hasBiggies ? "text-muted-2" : runningNet > 0 ? "text-emerald-ink" : runningNet < 0 ? "text-crimson-ink" : "text-muted"
                  }`}
                >
                  {hasBiggies ? `${runningNet > 0 ? "+" : ""}${runningNet}` : "—"}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
          <div className="min-w-0 text-[12px] text-muted">
            {avgMine !== null && avgOpp !== null
              ? `Average score ${avgMine.toFixed(2)}, average opponent score ${avgOpp.toFixed(2)}, over ${scoredRounds.length} games.`
              : "No games played yet."}
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="koala-btn-amber inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold"
          >
            Export PNG
          </button>
        </div>
      </div>
    </div>
  );
}

export function VegasLeaderboard({ slug, viewerUserId }: { slug: string; viewerUserId?: string }) {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/tournaments/${encodeURIComponent(slug)}/vegas-leaderboard`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!alive) return;
        if (!res.ok) {
          setFailed(true);
          return;
        }
        const json = (await res.json().catch(() => null)) as LeaderboardData | null;
        if (alive && json) setData(json);
      } catch {
        if (alive) setFailed(true);
      }
    };
    void tick();
    const timer = window.setInterval(tick, 20_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [slug]);

  if (failed) {
    return (
      <div className="m-4 rounded-[10px] border border-line bg-surface p-6 text-center text-[13px] text-muted">
        Biggies leaderboard could not load.
      </div>
    );
  }
  if (!data) {
    return <div className="m-4 rounded-[10px] border border-line bg-surface px-5 py-6 text-[13px] text-muted">Counting Biggies…</div>;
  }

  const isComplete = data.tournament.status === "final" || data.tournament.status === "archived";
  const selected = selectedUserId ? (data.players.find((p) => p.userId === selectedUserId) ?? null) : null;

  return (
    <div>
      {!isComplete ? (
        <p className="px-4 pt-3 text-[12px] text-muted">Provisional — updates as tables finish. Tap a player for their scorecard.</p>
      ) : null}
      {data.players.length === 0 ? (
        <div className="m-4 rounded-[10px] border border-line bg-surface p-6 text-center">
          <div className="text-[15px] font-semibold text-ink">No Biggies yet</div>
          <p className="mt-1 text-[13px] text-muted">They appear here once scored games finish.</p>
        </div>
      ) : (
        <div className="divide-y divide-line">
          <div className="grid grid-cols-[28px_minmax(0,1fr)_64px_64px_20px] items-stretch border-b border-line px-4 py-2.5 text-[10.5px] font-bold tracking-[0.08em] text-muted-2 uppercase sm:grid-cols-[48px_minmax(0,1fr)_84px_84px_28px] sm:px-5">
            <span aria-hidden="true" />
            <span className="flex items-center pr-2">Player</span>
            <span className="flex flex-col items-center justify-center border-l border-line leading-tight">
              <span>Biggies</span>
              <span className="text-[8.5px] font-semibold normal-case tracking-normal whitespace-nowrap text-muted-2">
                won–conceded
              </span>
            </span>
            <span className="flex items-center justify-center border-l border-line">Net</span>
            <span aria-hidden="true" />
          </div>
          {data.players.map((p) => {
            const isMe = Boolean(viewerUserId && p.userId === viewerUserId);
            return (
              <div key={p.userId} className={isMe ? "bg-gold/[0.06]" : ""}>
                <button
                  type="button"
                  onClick={() => setSelectedUserId(p.userId)}
                  aria-label={`${p.firstName}’s Biggies scorecard: ${p.biggiesWon} won, ${p.biggiesConceded} conceded, net ${p.diff > 0 ? `+${p.diff}` : p.diff}`}
                  className="grid min-h-[48px] w-full cursor-pointer grid-cols-[28px_minmax(0,1fr)_64px_64px_20px] items-stretch px-4 py-1.5 text-left transition hover:bg-surface-2 sm:grid-cols-[48px_minmax(0,1fr)_84px_84px_28px] sm:px-5 sm:py-0"
                >
                  <span className="flex shrink-0 items-center justify-center sm:justify-start sm:pl-1">
                    <span className={rankMedal(p.rank, p.tied)}>{p.tied ? `${p.rank}=` : p.rank}</span>
                  </span>
                  <span className="flex min-w-0 flex-col justify-center pr-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span title={p.name} className="min-w-0 text-[15px] font-semibold break-all text-ink">
                        @{p.handle}
                      </span>
                      {p.countryCode ? (
                        <span className="hidden shrink-0 min-[480px]:block">
                          <CountryFlag code={p.countryCode} className="h-3 w-4 shrink-0" />
                        </span>
                      ) : null}
                      {p.isFoundingPlayer ? (
                        <span className="hidden shrink-0 min-[480px]:block">
                          <FoundingBadge size={15} />
                        </span>
                      ) : null}
                      {p.highestBadgeId ? (
                        <span className="hidden shrink-0 min-[480px]:block">
                          <BadgeMedal badgeId={p.highestBadgeId} size={15} />
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="flex items-center justify-center border-l border-line text-[13px] font-semibold tabular-nums text-ink-2 sm:text-[14px]">
                    {p.biggiesWon}–{p.biggiesConceded}
                  </span>
                  <span
                    className={`flex items-center justify-center border-l border-line text-[13px] font-bold tabular-nums sm:text-[14px] ${
                      p.diff > 0 ? "text-emerald-ink" : p.diff < 0 ? "text-crimson-ink" : "text-muted"
                    }`}
                  >
                    {p.diff > 0 ? `+${p.diff}` : p.diff}
                  </span>
                  <span aria-hidden="true" className="flex items-center justify-center text-[13px] text-muted-2">
                    ›
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {selected ? <PlayerBiggiesScorecardModal player={selected} data={data} onClose={() => setSelectedUserId(null)} /> : null}
    </div>
  );
}
