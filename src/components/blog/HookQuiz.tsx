"use client";

import { useState } from "react";
import { HookLetters } from "./Prose";

const ANSWER = "BCDFGHLMPRSTW";
const TOTAL = ANSWER.length;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function HookQuiz() {
  const [found, setFound] = useState<string[]>([]);
  const [miss, setMiss] = useState<string | null>(null);
  const [missKey, setMissKey] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const complete = found.length === TOTAL;

  function guess(letter: string) {
    if (revealed || complete || found.includes(letter)) return;

    if (ANSWER.includes(letter)) {
      setFound((prev) => [...prev, letter]);
      setMiss(null);
      return;
    }

    setMiss(letter);
    setMissKey((key) => key + 1);
  }

  function reveal() {
    setRevealed(true);
    setFound(ANSWER.split(""));
    setMiss(null);
  }

  function reset() {
    setFound([]);
    setRevealed(false);
    setMiss(null);
    setMissKey(0);
  }

  const status = revealed
    ? "All thirteen: B C D F G H L M P R S T W."
    : complete
      ? "Clean sweep — every hook found."
      : miss
        ? `${miss} does not hook ASHED.`
        : `${found.length} of ${TOTAL} found.`;

  return (
    <div className="my-10 overflow-hidden rounded-[26px] border border-[#EDE8DE] bg-[#FBFAF6]">
      <div className="border-b border-[#EDE8DE] px-5 py-5 sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-bold uppercase tracking-[0.16em] text-[#8a5a00]">
              The ASHED test
            </div>
            <h3
              className="mt-1 text-[20px] leading-tight tracking-[-0.01em] text-[#111111] sm:text-[23px]"
              style={{ fontVariationSettings: '"wght" 730, "ROND" 88' }}
            >
              Thirteen letters hook ASHED. Name them.
            </h3>
          </div>
          <div className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-bold tabular-nums text-[#111111] ring-1 ring-[#EDE8DE]">
            {found.length} / {TOTAL}
          </div>
        </div>
      </div>

      <div className="px-5 py-6 sm:px-7">
        <ul className="flex flex-wrap gap-1.5 sm:gap-2" aria-label="Letters you have found">
          {found.map((letter) => (
            <li key={letter} className="blog-tile-pop">
              <HookLetters letters={letter} size={30} />
            </li>
          ))}
          {Array.from({ length: TOTAL - found.length }).map((_, index) => (
            <li
              key={`empty-${index}`}
              aria-hidden="true"
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[5px] border border-dashed border-[#D9D1C1] bg-white/60"
            >
              <span className="text-[12px] font-semibold text-[#C9C0AF]">·</span>
            </li>
          ))}
        </ul>

        <p className="mt-5 text-[13px] leading-relaxed text-[#8b8377]">
          Tap a letter. Thirteen of the twenty-six hook ASHED.
        </p>

        <div
          role="group"
          aria-label="Alphabet"
          className="mt-2.5 grid max-w-[420px] grid-cols-7 gap-1.5 sm:gap-2"
        >
          {ALPHABET.map((letter) => {
            const isFound = found.includes(letter);
            const isMiss = miss === letter;

            return (
              <button
                key={`${letter}-${isMiss ? missKey : 0}`}
                type="button"
                onClick={() => guess(letter)}
                disabled={isFound || revealed || complete}
                aria-label={isFound ? `${letter}, found` : `Try ${letter}`}
                className={`flex h-11 w-full touch-manipulation items-center justify-center rounded-[8px] border text-[14px] font-bold tabular-nums transition sm:text-[15px] ${
                  isFound
                    ? "border-[#F3D98A] bg-[#FFF8E3] text-[#8A5A00]"
                    : "border-[#E4DED1] bg-white text-[#111111] hover:-translate-y-0.5 hover:border-[#111111] active:scale-95"
                } ${
                  isMiss
                    ? "blog-shake border-[#E5A0A8] bg-[#FFF5F6] text-[#c63548]"
                    : ""
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex min-h-[26px] flex-wrap items-center justify-between gap-3">
          <p
            aria-live="polite"
            className={`text-[13.5px] leading-relaxed ${
              miss ? "text-[#c63548]" : "text-[#7c7365]"
            }`}
          >
            {status}
          </p>

          {complete || revealed ? (
            <button
              type="button"
              onClick={reset}
              className="text-[13px] font-semibold text-[#666666] underline decoration-[#D9D1C1] underline-offset-4 transition hover:text-[#111111]"
            >
              Try again
            </button>
          ) : (
            <button
              type="button"
              onClick={reveal}
              className="text-[13px] font-semibold text-[#666666] underline decoration-[#D9D1C1] underline-offset-4 transition hover:text-[#111111]"
            >
              Reveal all
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
