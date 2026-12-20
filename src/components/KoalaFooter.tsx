"use client";

import Link from "next/link";
import { useState } from "react";

const FOOTER_LETTERS = [
  { char: "K", color: "#FF1F5A" },
  { char: "o", color: "#00C896" },
  { char: "a", color: "#0084FF" },
  { char: "l", color: "#FF8A00" },
  { char: "a", color: "#9B7BFF" },
  { char: ".", color: "#FFD200" },
];

export function KoalaFooter() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <footer className="mt-8 w-full overflow-hidden border-t border-[#EFEFEF] bg-white pt-10">
      {/* Clean top info bar */}
      <div className="mx-auto flex w-full max-w-[1260px] flex-col items-center justify-between gap-4 px-4 text-sm text-[#666666] sm:flex-row sm:px-6 md:px-8">
        <span>The easiest way to play Scrabble online.</span>
        <nav className="flex flex-wrap items-center justify-center gap-6 font-semibold text-[#111111]">
          <Link href="/play" className="transition hover:text-[#FF1F5A]">
            Play
          </Link>
          <Link href="/tournaments" className="transition hover:text-[#FFD200]">
            Tournaments
          </Link>
          <Link href="/blog" className="transition hover:text-[#9B7BFF]">
            Blog
          </Link>
          <Link href="/donate" className="transition hover:text-[#FFD200]">
            Donate
          </Link>
          <Link href="/team" className="transition hover:text-[#00C896]">
            Team
          </Link>
          <Link href="/watch" className="transition hover:text-[#0084FF]">
            Watch live
          </Link>
          <Link href="/#features" className="transition hover:text-[#00C896]">
            Features
          </Link>
          <Link href="/#board" className="transition hover:text-[#FF8A00]">
            Board
          </Link>
          <Link href="/terms" className="text-[#555555] transition hover:text-[#111111]">
            Terms
          </Link>
          <Link href="/privacy" className="text-[#555555] transition hover:text-[#111111]">
            Privacy
          </Link>
        </nav>
      </div>

      {/* Koala Mascot + Monumental Edge-to-Edge Wordmark */}
      <div className="relative mx-auto mt-10 flex w-full max-w-[1440px] flex-col items-center px-3 pb-4 sm:mt-12 sm:px-6 md:px-8">
        <img
          src="/illustrations/koala-mascot.jpg"
          alt="Koala holding a Scrabble tile rack"
          className="animate-float-gentle relative z-10 -mb-5 h-28 w-28 object-contain brightness-[1.02] contrast-[1.03] mix-blend-multiply sm:-mb-8 sm:h-36 sm:w-36 md:-mb-12 md:h-44 md:w-44"
        />

        <div
          className="flex w-full select-none items-baseline justify-center leading-[0.82] tracking-[-0.055em]"
          aria-label="Koala."
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {FOOTER_LETTERS.map((item, idx) => {
            const active = hoveredIdx === idx;
            return (
              <span
                key={idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(active ? null : idx)}
                className="inline-block cursor-pointer text-[clamp(4.8rem,26vw,22rem)] transition-all duration-200 ease-out"
                style={{
                  color: active ? item.color : "#111111",
                  fontVariationSettings: active
                    ? '"wght" 900, "ROND" 100'
                    : '"wght" 820, "ROND" 100',
                  transform: active ? "translateY(-10px) scale(1.04)" : "translateY(0)",
                }}
              >
                {item.char}
              </span>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
