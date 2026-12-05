"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AnalysisCandidate } from "@/lib/ackee/analyzer";
import type { TilePlacement } from "@/lib/ackee/constants";
import { advanceDailyStreak } from "@/lib/dailyUtils";
import { tileStyleClassName } from "@/lib/preferences";
import { LETTER_POINTS } from "@/lib/scrabbleData";
import { playGameSound, playTactileCue } from "@/lib/soundEffects";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import type { BoardMap, RackTile } from "@/server/gameStore";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { GhostBoardTile, LiveGameBoard } from "./LiveGameBoard";
import { ShuffleTileIcon, StarSquareIcon } from "./ScrabbleIcons";
import { PageHeader } from "./lobby/LobbyBits";

interface DailyPuzzlePayload {
  dateKey: string;
  puzzleNumber: number;
  dictionary: "CSW24";
  board: BoardMap;
  rack: RackTile[];
  bagCount: number;
  totalLegalCount: number;
  targetScore: number;
  targetEquity: number;
  targetHasBingo: boolean;
  userStreak: number;
  userBestStreak: number;
  solvedToday: boolean;
}

interface DailyAttempt {
  word: string;
  coord: string;
  score: number;
  totalEquity: number;
  pctOfBest: number;
  isOptimal: boolean;
}

interface LocalDailyState {
  dateKey: string;
  attempts: DailyAttempt[];
  completed: boolean;
  solved: boolean;
  solutions?: AnalysisCandidate[];
  streak?: number;
  bestStreak?: number;
  lastSolvedDate?: string;
}

const STORAGE_KEY = "koala-daily-v1";

