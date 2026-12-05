"use client";

import Link from "next/link";
import { arenaMetaForSlot } from "@/lib/arena";
import { playTactileCue } from "@/lib/soundEffects";
import type { LobbyWatchCard } from "@/server/gameStore";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";
import { RealtimeBoardCard } from "../RealtimeBoardCard";
import { EyeTileIcon } from "../ScrabbleIcons";
import { LexiconBadge } from "./LobbyBits";

export function LiveMatchCard({ game }: { game: LobbyWatchCard }) {
  const arena = arenaMetaForSlot(game.arenaSlot);
  const isArena = game.mode === "arena";

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#262421] shadow-[0_10px_24px_rgba(0,0,0,0.22)] transition duration-150 hover:border-white/20">
      <Link
        href={`/watch/${game.id}`}
        onClick={() => playTactileCue("tick")}
        className="relative block"
        aria-label={`Watch ${game.playerOne.name} versus ${game.playerTwo.name}`}
      >
        <RealtimeBoardCard board={game.board} lastWordKeys={game.lastWordKeys} />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
          <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#181715]/85 px-2 py-1 text-[9.5px] font-extrabold tracking-wide whitespace-nowrap text-white uppercase backdrop-blur-sm">
            <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-[#E03E52]" />
            {isArena && arena ? arena.name : "Live"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#181715]/85 px-1.5 py-1 text-[10px] font-bold tabular-nums text-[#FF9AA6] backdrop-blur-sm">
            <EyeTileIcon size={11} />
            {game.viewerCount}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="space-y-1.5">
          {[
            { player: game.playerOne, score: game.playerOne.score },
            { player: game.playerTwo, score: game.playerTwo.score },
          ].map(({ player, score }, idx) => (
            <div key={`${player.handle}-${idx}`} className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <PlayerAvatar src={player.avatarUrl} name={player.name} size={22} />
                <span className="min-w-0 break-words text-xs font-bold text-white">{player.name}</span>
                <CountryFlag code={player.countryCode} size={12} />
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#F5B800]">
                {score}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <LexiconBadge dictionary={game.dictionary} />
          <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#D8D3C8]">
            {game.minutesPerSide}m
          </span>
          <span className="break-words text-[10.5px] font-semibold text-[#9E998E]">
            {game.lastMoveWord
              ? `${game.lastMoveWord} +${game.lastMovePoints ?? 0}`
              : "Opening rack"}
          </span>
        </div>

        <Link
          href={`/watch/${game.id}`}
          onClick={() => playTactileCue("tick")}
          className="koala-btn-crimson mt-auto inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-extrabold tracking-tight"
        >
          <EyeTileIcon size={13} />
          <span>Watch live</span>
        </Link>
      </div>
    </article>
  );
}
