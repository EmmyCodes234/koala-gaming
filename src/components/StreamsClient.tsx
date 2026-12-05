"use client";

import Link from "next/link";
import { playTactileCue } from "@/lib/soundEffects";
import { AppShell } from "./AppShell";
import { EyeTileIcon, NavStreams3DIcon, PlusTileIcon } from "./ScrabbleIcons";
import { PageHeader, Panel } from "./lobby/LobbyBits";

export function StreamsClient() {
  return (
    <AppShell active="streams">
      <div className="mx-auto w-full max-w-[980px] px-5 pt-6 pb-12 sm:px-7 sm:pt-8 lg:pb-16">
        <PageHeader
          title="Streams"
          description="Live player broadcasts, commentary, and creator match streams."
        />

        <Panel className="mt-2 flex flex-col items-center px-6 py-12 text-center sm:px-10 sm:py-16">
          <span className="flex h-16 w-16 items-center justify-center rounded-[18px] border border-white/[0.08] bg-[#21201D] shadow-inner">
            <NavStreams3DIcon size={36} />
          </span>

          <span className="mt-5 inline-flex items-center rounded-full border border-[#F5B800]/30 bg-[#F5B800]/12 px-3 py-1 text-[11px] font-extrabold tracking-wide text-[#F5B800] uppercase">
            Coming soon
          </span>

          <h2
            className="mt-3 text-xl font-bold tracking-tight text-white sm:text-2xl"
            style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
          >
            Live streaming is on the way
          </h2>

          <p className="mt-2 max-w-md text-xs leading-relaxed text-[#9E998E] sm:text-sm">
            Soon you&apos;ll be able to watch Koala players stream their matches live with commentary
            and chat right here. Until then, jump onto a board or follow live games in Watch.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/watch"
              onClick={() => playTactileCue("tick")}
              className="koala-btn-amber inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[11px] px-4 py-2 text-xs font-extrabold"
            >
              <EyeTileIcon size={14} />
              Watch live matches
            </Link>
            <Link
              href="/play"
              onClick={() => playTactileCue("start")}
              className="koala-btn-slate inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[11px] px-4 py-2 text-xs font-bold"
            >
              <PlusTileIcon size={14} />
              Play a game
            </Link>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