export function DailyClient() {
  const { user, refreshAuth } = useAuth();
  const [prefs] = useKoalaPreferences();
  const [puzzle, setPuzzle] = useState<DailyPuzzlePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rackOrder, setRackOrder] = useState<RackTile[]>([]);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, TilePlacement & { tileId: string }>>({});
  const [aimCell, setAimCell] = useState<{ r: number; c: number; dir: "H" | "V" } | null>(null);
  const [blankPrompt, setBlankPrompt] = useState<{
    r: number;
    c: number;
    tileId: string;
  } | null>(null);

  const [attempts, setAttempts] = useState<DailyAttempt[]>([]);
  const [completed, setCompleted] = useState(false);
  const [solved, setSolved] = useState(false);
  const [solutions, setSolutions] = useState<AnalysisCandidate[]>([]);
  const [activeCandIdx, setActiveCandIdx] = useState<number | null>(null);
  const [localStreak, setLocalStreak] = useState<{
    streak: number;
    bestStreak: number;
    lastSolvedDate?: string;
  }>({ streak: 0, bestStreak: 0 });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const loadPuzzle = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/daily", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load daily puzzle.");
      const data = (await res.json()) as DailyPuzzlePayload;
      setPuzzle(data);
      setRackOrder(data.rack);

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as LocalDailyState;
          if (parsed.dateKey === data.dateKey) {
            setAttempts(Array.isArray(parsed.attempts) ? parsed.attempts : []);
            setCompleted(Boolean(parsed.completed));
            setSolved(Boolean(parsed.solved));
            if (Array.isArray(parsed.solutions)) setSolutions(parsed.solutions);
          }
          setLocalStreak({
            streak: parsed.streak ?? 0,
            bestStreak: parsed.bestStreak ?? 0,
            lastSolvedDate: parsed.lastSolvedDate,
          });
        }
      } catch {
        // ignore storage errors
      }
    } catch {
      setError("Could not load today's puzzle. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPuzzle();
  }, [loadPuzzle]);

  const persistLocal = useCallback(
    (next: {
      dateKey: string;
      attempts: DailyAttempt[];
      completed: boolean;
      solved: boolean;
      solutions: AnalysisCandidate[];
      streakInfo?: { streak: number; bestStreak: number; lastSolvedDate?: string };
    }) => {
      try {
        const s = next.streakInfo ?? localStreak;
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            dateKey: next.dateKey,
            attempts: next.attempts,
            completed: next.completed,
            solved: next.solved,
            solutions: next.solutions,
            streak: s.streak,
            bestStreak: s.bestStreak,
            lastSolvedDate: s.lastSolvedDate,
          } satisfies LocalDailyState),
        );
      } catch {
        // ignore storage failure
      }
    },
    [localStreak],
  );

  const usedTileIds = useMemo(() => new Set(Object.values(draft).map((d) => d.tileId)), [draft]);

  const mergedBoard = useMemo(() => {
    if (!puzzle) return {};
    const out: BoardMap = { ...puzzle.board };
    for (const [k, d] of Object.entries(draft)) {
      out[k] = {
        letter: d.letter,
        points: d.isBlank ? 0 : (LETTER_POINTS[d.letter] ?? 1),
        isBlank: d.isBlank,
        locked: false,
      };
    }
    return out;
  }, [puzzle, draft]);

  const ghostBoard: Record<string, GhostBoardTile> = useMemo(() => {
    if (!completed || activeCandIdx === null || !solutions[activeCandIdx]) return {};
    const out: Record<string, GhostBoardTile> = {};
    for (const tp of solutions[activeCandIdx].tilesPlaced) {
      out[`${tp.r},${tp.c}`] = {
        letter: tp.letter,
        points: tp.isBlank ? 0 : (LETTER_POINTS[tp.letter.toUpperCase()] ?? 1),
        isBlank: tp.isBlank,
      };
    }
    return out;
  }, [completed, activeCandIdx, solutions]);

  const handleClear = useCallback(() => {
    setDraft({});
    setSelectedRackId(null);
    setBlankPrompt(null);
    setFeedback(null);
  }, []);

  const handleShuffle = useCallback(() => {
    playTactileCue("tick");
    setRackOrder((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = next[i];
        next[i] = next[j];
        next[j] = tmp;
      }
      return next;
    });
  }, []);

  const advanceAimFrom = useCallback(
    (r: number, c: number, dir: "H" | "V", extraKey?: string) => {
      if (!puzzle) return;
      let nr = r;
      let nc = c;
      while (true) {
        if (dir === "H") nc += 1;
        else nr += 1;
        if (nr >= 15 || nc >= 15) {
          setAimCell(null);
          return;
        }
        const key = `${nr},${nc}`;
        if (!puzzle.board[key] && !draft[key] && key !== extraKey) {
          setAimCell({ r: nr, c: nc, dir });
          return;
        }
      }
    },
    [puzzle, draft],
  );

  const placeRackTileAt = useCallback(
    (tile: RackTile, r: number, c: number, chosenBlankLetter?: string) => {
      if (!puzzle || completed) return;
      const key = `${r},${c}`;
      if (puzzle.board[key] || draft[key]) return;
      const tileIsBlank = tile.letter === "?";
      if (tileIsBlank && !chosenBlankLetter) {
        setBlankPrompt({ r, c, tileId: tile.id });
        return;
      }
      playTactileCue("tile");
      setDraft((prev) => ({
        ...prev,
        [key]: {
          r,
          c,
          letter: (chosenBlankLetter ?? tile.letter).toUpperCase(),
          isBlank: tileIsBlank,
          tileId: tile.id,
        },
      }));
      setSelectedRackId(null);
      if (aimCell && aimCell.r === r && aimCell.c === c) {
        advanceAimFrom(r, c, aimCell.dir, key);
      }
    },
    [puzzle, completed, draft, aimCell, advanceAimFrom],
  );

  const handleBoardCellClick = (r: number, c: number) => {
    if (!puzzle || completed) return;
    const key = `${r},${c}`;
    if (draft[key]) {
      playTactileCue("tick");
      setDraft((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    if (puzzle.board[key]) return;

    if (selectedRackId) {
      const tile = rackOrder.find((t) => t.id === selectedRackId && !usedTileIds.has(t.id));
      if (tile) {
        placeRackTileAt(tile, r, c);
        return;
      }
    }

    setAimCell((prev) => {
      if (prev && prev.r === r && prev.c === c) {
        if (prev.dir === "H") return { r, c, dir: "V" };
        return null;
      }
      return { r, c, dir: "H" };
    });
  };

  const handleSubmitGuess = useCallback(async () => {
    if (!puzzle || completed || submitting) return;
    const tilesPlaced = Object.values(draft).map(({ r, c, letter, isBlank }) => ({
      r,
      c,
      letter,
      isBlank,
    }));
    if (tilesPlaced.length === 0) {
      setFeedback("Place tiles on the board to submit a play.");
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const attemptNumber = attempts.length + 1;
    try {
      const res = await fetch("/api/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateKey: puzzle.dateKey,
          attemptNumber,
          tilesPlaced,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        completed?: boolean;
        solved?: boolean;
        userStreak?: number;
        userBestStreak?: number;
        evaluation?: {
          legal: boolean;
          error?: string;
          word?: string;
          hookedWord?: string;
          coord?: string;
          score?: number;
          totalEquity?: number;
          pctOfBest: number;
          isOptimal: boolean;
          solutions?: AnalysisCandidate[];
        };
      };

      if (!res.ok || !data.evaluation) {
        setFeedback(data.error ?? "Could not check move.");
        return;
      }

      const ev = data.evaluation;
      if (!ev.legal) {
        playGameSound("challengeDenied");
        setFeedback(ev.error ?? "Not a legal CSW24 play.");
        return;
      }

      const nextAttempt: DailyAttempt = {
        word: ev.hookedWord || ev.word || "",
        coord: ev.coord || "",
        score: ev.score ?? 0,
        totalEquity: ev.totalEquity ?? 0,
        pctOfBest: ev.pctOfBest,
        isOptimal: ev.isOptimal,
      };
      const nextAttempts = [...attempts, nextAttempt];
      const isDone = Boolean(data.completed || ev.isOptimal || nextAttempts.length >= 5);
      const isSolved = Boolean(data.solved || ev.isOptimal || ev.pctOfBest >= 90);
      const nextSolutions = Array.isArray(ev.solutions) ? ev.solutions : solutions;

      setAttempts(nextAttempts);
      setCompleted(isDone);
      setSolved(isSolved);
      if (nextSolutions.length > 0) {
        setSolutions(nextSolutions);
        if (isDone) setActiveCandIdx(0);
      }

      if (ev.isOptimal) {
        playGameSound("bingo");
        setFeedback(`Optimal play! ${nextAttempt.coord} ${nextAttempt.word} (+${nextAttempt.score})`);
      } else if (isDone) {
        setFeedback(
          `Completed! Best play was ${nextSolutions[0]?.coord ?? ""} ${nextSolutions[0]?.hookedWord ?? ""} (+${nextSolutions[0]?.score ?? puzzle.targetScore}).`,
        );
      } else {
        playTactileCue("tick");
        setFeedback(
          `${nextAttempt.pctOfBest}% equity (+${nextAttempt.score}). ${5 - nextAttempts.length} tries left for #1 (${puzzle.targetScore}+ pts).`,
        );
      }

      let nextStreakInfo = localStreak;
      if (isSolved) {
        const adv = advanceDailyStreak({
          currentStreak: localStreak.streak,
          bestStreak: localStreak.bestStreak,
          lastSolvedDate: localStreak.lastSolvedDate,
          dateKey: puzzle.dateKey,
        });
        nextStreakInfo = {
          streak: Math.max(adv.dailyStreak, data.userStreak ?? 0),
          bestStreak: Math.max(adv.dailyBestStreak, data.userBestStreak ?? 0),
          lastSolvedDate: puzzle.dateKey,
        };
        setLocalStreak(nextStreakInfo);
      }

      setDraft({});
      setAimCell(null);
      persistLocal({
        dateKey: puzzle.dateKey,
        attempts: nextAttempts,
        completed: isDone,
        solved: isSolved,
        solutions: nextSolutions,
        streakInfo: nextStreakInfo,
      });

      if (user && isSolved) {
        void refreshAuth({ includeStats: false, includePlayers: false });
      }
    } catch {
      setFeedback("Network error while checking move.");
    } finally {
      setSubmitting(false);
    }
  }, [
    puzzle,
    completed,
    submitting,
    draft,
    attempts,
    solutions,
    localStreak,
    persistLocal,
    user,
    refreshAuth,
  ]);

  const handleRevealSolutions = async () => {
    if (!puzzle || completed) return;
    const res = await fetch("/api/daily", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dateKey: puzzle.dateKey, giveUp: true }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { solutions?: AnalysisCandidate[] };
    const nextSolutions = data.solutions ?? [];
    setCompleted(true);
    setSolutions(nextSolutions);
    if (nextSolutions.length > 0) setActiveCandIdx(0);
    setDraft({});
    persistLocal({
      dateKey: puzzle.dateKey,
      attempts,
      completed: true,
      solved,
      solutions: nextSolutions,
    });
  };

  // Keyboard support for typing directly onto aimed cell
  useEffect(() => {
    if (!puzzle || completed) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (e.key === "Escape") {
        handleClear();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        void handleSubmitGuess();
        return;
      }
      if (e.key === "Backspace") {
        const entries = Object.entries(draft);
        if (entries.length > 0) {
          const [lastKey] = entries[entries.length - 1];
          setDraft((prev) => {
            const next = { ...prev };
            delete next[lastKey];
            return next;
          });
        }
        return;
      }
      if (!aimCell) return;
      const ch = e.key.toUpperCase();
      if (/^[A-Z]$/.test(ch)) {
        const exact = rackOrder.find((t) => !usedTileIds.has(t.id) && t.letter !== "?" && t.letter === ch);
        const blank = !exact
          ? rackOrder.find((t) => !usedTileIds.has(t.id) && t.letter === "?")
          : undefined;
        if (exact) {
          placeRackTileAt(exact, aimCell.r, aimCell.c);
        } else if (blank) {
          placeRackTileAt(blank, aimCell.r, aimCell.c, ch);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [puzzle, completed, aimCell, draft, rackOrder, usedTileIds, placeRackTileAt, handleClear, handleSubmitGuess]);

  const effectiveStreak = Math.max(user?.dailyStreak ?? 0, localStreak.streak);
  const tileSurfaceClass = tileStyleClassName(prefs.tileStyle);

  const handleShare = async () => {
    if (!puzzle) return;
    const bestAttempt = [...attempts].sort((a, b) => b.pctOfBest - a.pctOfBest)[0];
    const bars = attempts
      .map((a) => (a.isOptimal ? "🟨" : a.pctOfBest >= 90 ? "🟩" : "⬛"))
      .join("");
    const text = [
      `Koala Daily #${puzzle.puzzleNumber} (${puzzle.dateKey})`,
      `${solved ? `${attempts.length}/5` : "X/5"} · Best ${bestAttempt?.pctOfBest ?? 0}% equity`,
      bars || "🟩",
      effectiveStreak > 0 ? `Streak: ${effectiveStreak}d` : null,
      "https://koalas.lol/daily",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <AppShell active="daily">
      <div className="mx-auto w-full max-w-[1100px] px-4 pt-4 pb-8 sm:px-6 lg:py-6">
        <PageHeader
          title={puzzle ? `Daily Puzzle #${puzzle.puzzleNumber}` : "Daily Koala Puzzle"}
          description="One curated CSW24 board every UTC day. Find Ackee's highest-equity play in 5 tries to extend your streak."
          action={
            <div className="flex items-center gap-2">
              <div className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#21201D] px-3 text-xs font-bold tabular-nums text-white">
                <StarSquareIcon size={14} className="text-[#F5B800]" />
                <span>{effectiveStreak}d streak</span>
              </div>
              <Link
                href="/train"
                className="koala-btn-slate inline-flex min-h-[38px] items-center rounded-[10px] px-3 text-xs font-bold"
              >
                The Forge
              </Link>
              <Link
                href="/play"
                className="koala-btn-slate inline-flex min-h-[38px] items-center rounded-[10px] px-3 text-xs font-bold"
              >
                Lobby
              </Link>
            </div>
          }
        />

        {loading ? (
          <div className="mt-4 rounded-[14px] border border-white/[0.08] bg-[#262421] p-8 text-center text-xs text-[#9E998E]">
            Loading today&apos;s puzzle…
          </div>
        ) : error || !puzzle ? (
          <div className="mt-4 rounded-[14px] border border-[#E03E52]/30 bg-[#262421] p-6 text-center text-xs text-[#E28A95]">
            {error ?? "Could not load daily puzzle."}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Interactive 15x15 Board + Rack + Submit */}
            <div className="flex flex-col items-center lg:col-span-7">
              <div className="w-full max-w-[540px]">
                <LiveGameBoard
                  board={mergedBoard}
                  ghostBoard={ghostBoard}
                  aimCell={aimCell}
                  interactive={!completed}
                  onCellClick={handleBoardCellClick}
                  onTileDrop={(r, c, e) => {
                    const tileId = e.dataTransfer.getData("text/koala-tile-id");
                    const tile = rackOrder.find((t) => t.id === tileId && !usedTileIds.has(t.id));
                    if (tile) placeRackTileAt(tile, r, c);
                  }}
                />
              </div>

              {/* 7-tile Rack */}
              <div className="mt-2.5 flex w-full max-w-[540px] items-center justify-between gap-2 rounded-[14px] border border-white/[0.08] bg-[#21201D] px-2.5 py-2">
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={Object.keys(draft).length === 0}
                  className="koala-btn-slate h-9 shrink-0 cursor-pointer rounded-[9px] px-3 text-xs font-bold disabled:opacity-35"
                >
                  Clear
                </button>

                <div className="flex flex-1 items-center justify-center gap-1 sm:gap-1.5">
                  {rackOrder.map((tile) => {
                    const used = usedTileIds.has(tile.id);
                    const selected = selectedRackId === tile.id;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={used || completed}
                        draggable={!used && !completed}
                        onDragStart={(e) => e.dataTransfer.setData("text/koala-tile-id", tile.id)}
                        onClick={() => setSelectedRackId((prev) => (prev === tile.id ? null : tile.id))}
                        className={`relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] font-bold transition select-none sm:h-11 sm:w-11 ${
                          used
                            ? "border border-dashed border-white/15 bg-transparent opacity-30"
                            : `${tileSurfaceClass} ${selected ? "ring-2 ring-[#F5B800] -translate-y-1" : ""}`
                        }`}
                      >
                        {!used && (
                          <>
                            <span className="text-base leading-none sm:text-lg">
                              {tile.letter === "?" ? "?" : tile.letter}
                            </span>
                            <span className="absolute right-1 bottom-0.5 text-[8.5px] font-extrabold opacity-75">
                              {tile.points}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleShuffle}
                  aria-label="Shuffle rack"
                  className="koala-btn-slate flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[9px]"
                >
                  <ShuffleTileIcon size={16} />
                </button>
              </div>

              {blankPrompt && (
                <div className="mt-2 w-full max-w-[540px] rounded-[12px] border border-[#F5B800]/40 bg-[#262421] p-2.5">
                  <div className="mb-1.5 text-[11px] font-bold text-[#F5B800]">
                    Choose letter for blank tile
                  </div>
                  <div className="grid grid-cols-9 gap-1">
                    {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => {
                          const tile = rackOrder.find((t) => t.id === blankPrompt.tileId);
                          const pos = blankPrompt;
                          setBlankPrompt(null);
                          if (tile) placeRackTileAt(tile, pos.r, pos.c, letter);
                        }}
                        className="h-7 cursor-pointer rounded-[6px] bg-[#21201D] text-xs font-bold text-white hover:bg-[#F5B800] hover:text-[#181715]"
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!completed && (
                <div className="mt-2.5 flex w-full max-w-[540px] items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleRevealSolutions}
                    className="h-10 cursor-pointer rounded-[10px] border border-white/[0.08] bg-[#21201D] px-3.5 text-xs font-semibold text-[#C8C3B8] hover:bg-[#2E2C28] hover:text-white"
                  >
                    Reveal Top 5
                  </button>
                  <button
                    type="button"
                    disabled={submitting || Object.keys(draft).length === 0}
                    onClick={() => void handleSubmitGuess()}
                    className="koala-btn-emerald h-10 flex-1 cursor-pointer rounded-[10px] px-5 text-xs font-extrabold disabled:opacity-45"
                  >
                    {submitting ? "Checking…" : `Submit Play (Try ${attempts.length + 1}/5)`}
                  </button>
                </div>
              )}

              {feedback && (
                <div className="mt-2 w-full max-w-[540px] rounded-[10px] border border-white/[0.08] bg-[#262421] px-3.5 py-2 text-center text-xs text-[#E6E2D8]">
                  {feedback}
                </div>
              )}
            </div>

            {/* Right: Target, Attempts History, Guest Streak CTA, Solutions Reveal */}
            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-[14px] border border-white/[0.08] bg-[#262421] p-4 tabular-nums">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
                  <div>
                    <div className="text-xs font-bold text-white">Today&apos;s Target</div>
                    <div className="text-[11px] text-[#8C877D]">
                      {puzzle.dateKey} · {puzzle.dictionary} · {puzzle.bagCount} in bag
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-extrabold text-[#F5B800]">
                      {puzzle.targetScore}+ pts
                    </div>
                    <div className="text-[10.5px] text-[#9E998E]">
                      {puzzle.targetHasBingo ? "Bingo available" : "High-equity spot"}
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  {attempts.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[#8C877D]">
                      Place tiles on the board (click square to aim, or click rack tile then square).
                    </p>
                  ) : (
                    attempts.map((a, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-[9px] border border-white/[0.06] bg-[#21201D] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-mono">
                          <span className="text-[#8C877D]">#{idx + 1}</span>
                          <span className="font-bold text-[#F5B800]">{a.coord}</span>
                          <span className="font-bold text-white">{a.word}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-bold text-[#D8D3C8]">+{a.score}</span>
                          <span
                            className={`rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-bold ${
                              a.isOptimal
                                ? "bg-[#F5B800]/20 text-[#F5B800]"
                                : a.pctOfBest >= 90
                                  ? "bg-[#229968]/20 text-[#6AD1A3]"
                                  : "bg-white/[0.07] text-[#C8C3B8]"
                            }`}
                          >
                            {a.pctOfBest}% eq
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {completed && (
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                    <button
                      type="button"
                      onClick={handleShare}
                      className="koala-btn-amber h-9 flex-1 cursor-pointer rounded-[9px] text-xs font-extrabold"
                    >
                      {copiedShare ? "Copied share card!" : "Share result"}
                    </button>
                    <Link
                      href="/bots"
                      className="koala-btn-slate flex h-9 items-center justify-center rounded-[9px] px-4 text-xs font-bold"
                    >
                      Play bots
                    </Link>
                  </div>
                )}
              </div>

              {/* Guest / Unauthenticated Streak Retention Prompt */}
              {(!user || user.isGuest) && (completed || effectiveStreak >= 1) && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-white/[0.08] bg-[#21201D] px-4 py-3 text-xs">
                  <span className="text-[#C8C3B8]">
                    {effectiveStreak >= 2
                      ? `Protect your ${effectiveStreak}-day streak — save it to a Koala handle.`
                      : "Save your daily streak across devices with a free Koala handle."}
                  </span>
                  <button
                    type="button"
                    onClick={() => openAuthModal("signup")}
                    className="koala-btn-slate h-8 shrink-0 cursor-pointer rounded-[8px] px-3 text-[11px] font-bold"
                  >
                    Claim handle
                  </button>
                </div>
              )}

              {/* Top 5 Ackee Solutions After Completion */}
              {completed && solutions.length > 0 && (
                <div className="rounded-[14px] border border-white/[0.08] bg-[#262421] p-3.5 tabular-nums">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Ackee Top {solutions.length}</span>
                    <span className="text-[10.5px] text-[#8C877D]">Click to preview on board</span>
                  </div>
                  <div className="space-y-1 font-mono text-xs">
                    {solutions.map((c, idx) => (
                      <button
                        key={`${c.coord}-${c.word}`}
                        type="button"
                        onClick={() => setActiveCandIdx(idx)}
                        className={`grid w-full cursor-pointer grid-cols-[36px_minmax(0,1fr)_36px_48px] items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-left ${
                          activeCandIdx === idx
                            ? "bg-[#326F9E]/35 text-white ring-1 ring-[#87B3D1]/45"
                            : "text-[#D8D3C8] hover:bg-[#2E2C28]"
                        }`}
                      >
                        <span className="font-bold text-[#F5B800]">{c.coord}</span>
                        <span className="truncate font-bold text-white">{c.hookedWord}</span>
                        <span className="text-right font-bold">+{c.score}</span>
                        <span className="text-right font-bold text-[#87B3D1]">
                          {c.totalEquity.toFixed(1)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
