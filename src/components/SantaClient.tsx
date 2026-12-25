"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  SANTA_DAYS,
  SANTA_EVENT,
  SANTA_LADDER,
  SANTA_PODIUM,
  SANTA_PODIUM_PRIZES,
  santaLadderState,
  santaPodiumRows,
} from "@/lib/santa";
import type { SantaLeaderboardRow, SantaStatus } from "@/server/santa";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { BadgeMedal } from "./badges/BadgeMedal";
import { ErrorBanner, PageHeader, Panel } from "./lobby/LobbyBits";

function formatRemaining(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  return `${seconds}s`;
}

export function SantaClient({
  status,
  signedIn,
}: {
  status: SantaStatus;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const { user } = useAuth();
  const [leaderboard, setLeaderboard] = useState<SantaLeaderboardRow[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0): Promise<void> => {
      if (cancelled) return;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8_000);
        const res = await fetch("/api/santa/leaderboard", {
          cache: "no-store",
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`Leaderboard request failed: ${res.status}`);
        const data = (await res.json()) as { leaderboard?: SantaLeaderboardRow[] };
        if (cancelled) return;
        setLeaderboard(data.leaderboard ?? []);
        setLeaderboardLoading(false);
      } catch {
        if (cancelled) return;
        if (attempt < 2) {
          setTimeout(() => void load(attempt + 1), 1_000 * (attempt + 1));
        } else {
          setLeaderboardLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const today = status.today;
  const remaining = now === null ? null : Math.max(0, status.nextDoorAt - now);
  const countdown = remaining === null ? "—" : formatRemaining(remaining);

  const ladder = useMemo(
    () => santaLadderState(status.winningDays, status.doorsOpened),
    [status.winningDays, status.doorsOpened],
  );

  const myLeaderboardRow = user
    ? leaderboard.find((row) => row.userId === user.id)
    : undefined;
  const visibleLeaderboard = leaderboard.slice(0, 25);
  const myRowBeyond = myLeaderboardRow && myLeaderboardRow.rank > 25 ? myLeaderboardRow : null;
  const podium = santaPodiumRows(leaderboard);
  const placeChips = [
    "bg-gold text-[#201806]",
    "bg-[#dcdcdc] text-[#333333]",
    "bg-[#e3a76f] text-[#3a2110]",
  ] as const;
  const placeLabels = ["1st", "2nd", "3rd"] as const;

  const renderLeaderboardRow = (row: SantaLeaderboardRow) => {
    const isMine = Boolean(user && row.userId === user.id);
    const rankClass =
      row.rank === 1
        ? "bg-gold text-[#201806]"
        : row.rank === 2
          ? "bg-[#dcdcdc] text-[#333333]"
          : row.rank === 3
            ? "bg-[#e3a76f] text-[#3a2110]"
            : "";
    return (
      <div
        key={row.userId}
        className={`grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 ${
          isMine ? "bg-gold/[0.08]" : ""
        }`}
      >
        <span
          className={
            rankClass
              ? `flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold tabular-nums ${rankClass}`
              : "w-6 text-center text-[12.5px] font-semibold tabular-nums text-muted"
          }
        >
          {row.rank}
        </span>
        <div className="flex min-w-0 items-center gap-2.5">
          <PlayerAvatar src={row.avatarUrl} name={row.handle} size={32} />
          <div className="min-w-0 leading-tight">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="text-[14px] font-semibold break-all text-ink">
                @{row.handle}
              </span>
              {row.countryCode && <CountryFlag code={row.countryCode} size={13} />}
              {row.patronBadgeId && <BadgeMedal badgeId={row.patronBadgeId} size={17} />}
              {isMine && (
                <span className="shrink-0 rounded-full bg-gold/20 px-1.5 py-px text-[9.5px] font-bold text-gold-ink">
                  You
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[15px] leading-none font-extrabold tabular-nums whitespace-nowrap text-ink">
            {row.seriesWon}
            <span className="text-[11px] font-semibold text-muted"> /12 series</span>
          </span>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-[12px] font-medium tabular-nums text-ink-2">
              {row.wins}–{row.santaWins} vs Santa
            </span>
            <span
              className={`rounded-full px-2 py-[3px] text-[11.5px] font-bold tabular-nums ${
                row.margin > 0
                  ? "bg-emerald/15 text-emerald-ink"
                  : row.margin < 0
                    ? "bg-crimson/15 text-crimson-ink"
                    : "bg-wash text-muted"
              }`}
            >
              {row.margin > 0 ? `+${row.margin}` : row.margin}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const openDoor = async () => {
    if (!signedIn) {
      openAuthModal("signup");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/santa/start", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { gameId?: string; error?: string };
      if (res.status === 401) {
        setBusy(false);
        openAuthModal("signup");
        return;
      }
      if (!res.ok || !data.gameId) {
        setError(data.error ?? "Could not open the door.");
        setBusy(false);
        return;
      }
      router.push(`/game/${data.gameId}`);
    } catch {
      setError("Network error. Try again.");
      setBusy(false);
    }
  };

  const headline = (() => {
    if (status.phase === "before") return "The doors open on 14 December";
    if (status.phase === "after") return "Santa has gone back to the North Pole";
    if (!signedIn) return "Create an account to take a door";
    if (!today) return "The next door opens at midnight UTC";
    if (today.liveGameId) {
      const gameNumber = Math.min(today.gamesPlayed + 1, SANTA_EVENT.maxGames);
      return `Game ${gameNumber} is waiting`;
    }
    if (today.complete && today.won) return `Door ${today.index} is yours`;
    if (today.complete) return `Santa takes door ${today.index}`;
    return `Door ${today.index} is open`;
  })();

  const detail = (() => {
    if (status.phase === "before") return "Twelve doors, one a day, ending on Christmas Day.";
    if (status.phase === "after") return "Thank you for playing. The badges stay in your case.";
    if (!signedIn) return "The official attempt needs an account. Practice is free.";
    if (!today) return "Come back when the clock turns over.";
    if (today.liveGameId) return "Resume the series. The door stays open until midnight UTC.";
    if (today.complete) return `The next door opens in ${countdown}.`;
    return `First to three wins. Santa opens every other game. ${countdown} left on the door.`;
  })();

  const scoreVisible = Boolean(today && today.opened && status.phase === "open");

  return (
    <AppShell active="bots">
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-12 sm:px-7 sm:pt-8">
        <PageHeader
          title="Santa's Twelve Doors"
          description="One series a day from 14 to 25 December. First to three, five minutes a side, unrated. Take a door and it stays taken."
          action={
            <Link
              href="/bots"
              className="inline-flex min-h-[42px] items-center text-xs font-bold text-muted transition hover:text-ink"
            >
              Practice against Santa
            </Link>
          }
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        <Panel className="p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <PlayerAvatar src="/avatars/bot-santa.png" name="Santa Koalaus" size={54} />
              <div className="min-w-0 leading-tight">
                <div className="text-[15px] font-bold text-ink">Santa Koalaus</div>
                <div className="mt-1 text-[11.5px] font-semibold text-muted">
                  2600 · Boss · The North Pole
                </div>
              </div>
            </div>

            {scoreVisible && today ? (
              <div className="flex items-center gap-5 tabular-nums">
                <div className="text-center">
                  <div className="text-[11px] font-bold text-muted">You</div>
                  <div className="mt-0.5 text-[22px] leading-none font-bold text-ink">{today.wins}</div>
                </div>
                <div className="h-8 w-px bg-line" />
                <div className="text-center">
                  <div className="text-[11px] font-bold text-muted">Santa</div>
                  <div className="mt-0.5 text-[22px] leading-none font-bold text-ink">
                    {today.santaWins}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-[11.5px] font-semibold text-muted">Best of five</div>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-ink">{headline}</div>
              <div className="mt-1 text-[12.5px] leading-relaxed text-muted">{detail}</div>
            </div>
            {today?.liveGameId ? (
              <Link
                href={`/game/${today.liveGameId}`}
                className="koala-btn-amber inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold"
              >
                Resume series
              </Link>
            ) : (
              <button
                type="button"
                onClick={openDoor}
                disabled={!status.canStart || busy}
                className="koala-btn-amber inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] px-4 text-[12.5px] font-extrabold disabled:cursor-default"
              >
                {busy
                  ? "Opening…"
                  : status.phase === "before"
                    ? "Not open yet"
                    : status.phase === "after"
                      ? "Event finished"
                      : today?.complete
                        ? "Door closed"
                        : !signedIn
                          ? "Create account"
                          : "Face Santa"}
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-muted">
            <span>{SANTA_EVENT.minutesPerSide} min a side</span>
            <span className="text-ink/25">·</span>
            <span>1 min overtime</span>
            <span className="text-ink/25">·</span>
            <span>5-point challenge</span>
            <span className="text-ink/25">·</span>
            <span>{SANTA_EVENT.dictionary}</span>
            <span className="text-ink/25">·</span>
            <span>Unrated</span>
          </div>
        </Panel>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Doors opened</div>
            <div className="mt-1 text-[18px] leading-none font-bold tabular-nums text-ink">
              {status.doorsOpened}
              <span className="text-[12px] font-semibold text-muted"> / 12</span>
            </div>
          </Panel>
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Series taken</div>
            <div className="mt-1 text-[18px] leading-none font-bold tabular-nums text-ink">
              {status.winningDays}
              <span className="text-[12px] font-semibold text-muted"> / 12</span>
            </div>
          </Panel>
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Today</div>
            <div className="mt-1 text-[18px] leading-none font-bold tabular-nums text-ink">
              {today ? `${today.wins}–${today.santaWins}` : "—"}
            </div>
          </Panel>
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Next door</div>
            <div className="mt-1 text-[18px] leading-none font-bold tabular-nums text-ink">{countdown}</div>
          </Panel>
        </div>

        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-[15px] font-bold text-ink">The podium</h2>
            <span className="text-[11.5px] font-semibold text-muted">
              {status.phase === "after" ? "Locked 26 December · final" : "Locks 26 December, 00:00 UTC"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {placeLabels.map((label, idx) => {
              const row = podium[idx];
              return (
                <div
                  key={label}
                  className={`rounded-[16px] border p-4 ${
                    idx === 0 ? "border-gold/45 bg-gold/[0.07]" : "border-line bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[11.5px] font-extrabold tabular-nums ${placeChips[idx]}`}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-[11px] font-semibold text-muted">{label}</span>
                  </div>
                  {row ? (
                    <>
                      <div className="mt-3 flex min-w-0 items-center gap-2">
                        <PlayerAvatar src={row.avatarUrl} name={row.name} size={30} />
                        <span className="min-w-0 text-[14px] font-bold break-all text-ink">
                          @{row.handle}
                        </span>
                        {row.countryCode && <CountryFlag code={row.countryCode} size={13} />}
                      </div>
                      <div className="mt-1.5 text-[11.5px] font-medium tabular-nums text-muted">
                        {row.seriesWon} series &middot; {row.wins}–{row.santaWins} vs Santa
                      </div>
                    </>
                  ) : (
                    <div className="mt-3 text-[13px] font-semibold text-muted">Open</div>
                  )}
                  <div className="mt-2.5 text-[11.5px] leading-snug font-semibold text-gold-ink">
                    {SANTA_PODIUM_PRIZES[idx]}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            Three names go in the record. To qualify, open at least {SANTA_PODIUM.minDoors} doors
            or play {SANTA_PODIUM.minGames} games. Places use the leaderboard order below.
          </p>
        </section>

        {status.phase === "after" && (
          <section className="mt-6 overflow-hidden rounded-[16px] border border-gold/45 bg-gold/[0.07] p-5">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/avatars/bot-mumin.jpg"
                alt="Mumin — the new Koala bot named after Jimoh Abdulmumin"
                width={96}
                height={96}
                className="h-24 w-24 shrink-0 rounded-full border-2 border-gold/60 object-cover"
              />
              <div className="min-w-0">
                <div className="text-[11px] font-bold tracking-[0.14em] text-gold-ink uppercase">
                  First prize · a permanent Koala bot
                </div>
                <h2 className="mt-1 text-[20px] font-bold text-ink">Meet Mumin</h2>
                <p className="mt-1 max-w-[560px] text-[13px] leading-relaxed text-ink-2">
                  Jimoh Abdulmumin took four series off Santa Koalaus — all twelve doors opened,
                  nobody else took more than one. His prize was a permanent Koala bot named after
                  him, and he chose the name <strong>Mumin</strong>. He plays at Santa-tier
                  strength now. Beat him if you can.
                </p>
                <Link
                  href="/bots"
                  className="koala-btn-amber mt-3 inline-flex min-h-[42px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
                >
                  Play Mumin
                </Link>
              </div>
            </div>
          </section>
        )}

        <section className="mt-6">
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-bold text-ink">Santa leaderboard</h2>
              <span className="text-[11.5px] font-semibold text-muted">
                Three names go in the record
              </span>
            </div>
            {leaderboardLoading && leaderboard.length === 0 ? (
              <p className="px-4 py-5 text-[13px] text-muted">Loading the leaderboard…</p>
            ) : leaderboard.length === 0 ? (
              <p className="px-4 py-5 text-[13px] text-muted">
                No doors taken yet. Be the first name on Santa&apos;s list.
              </p>
            ) : (
              <div className="divide-y divide-line">
                <div className="grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 text-[11px] font-semibold text-muted-2">
                  <span>#</span>
                  <span>Player</span>
                  <span className="text-right">Series taken</span>
                </div>
                {visibleLeaderboard.map(renderLeaderboardRow)}
                {myRowBeyond && (
                  <>
                    <div className="bg-rail/60 px-4 py-1.5 text-[11px] font-bold text-muted-2">
                      Your place
                    </div>
                    {renderLeaderboardRow(myRowBeyond)}
                  </>
                )}
              </div>
            )}
          </Panel>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            Series taken decide first place. Ties: wins against Santa, then win/loss
            difference, then point margin. The leader on Christmas night becomes a
            permanent Koala bot named after them, and second and third take home trophies.
          </p>
        </section>

        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[13px] font-bold text-ink">The twelve doors</h2>
            <span className="text-[11px] font-semibold text-muted">
              {today ? `Day ${today.index} of 12` : "14–25 December"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {SANTA_DAYS.map((day) => {
              const state = status.days.find((entry) => entry.dayKey === day.dayKey);
              const won = Boolean(state?.won);
              const live = Boolean(state?.liveGameId);
              const used = Boolean(state?.complete);
              const isToday = today?.dayKey === day.dayKey;
              const opened = Boolean(state?.opened);

              const tone = won
                ? "border-gold/45 bg-gold/10"
                : live
                  ? "border-emerald/45 bg-emerald/10"
                  : isToday
                    ? "border-line-strong bg-surface"
                    : "border-line bg-rail";

              const statusText = won
                ? "Taken"
                : live
                  ? "In play"
                  : used
                    ? "Santa"
                    : opened
                      ? "Open"
                      : isToday
                        ? "Open now"
                        : "Waiting";

              return (
                <div key={day.dayKey} className={`rounded-[12px] border p-3 ${tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold tracking-[0.08em] text-muted uppercase">
                      Day {day.index}
                    </span>
                    {won ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden />
                    ) : live ? (
                      <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden />
                    ) : null}
                  </div>
                  <div className="mt-2 text-[15px] leading-none font-bold tabular-nums text-ink">
                    {opened ? `${state?.wins ?? 0}–${state?.santaWins ?? 0}` : day.shortDate}
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-muted">
                    {opened ? statusText : isToday ? "Open now" : "Waiting"}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-6">
          <h2 className="mb-3 text-[13px] font-bold text-ink">What the doors give</h2>
          <Panel>
            <ul className="divide-y divide-line">
              {ladder.map(({ reward, unlocked, current, target }) => (
                <li key={reward.id} className="flex items-center gap-3 px-4 py-3">
                  <BadgeMedal badgeId={reward.id} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[12.5px] font-bold ${unlocked ? "text-ink" : "text-ink-2"}`}>
                      {reward.title}
                      <span className="ml-1.5 text-[10px] font-bold tracking-[0.08em] text-muted uppercase">
                        {reward.kind}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-muted">{reward.detail}</div>
                  </div>
                  <div className="shrink-0 text-[11.5px] font-bold tabular-nums text-muted">
                    {unlocked ? (
                      <span className="text-gold-ink">Earned</span>
                    ) : (
                      `${current} / ${target} ${reward.doorsNeeded > 0 ? "doors" : "days"}`
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            Event games are unrated, so your ladder rating is untouched. Practice against Santa from{" "}
            <Link href="/bots" className="font-semibold text-ink-3 underline-offset-2 hover:text-ink hover:underline">
              Play a Koala
            </Link>{" "}
            without using the day&apos;s door.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
