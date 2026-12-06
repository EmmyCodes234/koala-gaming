"use client";

import Link from "next/link";
import { arenaMetaForSlot } from "@/lib/arena";
import { playTactileCue } from "@/lib/soundEffects";
import type { LobbyWatchCard } from "@/server/gameStore";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";
import { RealtimeBoardCard } from "../RealtimeBoardCard";
import { EyeTileIcon } from "../ScrabbleIcons";

export function LiveMatchCard({ game }: { game: LobbyWatchCard }) {
  const arena = arenaMetaForSlot(game.arenaSlot);
  const isArena = game.mode === "arena";

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[16px] border border-line bg-surface shadow-card transition duration-150 hover:border-line-strong">
      <Link
        href={`/watch/${game.id}`}
        onClick={() => playTactileCue("tick")}
        className="relative block"
        aria-label={`Watch ${game.playerOne.name} versus ${game.playerTwo.name}`}
      >
        <RealtimeBoardCard board={game.board} lastWordKeys={game.lastWordKeys} />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
          <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#181715]/85 px-2 py-1 text-[9.5px] font-extrabold tracking-wide whitespace-nowrap text-white uppercase backdrop-blur-sm">
            <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-crimson" />
            {isArena && arena ? arena.name : "Live"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#181715]/85 px-1.5 py-1 text-[10px] font-bold tabular-nums text-white/70 backdrop-blur-sm">
            <EyeTileIcon size={11} />
            {game.viewerCount}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="space-y-2">
          {[
            { player: game.playerOne, score: game.playerOne.score },
            { player: game.playerTwo, score: game.playerTwo.score },
          ].map(({ player, score }, idx) => (
            <div key={`${player.handle}-${idx}`} className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <PlayerAvatar src={player.avatarUrl} name={player.name} size={22} />
                <span className="min-w-0 break-words text-[13px] font-bold text-ink">{player.name}</span>
                <CountryFlag code={player.countryCode} size={12} />
              </div>
              <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-ink">
                {score}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-2 text-[11px] leading-relaxed tabular-nums text-muted">
          {game.dictionary} · {game.minutesPerSide}m ·{" "}
          {game.lastMoveWord ? `${game.lastMoveWord} +${game.lastMovePoints ?? 0}` : "Opening rack"}
        </div>

        <Link
          href={`/watch/${game.id}`}
          onClick={() => playTactileCue("tick")}
          className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-wash px-3 py-2 text-[12px] font-bold text-ink-2 transition hover:bg-wash hover:text-ink"
        >
          <EyeTileIcon size={13} />
          <span>Watch live</span>
        </Link>
      </div>
    </article>
  );
}
