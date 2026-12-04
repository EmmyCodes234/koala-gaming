"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ARENA_SLOTS, type ArenaSlotMeta } from "@/lib/arena";
import { KOALA_BOTS, type KoalaBot } from "@/lib/scrabbleData";
import { playTactileCue } from "@/lib/soundEffects";
import type { LobbyWatchCard } from "@/server/gameStore";
import { AppShell, openAuthModal } from "./AppShell";
import { convexRealtimeEnabled, LobbyRevisionWatcher } from "./ConvexRealtime";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { RealtimeBoardCard } from "./RealtimeBoardCard";
import {
  ArrowTileIcon,
  ClockTileIcon,
  EyeTileIcon,
  KoalaIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";
import { ErrorBanner, LexiconBadge, PageHeader, Panel } from "./lobby/LobbyBits";
import { Skeleton, SkeletonText } from "./skeleton/Skeleton";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import { startBotGame } from "./lobby/lobbyApi";

const FORMATS = [
  {
    minutes: 3,
    title: "Blitz",
    blurb: "Three minutes per side. Fast racks, quick leaves, no mercy.",
    accent: "#E03E52",
  },
  {
    minutes: 10,
    title: "Rapid",
    blurb: "The club default. Enough time to find the bingo, quick enough to keep moving.",
    accent: "#F5B800",
  },
  {
    minutes: 20,
    title: "Classic",
    blurb: "A longer clock for deep leaves, endgame maths and proper board control.",
    accent: "#87B3D1",
  },
] as const;

function ArenaSkeletonCard() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#262421]">
      <Skeleton className="aspect-square w-full rounded-none" />
      <div className="space-y-2 p-3.5">
        <SkeletonText lines={1} />
        <Skeleton className="h-8 w-full rounded-[9px]" />
      </div>
    </div>
  );
}

