"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TilePlacement } from "@/lib/ackee/constants";
import type {
  ForgeGamePayload,
  ForgeMoveLogEntry,
  ForgeRackTile,
  ForgeSolution,
  ForgeStep,
} from "@/lib/ackee/sequence";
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
import type { BoardMap } from "@/server/gameStore";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { LiveGameBoard } from "./LiveGameBoard";
import {
  BoardGridIcon,
  EyeTileIcon,
  RackIcon,
  StarSquareIcon,
  TileBagIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";
import { PageHeader } from "./lobby/LobbyBits";

type ForgeMode = "daily" | "practice";
type DraftTile = TilePlacement & { tileId: string };
type AimCell = { r: number; c: number; dir: "H" | "V" };

const STARS = ["", "★", "★★", "★★★", "★★★★", "★★★★★"];

export function ForgeClient({ initialMode = "daily" }: { initialMode?: ForgeMode }) {
  const { user } = useAuth();
  const [prefs] = useKoalaPreferences();
  const [practiceStars, setPracticeStars] = useState(0);
  const [game, setGame] = useState<ForgeGamePayload | null>(null);
  const [draft, setDraft] = useState<Record<string, DraftTile>>({});
  const [rackOrder, setRackOrder] = useState<ForgeRackTile[]>([]);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [aimCell, setAimCell] = useState<AimCell | null>(null);
  const [blankPrompt, setBlankPrompt] = useState<{
    r: number;
    c: number;
    tileId: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [stats, setStats] = useState<TrainingStats | null>(null);
  const [solution, setSolution] = useState<ForgeSolution | null>(null);
  const [solutionLoading, setSolutionLoading] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [solutionPlaying, setSolutionPlaying] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const recordedRef = useRef(false);

  useEffect(() => {
    setStats(loadTrainingStats());
  }, []);

  const loadGame = useCallback(
    async (mode: ForgeMode, stars = 0) => {
      const seq = ++requestSeq.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const timeout = setTimeout(() => controller.abort(), 30_000);

      setLoading(true);
      setError(null);
      setFeedback(null);
      setGame(null);
      setDraft({});
      setSelectedRackId(null);
      setAimCell(null);
      setBlankPrompt(null);
      setSolution(null);
      setSolutionOpen(false);
      setSolutionIndex(0);
      setSolutionPlaying(false);
      setGaveUp(false);
      recordedRef.current = false;

      try {
        const params = new URLSearchParams({ mode });
        if (mode === "practice") {
          params.set("seed", String(randomSeed()));
          if (stars > 0) params.set("stars", String(stars));
        }
        const res = await fetch(`/api/train?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          game?: ForgeGamePayload;
          error?: string;
        };
        if (seq !== requestSeq.current) return;
        if (!res.ok || !data.game) {
          setError(data.error ?? "The forge could not build a position. Try again.");
          return;
        }
        setGame(data.game);
        setRackOrder(data.game.youRack);
        setStats(loadTrainingStats());
      } catch (err) {
        if (seq !== requestSeq.current) return;
        setError(
          err instanceof DOMException && err.name === "AbortError"
            ? "The forge took too long. Try again with a fresh position."
            : "Could not reach the forge. Check your connection and try again.",
        );
      } finally {
        clearTimeout(timeout);
        if (abortRef.current === controller) abortRef.current = null;
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadGame(initialMode, practiceStars);
  }, [initialMode, practiceStars, loadGame]);

  const usedTileIds = useMemo(
    () => new Set(Object.values(draft).map((tile) => tile.tileId)),
    [draft],
  );

  const mergedBoard = useMemo<BoardMap>(() => {
    if (!game) return {};
    const out: BoardMap = { ...(game.board as BoardMap) };
    for (const [key, tile] of Object.entries(draft)) {
      out[key] = {
        letter: tile.letter,
        points: tile.isBlank ? 0 : (LETTER_POINTS[tile.letter] ?? 1),
        isBlank: tile.isBlank,
        locked: false,
      };
    }
    return out;
  }, [game, draft]);

  const yourTurn = game?.status === "playing" && game.turn === "you";
  const placementActive = yourTurn && !solutionOpen && !gaveUp && !submitting;
  const dailyDone =
    !!game?.dateKey && stats?.dailyResult?.dateKey === game.dateKey;

  const solutionBoard = useMemo<BoardMap>(() => {
    if (!solution) return {};
    const map = { ...(solution.initialBoard as BoardMap) };
    for (let i = 0; i <= solutionIndex && i < solution.steps.length; i++) {
      const step = solution.steps[i];
      for (const tile of step.tilesPlaced) {
        map[`${tile.r},${tile.c}`] = {
          letter: tile.letter,
          points: tile.isBlank ? 0 : (LETTER_POINTS[tile.letter] ?? 0),
          isBlank: tile.isBlank,
          locked: true,
        };
      }
    }
    return map;
  }, [solution, solutionIndex]);

  const currentSolutionStep: ForgeStep | null =
    solution && solutionIndex >= 0 && solution.steps.length > 0
      ? solution.steps[Math.max(0, Math.min(solutionIndex, solution.steps.length - 1))]
      : null;

  const solutionYouRack = solution
    ? solutionIndex < 0
      ? solution.initialYouRack
      : (currentSolutionStep?.youRack ?? [])
    : [];
  const solutionThemRack = solution
    ? solutionIndex < 0
      ? solution.initialThemRack
      : (currentSolutionStep?.themRack ?? [])
    : [];

  const firstMistake = useMemo(() => {
    if (!solution || !game) return null;
    const played = game.moveLog.filter((entry) => entry.side === "you");
    const best = solution.steps.filter((step) => step.side === "you");
    for (let i = 0; i < Math.min(played.length, best.length); i++) {
      const same =
        played[i].word === best[i].word && played[i].coord === best[i].coord;
      if (!same) {
        return { index: i + 1, played: played[i], best: best[i] };
      }
    }
    return null;
  }, [solution, game]);

  const boardForDisplay: BoardMap = solutionOpen ? solutionBoard : mergedBoard;
  const rackForDisplay: ForgeRackTile[] = solutionOpen
    ? solutionYouRack.map((letter, index) => ({
        id: `solution-${index}`,
        letter,
        points: LETTER_POINTS[letter.toUpperCase()] ?? 0,
      }))
    : rackOrder;
  const themRackForDisplay = solutionOpen
    ? solutionThemRack
    : (game?.themRack ?? []);
  const youScoreForDisplay = solutionOpen
    ? solutionIndex < 0
      ? (solution?.initialYouScore ?? 0)
      : (currentSolutionStep?.youScore ?? solution?.initialYouScore ?? 0)
    : (game?.youScore ?? 0);
  const themScoreForDisplay = solutionOpen
    ? solutionIndex < 0
      ? (solution?.initialThemScore ?? 0)
      : (currentSolutionStep?.themScore ?? solution?.initialThemScore ?? 0)
    : (game?.themScore ?? 0);
  const lastWordKeys = solutionOpen
    ? (currentSolutionStep?.tilesPlaced.map((tile) => `${tile.r},${tile.c}`) ?? [])
    : (game?.lastWordKeys ?? []);

  const tileSurfaceClass = tileStyleClassName(prefs.tileStyle);
  const accuracy = stats ? weeklyTrainingAccuracy(stats) : 0;

  /* ------------------------------------------------------------------ */
  /* Placement                                                           */
  /* ------------------------------------------------------------------ */

  const advanceAimFrom = useCallback(
    (r: number, c: number, dir: "H" | "V", extraKey?: string) => {
      if (!game) return;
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
        if (!game.board[key] && !draft[key] && key !== extraKey) {
          setAimCell({ r: nr, c: nc, dir });
          return;
        }
      }
    },
    [game, draft],
  );

  const placeRackTileAt = useCallback(
    (tile: ForgeRackTile, r: number, c: number, chosenBlankLetter?: string) => {
      if (!game || !placementActive) return;
      const key = `${r},${c}`;
      if (game.board[key] || draft[key]) return;
      const tileIsBlank = tile.letter === "?";
      if (tileIsBlank && !chosenBlankLetter) {
        setBlankPrompt({ r, c, tileId: tile.id });
        return;
      }
      playTactileCue("tile");
      setFeedback(null);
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
    [game, placementActive, draft, aimCell, advanceAimFrom],
  );

  const removeDraftAt = useCallback((key: string) => {
    setFeedback(null);
    setDraft((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleBoardCellClick = useCallback(
    (r: number, c: number) => {
      if (!game || !placementActive) return;
      setFeedback(null);
      const key = `${r},${c}`;
      if (draft[key]) {
        playTactileCue("tick");
        removeDraftAt(key);
        return;
      }
      if (game.board[key]) return;

      if (selectedRackId) {
        const tile = rackOrder.find(
          (item) => item.id === selectedRackId && !usedTileIds.has(item.id),
        );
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
    },
    [
      game,
      placementActive,
      draft,
      removeDraftAt,
      selectedRackId,
      rackOrder,
      usedTileIds,
      placeRackTileAt,
    ],
  );

  const handleRackTileClick = useCallback(
    (tile: ForgeRackTile) => {
      if (!game || !placementActive) return;
      if (usedTileIds.has(tile.id)) {
        const entry = Object.entries(draft).find(([, value]) => value.tileId === tile.id);
        if (entry) {
          playTactileCue("tick");
          removeDraftAt(entry[0]);
        }
        return;
      }
      playTactileCue("tick");
      setFeedback(null);
      setSelectedRackId((prev) => (prev === tile.id ? null : tile.id));
    },
    [game, placementActive, usedTileIds, draft, removeDraftAt],
  );

  const handleBoardDrop = useCallback(
    (r: number, c: number, e: React.DragEvent<HTMLButtonElement>) => {
      if (!game || !placementActive) return;
      e.preventDefault();
      const rackId = e.dataTransfer.getData("text/koala-tile-id");
      if (rackId) {
        const tile = rackOrder.find(
          (item) => item.id === rackId && !usedTileIds.has(item.id),
        );
        if (tile) placeRackTileAt(tile, r, c);
        return;
      }
      const oldKey = e.dataTransfer.getData("text/koala-draft-key");
      if (oldKey && draft[oldKey]) {
        const key = `${r},${c}`;
        if (game.board[key] || draft[key]) return;
        playTactileCue("tile");
        setFeedback(null);
        setDraft((prev) => {
          const old = prev[oldKey];
          if (!old) return prev;
          const next = { ...prev };
          delete next[oldKey];
          next[key] = { ...old, r, c };
          return next;
        });
      }
    },
    [game, placementActive, rackOrder, usedTileIds, draft, placeRackTileAt],
  );

  const handleDraftDragStart = useCallback(
    (key: string, e: React.DragEvent<HTMLButtonElement>) => {
      e.dataTransfer.setData("text/koala-draft-key", key);
    },
    [],
  );

  const handleClear = useCallback(() => {
    playTactileCue("tick");
    setDraft({});
    setSelectedRackId(null);
    setAimCell(null);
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

  /* ------------------------------------------------------------------ */
  /* Game moves                                                          */
  /* ------------------------------------------------------------------ */

  const finishGame = useCallback(
    (nextGame: ForgeGamePayload) => {
      setGame(nextGame);
      setRackOrder(nextGame.youRack);
      setDraft({});
      setSelectedRackId(null);
      setAimCell(null);
      setBlankPrompt(null);
      setFeedback(null);

      if (nextGame.status === "playing") return;
      if (recordedRef.current) return;
      recordedRef.current = true;

      const current = loadTrainingStats();
      const next = recordTrainingResult({
        stats: current,
        won: nextGame.status === "won",
        stars: nextGame.difficulty.stars,
        puzzleNumber: nextGame.puzzleNumber,
        dateKey: nextGame.dateKey,
        isDaily: nextGame.isDaily,
      });
      saveTrainingStats(next);
      setStats(next);
      if (nextGame.status === "won") playGameSound("bingo");
      else playTactileCue("tick");
    },
    [],
  );

  const submitMove = useCallback(async () => {
    if (!game || !yourTurn || submitting) return;
    const tilesPlaced = Object.values(draft).map(({ r, c, letter, isBlank }) => ({
      r,
      c,
      letter,
      isBlank,
    }));
    if (tilesPlaced.length === 0) {
      setFeedback("Place at least one tile, then play the move.");
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: game.gameId, tilesPlaced }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        game?: ForgeGamePayload;
        events?: { ackee?: ForgeMoveLogEntry };
        error?: string;
      };
      if (!res.ok || !data.game) {
        if (res.status === 404) {
          setError("That position has expired. Load a fresh one.");
        } else {
          playGameSound("challengeDenied");
          setFeedback(data.error ?? "That move was not accepted.");
        }
        return;
      }
      finishGame(data.game);
      if (data.events?.ackee) {
        setFeedback(`${data.events.ackee.word} +${data.events.ackee.score} from Ackee.`);
      }
    } catch {
      setFeedback("Could not reach the forge. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }, [game, yourTurn, submitting, draft, finishGame]);

  const passMove = useCallback(async () => {
    if (!game || !yourTurn || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: game.gameId, action: "pass" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        game?: ForgeGamePayload;
        events?: { ackee?: ForgeMoveLogEntry };
        error?: string;
      };
      if (!res.ok || !data.game) {
        if (res.status === 404) setError("That position has expired. Load a fresh one.");
        else setFeedback(data.error ?? "Could not pass. Try again.");
        return;
      }
      finishGame(data.game);
      if (data.events?.ackee) {
        setFeedback(`${data.events.ackee.word} +${data.events.ackee.score} from Ackee.`);
      }
    } catch {
      setFeedback("Could not reach the forge. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }, [game, yourTurn, submitting, finishGame]);

  /* ------------------------------------------------------------------ */
  /* Solution                                                            */
  /* ------------------------------------------------------------------ */

  const openSolution = useCallback(
    (next: ForgeSolution, autoPlay = false) => {
      setSolution(next);
      setSolutionOpen(true);
      setSolutionIndex(-1);
      setSolutionPlaying(autoPlay && next.steps.length > 0);
      setDraft({});
      setSelectedRackId(null);
      setAimCell(null);
      setBlankPrompt(null);
    },
    [],
  );

  const loadSolution = useCallback(
    async (gameId: string, autoPlay = false) => {
      if (solution) {
        openSolution(solution, autoPlay);
        return;
      }
      setSolutionLoading(true);
      setFeedback(null);
      try {
        const res = await fetch("/api/train", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId, action: "solution" }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          solution?: ForgeSolution;
          error?: string;
        };
        if (!res.ok || !data.solution) {
          setFeedback(data.error ?? "Could not load the winning line.");
          return;
        }
        openSolution(data.solution, autoPlay);
      } catch {
        setFeedback("Could not reach the forge. Check your connection and try again.");
      } finally {
        setSolutionLoading(false);
      }
    },
    [solution, openSolution],
  );

  const giveUp = useCallback(() => {
    if (!game) return;
    setGaveUp(true);
    if (game.status === "playing" && !recordedRef.current) {
      recordedRef.current = true;
      const current = loadTrainingStats();
      const next = recordTrainingResult({
        stats: current,
        won: false,
        stars: game.difficulty.stars,
        puzzleNumber: game.puzzleNumber,
        dateKey: game.dateKey,
        isDaily: game.isDaily,
      });
      saveTrainingStats(next);
      setStats(next);
    }
    void loadSolution(game.gameId, true);
  }, [game, loadSolution]);

  useEffect(() => {
    if (!solutionPlaying || !solution) return;
    if (solutionIndex >= solution.steps.length - 1) {
      setSolutionPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setSolutionIndex((index) => Math.min(index + 1, solution.steps.length - 1));
    }, 1100);
    return () => clearTimeout(timer);
  }, [solutionPlaying, solutionIndex, solution]);

  const closeSolution = useCallback(() => {
    setSolutionOpen(false);
    setSolutionPlaying(false);
  }, []);

  const restartSolution = useCallback(() => {
    setSolutionIndex(-1);
    setSolutionPlaying(false);
  }, []);

  const share = useCallback(async () => {
    if (!game) return;
    const won = game.status === "won";
    const text = [
      `Koala Forge #${game.puzzleNumber} · ${game.difficulty.label}`,
      won ? "Played the winning sequence." : "Ackee held the line.",
      `You ${game.youScore} — ${game.themScore} Ackee`,
      "https://koalas.lol/daily",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be blocked; the result is already on screen.
    }
  }, [game]);

  const nextPractice = useCallback(() => {
    playTactileCue("tick");
    void loadGame("practice", practiceStars);
  }, [loadGame, practiceStars]);

  return (
    <AppShell active="daily">
      <div className="mx-auto w-full max-w-[1180px] px-4 pt-4 pb-8 sm:px-6 lg:py-6">
        <PageHeader
          title="The Forge"
          description="Their whole rack is open. Play the winning sequence, and Ackee answers every move. When the game ends, watch the exact line on the board."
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
                href={initialMode === "daily" ? "/train" : "/daily"}
                className="koala-btn-slate inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 text-xs font-bold"
              >
                <StarSquareIcon size={14} className="text-[#F5B800]" />
                {initialMode === "daily" ? "Practice" : "Today"}
              </Link>
            </div>
          }
        />

        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-full max-w-[360px] rounded-[12px] border border-white/[0.08] bg-[#21201D] p-1 sm:w-auto">
            <Link
              href="/daily"
              className={`min-h-[36px] flex-1 rounded-[9px] px-3 text-center text-xs font-extrabold leading-[36px] transition ${
                initialMode === "daily"
                  ? "bg-[#F5B800] text-[#181715]"
                  : "text-[#C8C3B8] hover:bg-[#2E2C28] hover:text-white"
              }`}
            >
              Today&apos;s Forge
            </Link>
            <Link
              href="/train"
              className={`min-h-[36px] flex-1 rounded-[9px] px-3 text-center text-xs font-extrabold leading-[36px] transition ${
                initialMode === "practice"
                  ? "bg-[#F5B800] text-[#181715]"
                  : "text-[#C8C3B8] hover:bg-[#2E2C28] hover:text-white"
              }`}
            >
              Practice
            </Link>
          </div>

          {initialMode === "practice" && (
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
              onClick={() => void loadGame(initialMode, practiceStars)}
              className="koala-btn-slate mt-3 h-9 cursor-pointer rounded-[9px] px-4 text-xs font-bold"
            >
              Try again
            </button>
          </div>
        ) : game ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.08] bg-[#21201D] px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ScorePill label="You" value={youScoreForDisplay} tone="gold" />
                  <span className="text-[11px] font-bold text-[#6E6A61]">vs</span>
                  <ScorePill label="Ackee" value={themScoreForDisplay} tone="sky" />
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[10.5px] font-bold text-[#8C877D]">
                  <TileBagIcon size={14} />
                  Bag empty
                </div>
              </div>

              <div className="mt-2.5 w-full">
                {placementActive && (
                  <div className="mb-1.5 flex items-center justify-between gap-2 rounded-[9px] border border-[#87B3D1]/25 bg-[#3B78A8]/10 px-2.5 py-1.5">
                    <span className="text-[10.5px] font-bold text-[#87B3D1]">
                      Your move — tap a tile, then a square. Drag works too.
                    </span>
                    {Object.keys(draft).length > 0 && (
                      <button
                        type="button"
                        onClick={handleClear}
                        className="shrink-0 text-[10px] font-bold text-[#C8C3B8] hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
                <LiveGameBoard
                  board={boardForDisplay}
                  ghostBoard={{}}
                  aimCell={placementActive ? aimCell : null}
                  interactive={placementActive}
                  onCellClick={handleBoardCellClick}
                  onTileDrop={handleBoardDrop}
                  onDraftDragStart={handleDraftDragStart}
                  highlightKeys={lastWordKeys}
                  highlightTone={solutionOpen ? "emerald" : "amber"}
                />
              </div>

              <div className="mt-2.5 rounded-[14px] border border-white/[0.08] bg-[#21201D] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                    <RackIcon size={14} />
                    {solutionOpen ? "Their line — your rack" : "Your rack"}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {placementActive && (
                      <>
                        <button
                          type="button"
                          onClick={handleClear}
                          disabled={Object.keys(draft).length === 0}
                          className="min-h-[26px] cursor-pointer rounded-[7px] border border-white/[0.08] bg-[#2E2C28] px-2 text-[10px] font-bold text-[#C8C3B8] disabled:opacity-30"
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={handleShuffle}
                          className="min-h-[26px] cursor-pointer rounded-[7px] border border-white/[0.08] bg-[#2E2C28] px-2 text-[10px] font-bold text-[#C8C3B8]"
                        >
                          Shuffle
                        </button>
                      </>
                    )}
                    <span className="text-[10.5px] text-[#6E6A61]">
                      {rackForDisplay.length} tiles
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {rackForDisplay.map((tile) => {
                    const used = !solutionOpen && usedTileIds.has(tile.id);
                    const selected = selectedRackId === tile.id;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={!placementActive}
                        draggable={placementActive && !used}
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/koala-tile-id", tile.id)
                        }
                        onClick={() => handleRackTileClick(tile)}
                        aria-pressed={selected}
                        className={`relative flex h-9 w-9 items-center justify-center rounded-[8px] text-sm font-extrabold sm:h-10 sm:w-10 sm:text-base ${
                          used
                            ? "border border-dashed border-white/15 bg-transparent opacity-30"
                            : `${tileSurfaceClass} ${selected ? "-translate-y-1 ring-2 ring-[#F5B800]" : ""}`
                        } ${placementActive ? "cursor-pointer" : "cursor-default"}`}
                      >
                        {!used && (
                          <>
                            <span className="leading-none">
                              {tile.letter === "?" ? "?" : tile.letter}
                            </span>
                            <span className="absolute right-1 bottom-0.5 text-[8px] font-extrabold opacity-70">
                              {tile.points}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>

                {blankPrompt && placementActive && (
                  <div className="mt-2 rounded-[10px] border border-[#F5B800]/40 bg-[#262421] p-2">
                    <div className="mb-1.5 text-[10.5px] font-bold text-[#F5B800]">
                      Choose a letter for the blank
                    </div>
                    <div className="grid grid-cols-9 gap-1">
                      {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => {
                            const tile = rackOrder.find(
                              (item) => item.id === blankPrompt.tileId,
                            );
                            const position = blankPrompt;
                            setBlankPrompt(null);
                            if (tile) placeRackTileAt(tile, position.r, position.c, letter);
                          }}
                          className="h-7 cursor-pointer rounded-[6px] bg-[#21201D] text-[11px] font-extrabold text-white hover:bg-[#F5B800] hover:text-[#181715]"
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                    <EyeTileIcon size={14} />
                    Their rack — open
                  </div>
                  <span className="text-[10.5px] text-[#6E6A61]">
                    {themRackForDisplay.length} tiles
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {themRackForDisplay.map((letter, index) => (
                    <div
                      key={`${letter}-${index}`}
                      className={`relative flex h-9 w-9 items-center justify-center rounded-[8px] text-sm font-extrabold ring-1 ring-[#87B3D1]/45 sm:h-10 sm:w-10 sm:text-base ${tileSurfaceClass}`}
                    >
                      <span className="leading-none">{letter === "?" ? "?" : letter}</span>
                      <span className="absolute right-1 bottom-0.5 text-[8px] font-extrabold opacity-70">
                        {LETTER_POINTS[letter.toUpperCase()] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-[16px] border border-white/[0.08] bg-[#262421] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                    Forge #{game.puzzleNumber}
                  </span>
                  <DifficultyBadge
                    stars={game.difficulty.stars}
                    label={game.difficulty.label}
                  />
                </div>

                <p className="mt-2 text-[13px] leading-relaxed text-[#D8D3C8]">
                  {game.brief}
                </p>

                {dailyDone && (
                  <div className="mt-2 rounded-[9px] border border-[#F5B800]/25 bg-[#F5B800]/8 px-2.5 py-1.5 text-[10.5px] font-bold text-[#F5B800]">
                    Today&apos;s Forge is complete. Replays are for review only.
                  </div>
                )}

                <div
                  className={`mt-3 flex items-center justify-between gap-2 rounded-[10px] border px-2.5 py-2 ${
                    solutionOpen
                      ? "border-[#87B3D1]/35 bg-[#3B78A8]/10"
                      : game.status === "won"
                        ? "border-[#229968]/45 bg-[#229968]/10"
                        : game.status === "lost"
                          ? "border-[#E03E52]/40 bg-[#E03E52]/10"
                          : "border-white/[0.07] bg-[#21201D]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold tracking-wide text-[#8C877D] uppercase">
                      {solutionOpen
                        ? solutionIndex < 0
                          ? "Winning line · start"
                          : `Winning line · step ${solutionIndex + 1}/${solution?.steps.length ?? 0}`
                        : game.status === "won"
                          ? "You won"
                          : game.status === "lost"
                            ? "Ackee won"
                            : game.status === "drawn"
                              ? "Drawn"
                              : gaveUp
                                ? "Line revealed"
                                : yourTurn
                                  ? "Your move"
                                  : "Ackee is thinking"}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-white">
                      {solutionOpen
                        ? currentSolutionStep
                          ? `${currentSolutionStep.side === "you" ? "You" : "Ackee"}: ${stripHooks(currentSolutionStep.word)} ${currentSolutionStep.score ? `+${currentSolutionStep.score}` : ""}`
                          : "Starting position. Press Play or Step."
                        : game.status === "won"
                          ? `Final ${game.youScore} — ${game.themScore}`
                          : game.status === "lost"
                            ? `Final ${game.youScore} — ${game.themScore}`
                            : gaveUp
                              ? "The winning line is ready to watch."
                              : feedback ?? "Build your play on the board."}
                    </div>
                  </div>
                  <span className="shrink-0 text-lg font-extrabold tabular-nums text-white">
                    {diffLabel(youScoreForDisplay - themScoreForDisplay)}
                  </span>
                </div>

                {!solutionOpen && game.status === "playing" && !gaveUp && (
                  <>
                    <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                      <button
                        type="button"
                        onClick={() => void submitMove()}
                        disabled={
                          submitting ||
                          !yourTurn ||
                          Object.keys(draft).length === 0 ||
                          !game.hasMoves
                        }
                        className="koala-btn-emerald min-h-[44px] cursor-pointer rounded-[10px] px-4 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {submitting ? "Ackee is replying…" : "Play move"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void passMove()}
                        disabled={submitting || !yourTurn}
                        className="koala-btn-slate min-h-[44px] cursor-pointer rounded-[10px] px-3 text-xs font-bold disabled:opacity-40"
                      >
                        Pass
                      </button>
                    </div>
                    {!game.hasMoves && (
                      <p className="mt-1.5 text-[10.5px] text-[#8C877D]">
                        No legal play from this rack. Pass and let Ackee move.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={giveUp}
                      disabled={solutionLoading}
                      className="mt-2 w-full cursor-pointer rounded-[9px] border border-white/[0.07] bg-[#21201D] py-2 text-[10.5px] font-bold text-[#8C877D] hover:text-white disabled:opacity-40"
                    >
                      {solutionLoading ? "Finding the winning line…" : "Show the winning line"}
                    </button>
                  </>
                )}

                {solutionOpen && solution && (
                  <div className="mt-2 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (solutionIndex >= solution.steps.length - 1) {
                            setSolutionIndex(-1);
                            setSolutionPlaying(true);
                          } else {
                            setSolutionPlaying((prev) => !prev);
                          }
                        }}
                        className="koala-btn-amber min-h-[36px] flex-1 cursor-pointer rounded-[9px] text-[11px] font-extrabold"
                      >
                        {solutionPlaying
                          ? "Pause"
                          : solutionIndex >= solution.steps.length - 1
                            ? "Play again"
                            : "Play"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSolutionPlaying(false);
                          setSolutionIndex((index) =>
                            Math.min(index + 1, solution.steps.length - 1),
                          );
                        }}
                        disabled={solutionIndex >= solution.steps.length - 1}
                        className="koala-btn-slate min-h-[36px] cursor-pointer rounded-[9px] px-3 text-[11px] font-bold disabled:opacity-30"
                      >
                        Step
                      </button>
                      <button
                        type="button"
                        onClick={restartSolution}
                        className="koala-btn-slate min-h-[36px] cursor-pointer rounded-[9px] px-3 text-[11px] font-bold"
                      >
                        Restart
                      </button>
                    </div>
                    <div className="max-h-[200px] overflow-y-auto rounded-[10px] border border-white/[0.06] bg-[#21201D] p-2">
                      {firstMistake && (
                        <div className="mb-1.5 rounded-[7px] border border-[#E03E52]/30 bg-[#E03E52]/8 px-2 py-1.5 text-[10px] leading-relaxed text-[#D8D3C8]">
                          <span className="font-extrabold text-[#FF8A98]">
                            First difference · move {firstMistake.index}
                          </span>
                          <br />
                          You played{" "}
                          <span className="font-bold text-white">
                            {firstMistake.played.coord} {stripHooks(firstMistake.played.word)}
                          </span>
                          . The winning move was{" "}
                          <span className="font-bold text-[#6AD1A3]">
                            {firstMistake.best.coord} {stripHooks(firstMistake.best.word)}
                          </span>
                          .
                        </div>
                      )}
                      {solution.steps.map((step, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => {
                            setSolutionPlaying(false);
                            setSolutionIndex(index);
                          }}
                          className={`grid w-full grid-cols-[42px_1fr_auto] items-center gap-1.5 rounded-[7px] px-2 py-1 text-left text-[11px] ${
                            index === solutionIndex
                              ? "bg-[#3B78A8]/25 text-white"
                              : "text-[#A9A499] hover:bg-[#2E2C28]"
                          }`}
                        >
                          <span
                            className={`rounded-[5px] px-1 py-px text-center text-[8.5px] font-extrabold uppercase ${
                              step.side === "you"
                                ? "bg-[#F5B800]/15 text-[#F5B800]"
                                : "bg-[#3B78A8]/20 text-[#87B3D1]"
                            }`}
                          >
                            {step.side === "you" ? "You" : "Ackee"}
                          </span>
                          <span className="min-w-0 truncate font-bold text-white">
                            <span className="mr-1 text-[9px] font-bold text-[#6E6A61]">
                              {step.coord}
                            </span>
                            {step.kind === "pass" ? "PASS" : stripHooks(step.word)}
                          </span>
                          <span className="font-bold tabular-nums">
                            {step.score ? `+${step.score}` : "—"}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={closeSolution}
                      className="w-full cursor-pointer rounded-[9px] border border-white/[0.07] bg-[#21201D] py-2 text-[10.5px] font-bold text-[#8C877D] hover:text-white"
                    >
                      Back to the game
                    </button>
                  </div>
                )}

                {gaveUp && !solutionOpen && (
                  <div className="mt-2 space-y-2">
                    <div className="rounded-[10px] border border-[#87B3D1]/30 bg-[#3B78A8]/10 px-2.5 py-2 text-[11px] leading-relaxed text-[#D8D3C8]">
                      You revealed the winning line. This attempt is complete.
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadSolution(game.gameId, true)}
                      disabled={solutionLoading}
                      className="koala-btn-amber min-h-[42px] w-full cursor-pointer rounded-[10px] text-xs font-extrabold disabled:opacity-40"
                    >
                      {solutionLoading ? "Finding the winning line…" : "Watch the winning line"}
                    </button>
                    {initialMode === "daily" ? (
                      <Link
                        href="/train"
                        className="koala-btn-emerald flex h-9 w-full items-center justify-center rounded-[9px] text-[11px] font-extrabold"
                      >
                        Practice more
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={nextPractice}
                        className="koala-btn-emerald h-9 w-full cursor-pointer rounded-[9px] text-[11px] font-extrabold"
                      >
                        New position
                      </button>
                    )}
                  </div>
                )}

                {game.status !== "playing" && !solutionOpen && (
                  <div className="mt-2 space-y-2">
                    <button
                      type="button"
                      onClick={() => void loadSolution(game.gameId, true)}
                      disabled={solutionLoading}
                      className="koala-btn-amber min-h-[42px] w-full cursor-pointer rounded-[10px] text-xs font-extrabold disabled:opacity-40"
                    >
                      {solutionLoading
                        ? "Finding the winning line…"
                        : game.status === "won"
                          ? "Watch the winning line"
                          : "Play the winning line"}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void share()}
                        className="koala-btn-slate h-9 flex-1 cursor-pointer rounded-[9px] text-[11px] font-bold"
                      >
                        {copied ? "Copied result" : "Share result"}
                      </button>
                      {initialMode === "practice" ? (
                        <button
                          type="button"
                          onClick={nextPractice}
                          className="koala-btn-emerald h-9 flex-1 cursor-pointer rounded-[9px] text-[11px] font-extrabold"
                        >
                          New position
                        </button>
                      ) : (
                        <Link
                          href="/train"
                          className="koala-btn-emerald flex h-9 flex-1 items-center justify-center rounded-[9px] text-[11px] font-extrabold"
                        >
                          Practice more
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <MoveLog log={game.moveLog} />
              <StatsCard stats={stats} accuracy={accuracy} />
              <HowItWorks open={showHow} setOpen={setShowHow} />

              {!user && (
                <div className="rounded-[14px] border border-white/[0.08] bg-[#21201D] px-4 py-3 text-xs text-[#C8C3B8]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Keep your Forge rating and daily streak across devices.</span>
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

function diffLabel(spread: number): string {
  if (spread > 0) return `+${spread}`;
  return String(spread);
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
        Playing a real game to the endgame, then solving the whole sequence. The first daily
        can take a few seconds.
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
        {label === "You" ? "Y" : "A"}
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

function MoveLog({ log }: { log: ForgeMoveLogEntry[] }) {
  const recent = log.slice(-10);
  return (
    <div className="rounded-[14px] border border-white/[0.08] bg-[#21201D] p-3">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
          The game
        </span>
        <span className="text-[10px] text-[#6E6A61]">{log.length} moves</span>
      </div>
      {recent.length === 0 ? (
        <p className="py-3 text-center text-[11px] text-[#6E6A61]">
          Your move starts the sequence.
        </p>
      ) : (
        <div className="max-h-[170px] space-y-1 overflow-y-auto">
          {recent.map((entry) => (
            <div
              key={entry.n}
              className="grid grid-cols-[42px_1fr_auto] items-center gap-1.5 rounded-[7px] px-1.5 py-1 text-[11px]"
            >
              <span
                className={`rounded-[5px] px-1 py-px text-center text-[8.5px] font-extrabold uppercase ${
                  entry.side === "you"
                    ? "bg-[#F5B800]/15 text-[#F5B800]"
                    : "bg-[#3B78A8]/20 text-[#87B3D1]"
                }`}
              >
                {entry.side === "you" ? "You" : "Ackee"}
              </span>
              <span className="min-w-0 truncate font-bold text-white">
                <span className="mr-1 text-[9px] font-bold text-[#6E6A61]">{entry.coord}</span>
                {entry.kind === "pass" ? "PASS" : stripHooks(entry.word)}
              </span>
              <span className="font-bold tabular-nums text-[#D8D3C8]">
                {entry.score ? `+${entry.score}` : "—"}
              </span>
            </div>
          ))}
        </div>
      )}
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
          {solved}/{attempted} won
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <MiniStat label="Streak" value={`${stats?.streak ?? 0}d`} />
        <MiniStat label="Best" value={`${stats?.bestStreak ?? 0}d`} />
        <MiniStat label="This week" value={attempted === 0 ? "—" : `${accuracy}%`} />
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-[#6E6A61]">
        Beating harder endgames moves your rating more. The daily counts once; practice counts
        every game.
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
            <span className="font-bold text-white">Their rack is open.</span> This is the real
            table read: you know every tile they hold. The puzzle is the sequence, not a guess.
          </p>
          <p>
            <span className="font-bold text-white">You play, Ackee answers.</span> Keep going
            until the game is over. Every reply is chosen from the endgame, not a script.
          </p>
          <p>
            <span className="font-bold text-white">Lose and watch the line.</span> The winning
            sequence is replayed on the board, move by move, so you can see exactly where it
            turned.
          </p>
          <p>
            <span className="font-bold text-white">The daily counts once.</span> Replays are for
            review. Practice positions are unlimited.
          </p>
        </div>
      )}
    </div>
  );
}
