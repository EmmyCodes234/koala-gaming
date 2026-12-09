"use client";

import { useState } from "react";
import { MarketingHeader } from "./blog/MarketingHeader";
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
      <MarketingHeader />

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
