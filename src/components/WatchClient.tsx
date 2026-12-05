"use client";

import Link from "next/link";
import { useState } from "react";
import { playTactileCue } from "@/lib/soundEffects";
import { AppShell } from "./AppShell";
import { convexRealtimeEnabled, LobbyRevisionWatcher } from "./ConvexRealtime";
import { EyeTileIcon, KoalaIcon, PlusTileIcon } from "./ScrabbleIcons";
import { Skeleton, SkeletonAvatar, SkeletonText } from "./skeleton/Skeleton";
import { PageHeader } from "./lobby/LobbyBits";
import { LiveMatchCard } from "./lobby/LiveMatchCard";
import { useLobbyData } from "./lobby/useLobbyData";

type WatchFilter = "all" | "human" | "arena";

function WatchSkeletonCard() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#262421]">
      <Skeleton className="aspect-square w-full rounded-none" />
      <div className="space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <SkeletonAvatar size={22} />
          <SkeletonText lines={1} className="flex-1" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonAvatar size={22} />
          <SkeletonText lines={1} className="flex-1" />
        </div>
        <Skeleton className="h-9 w-full rounded-[10px]" />
      </div>
    </div>
  );
}

export function WatchClient() {
  const { liveWatchGames, refresh, ready } = useLobbyData({
    includeUser: true,
    includeGames: true,
    includeSeeks: false,
    includeChat: false,
    pollMs: convexRealtimeEnabled ? 25_000 : 5_000,
  });

  const [filter, setFilter] = useState<WatchFilter>("all");

  const humanGames = liveWatchGames.filter((game) => game.mode !== "arena");
  const arenaGames = liveWatchGames.filter((game) => game.mode === "arena");
  const shown =
    filter === "human" ? humanGames : filter === "arena" ? arenaGames : liveWatchGames;

  const filters: { id: WatchFilter; label: string; count: number }[] = [
    { id: "all", label: "All boards", count: liveWatchGames.length },
    { id: "human", label: "Human tables", count: humanGames.length },
    { id: "arena", label: "Arena bots", count: arenaGames.length },
  ];

  return (
    <AppShell active="watch">
      <LobbyRevisionWatcher onChange={() => void refresh()} />
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-10 sm:px-7 sm:pt-8 lg:pb-14">
        <PageHeader
          title="Watch live"
          description="Open any board to follow every move in real time. Crowd chat stays separate from the players, and arena bots run around the clock."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/analyze"
                onClick={() => playTactileCue("tick")}
                className="koala-btn-slate inline-flex min-h-[42px] items-center justify-center rounded-[11px] px-3.5 py-2 text-xs font-bold"
              >
                Import .gcg
              </Link>
              <Link
                href="/streams"
                onClick={() => playTactileCue("tick")}
                className="koala-btn-slate inline-flex min-h-[42px] items-center justify-center rounded-[11px] px-3.5 py-2 text-xs font-bold"
              >
                Streams
              </Link>
              <Link
                href="/play"
                onClick={() => playTactileCue("start")}
                className="koala-btn-amber inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[11px] px-4 py-2 text-xs font-extrabold"
              >
                <PlusTileIcon size={14} />
                Play a game
              </Link>
            </div>
          }
        />

        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    playTactileCue("tick");
                    setFilter(item.id);
                  }}
                  className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? "border-[#F5B800]/50 bg-[#F5B800]/15 text-[#F5C642]"
                      : "border-white/[0.08] bg-[#262421] text-[#9E998E] hover:text-white"
                  }`}
                >
                  {item.label}
                  <span
                    className={`rounded-[5px] px-1.5 py-0.5 text-[10px] tabular-nums ${
                      active ? "bg-[#F5B800]/20 text-[#F5B800]" : "bg-white/[0.06] text-[#8C877D]"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[#8C877D]">
            <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-[#229968]" />
            Auto-updating live boards
          </span>
        </div>

        {!ready ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <WatchSkeletonCard key={idx} />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[16px] border border-white/[0.07] bg-[#262421] px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#33312D] text-[#E03E52]">
              <EyeTileIcon size={24} />
            </span>
            <h2 className="mt-4 text-lg font-bold text-white">
              {filter === "arena"
                ? "Arena is resetting the next board"
                : filter === "human"
                  ? "No human tables are live"
                  : "No live games right now"}
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#9E998E]">
              Start a match and this page will pick it up automatically. The arena bots also play
              continuously in the background.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link
                href="/play"
                className="koala-btn-amber inline-flex min-h-[40px] items-center rounded-[10px] px-4 py-2 text-xs font-extrabold"
              >
                Start a game
              </Link>
              <Link
                href="/bots"
                className="koala-btn-slate inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] px-4 py-2 text-xs font-bold"
              >
                <KoalaIcon size={14} />
                Play a Koala
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((game) => (
              <LiveMatchCard key={game.id} game={game} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
