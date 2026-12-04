"use client";

import Link from "next/link";
import { ArrowTileIcon, EyeTileIcon, KoalaIcon } from "./ScrabbleIcons";
import { ScrabbleBoardCard } from "./ScrabbleBoardCard";

export function ActionBoardSection() {
  return (
    <section
      id="board"
      className="mx-auto w-full max-w-[1160px] px-4 py-12 sm:px-6 md:px-8 md:py-20"
    >
      <div className="mb-10 text-center md:mb-12">
        <h2
          className="text-[clamp(2.4rem,6vw,4.4rem)] leading-none tracking-[-0.03em] text-[#111111]"
          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
        >
          Built for the board.
        </h2>
        <p className="mt-3 text-base text-[#666666] sm:text-lg">
          The easiest way to play Scrabble online.
        </p>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        {/* Left 3-card gray stack */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-4 lg:grid-cols-1">
          <Link
            href="/play"
            className="group flex flex-col justify-between rounded-[24px] bg-[#F3F3F3] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EAEAEA] active:scale-[0.99]"
          >
            <div className="flex w-full items-center justify-between text-sm font-medium text-[#555555]">
              <span>Quick start</span>
              <ArrowTileIcon
                size={18}
                direction="right"
                className="text-[#111111] transition-transform group-hover:translate-x-1"
              />
            </div>
            <div
              className="mt-6 text-2xl font-bold tracking-tight text-[#111111] sm:text-3xl"
              style={{ fontVariationSettings: '"wght" 720, "ROND" 85' }}
            >
              Play now
            </div>
          </Link>

          <Link
            href="/play?mode=bot"
            className="group flex flex-col justify-between rounded-[24px] bg-[#F3F3F3] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EAEAEA] active:scale-[0.99]"
          >
            <div className="flex w-full items-center justify-between text-sm font-medium text-[#555555]">
              <span>Solo match</span>
              <KoalaIcon
                size={18}
                className="text-[#111111] transition-transform group-hover:scale-110"
              />
            </div>
            <div
              className="mt-6 text-2xl font-bold tracking-tight text-[#111111] sm:text-3xl"
              style={{ fontVariationSettings: '"wght" 720, "ROND" 85' }}
            >
              Play a Koala
            </div>
          </Link>

          <Link
            href="/play?section=watch"
            className="group flex flex-col justify-between rounded-[24px] bg-[#F3F3F3] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EAEAEA] active:scale-[0.99]"
          >
            <div className="flex w-full items-center justify-between text-sm font-medium text-[#555555]">
              <span>Crowd chat</span>
              <EyeTileIcon
                size={18}
                className="text-[#111111] transition-transform group-hover:scale-110"
              />
            </div>
            <div
              className="mt-6 text-2xl font-bold tracking-tight text-[#111111] sm:text-3xl"
              style={{ fontVariationSettings: '"wght" 720, "ROND" 85' }}
            >
              Watch live
            </div>
          </Link>
        </div>

        {/* Right yellow card -> Accurate playable 15x15 Scrabble board */}
        <div className="lg:col-span-8">
          <ScrabbleBoardCard />
        </div>
      </div>
    </section>
  );
}
