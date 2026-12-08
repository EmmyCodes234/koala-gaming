"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowTileIcon, KoalaIcon } from "./ScrabbleIcons";
import { HeroWordWall } from "./HeroWordWall";
import { FeatureTrio } from "./FeatureTrio";
import { ActionBoardSection } from "./ActionBoardSection";
import { KoalaFooter } from "./KoalaFooter";

export function LandingPageClient() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleCollageMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: ny * -8, y: nx * 8 });
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] antialiased">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-4 py-4 sm:px-6 sm:py-5 md:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[26px] leading-none tracking-[-0.03em] text-[#111111] sm:text-[28px]"
          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFD200] text-[#111111]">
            <KoalaIcon size={19} />
          </span>
          <span>Koala.</span>
        </Link>

        <div className="flex items-center gap-3.5 sm:gap-5">
          <Link
            href="/tournaments"
            className="text-xs font-semibold whitespace-nowrap text-[#333333] transition hover:text-[#111111] sm:text-sm"
          >
            Tournaments
          </Link>
          <Link
            href="/team"
            className="text-xs font-semibold whitespace-nowrap text-[#333333] transition hover:text-[#111111] sm:text-sm"
          >
            Team
          </Link>
          <Link
            href="/play"
            className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-[#2A2A2A] active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <span>Play now</span>
            <ArrowTileIcon size={15} direction="right" />
          </Link>
        </div>
      </header>

      <main>
        {/* Dramatic Hero Word Wall */}
        <HeroWordWall />

        {/* Story + Koala Sticker Collage */}
        <section className="mx-auto grid w-full max-w-[1260px] grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-12 md:gap-12 md:px-8 md:py-20">
          <div className="md:col-span-5">
            <h1
              className="text-[clamp(2rem,4.5vw,3.3rem)] leading-[1.04] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 760, "ROND" 95' }}
            >
              Play Scrabble without the clutter.
            </h1>

            <p className="mt-5 text-base leading-[1.55] text-[#222222] sm:text-[17px]">
              Play fast word games online against friends, smart Koala bots, or ranked players.
              Pick your speed, challenge words, and track every tile in one clean view.
            </p>

            <p className="mt-4 text-base leading-[1.55] text-[#222222] sm:text-[17px]">
              Watch top matches live with crowd chat that players never see. Share reactions, follow
              every turn, and play smoothly from any phone or screen.
            </p>
          </div>

          <div
            className="md:col-span-7"
            onMouseMove={handleCollageMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          >
            <img
              src="/illustrations/hero-sticker-collage.jpg"
              alt="Koala mascot and Scrabble sticker collage"
              className="mx-auto w-full max-w-[660px] object-contain brightness-[1.02] contrast-[1.03] mix-blend-multiply transition-transform duration-200 ease-out"
              style={{
                transform: `perspective(900px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              }}
            />
          </div>
        </section>

        {/* 3 Feature Cards */}
        <FeatureTrio />

        {/* 3 Gray Action Cards + Accurate Playable 15x15 Scrabble Board */}
        <ActionBoardSection />
      </main>

      {/* Giant Monumental Koala Footer */}
      <KoalaFooter />
    </div>
  );
}
