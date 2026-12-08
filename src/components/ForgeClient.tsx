"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TilePlacement } from "@/lib/ackee/constants";
import { DEFAULT_FORGE_RATING } from "@/lib/elo";
import { formatSigned } from "@/lib/gameFormat";
import type {
  ForgeGamePayload,
  ForgeMoveLogEntry,
  ForgePreview,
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
  ArrowTileIcon,
  BoardGridIcon,
  EyeTileIcon,
  RackIcon,
  ShuffleTileIcon,
  TileBagIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";
import { PageHeader } from "./lobby/LobbyBits";

type ForgeMode = "daily" | "practice" | "leaks";
type DraftTile = TilePlacement & { tileId: string; points: number };
type AimCell = { r: number; c: number; dir: "H" | "V" };

const STARS = ["", "★", "★★", "★★★", "★★★★", "★★★★★"];

export function ForgeClient({
  initialMode = "daily",
  initialLeakGameId,
}: {
  initialMode?: ForgeMode;
  initialLeakGameId?: string;
}) {
  const { user, refreshAuth } = useAuth();
  const [prefs] = useKoalaPreferences();
  const [practiceStars, setPracticeStars] = useState(0);
  const [game, setGame] = useState<ForgeGamePayload | null>(null);
  const [drafted, setDrafted] = useState<DraftTile[]>([]);
  const [localRack, setLocalRack] = useState<ForgeRackTile[]>([]);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [aimCell, setAimCell] = useState<AimCell | null>(null);
  const [blankPrompt, setBlankPrompt] = useState<{
    r: number;
    c: number;
    tileId: string;
    advanceAim?: boolean;
  } | null>(null);
  const [livePreview, setLivePreview] = useState<ForgePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaksEmpty, setLeaksEmpty] = useState(false);
  const [leaksNeedsAuth, setLeaksNeedsAuth] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [stats, setStats] = useState<TrainingStats | null>(null);
  const [solution, setSolution] = useState<ForgeSolution | null>(null);
  const [solutionLoading, setSolutionLoading] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [solutionPlaying, setSolutionPlaying] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const recordedRef = useRef(false);
  const aimClickRef = useRef({ r: -1, c: -1, clicks: 0 });
  const boardRef = useRef<HTMLDivElement>(null);
  const previewSeqRef = useRef(0);

  useEffect(() => {
    setStats(loadTrainingStats());
  }, []);

  useEffect(() => {
    try {
      setShowGuide(window.localStorage.getItem("koala-forge-guide-v1") !== "dismissed");
    } catch {
      setShowGuide(true);
    }
  }, []);

  const dismissGuide = useCallback(() => {
    setShowGuide(false);
    try {
      window.localStorage.setItem("koala-forge-guide-v1", "dismissed");
    } catch {
      // ignore storage failure
    }
  }, []);

  const reportForgeResult = useCallback(
    (params: {
      won: boolean;
      stars: number;
      puzzleNumber: number;
      dateKey?: string;
      isDaily: boolean;
    }) => {
      if (!user || user.isGuest) return;
      void fetch("/api/forge/result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      }).catch(() => {
        // The local result is already saved; the global table can catch up later.
      });
    },
    [user],
  );

  const loadGame = useCallback(
    async (mode: ForgeMode, stars = 0, options?: { skipLeakId?: string; leakGameId?: string }) => {
      const seq = ++requestSeq.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const timeout = setTimeout(() => controller.abort(), 30_000);

      setLoading(true);
      setError(null);
      setLeaksEmpty(false);
      setLeaksNeedsAuth(false);
      setFeedback(null);
      setGame(null);
      setDrafted([]);
      setLocalRack([]);
      setSelectedRackId(null);
      setAimCell(null);
      setBlankPrompt(null);
      setLivePreview(null);
      setSolution(null);
      setSolutionOpen(false);
      setSolutionIndex(0);
      setSolutionPlaying(false);
      setGaveUp(false);
      aimClickRef.current = { r: -1, c: -1, clicks: 0 };
      recordedRef.current = false;

      try {
        const params = new URLSearchParams({ mode });
        if (mode === "practice") {
          params.set("seed", String(randomSeed()));
          if (stars > 0) params.set("stars", String(stars));
        } else if (mode === "leaks") {
          params.set("seed", String(randomSeed()));
          if (options?.leakGameId) params.set("game", options.leakGameId);
          if (options?.skipLeakId) params.set("skip", options.skipLeakId);
        }
        const res = await fetch(`/api/train?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          game?: ForgeGamePayload;
          emptyLeaks?: boolean;
          needsAuth?: boolean;
          error?: string;
        };
        if (seq !== requestSeq.current) return;
        if (data.needsAuth || res.status === 401) {
          setLeaksNeedsAuth(true);
          return;
        }
        if (data.emptyLeaks) {
          setLeaksEmpty(true);
          return;
        }
        if (!res.ok || !data.game) {
          setError(data.error ?? "The forge could not build a position. Try again.");
          return;
        }
        setGame(data.game);
        setLocalRack(data.game.youRack);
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
    void loadGame(initialMode, practiceStars, { leakGameId: initialLeakGameId });
  }, [initialMode, practiceStars, initialLeakGameId, loadGame]);

  const mergedBoard = useMemo<BoardMap>(() => {
    if (!game) return {};
    const out: BoardMap = { ...(game.board as BoardMap) };
    for (const tile of drafted) {
      out[`${tile.r},${tile.c}`] = {
        letter: tile.letter,
        points: tile.isBlank ? 0 : (LETTER_POINTS[tile.letter] ?? 1),
        isBlank: tile.isBlank,
        locked: false,
      };
    }
    return out;
  }, [game, drafted]);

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
    : localRack;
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

  const isCellOccupied = useCallback(
    (r: number, c: number) =>
      Boolean(
        game?.board[`${r},${c}`] ||
          drafted.some((tile) => tile.r === r && tile.c === c),
      ),
    [game, drafted],
  );

  const advanceAimFrom = useCallback(
    (r: number, c: number, dir: "H" | "V") => {
      if (!game) return;
      let nr = dir === "H" ? r : r + 1;
      let nc = dir === "H" ? c + 1 : c;
      while (
        nr < 15 &&
        nc < 15 &&
        (game.board[`${nr},${nc}`] ||
          drafted.some((tile) => tile.r === nr && tile.c === nc))
      ) {
        if (dir === "H") nc += 1;
        else nr += 1;
      }
      setAimCell(nr < 15 && nc < 15 ? { r: nr, c: nc, dir } : null);
    },
    [game, drafted],
  );

  const placeRackTileAt = useCallback(
    (
      tile: ForgeRackTile,
      r: number,
      c: number,
      chosenLetter?: string,
      advanceAim = false,
      dir: "H" | "V" = "H",
    ) => {
      if (!game || !placementActive || isCellOccupied(r, c)) return;
      if (tile.letter === "?" && !chosenLetter) {
        setBlankPrompt({ r, c, tileId: tile.id, advanceAim });
        return;
      }
      playTactileCue("tile");
      setFeedback(null);
      const isBlank = tile.letter === "?";
      const letter = (chosenLetter ?? tile.letter).toUpperCase();
      setLocalRack((prev) => prev.filter((item) => item.id !== tile.id));
      setDrafted((prev) => [
        ...prev,
        {
          r,
          c,
          letter,
          points: isBlank ? 0 : tile.points,
          isBlank,
          tileId: tile.id,
        },
      ]);
      setSelectedRackId(null);
      if (advanceAim) advanceAimFrom(r, c, dir);
    },
    [game, placementActive, isCellOccupied, advanceAimFrom],
  );

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (!game || !placementActive) return;
      setFeedback(null);

      const existingIndex = drafted.findIndex((tile) => tile.r === r && tile.c === c);
      if (existingIndex !== -1) {
        const removed = drafted[existingIndex];
        playTactileCue("tick");
        setDrafted((prev) => prev.filter((_, index) => index !== existingIndex));
        setLocalRack((prev) => [
          ...prev,
          {
            id: removed.tileId,
            letter: removed.isBlank ? "?" : removed.letter,
            points: removed.isBlank ? 0 : removed.points,
          },
        ]);
        setAimCell((prev) => ({ r, c, dir: prev?.dir ?? "H" }));
        return;
      }

      if (game.board[`${r},${c}`]) return;

      if (selectedRackId) {
        const tile = localRack.find((item) => item.id === selectedRackId);
        if (tile) {
          placeRackTileAt(tile, r, c);
          return;
        }
      }

      playTactileCue("tick");
      const last = aimClickRef.current;
      const sameCell = last.r === r && last.c === c;
      const clicks = sameCell ? last.clicks + 1 : 1;
      aimClickRef.current = { r, c, clicks };
      if (sameCell && clicks >= 3) {
        aimClickRef.current = { r: -1, c: -1, clicks: 0 };
        setAimCell(null);
        return;
      }
      setAimCell((prev) => {
        if (prev && prev.r === r && prev.c === c) {
          return { r, c, dir: prev.dir === "H" ? "V" : "H" };
        }
        return { r, c, dir: prev?.dir ?? "H" };
      });
    },
    [
      game,
      placementActive,
      drafted,
      selectedRackId,
      localRack,
      placeRackTileAt,
    ],
  );

  const handleRackTileClick = useCallback(
    (tile: ForgeRackTile) => {
      if (!game || !placementActive) return;
      if (aimCell) {
        placeRackTileAt(tile, aimCell.r, aimCell.c, undefined, true, aimCell.dir);
        return;
      }
      playTactileCue("tile");
      setFeedback(null);
      setSelectedRackId((prev) => (prev === tile.id ? null : tile.id));
    },
    [game, placementActive, aimCell, placeRackTileAt],
  );

  const handleBoardDrop = useCallback(
    (r: number, c: number, e: React.DragEvent<HTMLButtonElement>) => {
      if (!game || !placementActive || isCellOccupied(r, c)) return;
      e.preventDefault();
      const rackTileId = e.dataTransfer.getData("koala-rack-id");
      const draftFromKey = e.dataTransfer.getData("koala-draft-key");

      if (rackTileId) {
        const tile = localRack.find((item) => item.id === rackTileId);
        if (tile) placeRackTileAt(tile, r, c);
        return;
      }

      if (draftFromKey) {
        const [sourceRow, sourceCol] = draftFromKey.split(",").map(Number);
        setDrafted((prev) =>
          prev.map((tile) =>
            tile.r === sourceRow && tile.c === sourceCol ? { ...tile, r, c } : tile,
          ),
        );
        playTactileCue("tile");
        setFeedback(null);
      }
    },
    [game, placementActive, isCellOccupied, localRack, placeRackTileAt],
  );

  const handleDraftDragStart = useCallback(
    (key: string, e: React.DragEvent<HTMLButtonElement>) => {
      e.dataTransfer.setData("koala-draft-key", key);
    },
    [],
  );

  const handleReorderRack = useCallback((sourceIndex: number, targetIndex: number) => {
    setLocalRack((prev) => {
      const next = [...prev];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }, []);

  const handleRecall = useCallback(() => {
    setSelectedRackId(null);
    setAimCell(null);
    setLivePreview(null);
    if (drafted.length === 0) return;
    playTactileCue("tick");
    setLocalRack((prev) => [
      ...prev,
      ...drafted.map((tile) => ({
        id: tile.tileId,
        letter: tile.isBlank ? "?" : tile.letter,
        points: tile.isBlank ? 0 : tile.points,
      })),
    ]);
    setDrafted([]);
    setFeedback(null);
  }, [drafted]);

  const handleShuffle = useCallback(() => {
    playTactileCue("tile");
    setLocalRack((prev) => {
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

  useEffect(() => {
    previewSeqRef.current += 1;
    const seq = previewSeqRef.current;
    if (!game || !placementActive || drafted.length === 0) {
      setLivePreview(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/train", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: game.gameId,
            action: "preview",
            tilesPlaced: drafted.map((tile) => ({
              r: tile.r,
              c: tile.c,
              letter: tile.letter,
              isBlank: tile.isBlank,
            })),
          }),
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          preview?: ForgePreview;
          error?: string;
        };
        if (seq !== previewSeqRef.current) return;
        if (res.ok && data.preview) setLivePreview(data.preview);
        else
          setLivePreview({
            ok: false,
            error: data.error ?? "That is not a legal play yet.",
          });
      } catch {
        // Aborted or transient network error.
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [game, placementActive, drafted]);

  /* ------------------------------------------------------------------ */
  /* Game moves                                                          */
  /* ------------------------------------------------------------------ */

  const finishGame = useCallback(
    (nextGame: ForgeGamePayload) => {
      setGame(nextGame);
      setLocalRack(nextGame.youRack);
      setDrafted([]);
      setSelectedRackId(null);
      setAimCell(null);
      setBlankPrompt(null);
      setLivePreview(null);
      setFeedback(null);
      aimClickRef.current = { r: -1, c: -1, clicks: 0 };

      if (nextGame.status === "playing") return;
      if (recordedRef.current) return;
      recordedRef.current = true;

      if (nextGame.leakMeta) {
        void refreshAuth();
        if (nextGame.status === "won") playGameSound("bingo");
        else playGameSound("puzzleWrong");
        return;
      }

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
      reportForgeResult({
        won: nextGame.status === "won",
        stars: nextGame.difficulty.stars,
        puzzleNumber: nextGame.puzzleNumber,
        dateKey: nextGame.dateKey,
        isDaily: nextGame.isDaily,
      });
      if (nextGame.status === "won") playGameSound("bingo");
      else playGameSound("puzzleWrong");
    },
    [reportForgeResult],
  );

  const submitMove = useCallback(async () => {
    if (!game || !yourTurn || submitting) return;
    const tilesPlaced = drafted.map(({ r, c, letter, isBlank }) => ({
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
          playGameSound("puzzleWrong");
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
  }, [game, yourTurn, submitting, drafted, finishGame]);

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
      setDrafted([]);
      setLivePreview(null);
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
      reportForgeResult({
        won: false,
        stars: game.difficulty.stars,
        puzzleNumber: game.puzzleNumber,
        dateKey: game.dateKey,
        isDaily: game.isDaily,
      });
    }
    void loadSolution(game.gameId, true);
  }, [game, loadSolution, reportForgeResult]);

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

  const showSolutionStep = useCallback((index: number) => {
    setSolutionPlaying(false);
    setSolutionIndex(index);
    requestAnimationFrame(() => {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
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
    if (initialMode === "leaks") {
      void loadGame("leaks", 0, { skipLeakId: game?.leakMeta?.leakId });
    } else {
      void loadGame("practice", practiceStars);
    }
  }, [loadGame, practiceStars, initialMode, game?.leakMeta?.leakId]);

  const activeLeaksCount = user && !user.isGuest ? (user.personalLeakCount ?? 0) : 0;

  return (
    <AppShell active="daily">
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-28 sm:px-7 sm:pt-8 lg:pb-12">
        <PageHeader
          title="The Forge"
          description={
            initialMode === "leaks"
              ? "Missed turns saved by Koach from your finished games. Find the stronger move."
              : "Their rack is open. Play the winning sequence; Ackee answers every move."
          }
        />

        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="inline-flex w-full max-w-[440px] rounded-[11px] border border-line bg-rail p-1">
            <Link
              href="/daily"
              className={`flex min-h-[38px] flex-1 items-center justify-center whitespace-nowrap rounded-[8px] px-2 text-center text-xs font-extrabold transition ${
                initialMode === "daily"
                  ? "bg-wash text-ink"
                  : "text-ink-3 hover:text-ink"
              }`}
            >
              Today&apos;s Forge
            </Link>
            <Link
              href="/train"
              className={`flex min-h-[38px] flex-1 items-center justify-center whitespace-nowrap rounded-[8px] px-2 text-center text-xs font-extrabold transition ${
                initialMode === "practice"
                  ? "bg-wash text-ink"
                  : "text-ink-3 hover:text-ink"
              }`}
            >
              Practice
            </Link>
            <Link
              href="/train?mode=leaks"
              className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-2 text-center text-xs font-extrabold transition ${
                initialMode === "leaks"
                  ? "bg-wash text-ink"
                  : "text-ink-3 hover:text-ink"
              }`}
            >
              <span>My Leaks</span>
              {activeLeaksCount > 0 && (
                <span className="rounded-full bg-gold/20 px-1.5 py-0.5 text-[10px] font-extrabold text-gold-ink tabular-nums">
                  {activeLeaksCount}
                </span>
              )}
            </Link>
          </div>

          {initialMode === "practice" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="shrink-0 text-[11px] font-bold text-muted-2">Level</span>
              <div className="inline-flex items-center gap-0.5 rounded-[10px] bg-rail p-1">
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
                    className={`min-h-[34px] shrink-0 cursor-pointer rounded-[8px] px-2.5 text-[11px] font-bold transition ${
                      practiceStars === level.stars
                        ? "bg-wash text-ink"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {level.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {showGuide && (
          <div className="mb-4 rounded-[16px] border border-line bg-rail px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-ink">How to play</div>
                <ol className="mt-2 grid gap-1.5 text-[12px] leading-relaxed text-muted md:grid-cols-2 md:gap-4">
                  <li>
                    <span className="font-extrabold text-gold-ink">1.</span> Their rack is
                    open. Read the tiles.
                  </li>
                  <li>
                    <span className="font-extrabold text-gold-ink">2.</span> Play the move.
                    Ackee answers. Lose and watch the winning line.
                  </li>
                </ol>
              </div>
              <button
                type="button"
                onClick={dismissGuide}
                className="min-h-[30px] shrink-0 cursor-pointer rounded-[8px] px-2 text-[11px] font-bold text-muted transition hover:text-ink"
              >
                Got it
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <ForgeLoading />
        ) : leaksNeedsAuth ? (
          <div className="rounded-[16px] border border-line bg-surface p-6 text-center">
            <p className="text-sm font-bold text-ink">Sign in to drill your personal leaks</p>
            <p className="mt-1.5 text-xs text-muted">
              Every time you click Analyze after a finished game, Koach saves your biggest missed plays here automatically.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal("signin")}
              className="koala-btn-amber mt-4 h-9 cursor-pointer rounded-[9px] px-4 text-xs font-extrabold"
            >
              Sign in
            </button>
          </div>
        ) : leaksEmpty ? (
          <div className="rounded-[16px] border border-line bg-surface p-6 text-center">
            <p className="text-sm font-bold text-ink">No missed plays queued yet</p>
            <p className="mt-1.5 text-xs text-muted">
              Finish any game against a player or Koala bot and click Analyze — Koach will drop your biggest missed bingos and turning points straight into this deck.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/play"
                className="koala-btn-amber flex h-9 items-center rounded-[9px] px-4 text-xs font-extrabold"
              >
                Play a match
              </Link>
              <Link
                href="/train"
                className="koala-btn-slate flex h-9 items-center rounded-[9px] px-4 text-xs font-bold"
              >
                Try endgame practice
              </Link>
            </div>
          </div>
        ) : error ? (
          <div className="rounded-[16px] border border-crimson/30 bg-surface p-6 text-center">
            <p className="text-sm font-bold text-crimson-ink">{error}</p>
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
              <div className="mx-auto flex w-full max-w-[520px] items-center justify-between gap-2 rounded-[12px] border border-line bg-rail px-3 py-2">
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="text-[11px] font-bold text-muted-2">You</span>
                  <span className="text-[18px] leading-none font-extrabold tabular-nums text-ink">
                    {youScoreForDisplay}
                  </span>
                  <span className="text-[11px] font-bold text-faint">vs</span>
                  <span className="text-[18px] leading-none font-extrabold tabular-nums text-ink">
                    {themScoreForDisplay}
                  </span>
                  <span className="text-[11px] font-bold text-muted-2">Ackee</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[10.5px] font-bold text-muted-2">
                  <TileBagIcon size={14} />
                  Bag empty
                </div>
              </div>

              <div ref={boardRef} className="mx-auto mt-2.5 w-full max-w-[520px]">
                {placementActive && (
                  <div className="mb-1.5 hidden items-center justify-between gap-2 rounded-[9px] border border-sky/25 bg-sky/10 px-2.5 py-1.5 lg:flex">
                    <span className="text-[10.5px] font-bold text-sky-ink">
                      Place your tiles: tap a tile, then a square. Drag works too.
                    </span>
                  </div>
                )}
                <LiveGameBoard
                  board={boardForDisplay}
                  ghostBoard={{}}
                  aimCell={placementActive ? aimCell : null}
                  interactive={placementActive}
                  onCellClick={handleCellClick}
                  onTileDrop={handleBoardDrop}
                  onDraftDragStart={handleDraftDragStart}
                  lastWordKeys={lastWordKeys}
                  highlightKeys={lastWordKeys}
                  highlightTone={solutionOpen ? "emerald" : "amber"}
                  forceLastMoveHighlight={solutionOpen}
                />
              </div>

              <div className="mx-auto mt-2.5 w-full max-w-[520px] rounded-[14px] border border-line bg-rail px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink-3">
                    <RackIcon size={14} />
                    {solutionOpen ? "Their line — your rack" : "Your rack"}
                  </div>
                  <span className="text-[10.5px] text-faint">
                    {rackForDisplay.length} tiles
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={handleRecall}
                    disabled={!placementActive || drafted.length === 0}
                    aria-label="Recall tiles"
                    title="Recall drafted tiles"
                    className="koala-btn-slate flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] disabled:opacity-30 sm:h-10 sm:w-10"
                  >
                    <ArrowTileIcon size={16} direction="down" />
                  </button>

                  <div className="flex min-w-0 flex-1 items-center justify-center gap-1 sm:gap-1.5">
                    {rackForDisplay.map((tile, index) => {
                      const selected = selectedRackId === tile.id;
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          disabled={!placementActive}
                          draggable={placementActive}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("koala-rack-id", tile.id);
                            e.dataTransfer.setData("koala-rack-idx", String(index));
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            const source = e.dataTransfer.getData("koala-rack-idx");
                            if (source === "") return;
                            const sourceIndex = Number(source);
                            if (!Number.isNaN(sourceIndex) && sourceIndex !== index) {
                              handleReorderRack(sourceIndex, index);
                            }
                          }}
                          onClick={() => handleRackTileClick(tile)}
                          aria-pressed={selected}
                          style={{ touchAction: "pan-y" }}
                          className={`${tileSurfaceClass} relative flex aspect-square flex-1 max-w-[44px] select-none items-center justify-center rounded-[10px] text-sm font-extrabold transition duration-150 sm:text-base ${
                            selected
                              ? "-translate-y-1.5 ring-2 ring-gold"
                              : placementActive
                                ? "cursor-pointer hover:-translate-y-0.5"
                                : "cursor-default"
                          }`}
                        >
                          <span className="leading-none">
                            {tile.letter === "?" ? "" : tile.letter}
                          </span>
                          {tile.letter !== "?" && (
                            <span className="absolute right-[3px] bottom-[2px] text-[7px] font-bold leading-none tabular-nums opacity-65 sm:text-[8px]">
                              {tile.points}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleShuffle}
                    disabled={!placementActive}
                    aria-label="Shuffle rack"
                    title="Shuffle rack"
                    className="koala-btn-slate flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] disabled:opacity-30 sm:h-10 sm:w-10"
                  >
                    <ShuffleTileIcon size={16} />
                  </button>
                </div>

                {blankPrompt && placementActive && (
                  <div className="mt-2 rounded-[10px] border border-gold/40 bg-surface p-2">
                    <div className="mb-1.5 text-[10.5px] font-bold text-gold-ink">
                      Choose a letter for the blank
                    </div>
                    <div className="grid grid-cols-9 gap-1">
                      {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => {
                            const tile = localRack.find(
                              (item) => item.id === blankPrompt.tileId,
                            );
                            const position = blankPrompt;
                            setBlankPrompt(null);
                            if (tile) {
                              placeRackTileAt(
                                tile,
                                position.r,
                                position.c,
                                letter,
                                Boolean(position.advanceAim),
                                aimCell?.dir ?? "H",
                              );
                            }
                          }}
                          className="h-7 cursor-pointer rounded-[6px] bg-rail text-[11px] font-extrabold text-ink hover:bg-gold hover:text-[#181715]"
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {game.leakMeta ? (
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px]">
                    <span className="font-semibold text-muted-2">
                      In your game: {game.leakMeta.playedCoord} {game.leakMeta.playedWord} (+{game.leakMeta.playedScore})
                    </span>
                    <Link
                      href={`/watch/${game.leakMeta.gameId}?analyze=1`}
                      className="font-bold text-sky-ink hover:underline"
                    >
                      Open match replay →
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink-3">
                        <EyeTileIcon size={14} />
                        Their rack — open
                      </div>
                      <span className="text-[10.5px] text-faint">
                        {themRackForDisplay.length} tiles
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {themRackForDisplay.map((letter, index) => (
                        <div
                          key={`${letter}-${index}`}
                          className={`relative flex h-9 w-9 items-center justify-center rounded-[8px] text-sm font-extrabold ring-1 ring-sky/45 sm:h-10 sm:w-10 sm:text-base ${tileSurfaceClass}`}
                        >
                          <span className="leading-none">{letter === "?" ? "?" : letter}</span>
                          <span className="absolute right-1 bottom-0.5 text-[8px] font-extrabold opacity-70">
                            {LETTER_POINTS[letter.toUpperCase()] ?? 0}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-[16px] border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-muted-2">
                    Forge #{game.puzzleNumber}
                  </span>
                  <DifficultyBadge
                    stars={game.difficulty.stars}
                    label={game.difficulty.label}
                  />
                </div>

                <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
                  {game.brief}
                </p>

                {dailyDone && (
                  <div className="mt-2 rounded-[9px] border border-gold/25 bg-gold/8 px-2.5 py-1.5 text-[10.5px] font-bold text-gold-ink">
                    Today&apos;s Forge is complete. Replays are for review only.
                  </div>
                )}

                <div
                  className={`mt-3 flex items-center justify-between gap-2 rounded-[10px] border px-2.5 py-2 ${
                    solutionOpen
                      ? "border-sky/35 bg-sky/10"
                      : game.status === "won"
                        ? "border-emerald/45 bg-emerald/10"
                        : game.status === "lost"
                          ? "border-crimson/40 bg-crimson/10"
                          : "border-line bg-rail"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold tracking-wide text-muted-2 uppercase">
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
                    <div className="mt-0.5 text-xs font-bold text-ink">
                      {solutionOpen
                        ? currentSolutionStep
                          ? `${currentSolutionStep.side === "you" ? "You" : "Ackee"}: ${stripHooks(currentSolutionStep.word)} ${currentSolutionStep.score ? `+${currentSolutionStep.score}` : ""}`
                          : "Starting position. Press Play or Step."
                        : game.status === "won" || game.status === "lost"
                          ? "Game over."
                          : gaveUp
                              ? "The winning line is ready to watch."
                              : feedback ?? "Build your play on the board."}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[9px] font-bold tracking-wide text-faint uppercase">
                      Spread
                    </div>
                    <div className="text-lg font-extrabold tabular-nums text-ink">
                      {formatSigned(youScoreForDisplay - themScoreForDisplay)}
                    </div>
                  </div>
                </div>

                {!solutionOpen && game.status === "playing" && !gaveUp && (
                  <>
                    {drafted.length > 0 && (
                      <div
                        className={`mt-2 hidden rounded-[9px] border px-2.5 py-1.5 text-[11px] font-bold lg:block ${
                          livePreview?.ok
                            ? "border-emerald/35 bg-emerald/10 text-emerald-ink"
                            : livePreview
                              ? "border-crimson/30 bg-crimson/8 text-crimson-ink"
                              : "border-line bg-rail text-muted-2"
                        }`}
                      >
                        {livePreview?.ok
                          ? `${livePreview.coord} ${livePreview.word} +${livePreview.score}${livePreview.isBingo ? " · BINGO" : ""}`
                          : livePreview
                            ? livePreview.error
                            : "Checking your play…"}
                      </div>
                    )}
                    <div className="mt-2 hidden grid-cols-[1fr_auto] gap-2 lg:grid">
                      <button
                        type="button"
                        onClick={() => void submitMove()}
                        disabled={
                          submitting ||
                          !yourTurn ||
                          drafted.length === 0 ||
                          !game.hasMoves ||
                          (livePreview !== null && !livePreview.ok)
                        }
                        className="koala-btn-emerald min-h-[44px] cursor-pointer rounded-[10px] px-4 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {submitting
                          ? "Ackee is replying…"
                          : livePreview?.ok
                            ? `Play ${livePreview.word} (+${livePreview.score})`
                            : "Play move"}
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
                      <p className="mt-1.5 hidden text-[10.5px] text-muted-2 lg:block">
                        No legal play from this rack. Pass and let Ackee move.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={giveUp}
                      disabled={solutionLoading}
                      className="mt-2 w-full cursor-pointer rounded-[9px] border border-line bg-rail py-2 text-[10.5px] font-bold text-muted-2 hover:text-ink disabled:opacity-40"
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
                          showSolutionStep(
                            Math.min(solutionIndex + 1, solution.steps.length - 1),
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
                    <div className="max-h-[200px] overflow-y-auto rounded-[10px] border border-line bg-rail p-2">
                      {firstMistake && (
                        <div className="mb-1.5 rounded-[7px] border border-crimson/30 bg-crimson/8 px-2 py-1.5 text-[10px] leading-relaxed text-ink-2">
                          <span className="font-extrabold text-crimson-ink">
                            First difference · move {firstMistake.index}
                          </span>
                          <br />
                          You played{" "}
                          <span className="font-bold text-ink">
                            {firstMistake.played.coord} {stripHooks(firstMistake.played.word)}
                          </span>
                          . The winning move was{" "}
                          <span className="font-bold text-emerald-ink">
                            {firstMistake.best.coord} {stripHooks(firstMistake.best.word)}
                          </span>
                          .
                        </div>
                      )}
                      {solution.steps.map((step, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => showSolutionStep(index)}
                          className={`grid w-full grid-cols-[42px_1fr_auto] items-center gap-1.5 rounded-[7px] px-2 py-1 text-left text-[11px] ${
                            index === solutionIndex
                              ? "bg-sky/25 text-ink"
                              : "text-muted hover:bg-surface-2"
                          }`}
                        >
                          <span
                            className={`rounded-[5px] px-1 py-px text-center text-[8.5px] font-extrabold uppercase ${
                              step.side === "you"
                                ? "bg-gold/15 text-gold-ink"
                                : "bg-sky/20 text-sky-ink"
                            }`}
                          >
                            {step.side === "you" ? "You" : "Ackee"}
                          </span>
                          <span className="min-w-0 break-words font-bold text-ink">
                            <span className="mr-1 text-[9px] font-bold text-faint">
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
                      className="w-full cursor-pointer rounded-[9px] border border-line bg-rail py-2 text-[10.5px] font-bold text-muted-2 hover:text-ink"
                    >
                      Back to the game
                    </button>
                  </div>
                )}

                {gaveUp && !solutionOpen && (
                  <div className="mt-2 space-y-2">
                    <div className="rounded-[10px] border border-sky/30 bg-sky/10 px-2.5 py-2 text-[11px] leading-relaxed text-ink-2">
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
                        {initialMode === "leaks" ? "Next leak drill" : "New position"}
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
                      {initialMode === "practice" || initialMode === "leaks" ? (
                        <button
                          type="button"
                          onClick={nextPractice}
                          className="koala-btn-emerald h-9 flex-1 cursor-pointer rounded-[9px] text-[11px] font-extrabold"
                        >
                          {initialMode === "leaks" ? "Next leak drill" : "New position"}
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

              {!user && (
                <div className="rounded-[14px] border border-line bg-rail px-4 py-3 text-xs text-ink-3">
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

        {game && game.status === "playing" && !solutionOpen && !gaveUp && (
          <div className="fixed right-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-0 z-30 border-t border-line bg-rail/95 px-3 py-2 backdrop-blur-md lg:hidden">
            <div className="mx-auto flex max-w-[540px] items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <div
                  className={`break-words text-[10px] font-bold leading-tight ${
                    livePreview?.ok
                      ? "text-emerald-ink"
                      : livePreview
                        ? "text-crimson-ink"
                        : "text-muted-2"
                  }`}
                >
                  {!game.hasMoves
                    ? "No legal play — pass."
                    : livePreview?.ok
                      ? `${livePreview.coord} ${livePreview.word} +${livePreview.score}`
                      : livePreview
                        ? livePreview.error
                        : drafted.length > 0
                          ? "Checking…"
                          : "Tap a tile, then a square."}
                </div>
                <div className="text-[9px] text-faint">
                  {drafted.length} placed
                </div>
              </div>
              <button
                type="button"
                onClick={handleRecall}
                disabled={drafted.length === 0 || submitting}
                aria-label="Recall tiles"
                className="koala-btn-slate flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[9px] disabled:opacity-30"
              >
                <ArrowTileIcon size={15} direction="down" />
              </button>
              <button
                type="button"
                onClick={() => void passMove()}
                disabled={submitting || !yourTurn}
                className="koala-btn-slate h-10 shrink-0 cursor-pointer rounded-[9px] px-2.5 text-[10.5px] font-bold disabled:opacity-40"
              >
                Pass
              </button>
              <button
                type="button"
                onClick={() => void submitMove()}
                disabled={
                  submitting ||
                  !yourTurn ||
                  drafted.length === 0 ||
                  !game.hasMoves ||
                  (livePreview !== null && !livePreview.ok)
                }
                className="koala-btn-emerald h-10 min-w-[86px] shrink-0 cursor-pointer rounded-[9px] px-3 text-[10.5px] font-extrabold disabled:opacity-40"
              >
                {submitting
                  ? "Replying…"
                  : livePreview?.ok
                    ? `Play +${livePreview.score}`
                    : "Play"}
              </button>
            </div>
          </div>
        )}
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
      className="rounded-[16px] border border-line bg-surface p-8 text-center"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border border-gold/25 bg-gold/10">
        <BoardGridIcon size={26} className="text-gold-ink" />
      </div>
      <p className="mt-3 text-sm font-bold text-ink">Forging a position…</p>
      <p className="mx-auto mt-1 max-w-[320px] text-xs leading-relaxed text-muted-2">
        Playing a real game to the endgame, then solving the whole sequence. The first daily
        can take a few seconds.
      </p>
    </div>
  );
}

function DifficultyBadge({ stars, label }: { stars: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] font-extrabold tracking-[0.08em] text-gold-ink">
        {STARS[Math.max(0, Math.min(5, stars))]}
      </span>
      <span className="rounded-[6px] bg-gold/12 px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wide text-gold-ink uppercase">
        {label}
      </span>
    </div>
  );
}

function MoveLog({ log }: { log: ForgeMoveLogEntry[] }) {
  const recent = log.slice(-10);
  return (
    <details className="group rounded-[14px] border border-line bg-rail">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5">
        <span className="text-[12.5px] font-bold text-ink">Game log</span>
        <span className="text-[10px] text-faint">
          {log.length} {log.length === 1 ? "move" : "moves"}{" "}
          <span aria-hidden="true" className="inline-block transition group-open:rotate-180">
            ⌄
          </span>
        </span>
      </summary>
      <div className="border-t border-line p-2">
        {recent.length === 0 ? (
          <p className="py-3 text-center text-[11px] text-faint">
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
                      ? "bg-gold/15 text-gold-ink"
                      : "bg-sky/20 text-sky-ink"
                  }`}
                >
                  {entry.side === "you" ? "You" : "Ackee"}
                </span>
                <span className="min-w-0 break-words font-bold text-ink">
                  <span className="mr-1 text-[9px] font-bold text-faint">{entry.coord}</span>
                  {entry.kind === "pass" ? "PASS" : stripHooks(entry.word)}
                </span>
                <span className="font-bold tabular-nums text-ink-2">
                  {entry.score ? `+${entry.score}` : "—"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function StatsCard({
  stats,
  accuracy,
}: {
  stats: TrainingStats | null;
  accuracy: number;
}) {
  const rating = stats?.rating ?? DEFAULT_FORGE_RATING;
  const attempted = stats?.attempted ?? 0;
  const solved = stats?.solved ?? 0;
  return (
    <div className="rounded-[14px] border border-line bg-rail p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-bold text-ink">Forge rating</span>
        <TrophyTileIcon size={16} className="text-gold-ink" />
      </div>
      <div className="mt-0.5 flex items-end gap-2">
        <span className="text-[28px] leading-none font-extrabold tabular-nums text-ink">
          {rating}
        </span>
        <span className="pb-0.5 text-[11px] font-bold text-muted-2">
          {solved}/{attempted} won
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <MiniStat label="Streak" value={`${stats?.streak ?? 0}d`} />
        <MiniStat label="Best" value={`${stats?.bestStreak ?? 0}d`} />
        <MiniStat label="This week" value={attempted === 0 ? "—" : `${accuracy}%`} />
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
        Harder endgames move your rating more. Daily counts once; practice counts every game.
      </p>
      <Link
        href="/ranks?scope=forge"
        className="mt-2 inline-flex text-[10.5px] font-bold text-sky-ink hover:text-ink"
      >
        Forge ranks →
      </Link>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[9px] border border-line bg-surface px-2 py-1.5 text-center">
      <div className="text-[9px] font-bold tracking-wide text-faint uppercase">{label}</div>
      <div className="text-[13px] font-extrabold tabular-nums text-ink">{value}</div>
    </div>
  );
}
