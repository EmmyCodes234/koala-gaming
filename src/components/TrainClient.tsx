"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  TrainingLineStep,
  TrainingOptionPayload,
  TrainingOptionResult,
  TrainingPuzzlePayload,
  TrainingResultPayload,
} from "@/lib/ackee/training";
import { LETTER_POINTS } from "@/lib/scrabbleData";
import { playGameSound, playTactileCue } from "@/lib/soundEffects";
import { tileStyleClassName } from "@/lib/preferences";
import {
  loadTrainingStats,
  recordTrainingResult,
  saveTrainingStats,
  weeklyTrainingAccuracy,
  type TrainingStats,
} from "@/lib/trainingStats";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { GhostBoardTile, LiveGameBoard } from "./LiveGameBoard";
import {
  BoardGridIcon,
  CheckTileIcon,
  EyeTileIcon,
  RackIcon,
  StarSquareIcon,
  TileBagIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";
import { PageHeader } from "./lobby/LobbyBits";

type TrainMode = "daily" | "practice";
type PreviewChoice = "answer" | "chosen";

const STARS = ["", "★", "★★", "★★★", "★★★★", "★★★★★"];

export function TrainClient() {
  const { user } = useAuth();
  const [prefs] = useKoalaPreferences();
  const [mode, setMode] = useState<TrainMode>("daily");
  const [practiceStars, setPracticeStars] = useState(0);
  const [puzzle, setPuzzle] = useState<TrainingPuzzlePayload | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [rackGuess, setRackGuess] = useState<string[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [result, setResult] = useState<TrainingResultPayload | null>(null);
  const [previewChoice, setPreviewChoice] = useState<PreviewChoice>("answer");
  const [stats, setStats] = useState<TrainingStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const loaded = loadTrainingStats();
    setStats(loaded);
  }, []);

  const loadPuzzle = useCallback(
    async (nextMode: TrainMode, seed?: number, minStars = 0) => {
      const seq = ++requestSeq.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const timeout = setTimeout(() => controller.abort(), 25_000);
      setLoading(true);
      setError(null);
      setResult(null);
      setSelectedKey(null);
      setRackGuess([]);
      setPaletteOpen(false);
      setPreviewChoice("answer");
      try {
        const params = new URLSearchParams({ mode: nextMode });
        if (nextMode === "practice") {
          if (seed !== undefined) params.set("seed", String(seed >>> 0));
          if (minStars > 0) params.set("stars", String(minStars));
        }
        const res = await fetch(`/api/train?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          puzzle?: TrainingPuzzlePayload;
          error?: string;
        };
        if (seq !== requestSeq.current) return;
        if (!res.ok || !data.puzzle) {
          setError(data.error ?? "The forge could not build a position. Try again.");
          setPuzzle(null);
          return;
        }
        setPuzzle(data.puzzle);

        const stored = loadTrainingStats();
        setStats(stored);
        if (
          nextMode === "daily" &&
          stored.dailyResult &&
          stored.dailyResult.dateKey === data.puzzle.dateKey &&
          stored.dailyResult.id === data.puzzle.id
        ) {
          const storedResult = stored.dailyResult.result;
          if (
            storedResult &&
            Array.isArray(storedResult.options) &&
            Array.isArray(storedResult.opponentRack) &&
            storedResult.answer &&
            storedResult.chosen
          ) {
            const currentKeys = new Set(data.puzzle.options.map((option) => option.key));
            const stillMatches = storedResult.options.every((option) =>
              currentKeys.has(option.key),
            );
            if (stillMatches) {
              setResult(storedResult);
              setSelectedKey(storedResult.chosenKey);
            }
          }
        }
      } catch (err) {
        if (seq === requestSeq.current) {
          setError(
            err instanceof DOMException && err.name === "AbortError"
              ? "The forge took too long. Try again with a fresh position."
              : "Could not reach the forge. Check your connection and try again.",
          );
          setPuzzle(null);
        }
      } finally {
        clearTimeout(timeout);
        if (abortRef.current === controller) abortRef.current = null;
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPuzzle(mode, undefined, practiceStars);
  }, [mode, practiceStars, loadPuzzle]);

  const submit = useCallback(async () => {
    if (!puzzle || !selectedKey || submitting || result) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: puzzle.id,
          optionKey: selectedKey,
          ...(rackGuess.length === puzzle.opponentTileCount ? { rackGuess } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: TrainingResultPayload;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setError(data.error ?? "Could not check that play. Try again.");
        return;
      }
      setResult(data.result);
      if (data.result.correct) playGameSound("bingo");
      else playTactileCue("tick");

      const current = loadTrainingStats();
      const next = recordTrainingResult({
        stats: current,
        result: data.result,
        dateKey: puzzle.dateKey,
        isDaily: puzzle.isDaily,
      });
      saveTrainingStats(next);
      setStats(next);
    } catch {
      setError("Could not reach the forge. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }, [puzzle, selectedKey, rackGuess, submitting, result]);

  const nextPractice = useCallback(() => {
    playTactileCue("tick");
    const seed = randomSeed();
    void loadPuzzle("practice", seed, practiceStars);
  }, [loadPuzzle, practiceStars]);

  const share = useCallback(async () => {
    if (!puzzle || !result) return;
    const squares = result.options
      .map((option) =>
        option.key === result.chosenKey ? (result.correct ? "🟩" : "🟥") : "⬛",
      )
      .join("");
    const text = [
      `Koala Forge #${puzzle.puzzleNumber} · ${result.difficulty.label}`,
      result.correct ? "Read it correctly." : "The board won this one.",
      result.rackRead
        ? result.rackRead.exact
          ? "Rack read: perfect."
          : `Rack read: ${result.rackRead.correct}/${result.rackRead.total}.`
        : null,
      squares,
      "https://koalas.lol/train",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be blocked; the result is already on screen.
    }
  }, [puzzle, result]);

  const previewOption = useMemo(() => {
    if (!puzzle) return null;
    if (result) {
      const key = previewChoice === "answer" ? result.answer.key : result.chosenKey;
      return result.options.find((option) => option.key === key) ?? null;
    }
    return puzzle.options.find((option) => option.key === selectedKey) ?? null;
  }, [puzzle, result, previewChoice, selectedKey]);

  const ghostBoard = useMemo(() => {
    const out: Record<string, GhostBoardTile> = {};
    if (!previewOption) return out;
    for (const tp of previewOption.tilesPlaced) {
      out[`${tp.r},${tp.c}`] = {
        letter: tp.letter,
        points: tp.isBlank ? 0 : (LETTER_POINTS[tp.letter.toUpperCase()] ?? 1),
        isBlank: tp.isBlank,
      };
    }
    return out;
  }, [previewOption]);

  const highlightKeys = useMemo(() => Object.keys(ghostBoard), [ghostBoard]);
  const tileSurfaceClass = tileStyleClassName(prefs.tileStyle);
  const solvedToday = Boolean(
    result && puzzle?.isDaily && stats?.dailyResult?.dateKey === puzzle.dateKey,
  );
  const accuracy = stats ? weeklyTrainingAccuracy(stats) : 0;

  return (
    <AppShell active="daily">
      <div className="mx-auto w-full max-w-[1180px] px-4 pt-4 pb-8 sm:px-6 lg:py-6">
        <PageHeader
          title="The Forge"
          description="Real endgames with the opponent's rack hidden. Four plays, one still wins. The biggest score is often the trap."
          action={
            <div className="flex items-center gap-2">
              <Link
                href="/ranks"
                className="koala-btn-slate inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 text-xs font-bold"
              >
                <TrophyTileIcon size={15} />
                Ranks
              </Link>
              <Link
                href="/daily"
                className="koala-btn-slate inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 text-xs font-bold"
              >
                <StarSquareIcon size={14} className="text-[#F5B800]" />
                Daily
              </Link>
            </div>
          }
        />

        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-full max-w-[360px] rounded-[12px] border border-white/[0.08] bg-[#21201D] p-1 sm:w-auto">
            {(
              [
                { id: "daily", label: "Today's Forge" },
                { id: "practice", label: "Practice" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setMode(tab.id);
                }}
                className={`min-h-[36px] flex-1 cursor-pointer rounded-[9px] px-3 text-xs font-extrabold transition ${
                  mode === tab.id
                    ? "bg-[#F5B800] text-[#181715]"
                    : "text-[#C8C3B8] hover:bg-[#2E2C28] hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === "practice" && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="shrink-0 text-[11px] font-bold text-[#8C877D]">Level</span>
              {[
                { stars: 0, label: "Any" },
                { stars: 2, label: "Sharp" },
                { stars: 3, label: "Hard" },
                { stars: 4, label: "Brutal" },
              ].map((level) => (
                <button
                  key={level.stars}
                  type="button"
                  onClick={() => {
                    playTactileCue("tick");
                    setPracticeStars(level.stars);
                  }}
                  className={`min-h-[34px] shrink-0 cursor-pointer rounded-[9px] border px-2.5 text-[11px] font-bold transition ${
                    practiceStars === level.stars
                      ? "border-[#F5B800]/50 bg-[#F5B800]/15 text-[#F5B800]"
                      : "border-white/[0.08] bg-[#21201D] text-[#A9A499] hover:text-white"
                  }`}
                >
                  {level.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <ForgeLoading />
        ) : error ? (
          <div className="rounded-[16px] border border-[#E03E52]/30 bg-[#262421] p-6 text-center">
            <p className="text-sm font-bold text-[#FF8A98]">{error}</p>
            <button
              type="button"
              onClick={() => void loadPuzzle(mode, undefined, practiceStars)}
              className="koala-btn-slate mt-3 h-9 cursor-pointer rounded-[9px] px-4 text-xs font-bold"
            >
              Try again
            </button>
          </div>
        ) : puzzle ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.08] bg-[#21201D] px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ScorePill label="You" value={puzzle.yourScore} tone="gold" />
                  <span className="text-[11px] font-bold text-[#6E6A61]">vs</span>
                  <ScorePill label="Them" value={puzzle.theirScore} tone="sky" />
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[10.5px] font-bold text-[#8C877D]">
                  <TileBagIcon size={14} />
                  Bag empty
                </div>
              </div>

              <div className="mt-2.5 w-full">
                <LiveGameBoard
                  board={puzzle.board}
                  ghostBoard={ghostBoard}
                  highlightKeys={highlightKeys}
                  highlightTone={
                    result
                      ? previewChoice === "answer"
                        ? "emerald"
                        : result.correct
                          ? "emerald"
                          : "amber"
                      : "amber"
                  }
                  interactive={false}
                />
              </div>

              <div className="mt-2.5 rounded-[14px] border border-white/[0.08] bg-[#21201D] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                    <RackIcon size={14} />
                    Your rack
                  </div>
                  <span className="text-[10.5px] text-[#6E6A61]">
                    {puzzle.rack.length} tiles
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  {puzzle.rack.map((tile) => (
                    <div
                      key={tile.id}
                      className={`relative flex h-9 w-9 items-center justify-center rounded-[8px] text-sm font-extrabold sm:h-10 sm:w-10 sm:text-base ${tileSurfaceClass}`}
                    >
                      <span className="leading-none">{tile.letter === "?" ? "?" : tile.letter}</span>
                      <span className="absolute right-1 bottom-0.5 text-[8px] font-extrabold opacity-70">
                        {tile.points}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                    <EyeTileIcon size={14} />
                    Their rack
                  </div>
                  <span className="text-[10.5px] text-[#6E6A61]">
                    {result ? "Revealed" : "Hidden"}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  {result ? (
                    result.opponentRack.map((letter, index) => (
                      <div
                        key={`${letter}-${index}`}
                        className={`relative flex h-9 w-9 items-center justify-center rounded-[8px] text-sm font-extrabold ring-1 ring-[#87B3D1]/45 sm:h-10 sm:w-10 sm:text-base ${tileSurfaceClass}`}
                      >
                        <span className="leading-none">{letter === "?" ? "?" : letter}</span>
                        <span className="absolute right-1 bottom-0.5 text-[8px] font-extrabold opacity-70">
                          {LETTER_POINTS[letter.toUpperCase()] ?? 0}
                        </span>
                      </div>
                    ))
                  ) : (
                    Array.from({ length: puzzle.opponentTileCount }, (_, index) => (
                      <div
                        key={index}
                        aria-label="Hidden tile"
                        className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#2E2C28] text-sm font-extrabold text-[#6E6A61] sm:h-10 sm:w-10"
                      >
                        ?
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-[16px] border border-white/[0.08] bg-[#262421] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                    Forge #{puzzle.puzzleNumber}
                  </span>
                  <DifficultyBadge stars={puzzle.difficulty.stars} label={puzzle.difficulty.label} />
                </div>

                <p className="mt-2 text-[13px] leading-relaxed text-[#D8D3C8]">
                  {puzzle.brief}
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-[#6E6A61]">
                  Muted letters are already on the board. Tap a play to preview it.
                </p>

                <RackReadCard
                  count={puzzle.opponentTileCount}
                  guess={rackGuess}
                  setGuess={setRackGuess}
                  open={paletteOpen}
                  setOpen={setPaletteOpen}
                  result={result}
                />

                <div className="mt-3 space-y-1.5">
                  {puzzle.options.map((option, index) => {
                    const outcome = result?.options.find((item) => item.key === option.key);
                    return (
                      <OptionButton
                        key={option.key}
                        index={index}
                        option={option}
                        selected={selectedKey === option.key}
                        chosen={result?.chosenKey === option.key}
                        answer={result?.answer.key === option.key}
                        outcome={outcome}
                        disabled={!!result || submitting}
                        onClick={() => {
                          playTactileCue("tick");
                          setSelectedKey(option.key);
                        }}
                      />
                    );
                  })}
                </div>

                {!result ? (
                  <button
                    type="button"
                    onClick={() => void submit()}
                    disabled={!selectedKey || submitting}
                    className="koala-btn-emerald mt-3 min-h-[44px] w-full cursor-pointer rounded-[11px] px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {submitting ? "Reading the endgame…" : "Lock in this play"}
                  </button>
                ) : (
                  <ResultPanel
                    result={result}
                    puzzle={puzzle}
                    previewChoice={previewChoice}
                    setPreviewChoice={setPreviewChoice}
                    onShare={() => void share()}
                    copied={copied}
                    onNext={mode === "practice" ? nextPractice : undefined}
                    onPractice={mode === "daily" ? () => setMode("practice") : undefined}
                    solvedToday={solvedToday}
                  />
                )}

                {error && result === null && (
                  <p className="mt-2 text-center text-[11px] font-semibold text-[#FF8A98]">
                    {error}
                  </p>
                )}
              </div>

              <StatsCard stats={stats} accuracy={accuracy} />
              <HowItWorks open={showHow} setOpen={setShowHow} />

              {!user && (
                <div className="rounded-[14px] border border-white/[0.08] bg-[#21201D] px-4 py-3 text-xs text-[#C8C3B8]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Keep your rating and daily streak across devices.</span>
                    <button
                      type="button"
                      onClick={() => openAuthModal("signup")}
                      className="koala-btn-amber h-8 shrink-0 cursor-pointer rounded-[8px] px-3 text-[11px] font-extrabold"
                    >
                      Save progress
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

function randomSeed(): number {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0];
  }
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

function stripHooks(word: string): string {
  return word.replace(/[()]/g, "");
}

function ForgeLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[16px] border border-white/[0.08] bg-[#262421] p-8 text-center"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#F5B800]/25 bg-[#F5B800]/10">
        <BoardGridIcon size={26} className="text-[#F5B800]" />
      </div>
      <p className="mt-3 text-sm font-bold text-white">Forging a position…</p>
      <p className="mx-auto mt-1 max-w-[320px] text-xs leading-relaxed text-[#8C877D]">
        Playing a real game forward, then solving the endgame from every angle.
      </p>
    </div>
  );
}

function ScorePill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "gold" | "sky";
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-[7px] text-[10px] font-extrabold ${
          tone === "gold"
            ? "bg-[#F5B800]/15 text-[#F5B800]"
            : "bg-[#3B78A8]/20 text-[#87B3D1]"
        }`}
      >
        {label === "You" ? "Y" : "T"}
      </span>
      <div className="leading-tight">
        <div className="text-[9px] font-bold tracking-wide text-[#6E6A61] uppercase">
          {label}
        </div>
        <div className="text-sm font-extrabold tabular-nums text-white">{value}</div>
      </div>
    </div>
  );
}

function DifficultyBadge({ stars, label }: { stars: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] font-extrabold tracking-[0.08em] text-[#F5B800]">
        {STARS[Math.max(0, Math.min(5, stars))]}
      </span>
      <span className="rounded-[6px] bg-[#F5B800]/12 px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wide text-[#F5B800] uppercase">
        {label}
      </span>
    </div>
  );
}

function OptionButton({
  index,
  option,
  selected,
  chosen,
  answer,
  outcome,
  disabled,
  onClick,
}: {
  index: number;
  option: TrainingOptionPayload;
  selected: boolean;
  chosen: boolean;
  answer: boolean;
  outcome?: TrainingOptionResult;
  disabled: boolean;
  onClick: () => void;
}) {
  const letters = ["A", "B", "C", "D", "E", "F"];
  const ring = answer
    ? "border-[#229968]/60 bg-[#229968]/12 ring-1 ring-[#4EE2A4]/35"
    : chosen && !answer
      ? "border-[#E03E52]/55 bg-[#E03E52]/10"
      : selected
        ? "border-[#F5B800]/60 bg-[#F5B800]/10"
        : "border-white/[0.07] bg-[#21201D] hover:border-white/[0.14] hover:bg-[#2E2C28]";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`flex min-h-[52px] w-full items-center gap-2.5 rounded-[11px] border px-2.5 py-2 text-left transition ${ring} ${
        disabled ? "cursor-default" : "cursor-pointer"
      }`}
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-[11px] font-extrabold ${
          answer
            ? "bg-[#229968] text-white"
            : chosen && !answer
              ? "bg-[#E03E52] text-white"
              : selected
                ? "bg-[#F5B800] text-[#181715]"
                : "bg-[#2E2C28] text-[#A9A499]"
        }`}
      >
        {answer ? "✓" : chosen && !answer ? "×" : letters[index] ?? "·"}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-extrabold leading-tight tracking-[-0.01em] text-white">
          <HookedWord word={option.word} />
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-bold text-[#8C877D] tabular-nums">
          <span>+{option.score}</span>
          {option.isBingo && (
            <span className="rounded-[5px] bg-[#F5B800]/15 px-1 py-px text-[8.5px] font-extrabold text-[#F5B800]">
              BINGO
            </span>
          )}
          <span className="text-[#5C5851]">{option.coord}</span>
        </span>
      </span>

      {outcome && (
        <span
          className={`shrink-0 rounded-[7px] px-2 py-1 text-[10px] font-extrabold tabular-nums ${
            outcome.outcome === "win"
              ? "bg-[#229968]/20 text-[#6AD1A3]"
              : outcome.outcome === "draw"
                ? "bg-[#F5B800]/15 text-[#F5B800]"
                : "bg-[#E03E52]/15 text-[#FF8A98]"
          }`}
        >
          {outcome.outcome === "win"
            ? `+${outcome.finalSpread}`
            : outcome.outcome === "draw"
              ? "DRAW"
              : `−${Math.abs(outcome.finalSpread)}`}
        </span>
      )}
    </button>
  );
}

function HookedWord({ word }: { word: string }) {
  const parts: { text: string; existing: boolean }[] = [];
  let buffer = "";
  let existing = false;
  for (const char of word) {
    if (char === "(") {
      if (buffer) parts.push({ text: buffer, existing });
      buffer = "";
      existing = true;
    } else if (char === ")") {
      if (buffer) parts.push({ text: buffer, existing });
      buffer = "";
      existing = false;
    } else {
      buffer += char;
    }
  }
  if (buffer) parts.push({ text: buffer, existing });
  return (
    <>
      {parts.map((part, index) => (
        <span
          key={index}
          className={
            part.existing
              ? "text-[#8C877D]"
              : /[a-z]/.test(part.text)
                ? "text-[#F5B800]"
                : "text-white"
          }
        >
          {part.text}
        </span>
      ))}
    </>
  );
}

function RackReadCard({
  count,
  guess,
  setGuess,
  open,
  setOpen,
  result,
}: {
  count: number;
  guess: string[];
  setGuess: (next: string[]) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  result: TrainingResultPayload | null;
}) {
  const filled = guess.length >= count;
  const rackRead = result?.rackRead;

  return (
    <div className="mt-2.5 rounded-[11px] border border-[#87B3D1]/20 bg-[#3B78A8]/[0.07] px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wide text-[#87B3D1] uppercase">
          <EyeTileIcon size={13} />
          Bonus: read their rack
        </div>
        {!result && (
          <button
            type="button"
            onClick={() => {
              playTactileCue("tick");
              setOpen(!open);
            }}
            className="min-h-[28px] cursor-pointer rounded-[7px] border border-[#87B3D1]/25 bg-[#3B78A8]/15 px-2 text-[10px] font-bold text-[#87B3D1] hover:text-white"
          >
            {open ? "Hide" : filled ? "Edit" : "Build"}
          </button>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {Array.from({ length: count }, (_, index) => {
          const letter = guess[index];
          return (
            <button
              key={index}
              type="button"
              disabled={!!result || !letter}
              onClick={() => setGuess(guess.filter((_, guessIndex) => guessIndex !== index))}
              className={`flex h-8 min-w-8 items-center justify-center rounded-[7px] border px-1 text-xs font-extrabold ${
                letter
                  ? "border-[#87B3D1]/35 bg-[#3B78A8]/20 text-white"
                  : "border-dashed border-white/[0.12] bg-transparent text-[#6E6A61]"
              }`}
            >
              {letter ?? "?"}
            </button>
          );
        })}
        {!result && guess.length > 0 && (
          <button
            type="button"
            onClick={() => {
              playTactileCue("tick");
              setGuess([]);
            }}
            className="min-h-[28px] cursor-pointer rounded-[7px] px-1.5 text-[10px] font-bold text-[#8C877D] hover:text-white"
          >
            Clear
          </button>
        )}
      </div>

      {!result && (
        <p className="mt-1 text-[10px] leading-relaxed text-[#6E6A61]">
          Optional. Name their tiles for a bonus read. You still need the winning play.
        </p>
      )}

      {!result && open && (
        <div className="mt-2 grid grid-cols-9 gap-1">
          {"ABCDEFGHIJKLMNOPQRSTUVWXYZ?".split("").map((letter) => (
            <button
              key={letter}
              type="button"
              disabled={filled}
              onClick={() => {
                playTactileCue("tick");
                setGuess([...guess, letter]);
              }}
              className="flex h-8 cursor-pointer items-center justify-center rounded-[6px] border border-white/[0.08] bg-[#21201D] text-[11px] font-extrabold text-white transition hover:border-[#87B3D1]/45 hover:bg-[#3B78A8]/20 disabled:cursor-not-allowed disabled:opacity-30"
            >
              {letter}
            </button>
          ))}
        </div>
      )}

      {result && (
        <div className="mt-1.5 text-[10.5px] leading-relaxed">
          {rackRead ? (
            rackRead.exact ? (
              <span className="font-bold text-[#6AD1A3]">
                Perfect read. You named every tile.
              </span>
            ) : (
              <span className="text-[#D8D3C8]">
                You got{" "}
                <span className="font-bold text-[#F5B800]">
                  {rackRead.correct} of {rackRead.total}
                </span>{" "}
                tiles.
                {rackRead.missing.length > 0 && (
                  <span>
                    {" "}
                    Missing:{" "}
                    <span className="font-bold text-white">{rackRead.missing.join(" ")}</span>.
                  </span>
                )}
                {rackRead.extra.length > 0 && (
                  <span>
                    {" "}
                    Extra:{" "}
                    <span className="font-bold text-white">{rackRead.extra.join(" ")}</span>.
                  </span>
                )}
              </span>
            )
          ) : (
            <span className="text-[#8C877D]">
              No rack guess this time. Their tiles are revealed on the board card.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function ResultPanel({
  result,
  puzzle,
  previewChoice,
  setPreviewChoice,
  onShare,
  copied,
  onNext,
  onPractice,
  solvedToday,
}: {
  result: TrainingResultPayload;
  puzzle: TrainingPuzzlePayload;
  previewChoice: PreviewChoice;
  setPreviewChoice: (choice: PreviewChoice) => void;
  onShare: () => void;
  copied: boolean;
  onNext?: () => void;
  onPractice?: () => void;
  solvedToday: boolean;
}) {
  const good = result.correct;
  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-3 border-t border-white/[0.08] pt-3"
    >
      <div
        className={`rounded-[12px] border px-3 py-2.5 ${
          good
            ? "border-[#229968]/45 bg-[#229968]/10"
            : "border-[#E03E52]/40 bg-[#E03E52]/8"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`text-sm font-extrabold ${good ? "text-[#6AD1A3]" : "text-[#FF8A98]"}`}>
            {good ? "You read it perfectly." : "The board won this one."}
          </span>
          <CheckTileIcon
            size={18}
            className={good ? "text-[#4EE2A4]" : "text-[#E03E52] opacity-50"}
          />
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#D8D3C8]">
          {good
            ? `${stripHooks(result.answer.word)} wins the game by ${result.finalSpread}.`
            : `${stripHooks(result.chosen.word)} ${result.chosen.outcome === "loss" ? `loses by ${Math.abs(result.chosen.finalSpread)}` : "only draws"}. ${stripHooks(result.answer.word)} was the winner by ${result.finalSpread}.`}
        </p>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPreviewChoice("answer")}
          className={`min-h-[32px] flex-1 cursor-pointer rounded-[8px] border px-2 text-[10.5px] font-bold ${
            previewChoice === "answer"
              ? "border-[#229968]/50 bg-[#229968]/12 text-[#6AD1A3]"
              : "border-white/[0.08] bg-[#21201D] text-[#A9A499]"
          }`}
        >
          Winning play
        </button>
        <button
          type="button"
          onClick={() => setPreviewChoice("chosen")}
          className={`min-h-[32px] flex-1 cursor-pointer rounded-[8px] border px-2 text-[10.5px] font-bold ${
            previewChoice === "chosen"
              ? "border-[#F5B800]/50 bg-[#F5B800]/12 text-[#F5B800]"
              : "border-white/[0.08] bg-[#21201D] text-[#A9A499]"
          }`}
        >
          Your play
        </button>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {result.explanation.map((line, index) => (
          <p key={index} className="text-[11.5px] leading-relaxed text-[#A9A499]">
            {line}
          </p>
        ))}
      </div>

      <div className="mt-2.5 rounded-[10px] border border-white/[0.06] bg-[#21201D] p-2.5">
        <div className="mb-1.5 text-[10px] font-bold tracking-wide text-[#8C877D] uppercase">
          The line it saw
        </div>
        <div className="space-y-1">
          {result.perfectLine.map((step, index) => (
            <LineRow key={`${step.coord}-${index}`} step={step} />
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onShare}
          className="koala-btn-slate h-9 flex-1 cursor-pointer rounded-[9px] text-[11px] font-bold"
        >
          {copied ? "Copied result" : "Share result"}
        </button>
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            className="koala-btn-amber h-9 flex-1 cursor-pointer rounded-[9px] text-[11px] font-extrabold"
          >
            Next position
          </button>
        )}
        {onPractice && (
          <button
            type="button"
            onClick={onPractice}
            className="koala-btn-amber h-9 flex-1 cursor-pointer rounded-[9px] text-[11px] font-extrabold"
          >
            Practice more
          </button>
        )}
      </div>

      {puzzle.isDaily && solvedToday && (
        <p className="mt-2 text-center text-[10.5px] text-[#8C877D]">
          Today&apos;s Forge is complete. A new one arrives at midnight UTC.
        </p>
      )}
    </div>
  );
}

function LineRow({ step }: { step: TrainingLineStep }) {
  return (
    <div className="flex items-center gap-2 text-[11px] tabular-nums">
      <span
        className={`w-[34px] shrink-0 rounded-[5px] px-1 py-px text-center text-[9px] font-extrabold tracking-wide uppercase ${
          step.side === "you"
            ? "bg-[#F5B800]/15 text-[#F5B800]"
            : "bg-[#3B78A8]/20 text-[#87B3D1]"
        }`}
      >
        {step.side === "you" ? "You" : "Them"}
      </span>
      <span className="w-[34px] shrink-0 font-bold text-[#A9A499]">{step.coord}</span>
      <span className="min-w-0 flex-1 truncate font-bold text-white">{step.word}</span>
      <span className="shrink-0 font-bold text-[#D8D3C8]">+{step.score}</span>
    </div>
  );
}

function StatsCard({
  stats,
  accuracy,
}: {
  stats: TrainingStats | null;
  accuracy: number;
}) {
  const rating = stats?.rating ?? 1200;
  const attempted = stats?.attempted ?? 0;
  const solved = stats?.solved ?? 0;
  return (
    <div className="rounded-[14px] border border-white/[0.08] bg-[#21201D] p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
          Your Forge rating
        </span>
        <TrophyTileIcon size={16} className="text-[#F5B800]" />
      </div>
      <div className="mt-0.5 flex items-end gap-2">
        <span className="text-[28px] leading-none font-extrabold tabular-nums text-white">
          {rating}
        </span>
        <span className="pb-0.5 text-[11px] font-bold text-[#8C877D]">
          {solved}/{attempted} read
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <MiniStat label="Streak" value={`${stats?.streak ?? 0}d`} />
        <MiniStat label="Best" value={`${stats?.bestStreak ?? 0}d`} />
        <MiniStat label="This week" value={attempted === 0 ? "—" : `${accuracy}%`} />
      </div>
      <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#6E6A61]">
        <span>Exact rack reads</span>
        <span className="font-bold text-[#87B3D1]">{stats?.exactReads ?? 0}</span>
      </div>
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-[#6E6A61]">
        Harder positions move your rating more. Reading a four-star position correctly is worth
        more than a warm-up.
      </p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[9px] border border-white/[0.06] bg-[#262421] px-2 py-1.5 text-center">
      <div className="text-[9px] font-bold tracking-wide text-[#6E6A61] uppercase">{label}</div>
      <div className="text-[13px] font-extrabold tabular-nums text-white">{value}</div>
    </div>
  );
}

function HowItWorks({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <div className="rounded-[14px] border border-white/[0.08] bg-[#21201D]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 px-3.5 text-left"
      >
        <span className="text-xs font-bold text-white">How this works</span>
        <span className="text-[11px] font-bold text-[#8C877D]">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-white/[0.06] px-3.5 py-3 text-[11.5px] leading-relaxed text-[#A9A499]">
          <p>
            <span className="font-bold text-white">Every position is real.</span> Koala plays a
            game forward, then freezes it near the end. There is no list of canned puzzles.
          </p>
          <p>
            <span className="font-bold text-white">The opponent&apos;s rack is hidden.</span> You
            can see the board and your own tiles, but not theirs. Reading what they can still do
            is the whole skill.
          </p>
          <p>
            <span className="font-bold text-white">Name their tiles for a bonus.</span> If you
            think you know their rack, build it before you answer. Exact reads are tracked
            separately, and the truth is revealed either way.
          </p>
          <p>
            <span className="font-bold text-white">The big score is often bait.</span> A play that
            looks huge can leave you with the wrong tile or the wrong square. The winning play is
            the one that survives their best reply.
          </p>
          <p>
            <span className="font-bold text-white">The answer is checked.</span> After you lock in,
            Koala shows their exact tiles and the full line, move by move.
          </p>
        </div>
      )}
    </div>
  );
}