function ArenaSlotCard({ meta, game }: { meta: ArenaSlotMeta; game?: LobbyWatchCard }) {
  if (!game) {
    return (
      <article className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#262421]">
        <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 bg-[#1E1C19] text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#33312D] text-[#F5B800]">
            <KoalaIcon size={22} />
          </span>
          <span className="text-xs font-bold text-white">Resetting the board</span>
          <span className="max-w-[180px] text-[10.5px] leading-snug text-[#8C877D]">
            The next {meta.name.toLowerCase()} match starts automatically.
          </span>
        </div>
        <div className="p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">{meta.name}</h3>
            <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-[#9E998E]">
              Arena
            </span>
          </div>
          <p className="mt-1 text-[10.5px] text-[#8C877D]">{meta.blurb}</p>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#262421] shadow-[0_10px_24px_rgba(0,0,0,0.22)] transition hover:border-white/20">
      <Link
        href={`/watch/${game.id}`}
        onClick={() => playTactileCue("tick")}
        className="relative block"
        aria-label={`Watch ${meta.name} arena board`}
      >
        <RealtimeBoardCard board={game.board} lastWordKeys={game.lastWordKeys} />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
          <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#181715]/85 px-2 py-1 text-[9.5px] font-extrabold tracking-wide whitespace-nowrap text-white uppercase backdrop-blur-sm">
            <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-[#E03E52]" />
            {meta.name}
          </span>
          <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#181715]/85 px-1.5 py-1 text-[10px] font-bold tabular-nums text-[#FF9AA6] backdrop-blur-sm">
            <EyeTileIcon size={11} />
            {game.viewerCount}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 text-xs font-bold text-white">
            <span className="truncate">{game.playerOne.name}</span>
            <span className="mx-1 text-[#8C877D]">vs</span>
            <span className="truncate">{game.playerTwo.name}</span>
          </div>
          <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#F5B800]">
            {game.playerOne.score}–{game.playerTwo.score}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <LexiconBadge dictionary={game.dictionary} />
          <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#D8D3C8]">
            {game.minutesPerSide}m
          </span>
          <span className="truncate text-[10.5px] font-semibold text-[#9E998E]">
            {game.lastMoveWord ? `${game.lastMoveWord} +${game.lastMovePoints ?? 0}` : "Opening rack"}
          </span>
        </div>
        <Link
          href={`/watch/${game.id}`}
          onClick={() => playTactileCue("tick")}
          className="koala-btn-crimson mt-3 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-extrabold"
        >
          <EyeTileIcon size={13} />
          Watch board
        </Link>
      </div>
    </article>
  );
}

export function EventsClient() {
  const router = useRouter();
  const { user, liveWatchGames, refresh, ready } = useLobbyData({
    includeUser: true,
    includeGames: true,
    includeSeeks: false,
    includeChat: false,
    pollMs: convexRealtimeEnabled ? 25_000 : 5_000,
  });
  const setup = useGameSetup();

  const [busyBotId, setBusyBotId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const arenaGames = liveWatchGames.filter((game) => game.mode === "arena");
  const myRating = user?.ratings.cswRapid ?? 1500;
  const ladder = [...KOALA_BOTS].sort((a, b) => a.rating - b.rating);
  const beatenRungs = ladder.filter((bot) => myRating >= bot.rating).length;
  const nextRung = ladder.find((bot) => myRating < bot.rating);

  const challenge = async (bot: KoalaBot) => {
    if (!user) {
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setError(null);
    setBusyBotId(bot.id);
    const result = await startBotGame(bot.id, setup);
    setBusyBotId(null);
    if (!result.ok) {
      if (result.unauthorized) {
        openAuthModal("signup");
        return;
      }
      setError(result.error);
      return;
    }
    if (result.data.gameId) router.push(`/game/${result.data.gameId}`);
    else setError(result.data.error ?? "Could not start the bot game.");
  };

  return (
    <AppShell active="events">
      <LobbyRevisionWatcher onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1160px] px-4 pt-4 pb-5 sm:px-6 sm:pt-5 lg:pb-10">
        <PageHeader
          eyebrow="Competition"
          title="Arena & events"
          description="Three bot boards run around the clock, an open ladder to climb, and pre-set clocks for your next match."
          action={
            <Link
              href="/watch"
              onClick={() => playTactileCue("tick")}
              className="koala-btn-slate inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[11px] px-4 py-2 text-xs font-bold"
            >
              <EyeTileIcon size={14} className="text-[#E03E52]" />
              Watch all live
            </Link>
          }
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.07] bg-[#262421] px-3.5 py-2.5">
            <div>
              <div className="text-[10px] font-bold tracking-wide text-[#8C877D] uppercase">
                Arena floor
              </div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-white">
                {ready ? arenaGames.length : "—"}
                <span className="ml-1 text-[11px] font-semibold text-[#9E998E]">live boards</span>
              </div>
            </div>
            <span className="animate-live-breath h-2.5 w-2.5 rounded-full bg-[#E03E52]" />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.07] bg-[#262421] px-3.5 py-2.5">
            <div>
              <div className="text-[10px] font-bold tracking-wide text-[#8C877D] uppercase">
                Your rating
              </div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-white">
                {user ? myRating : "—"}
                <span className="ml-1 text-[11px] font-semibold text-[#9E998E]">
                  {user ? "Rapid" : "Sign in"}
                </span>
              </div>
            </div>
            <ClockTileIcon size={18} className="text-[#F5B800]" />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.07] bg-[#262421] px-3.5 py-2.5">
            <div>
              <div className="text-[10px] font-bold tracking-wide text-[#8C877D] uppercase">
                Ladder
              </div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-white">
                {user ? `${beatenRungs}/${ladder.length}` : "—"}
                <span className="ml-1 text-[11px] font-semibold text-[#9E998E]">rungs cleared</span>
              </div>
            </div>
            <TrophyTileIcon size={18} className="text-[#F5B800]" />
          </div>
        </div>

        <section>
          <div className="mb-2.5 flex items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">Arena floor</h2>
              <p className="mt-0.5 text-[11px] text-[#9E998E]">
                Bot-vs-bot boards that never stop. Open one to study the leaves.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {!ready
              ? Array.from({ length: ARENA_SLOTS.length }).map((_, idx) => (
                  <ArenaSkeletonCard key={idx} />
                ))
              : ARENA_SLOTS.map((meta) => {
                  const game = arenaGames.find((item) => item.arenaSlot === meta.slot);
                  return <ArenaSlotCard key={meta.slot} meta={meta} game={game} />;
                })}
          </div>
        </section>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-white">Bot ladder</h2>
                <p className="mt-0.5 text-[10.5px] text-[#8C877D]">
                  {nextRung
                    ? `Next rung: ${nextRung.name} at ${nextRung.rating}.`
                    : "You are above every house bot. Dropbear awaits a rematch."}
                </p>
              </div>
              <Link
                href="/bots"
                onClick={() => playTactileCue("tick")}
                className="text-[11px] font-bold text-[#F5B800] transition hover:text-[#FFD347]"
              >
                Match settings
              </Link>
            </div>

            <div className="divide-y divide-white/[0.05]">
              {ladder.map((bot, index) => {
                const target = nextRung?.id === bot.id;
                const busy = busyBotId === bot.id;
                return (
                  <div
                    key={bot.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      target ? "bg-[#F5B800]/5" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[11px] font-extrabold tabular-nums ${
                          target ? "bg-[#F5B800] text-[#181715]" : "bg-[#33312D] text-[#9E998E]"
                        }`}
                      >
                        {index + 1}
                      </span>
                      <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={32} statusDot="online" />
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">{bot.name}</span>
                          <CountryFlag code={bot.countryCode} size={12} />
                          <span className="text-[10.5px] font-bold tabular-nums text-[#9E998E]">
                            {bot.rating}
                          </span>
                        </div>
                        <div className="truncate text-[10.5px] text-[#8C877D]">
                          {bot.tag} · {bot.blurb}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyBotId !== null}
                      onClick={() => void challenge(bot)}
                      className={`min-h-[34px] shrink-0 cursor-pointer rounded-[9px] px-3 py-1.5 text-[11px] font-extrabold disabled:opacity-60 ${
                        target ? "koala-btn-amber" : "koala-btn-slate"
                      }`}
                    >
                      {busy ? "Opening…" : "Challenge"}
                    </button>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel>
            <div className="border-b border-white/[0.06] px-4 py-3">
              <h2 className="text-sm font-bold text-white">Open formats</h2>
              <p className="mt-0.5 text-[10.5px] text-[#8C877D]">
                Jump into matchmaking with a clock already chosen.
              </p>
            </div>
            <div className="space-y-2 p-3">
              {FORMATS.map((format) => (
                <Link
                  key={format.minutes}
                  href={`/play?minutes=${format.minutes}`}
                  onClick={() => playTactileCue("start")}
                  className="group flex items-center justify-between gap-3 rounded-[11px] border border-white/[0.06] bg-[#2E2C28] px-3.5 py-3 transition hover:border-white/20 hover:bg-[#33312D]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-sm font-extrabold tabular-nums"
                      style={{ backgroundColor: `${format.accent}22`, color: format.accent }}
                    >
                      {format.minutes}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">{format.title}</div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[#9E998E]">
                        {format.blurb}
                      </p>
                    </div>
                  </div>
                  <ArrowTileIcon
                    size={15}
                    direction="right"
                    className="shrink-0 text-[#8C877D] transition group-hover:translate-x-0.5 group-hover:text-white"
                  />
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
