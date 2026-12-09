"use client";

import { useMemo, useRef, useState } from "react";
import { HookLetters } from "./Prose";

const ANSWER = "BCDFGHLMPRSTW";
const TOTAL = ANSWER.length;

export function HookQuiz() {
  const [found, setFound] = useState<string[]>([]);
  const [value, setValue] = useState("");
  const [miss, setMiss] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const complete = found.length === TOTAL;
  const remaining = useMemo(
    () => Array.from({ length: Math.max(0, TOTAL - found.length) }),
    [found.length],
  );

  function submit(raw: string) {
    const letter = raw.trim().toUpperCase().slice(-1);
    if (!letter || !/^[A-Z]$/.test(letter)) {
      setValue("");
      return;
    }
    if (ANSWER.includes(letter) && !found.includes(letter)) {
      setFound((prev) => [...prev, letter]);
      setMiss(null);
    } else if (!ANSWER.includes(letter)) {
      setMiss(letter);
    }
    setValue("");
  }

  function reveal() {
    setRevealed(true);
    setFound(ANSWER.split(""));
  }

  const statusText = revealed
    ? "All thirteen: B C D F G H L M P R S T W."
    : miss
      ? `${miss} does not hook ASHED.`
      : complete
        ? "You found all thirteen."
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
        <ul className="flex flex-wrap gap-2" aria-label="Letters you have found">
          {found.map((letter) => (
            <li key={letter} className="blog-tile-pop">
              <HookLetters letters={letter} size={34} />
            </li>
          ))}
          {remaining.map((_, index) => (
            <li
              key={`empty-${index}`}
              aria-hidden="true"
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[5px] border border-dashed border-[#D9D1C1] bg-white/60"
            >
              <span className="text-[13px] font-semibold text-[#C9C0AF]">·</span>
            </li>
          ))}
        </ul>

        {!complete ? (
          <form
            className="mt-6 flex flex-wrap items-center gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit(value);
              inputRef.current?.focus();
            }}
          >
            <label htmlFor="hook-guess" className="sr-only">
              Type a letter that hooks ASHED
            </label>
            <input
              id="hook-guess"
              ref={inputRef}
              value={value}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              maxLength={1}
              onChange={(event) => {
                const raw = event.target.value;
                setValue(raw);
                if (raw.trim()) submit(raw);
              }}
              placeholder="A"
              aria-describedby="hook-quiz-status"
              className={`h-11 w-11 rounded-[8px] border-2 bg-white text-center text-[17px] font-bold uppercase text-[#111111] outline-none transition focus:border-[#111111] ${
                miss ? "blog-shake border-[#E5A0A8]" : "border-[#E4DED1]"
              }`}
            />
            <button
              type="submit"
              className="inline-flex h-11 items-center rounded-full bg-[#111111] px-5 text-[13px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
            >
              Check letter
            </button>
            <button
              type="button"
              onClick={reveal}
              className="ml-auto text-[13px] font-semibold text-[#666666] underline decoration-[#D9D1C1] underline-offset-4 transition hover:text-[#111111]"
            >
              Reveal all
            </button>
          </form>
        ) : (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E9FBF2] px-3.5 py-2 text-[13px] font-bold text-[#0e6b49]">
              Clean sweep — all thirteen
            </span>
            <button
              type="button"
              onClick={() => {
                setFound([]);
                setRevealed(false);
                setMiss(null);
                setValue("");
                inputRef.current?.focus();
              }}
              className="text-[13px] font-semibold text-[#666666] underline decoration-[#D9D1C1] underline-offset-4 transition hover:text-[#111111]"
            >
              Try again
            </button>
          </div>
        )}

        <p
          id="hook-quiz-status"
          aria-live="polite"
          className={`mt-4 text-[13.5px] leading-relaxed ${
            miss ? "text-[#c63548]" : "text-[#7c7365]"
          }`}
        >
          {statusText}
        </p>
      </div>
    </div>
  );
}
