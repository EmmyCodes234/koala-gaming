"use client";

import { formatCompactFormatTag } from "@/lib/gameFormat";
import type { PlayerActivityDescription, PlayerActivityTone } from "@/lib/playerActivity";
import type { PlayerActivityGame } from "@/server/gameStore";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { EyeTileIcon } from "./ScrabbleIcons";

export const ACTIVITY_TONE: Record<
  PlayerActivityTone,
  { dot: string; text: string; ring: string; wash: string }
> = {
  playing: {
    dot: "bg-emerald",
    text: "text-emerald-ink",
    ring: "border-emerald/35",
    wash: "bg-emerald/10",
  },
  watching: {
    dot: "bg-sky",
    text: "text-sky-ink",
    ring: "border-sky/35",
    wash: "bg-sky/10",
  },
  idle: {
    dot: "bg-gold",
    text: "text-gold-ink",
    ring: "border-gold/30",
    wash: "bg-gold/8",
  },
  offline: {
    dot: "bg-muted-2",
    text: "text-muted",
    ring: "border-line",
    wash: "bg-wash",
  },
};

/** Compact “● Playing now” status line shared by the HUD card and profile. */
export function PlayerActivityStatusLine({
  description,
  className = "",
  live = false,
}: {
  description: PlayerActivityDescription;
  className?: string;
  live?: boolean;
}) {
  const tone = ACTIVITY_TONE[description.tone];
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 font-bold ${tone.text} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot} ${
          live ? "animate-live-breath" : ""
        }`}
      />
      <span className="truncate">{description.label}</span>
    </span>
  );
}

/** The two-seat live board summary: names, flags, scores, format and viewers. */
export function PlayerActivityGameSummary({
  game,
  highlightHandle,
  className = "",
}: {
  game: PlayerActivityGame;
  highlightHandle?: string;
  className?: string;
}) {
  const seats = [
    { seat: game.playerOne, index: 0 as const },
    { seat: game.playerTwo, index: 1 as const },
  ];

  return (
    <div
      className={`rounded-[12px] border border-line bg-surface/85 px-3 py-2 ${className}`}
    >
      <div className="space-y-0.5">
        {seats.map(({ seat, index }) => {
          const onTurn = game.status === "live" && game.turnIndex === index;
          return (
            <div
              key={`${seat.handle}-${index}`}
              className="flex min-w-0 items-center justify-between gap-2 py-0.5"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <PlayerAvatar src={seat.avatarUrl} name={seat.name} size={20} />
                <span
                  className={`truncate text-[12px] font-bold ${
                    seat.handle === highlightHandle ? "text-ink" : "text-ink-2"
                  }`}
                >
                  {seat.name}
                </span>
                <CountryFlag code={seat.countryCode} size={11} />
                {seat.isBot && (
                  <span className="rounded bg-wash px-1 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-muted-2">
                    bot
                  </span>
                )}
                {onTurn && (
                  <span
                    className="animate-live-breath h-1.5 w-1.5 shrink-0 rounded-full bg-emerald"
                    title="On turn"
                  />
                )}
              </div>
              <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-ink">
                {seat.score}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line pt-1.5 text-[10px] font-medium text-muted-2">
        <span className="truncate">
          {game.status === "waiting" ? "Waiting for opponent" : formatCompactFormatTag(game)}
        </span>
        {game.status === "live" && (
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
            <EyeTileIcon size={11} />
            {game.viewerCount}
          </span>
        )}
      </div>
    </div>
  );
}
