"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalysisCandidate,
  PositionAnalysisResult,
} from "@/lib/ackee/analyzer";
import { LETTER_SCORES } from "@/lib/ackee/constants";
import { OVERTIME_MAX_SEC } from "@/lib/clock";
import { isKoachEligibleGame, type KoachAnalysis, type KoachKeyMoment } from "@/lib/koach";
import { useKoachBoardCompare } from "@/lib/useKoachBoardCompare";
import { VOWELS } from "@/lib/scrabbleData";
import { tileStyleClassName } from "@/lib/preferences";
import { groupAlphabetical, rackStrToTiles } from "@/lib/rack";
import { playGameSound, playTactileCue } from "@/lib/soundEffects";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import type {
  BoardMap,
  ChatItem,
  ClientGameView,
  HeadToHeadSummary,
} from "@/server/gameStore";
import { AnalyzedTurnMove, AnalyzerCard, toAnalyzedTurnMove } from "./AnalyzerCard";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { ClockPill } from "./ClockPill";
import { GameRevisionWatcher, convexRealtimeEnabled } from "./ConvexRealtime";
import { CountryFlag } from "./CountryFlag";
import { SeatNameLine } from "./SeatNameLine";
import { BadgeMedal } from "./badges/BadgeMedal";
import { FoundingBadge } from "./badges/FoundingBadge";
import { GameInfoStrip } from "./GameInfoStrip";
import { GhostBoardTile, LiveGameBoard } from "./LiveGameBoard";
import { MoveLogList } from "./MoveLogList";
import { KoachCard } from "./KoachCard";
import { KoachPostGame } from "./KoachPostGame";
import { KoachBoardCompareBar } from "./KoachBoardCompareBar";
import { PlayerAvatar } from "./PlayerAvatar";
import {
  PlayerProfilePeek,
  type PlayerPeekTarget,
} from "./PlayerProfilePeek";
import { PostGameCard } from "./PostGameCard";
import { ArrowTileIcon, KoalaIcon } from "./ScrabbleIcons";
import { SkeletonRoomInner } from "./skeleton/Skeleton";

type PlayerLike = {
  name: string;
  handle: string;
  avatarUrl?: string;
  countryCode?: string;
  highestBadgeId?: string;
  isFoundingPlayer?: boolean;
  rating?: number;
  botId?: string;
};

function CrowdCommentRow({
  comment,
  muted,
  onToggleMute,
}: {
  comment: ChatItem;
  muted: boolean;
  onToggleMute: () => void;
}) {
  const isSystem = comment.badge === "System";
  return (
    <div
      className={`rounded-[10px] border px-2.5 py-2 text-xs ${
        isSystem
          ? "border-gold/25 bg-gold/[0.06]"
          : "border-line bg-surface-2"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {isSystem ? (
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-gold/20 text-[11px] font-extrabold text-gold-ink">
              K
            </span>
          ) : (
            <PlayerAvatar src={comment.avatarUrl} name={comment.sender} size={18} />
          )}
          <span
            className={`break-words font-bold ${isSystem ? "text-gold-ink" : "text-ink"}`}
          >
            {isSystem ? "Koala" : comment.sender}
          </span>
          {!isSystem && <CountryFlag code={comment.countryCode} size={11} />}
          {!isSystem && comment.isFoundingPlayer && <FoundingBadge size={15} />}
          {!isSystem && comment.highestBadgeId && (
            <BadgeMedal badgeId={comment.highestBadgeId} size={15} />
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[11px] text-muted-2">{comment.time}</span>
          {!isSystem && comment.handle && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              title={muted ? `Unmute @${comment.handle}` : `Mute @${comment.handle}`}
              className={`min-h-[20px] cursor-pointer rounded-[5px] px-1 text-[11px] font-bold ${
                muted
                  ? "bg-crimson/20 text-crimson-ink"
                  : "text-muted-2 hover:text-ink"
              }`}
            >
              {muted ? "Muted" : "Mute"}
            </button>
          )}
        </div>
      </div>
      <p className={`mt-1 ${isSystem ? "font-medium text-ink-2" : "text-ink-2"}`}>
        {comment.text}
      </p>
    </div>
  );
}

export function WatchRoomClient({ gameId }: { gameId: string }) {
  const [prefs, updatePrefs] = useKoalaPreferences();
  const autoAnalyzerRef = useRef<string>("");
  const [seriesStats, setSeriesStats] = useState<HeadToHeadSummary | null>(null);
  const seriesFetchKeyRef = useRef<string>("");
  const searchParams = useSearchParams();
  const initialAnalyze = searchParams.get("analyze") === "1";

  const [resolvedGameId, setResolvedGameId] = useState(gameId);
  const { user: currentUser, authLoaded } = useAuth();
  const [game, setGame] = useState<ClientGameView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [leftTab, setLeftTab] = useState<"players" | "crowd">("players");
  const leftTabTouchedRef = useRef(false);
  const appliedLeftDefaultRef = useRef<string | null>(null);
  useEffect(() => {
    if (!game || leftTabTouchedRef.current || appliedLeftDefaultRef.current === game.id) return;
    appliedLeftDefaultRef.current = game.id;
    if (game.crowdComments.length > 0) setLeftTab("crowd");
  }, [game]);
  const [mobileTab, setMobileTab] = useState<"crowd" | "moves" | "bag">("crowd");
  const [detailedLog, setDetailedLog] = useState(true);
  const [spreadSeat, setSpreadSeat] = useState<number | null>(null);
  const [unreadCrowd, setUnreadCrowd] = useState(false);
  const [mutedHandles, setMutedHandles] = useState<string[]>([]);
  const [viewerListOpen, setViewerListOpen] = useState(true);
  const [peekPlayer, setPeekPlayer] = useState<PlayerPeekTarget | null>(null);

  // Explicit Woogles Analyzer mode toggle: off by default in Live Watch, opened via "Analyze" and exited via "Done"
  const [analyzing, setAnalyzing] = useState(initialAnalyze);
  // Simple time-travel state: null = Live; 0..moves.length = state after ply N
  const [viewPly, setViewPly] = useState<number | null>(null);

  // Woogles-style Analyzer state (bottom-left card — always automatic)
  const [candidates, setCandidates] = useState<AnalysisCandidate[]>([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [deepAnalysis, setDeepAnalysis] = useState(false);
  const [analysisMeta, setAnalysisMeta] = useState<{ simIterations?: number; endgameSolved?: boolean }>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const [koachBySeat, setKoachBySeat] = useState<Partial<Record<0 | 1, KoachAnalysis>>>({});
  const [koachSeat, setKoachSeat] = useState<0 | 1>(0);
  const [koachLoading, setKoachLoading] = useState(false);
  const [koachError, setKoachError] = useState<string | null>(null);
  const [koachLeaksSaved, setKoachLeaksSaved] = useState(0);
  const koachFetchedRef = useRef<string>("");
  const [hoveredCandIdx, setHoveredCandIdx] = useState<number | null>(null);
  const [pinnedCandIdx, setPinnedCandIdx] = useState<number | null>(null);

  const desktopMovesRef = useRef<HTMLDivElement>(null);
  const mobileMovesRef = useRef<HTMLDivElement>(null);
  const desktopChatRef = useRef<HTMLDivElement>(null);
  const mobileChatRef = useRef<HTMLDivElement>(null);
  const prevMovesLenRef = useRef<number>(-1);
  const prevChatLenRef = useRef<number>(-1);
  const lastAnalyzedKeyRef = useRef<string>("");
  const analysisReqSeqRef = useRef<number>(0);
  const lastMoveSoundKeyRef = useRef<string | null>(null);

  // Sync resolvedGameId when route param navigates (e.g. clicking "Watch Next Match")
  useEffect(() => {
    setResolvedGameId(gameId);
    setViewPly(null);
    setAnalyzing(initialAnalyze);
    lastAnalyzedKeyRef.current = "";
    prevMovesLenRef.current = -1;
    prevChatLenRef.current = -1;
    // Reset analyzer and series state so the new game never shows stale data
    setCandidates([]);
    setAnalysisLoading(false);
    setDeepAnalysis(false);
    setAnalysisMeta({});
    setKoachBySeat({});
    setKoachSeat(0);
    setKoachLoading(false);
    setKoachError(null);
    setKoachLeaksSaved(0);
    koachFetchedRef.current = "";
    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
    setSeriesStats(null);
    seriesFetchKeyRef.current = "";
  }, [gameId, initialAnalyze]);

  // Persist muted crowd-chat handles so repeat offenders stay hidden.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("koala-muted-crowd");
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setMutedHandles(parsed.filter((h): h is string => typeof h === "string"));
        }
      }
    } catch {
      // storage may be unavailable
    }
  }, []);

  const toggleMute = useCallback((handle: string) => {
    if (!handle) return;
    setMutedHandles((prev) => {
      const next = prev.includes(handle)
        ? prev.filter((h) => h !== handle)
        : [...prev, handle];
      try {
        window.localStorage.setItem("koala-muted-crowd", JSON.stringify(next));
      } catch {
        // storage may be unavailable
      }
      return next;
    });
  }, []);

  const fetchWatchGame = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(resolvedGameId)}?view=watch`, {
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 404) setLoadError("Game not found.");
        return;
      }
      setLoadError(null);
      const data = (await res.json()) as { game: ClientGameView };
      const next = data.game;

      // Pin immutable match ID so an expiring exhibition slot never replaces a match mid-analysis
      if (next.id && next.id !== resolvedGameId) {
        setResolvedGameId(next.id);
        if (typeof window !== "undefined") {
          const qs = initialAnalyze ? "?analyze=1" : "";
          window.history.replaceState(null, "", `/watch/${next.id}${qs}`);
        }
      }

      setGame((prev) => {
        if (!prev || prev.id !== next.id) return next;
        if (next.updatedAt < prev.updatedAt) return prev;
        const unchanged =
          prev.updatedAt === next.updatedAt &&
          prev.status === next.status &&
          prev.turnCount === next.turnCount &&
          prev.moves.length === next.moves.length &&
          prev.crowdComments.length === next.crowdComments.length &&
          prev.isBotThinking === next.isBotThinking &&
          prev.viewerCount === next.viewerCount &&
          (prev.activeViewers?.length ?? 0) === (next.activeViewers?.length ?? 0) &&
          prev.nextArenaMatchId === next.nextArenaMatchId;
        if (unchanged) return prev;
        // Preserve smooth client-ticked clocks unless turn/move/status actually changed
        const sameTurn =
          prev.turnCount === next.turnCount &&
          prev.moves.length === next.moves.length &&
          prev.status === next.status;
        if (sameTurn) {
          return {
            ...next,
            playerOne: { ...next.playerOne, clockSec: prev.playerOne.clockSec },
            playerTwo: { ...next.playerTwo, clockSec: prev.playerTwo.clockSec },
          };
        }
        return next;
      });
    } catch {
      // ignore transient poll error
    }
  }, [resolvedGameId]);

  useEffect(() => {
    void fetchWatchGame();
    if (game?.status === "done") return;
    // Convex realtime pushes live moves instantly; this is the fallback sweep
    // (and drives the arena bot-turn scheduler when sockets drop or in background).
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchWatchGame();
    }, convexRealtimeEnabled ? 8000 : 2500);
    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void fetchWatchGame();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchWatchGame, game?.status]);

  // Refresh when scheduled bot thinking window completes
  useEffect(() => {
    if (!game || game.status !== "live" || !game.isBotThinking || !game.botThinkUntil) return;
    const waitMs = Math.max(120, game.botThinkUntil - Date.now() + 120);
    const t = setTimeout(() => {
      void fetchWatchGame();
    }, waitMs);
    return () => clearTimeout(t);
  }, [game?.status, game?.isBotThinking, game?.botThinkUntil, fetchWatchGame]);

  // Live active clock countdown (100ms precision below 10s; paused during initial ready handshake)
  const watchPausedForReady =
    !!game &&
    game.status === "live" &&
    (game.mode === "friend" || game.mode === "seek") &&
    game.moves.length === 0 &&
    Boolean(game.readySeats && (!game.readySeats[0] || !game.readySeats[1]));
  const watchActiveClock = game
    ? game.turnIndex === 0
      ? game.playerOne.clockSec
      : game.playerTwo.clockSec
    : 600;
  const watchFastTick =
    !!game &&
    game.status === "live" &&
    !watchPausedForReady &&
    watchActiveClock < 10 &&
    watchActiveClock > -(game.overtimeMaxSec ?? OVERTIME_MAX_SEC);

  useEffect(() => {
    if (!game || game.status !== "live" || watchPausedForReady) return;
    const step = watchFastTick ? 0.1 : 1;
    const ms = watchFastTick ? 100 : 1000;
    const t = setInterval(() => {
      setGame((prev) => {
        if (!prev || prev.status !== "live") return prev;
        const ot = prev.overtimeMaxSec ?? OVERTIME_MAX_SEC;
        if (prev.turnIndex === 0) {
          return {
            ...prev,
            playerOne: {
              ...prev.playerOne,
              clockSec: Math.max(-ot, Number((prev.playerOne.clockSec - step).toFixed(1))),
            },
          };
        }
        return {
          ...prev,
          playerTwo: {
            ...prev.playerTwo,
            clockSec: Math.max(-ot, Number((prev.playerTwo.clockSec - step).toFixed(1))),
          },
        };
      });
    }, ms);
    return () => clearInterval(t);
  }, [game?.status, game?.turnIndex, watchPausedForReady, watchFastTick]);

  // Auto-scroll Move Log ONLY when new moves arrive while on Live
  useEffect(() => {
    if (!game) return;
    const prevLen = prevMovesLenRef.current;
    const curLen = game.moves.length;
    if (curLen > prevLen && viewPly === null) {
      if (desktopMovesRef.current) {
        desktopMovesRef.current.scrollTop = desktopMovesRef.current.scrollHeight;
      }
      if (mobileMovesRef.current) {
        mobileMovesRef.current.scrollTop = mobileMovesRef.current.scrollHeight;
      }
    }
    prevMovesLenRef.current = curLen;
  }, [game?.moves.length, viewPly, mobileTab]);

  // Spectator audio for bingos and challenge outcomes.
  const lastMove = game && game.moves.length > 0 ? game.moves[game.moves.length - 1] : null;
  const lastMoveSoundKey = lastMove
    ? [
        game?.id ?? "",
        game?.moves.length ?? 0,
        lastMove.turn,
        lastMove.kind,
        lastMove.challengeResult ?? "",
        lastMove.challenged ? "1" : "0",
      ].join(":")
    : null;

  useEffect(() => {
    if (!lastMove || !lastMoveSoundKey) return;
    if (lastMoveSoundKeyRef.current === null) {
      lastMoveSoundKeyRef.current = lastMoveSoundKey;
      return;
    }
    if (lastMoveSoundKeyRef.current === lastMoveSoundKey) return;
    lastMoveSoundKeyRef.current = lastMoveSoundKey;

    if (game?.status === "done") {
      playGameSound("endGame");
    } else if (lastMove.challengeResult === "upheld") {
      playGameSound("challengeUpheld");
    } else if (lastMove.challengeResult === "denied") {
      playGameSound("challengeDenied");
    } else if (
      lastMove.kind === "play" &&
      (lastMove.tilesPlaced?.length ?? 0) === 7 &&
      !(lastMove.challenged && lastMove.challengeResult === "upheld")
    ) {
      playGameSound("bingo");
    } else {
      playGameSound(lastMove.playerIndex === 0 ? "makeMove" : "oppMove");
    }
  }, [lastMove, lastMoveSoundKey, game?.status]);

  // Keyboard Left/Right arrows for quick move stepping while Analyzer is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!analyzing || peekPlayer || !game || game.moves.length === 0) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      const cur = viewPly === null ? game.moves.length : viewPly;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setViewPly(Math.max(0, cur - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = cur + 1;
        setViewPly(next >= game.moves.length ? null : next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [analyzing, game?.moves.length, viewPly, peekPlayer]);

  const viewState = useMemo(() => {
    if (!game) return null;
    if (viewPly === null || viewPly >= game.moves.length) {
      return {
        isHistorical: false,
        ply: game.moves.length,
        board: game.board,
        lastWordKeys: game.lastWordKeys,
        p1Score: game.playerOne.score,
        p2Score: game.playerTwo.score,
        p1Rack: game.playerOne.rack,
        p2Rack: game.playerTwo.rack,
        bagLetters: game.unseenLetters,
        activeSeat: game.turnIndex,
      };
    }

    const board: BoardMap = {};
    let lastWordKeys: string[] = [];
    let p1Score = 0;
    let p2Score = 0;

    for (let i = 0; i < viewPly; i++) {
      const mv = game.moves[i];
      if (mv.kind === "play" && !(mv.challenged && mv.challengeResult === "upheld")) {
        const keys: string[] = [];
        for (const tp of mv.tilesPlaced ?? []) {
          const k = `${tp.r},${tp.c}`;
          board[k] = {
            letter: tp.letter,
            points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter] ?? 0),
            isBlank: tp.isBlank,
            locked: true,
            turnPlayed: mv.turn,
          };
          keys.push(k);
        }
        if (i === viewPly - 1) lastWordKeys = keys;
      }
      if (typeof mv.p1ScoreAfter === "number") p1Score = mv.p1ScoreAfter;
      else if (mv.playerIndex === 0) p1Score = mv.totalScore;
      if (typeof mv.p2ScoreAfter === "number") p2Score = mv.p2ScoreAfter;
      else if (mv.playerIndex === 1) p2Score = mv.totalScore;
    }

    const mvAtPrev = viewPly > 0 ? game.moves[viewPly - 1] : null;
    const mvNext = game.moves[viewPly];
    const firstP1Rack = game.initialP1Rack || game.moves.find((m) => m.playerIndex === 0)?.rackStr || "";
    const firstP2Rack = game.initialP2Rack || game.moves.find((m) => m.playerIndex === 1)?.rackStr || "";

    const p1Rack =
      viewPly === 0
        ? rackStrToTiles(firstP1Rack, "h1")
        : mvAtPrev?.p1RackAfter !== undefined
          ? rackStrToTiles(mvAtPrev.p1RackAfter, "h1")
          : mvNext?.playerIndex === 0 && mvNext.rackStr
            ? rackStrToTiles(mvNext.rackStr, "h1")
            : game.playerOne.rack;

    const p2Rack =
      viewPly === 0
        ? rackStrToTiles(firstP2Rack, "h2")
        : mvAtPrev?.p2RackAfter !== undefined
          ? rackStrToTiles(mvAtPrev.p2RackAfter, "h2")
          : mvNext?.playerIndex === 1 && mvNext.rackStr
            ? rackStrToTiles(mvNext.rackStr, "h2")
            : game.playerTwo.rack;

    const bagLetters = mvAtPrev?.bagLettersAfter ?? game.unseenLetters;

    return {
      isHistorical: true,
      ply: viewPly,
      board,
      lastWordKeys,
      p1Score,
      p2Score,
      p1Rack,
      p2Rack,
      bagLetters,
      activeSeat: mvNext ? mvNext.playerIndex : game.turnIndex,
    };
  }, [game, viewPly]);

  const {
    compare: koachCompareActive,
    overlay: koachOverlay,
    show: showKoachMoment,
    toggleMode: toggleKoachCompareMode,
    close: closeKoachCompare,
  } = useKoachBoardCompare({
    board: viewState?.board ?? {},
    moveCount: game?.moves.length ?? 0,
    viewPly,
    setViewPly,
  });

  useEffect(() => {
    if (!game || game.mode === "arena") {
      setSeriesStats(null);
      return;
    }
    const key = `${game.id}:${game.status}`;
    if (seriesFetchKeyRef.current === key) return;
    seriesFetchKeyRef.current = key;
    let active = true;
    void fetch(`/api/games/${encodeURIComponent(game.id)}/series`, { cache: "no-store" })
      .then(async (r) => (r.ok ? ((await r.json()) as { series?: HeadToHeadSummary | null }) : null))
      .then((d) => {
        if (active && d?.series !== undefined) setSeriesStats(d.series);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [game?.id, game?.status, game?.mode]);

  useEffect(() => {
    if (!game || game.boutMeta || game.vegasScoring || game.status !== "done" || !prefs.autoOpenAnalyzer) return;
    if (autoAnalyzerRef.current === game.id) return;
    autoAnalyzerRef.current = game.id;
    setAnalyzing(true);
    setViewPly(game.moves.length > 0 ? game.moves.length - 1 : 0);
  }, [game?.id, game?.status, game?.moves.length, prefs.autoOpenAnalyzer]);

  const bagDisplay = useMemo(() => {
    const baseLetters = viewState?.bagLetters ?? [];
    const hideRackSpoiler =
      game !== null &&
      game.status !== "done" &&
      !prefs.showArenaRacks &&
      !viewState?.isHistorical;
    const letters = hideRackSpoiler
      ? [
          ...baseLetters,
          ...game.playerOne.rack.map((t) => t.letter),
          ...game.playerTwo.rack.map((t) => t.letter),
        ]
      : baseLetters;
    let vowels = 0;
    let consonants = 0;
    let blanks = 0;
    for (const ch of letters) {
      if (ch === "?") blanks++;
      else if (VOWELS.has(ch)) vowels++;
      else consonants++;
    }
    return {
      count: letters.length,
      groups: groupAlphabetical(letters),
      vowels,
      consonants,
      blanks,
    };
  }, [viewState, game?.mode, game?.status, game?.playerOne.rack, game?.playerTwo.rack, prefs.showArenaRacks]);

  const visibleCrowd = useMemo(() => {
    if (!game) return [];
    return game.crowdComments.filter(
      (c) => c.badge === "System" || !mutedHandles.includes(c.handle),
    );
  }, [game?.crowdComments, mutedHandles]);

  const watchedMovesCount = game?.moves.length ?? -1;
  const activeTargetPly =
    analyzing && game ? (viewPly === null ? game.moves.length : viewPly) : null;
  const activeTurnSeat = viewState?.activeSeat ?? null;

  // Auto-scroll Crowd Chat on new messages & highlight unread when mobile tab isn't open
  useEffect(() => {
    if (!game) return;
    const prevLen = prevChatLenRef.current;
    const curLen = game.crowdComments.length;
    if (curLen > prevLen) {
      if (desktopChatRef.current) {
        desktopChatRef.current.scrollTop = desktopChatRef.current.scrollHeight;
      }
      if (mobileChatRef.current) {
        mobileChatRef.current.scrollTop = mobileChatRef.current.scrollHeight;
      }
      if (prevLen >= 0 && mobileTab !== "crowd") {
        setUnreadCrowd(true);
      }
    }
    prevChatLenRef.current = curLen;
  }, [game?.crowdComments.length, mobileTab]);

  // Analyze automatically ONLY when Analyzer is open AND inspected ply/seat genuinely changes
  useEffect(() => {
    if (!analyzing || game?.boutMeta || game?.vegasScoring || activeTargetPly === null || watchedMovesCount < 0) return;
    const key = `${resolvedGameId}:${activeTargetPly}:${activeTurnSeat}:${deepAnalysis ? "deep" : "std"}`;
    if (lastAnalyzedKeyRef.current === key) return;
    lastAnalyzedKeyRef.current = key;

    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
    setAnalysisLoading(true);
    const seq = ++analysisReqSeqRef.current;

    void fetch(`/api/games/${encodeURIComponent(resolvedGameId)}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ view: "watch", ply: activeTargetPly, deep: deepAnalysis }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { analysis: PositionAnalysisResult };
        if (analysisReqSeqRef.current === seq) {
          setCandidates(data.analysis.candidates);
          setAnalysisMeta({
            simIterations: data.analysis.simIterations,
            endgameSolved: data.analysis.endgameSolved,
          });
        }
      })
      .catch(() => {
        // ignore transient error
      })
      .finally(() => {
        if (analysisReqSeqRef.current === seq) {
          setAnalysisLoading(false);
        }
      });
  }, [analyzing, resolvedGameId, activeTargetPly, activeTurnSeat, watchedMovesCount, deepAnalysis]);

  const koachEligible = !!game && !game.boutMeta && !game.vegasScoring && isKoachEligibleGame(game);
  const humanSeats = useMemo(() => {
    if (!game) return [] as Array<{ index: 0 | 1; name: string }>;
    const list: Array<{ index: 0 | 1; name: string }> = [];
    if (!game.playerOne.botId) list.push({ index: 0, name: game.playerOne.name });
    if (!game.playerTwo.botId) list.push({ index: 1, name: game.playerTwo.name });
    return list;
  }, [game]);
  const viewingSeat = useMemo<0 | 1 | null>(() => {
    if (!game || !currentUser?.id) return null;
    if (game.playerOne.userId === currentUser.id && !game.playerOne.botId) return 0;
    if (game.playerTwo.userId === currentUser.id && !game.playerTwo.botId) return 1;
    return null;
  }, [game, currentUser?.id]);
  const activeKoachSeat: 0 | 1 = useMemo(() => {
    if (viewingSeat !== null) return viewingSeat;
    if (humanSeats.some((s) => s.index === koachSeat)) return koachSeat;
    return humanSeats[0]?.index ?? 0;
  }, [viewingSeat, humanSeats, koachSeat]);

  const loadKoach = useCallback(() => {
    if (!game || game.status !== "done" || !koachEligible) return;
    const seat = activeKoachSeat;
    koachFetchedRef.current = `${resolvedGameId}:${seat}`;
    setKoachLoading(true);
    setKoachError(null);
    void fetch(`/api/games/${encodeURIComponent(resolvedGameId)}/koach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seat }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          eligible?: boolean;
          analysis?: KoachAnalysis | null;
          message?: string | null;
          savedLeaksCount?: number;
          error?: string;
        };
        if (!res.ok) {
          setKoachError(data.error ?? "Koach could not load right now.");
          return;
        }
        if (data.eligible && data.analysis) {
          setKoachBySeat((prev) => ({ ...prev, [seat]: data.analysis! }));
          if (typeof data.savedLeaksCount === "number" && data.savedLeaksCount > 0) {
            setKoachLeaksSaved(data.savedLeaksCount);
          }
        } else if (data.eligible && data.message) {
          setKoachError(data.message);
        }
      })
      .catch(() => {
        setKoachError("Koach could not reach the server.");
      })
      .finally(() => setKoachLoading(false));
  }, [game, koachEligible, resolvedGameId, activeKoachSeat]);

  useEffect(() => {
    // Load the post-game read as soon as the game ends so the Koach moment is
    // ready before the viewer has to ask for it.
    if (!game || game.status !== "done" || !koachEligible) return;
    const key = `${resolvedGameId}:${activeKoachSeat}`;
    if (koachFetchedRef.current === key || koachBySeat[activeKoachSeat]) return;
    loadKoach();
  }, [game, koachEligible, resolvedGameId, activeKoachSeat, koachBySeat, loadKoach]);

  const handleSelectCandidate = useCallback((idx: number) => {
    closeKoachCompare();
    setPinnedCandIdx((prev) => (prev === idx ? null : idx));
  }, [closeKoachCompare]);

  const enterAnalyzer = () => {
    if (game?.boutMeta || game?.vegasScoring) return;
    closeKoachCompare();
    setAnalyzing(true);
    setViewPly(game ? game.moves.length : null);
  };

  const exitAnalyzer = () => {
    closeKoachCompare();
    setAnalyzing(false);
    setViewPly(null);
    lastAnalyzedKeyRef.current = "";
    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
  };

  const openPlayerPeek = (pl: PlayerLike) => {
    if (pl.botId || !pl.handle || pl.handle.toLowerCase().startsWith("guest_")) return;
    setPeekPlayer({
      handle: pl.handle,
      name: pl.name,
      avatarUrl: pl.avatarUrl,
      countryCode: pl.countryCode,
      highestBadgeId: pl.highestBadgeId,
      isFoundingPlayer: pl.isFoundingPlayer,
      rating: pl.rating,
    });
  };

  const activeGhostBoard = useMemo(() => {
    if (!analyzing) return {};
    const idx = hoveredCandIdx ?? pinnedCandIdx;
    if (idx === null || !candidates[idx]) return {};
    const ghost: Record<string, GhostBoardTile> = {};
    for (const tp of candidates[idx].tilesPlaced) {
      ghost[`${tp.r},${tp.c}`] = {
        letter: tp.letter,
        points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter] ?? 0),
        isBlank: tp.isBlank,
      };
    }
    return ghost;
  }, [hoveredCandIdx, pinnedCandIdx, candidates]);

  const postCrowdComment = async (text: string) => {
    if (!text.trim()) return;
    if (!currentUser || currentUser.isGuest) {
      openAuthModal(currentUser?.isGuest ? "signup" : "signin");
      return;
    }
    const clean = text.trim();
    playTactileCue("tick");
    setCommentText("");
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(resolvedGameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "crowd_chat", text: clean }),
      });
      if (res.status === 401) {
        setCommentText(clean);
        openAuthModal("signin");
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { game: ClientGameView };
        setGame(data.game);
      } else {
        setCommentText(clean);
      }
    } catch {
      setCommentText(clean);
    }
  };

  // NOTE: all hooks must run before any early return so the hook count stays stable (React error #310).
  const totalMovesPre = game?.moves.length ?? 0;
  const curPlyPre = viewPly === null ? totalMovesPre : viewPly;
  // Move actually made at this ply (for comparing against analyzer suggestions); fall back to last move at game end.
  const playedMove = useMemo<AnalyzedTurnMove | null>(() => {
    if (totalMovesPre === 0 || !game) return null;
    const mv = game.moves[curPlyPre] ?? game.moves[curPlyPre - 1] ?? null;
    return mv ? toAnalyzedTurnMove(mv) : null;
  }, [game, curPlyPre, totalMovesPre]);

  const realtimeWatcher = (
    <GameRevisionWatcher gameId={resolvedGameId} includeViewers onChange={() => void fetchWatchGame()} />
  );

  const jumpToPly = useCallback(
    (ply: number) => {
      const max = game?.moves.length ?? 0;
      setViewPly(Math.max(0, Math.min(ply, max)));
      requestAnimationFrame(() => {
        if (window.innerWidth < 1024) {
          boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    },
    [game?.moves.length],
  );

  if (loadError) {
    return (
      <AppShell active="watch" compact lockDesktopHeight focus>
        {realtimeWatcher}
        <div className="flex h-full items-center justify-center text-xs font-bold text-muted" role="alert">
          {loadError}
        </div>
      </AppShell>
    );
  }

  if (!game || !viewState) {
    return (
      <AppShell active="watch" compact lockDesktopHeight focus>
        {realtimeWatcher}
        <SkeletonRoomInner />
      </AppShell>
    );
  }

  const totalMoves = game.moves.length;
  const bingoCounts = [0, 0];
  let biggestPlay: { word: string; points: number } | null = null;
  for (const mv of game.moves) {
    if (mv.kind !== "play") continue;
    if ((mv.tilesPlaced?.length ?? 0) === 7) bingoCounts[mv.playerIndex] += 1;
    if (!biggestPlay || mv.points > biggestPlay.points) {
      biggestPlay = { word: mv.word, points: mv.points };
    }
  }
  const curPly = viewPly === null ? totalMoves : viewPly;
  const postGameAnalysis = game.status === "done" && analyzing;
  const handleShowKoachMoment = (moment: KoachKeyMoment) => {
    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
    showKoachMoment(moment);
    requestAnimationFrame(() => {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };
  const handleShowPostGameMoment = (moment: KoachKeyMoment) => {
    closeKoachCompare();
    setAnalyzing(true);
    handleShowKoachMoment(moment);
  };
  const handleCandHover = (idx: number | null) => {
    if (idx !== null) closeKoachCompare();
    setHoveredCandIdx(idx);
  };
  const handleSelectKoachSeat = (seat: 0 | 1) => {
    closeKoachCompare();
    setKoachSeat(seat);
  };
  const candidateGhostIdx = hoveredCandIdx ?? pinnedCandIdx;
  const analyzerGhostActive =
    analyzing && candidateGhostIdx !== null && !!candidates[candidateGhostIdx];
  const compareActive = analyzing ? koachCompareActive : null;
  const boardGhost = analyzerGhostActive
    ? activeGhostBoard
    : compareActive
      ? (koachOverlay?.ghostBoard ?? {})
      : {};
  const bestCompareMode = compareActive?.mode === "best";
  const centerWidthClass = compareActive
    ? "lg:w-[min(100%,calc(100dvh-235px))]"
    : "lg:w-[min(100%,calc(100dvh-180px))]";
  const stepFirst = () => setViewPly(0);
  const stepPrev = () => setViewPly(Math.max(0, curPly - 1));
  const stepNext = () => {
    if (viewPly === null) return;
    const next = viewPly + 1;
    setViewPly(next >= totalMoves ? null : next);
  };
  const stepLive = () => setViewPly(null);

  const signedInWatchers = game.activeViewers?.length ?? 0;
  const guestWatchers = Math.max(0, game.viewerCount - signedInWatchers);
  const backTarget = game.boutMeta
    ? {
        href: `/vegas/bout/${game.boutMeta.boutId}`,
        label: "Back to bout",
      }
    : game.tournamentMeta
      ? {
          href: `/tournaments/${game.tournamentMeta.slug}`,
          label: `Back to ${game.tournamentMeta.name}`,
        }
      : { href: "/watch", label: "Back to watch" };

  return (
    <AppShell active="watch" compact lockDesktopHeight focus>
      {realtimeWatcher}
      <div className="h-full overflow-y-auto pb-16 lg:overflow-hidden lg:pb-0">
        <main className="mx-auto grid w-full max-w-[1280px] lg:max-w-[1440px] grid-cols-1 gap-4 p-4 lg:h-full lg:min-h-0 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-5 lg:p-5">
          {/* ================= LEFT COLUMN (Desktop): Back + Players/Crowd Chat + Bottom Analyzer Card ================= */}
          <aside className="hidden flex-col gap-3.5 lg:col-span-3 lg:flex lg:min-h-0 lg:overflow-y-auto lg:pr-1 [scrollbar-width:thin]">
            <Link
              href={backTarget.href}
              className="inline-flex shrink-0 items-center gap-2 px-1 py-0.5 text-[12.5px] font-bold text-ink-2 transition hover:text-ink"
            >
              <ArrowTileIcon size={15} direction="left" />
              <span>{backTarget.label}</span>
            </Link>
            {game.boutMeta || game.vegasScoring ? (
              <span className="inline-block w-fit rounded-full bg-[#F1D100] px-2.5 py-1 text-[10px] font-extrabold tracking-[0.14em] text-black">
                {game.boutMeta ? "KOALA VEGAS BOUT" : "VEGAS SCORING"}
              </span>
            ) : null}

            {!postGameAnalysis && (
            <div
              className={
                leftTab === "crowd"
                  ? "flex min-h-0 flex-1 flex-col rounded-[12px] border border-line bg-surface"
                  : "shrink-0 rounded-[12px] border border-line bg-surface"
              }
            >
              <div className="grid shrink-0 grid-cols-2 border-b border-line text-[12.5px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    leftTabTouchedRef.current = true;
                    setLeftTab("players");
                  }}
                  className={`cursor-pointer border-b-2 py-3 transition ${
                    leftTab === "players"
                      ? "border-ink/40 text-ink"
                      : "border-transparent text-muted-2 hover:text-ink"
                  }`}
                >
                  Players
                </button>
                <button
                  type="button"
                  onClick={() => {
                    leftTabTouchedRef.current = true;
                    setLeftTab("crowd");
                  }}
                  className={`cursor-pointer border-b-2 py-3 transition ${
                    leftTab === "crowd"
                      ? "border-ink/40 text-ink"
                      : "border-transparent text-muted-2 hover:text-ink"
                  }`}
                >
                  Crowd chat
                </button>
              </div>

              {leftTab === "players" ? (
                <div className="p-3.5 text-xs">
                  {[
                    { pl: game.playerOne, score: viewState.p1Score },
                    { pl: game.playerTwo, score: viewState.p2Score },
                  ].map(({ pl, score }, idx) => (
                    <div
                      key={`${pl.handle}-${idx}`}
                      className="flex items-center justify-between border-b border-line/70 py-2.5 first:pt-0 last:border-b-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={30} />
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5 font-bold text-ink">
                            <span className="break-words">{pl.name}</span>
                            <CountryFlag code={pl.countryCode} size={13} />
                            {pl.isFoundingPlayer && <FoundingBadge size={16} />}
                            {pl.highestBadgeId && (
                              <BadgeMedal badgeId={pl.highestBadgeId} size={16} />
                            )}
                          </div>
                          <div className="text-[11px] tabular-nums text-muted">
                            Rating {pl.rating}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 tabular-nums font-extrabold text-ink">{score}</span>
                    </div>
                  ))}

                  <div className="mt-3 border-t border-line pt-3">
                    <div className="text-[11px] font-bold tracking-wide text-muted-2">This game</div>
                    <div className="mt-2 space-y-1.5 text-[12px] tabular-nums text-ink-2">
                      <div className="flex items-center justify-between gap-2">
                        <span>Turns played</span>
                        <strong className="text-ink">{totalMoves}</strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Bingos</span>
                        <strong className="text-ink">
                          {bingoCounts[0]} – {bingoCounts[1]}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Biggest play</span>
                        <strong className="min-w-0 truncate text-ink">
                          {biggestPlay ? `${biggestPlay.word} (${biggestPlay.points})` : "—"}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Watching now</span>
                        <strong className="text-ink">{game.viewerCount}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col justify-between p-3">
                  <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2 text-[11px] text-muted">
                    <button
                      type="button"
                      onClick={() => setViewerListOpen((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-ink hover:text-gold-ink"
                    >
                      <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-crimson" />
                      {game.viewerCount} watching
                    </button>
                    <div className="flex items-center gap-2">
                      {mutedHandles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMutedHandles([])}
                          className="cursor-pointer text-[11px] font-bold text-crimson-ink hover:text-ink"
                        >
                          Clear {mutedHandles.length} mute{mutedHandles.length === 1 ? "" : "s"}
                        </button>
                      )}
                    </div>
                  </div>

                  {viewerListOpen && (
                    <div className="mb-1.5 shrink-0 rounded-[10px] border border-line bg-surface-2 p-2 text-[11px]">
                      <div className="mb-1 text-[11.5px] font-bold text-muted-2">
                        In the crowd
                      </div>
                      {game.activeViewers && game.activeViewers.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {game.activeViewers.map((v) => (
                            <button
                              type="button"
                              key={v.handle}
                              onClick={() => openPlayerPeek(v)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-rail py-0.5 pr-2 pl-0.5 text-[11px] font-semibold text-ink-2 transition hover:bg-wash hover:text-ink"
                            >
                              <PlayerAvatar src={v.avatarUrl} name={v.name} size={16} />
                              {v.name}
                            </button>
                          ))}
                          {guestWatchers > 0 && (
                            <span className="inline-flex items-center rounded-full bg-rail px-2 py-0.5 text-[11px] font-semibold text-muted-2">
                              +{guestWatchers} guest{guestWatchers === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                      ) : guestWatchers > 0 ? (
                        <p className="text-muted-2">
                          {guestWatchers} watching as guest{guestWatchers === 1 ? "" : "s"}.
                        </p>
                      ) : (
                        <p className="text-muted-2">No one is watching yet.</p>
                      )}
                    </div>
                  )}

                  <div
                    ref={desktopChatRef}
                    className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1"
                    style={{ scrollbarGutter: "stable" }}
                  >
                    {visibleCrowd.length === 0 ? (
                      <p className="rounded-[10px] bg-surface-2 p-3 text-center text-xs text-muted">
                        {game.crowdComments.length === 0
                          ? "No comments yet. Say something."
                          : "All comments are muted. Clear mutes above to see them."}
                      </p>
                    ) : (
                      visibleCrowd.map((c) => (
                        <CrowdCommentRow
                          key={c.id}
                          comment={c}
                          muted={mutedHandles.includes(c.handle)}
                          onToggleMute={() => toggleMute(c.handle)}
                        />
                      ))
                    )}
                  </div>

                  {currentUser && !currentUser.isGuest ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void postCrowdComment(commentText);
                      }}
                      className="mt-2 flex shrink-0 gap-1.5 border-t border-line pt-2"
                    >
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Say something…"
                        className="min-w-0 flex-1 rounded-[10px] border border-line-strong bg-rail px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
                      />
                      {commentText.trim() && (
                        <button
                          type="submit"
                          className="shrink-0 cursor-pointer rounded-[10px] px-2.5 py-2 text-xs font-bold text-muted transition hover:text-ink"
                        >
                          Send
                        </button>
                      )}
                    </form>
                  ) : !authLoaded ? (
                    <div className="mt-2 h-9 shrink-0 rounded-[10px] bg-wash-soft" aria-hidden="true" />
                  ) : (
                    <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs">
                      <span className="text-muted">Sign in to join crowd chat</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openAuthModal("signin")}
                          className="koala-btn-slate cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-bold"
                        >
                          Sign in
                        </button>
                        <button
                          type="button"
                          onClick={() => openAuthModal("signup")}
                          className="koala-btn-amber cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-extrabold"
                        >
                          Sign up
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            )}

            {/* Bottom-Left Woogles-Style Analyzer Card — Shown Only When Analyzing */}
            {analyzing && !game.boutMeta && !game.vegasScoring && (
              <>
                <AnalyzerCard
                  candidates={candidates}
                  loading={analysisLoading}
                  hoveredIdx={hoveredCandIdx}
                  pinnedIdx={pinnedCandIdx}
                  playedMove={playedMove}
                  deepMode={deepAnalysis}
                  simIterations={analysisMeta.simIterations}
                  endgameSolved={analysisMeta.endgameSolved}
                  onToggleDeep={() => setDeepAnalysis((v) => !v)}
                  onHover={handleCandHover}
                  onSelect={handleSelectCandidate}
                />
              </>
            )}
          </aside>

          {/* ================= CENTER COLUMN: Mobile Top HUD + 15x15 Board + Racks Beneath + Simple << < > >> Bar ================= */}
          <section className="flex min-h-0 flex-col items-center justify-start lg:col-span-6 lg:min-h-0 lg:justify-start lg:overflow-y-auto">
            <div className="mb-1 flex w-full max-w-[540px] flex-wrap items-center gap-2 lg:max-w-[720px] lg:hidden">
              <Link
                href={backTarget.href}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-3 transition hover:text-ink"
              >
                <ArrowTileIcon size={14} direction="left" />
                {backTarget.label}
              </Link>
              {game.boutMeta || game.vegasScoring ? (
                <span className="inline-block shrink-0 whitespace-nowrap rounded-full bg-[#F1D100] px-2.5 py-1 text-[10px] font-extrabold tracking-[0.14em] text-black">
                  {game.boutMeta ? "KOALA VEGAS BOUT" : "VEGAS SCORING"}
                </span>
              ) : null}
            </div>

            {/* Mobile Top Score HUDs */}
            <div className="mb-2 grid w-full max-w-[540px] lg:max-w-[720px] grid-cols-2 gap-2 tabular-nums lg:hidden">
              {[
                { pl: game.playerOne, score: viewState.p1Score, idx: 0 },
                { pl: game.playerTwo, score: viewState.p2Score, idx: 1 },
              ].map(({ pl, score, idx }) => (
                <div
                  key={`${pl.handle}-${idx}`}
                  className={`flex flex-col justify-between rounded-[12px] border p-2.5 ${
                    viewState.activeSeat === idx && game.status === "live" && !viewState.isHistorical
                      ? "border-emerald bg-emerald/10"
                      : "border-line bg-surface"
                  }`}
                >
                  <div>
                    <div className="flex items-start gap-2">
                      <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={24} />
                      <div className="min-w-0 flex-1 text-[12px] font-bold leading-snug text-ink">
                        <SeatNameLine
                          name={pl.name}
                          countryCode={pl.countryCode}
                          highestBadgeId={pl.highestBadgeId}
                          isFoundingPlayer={pl.isFoundingPlayer}
                          onNameClick={
                            !pl.botId && !pl.handle.toLowerCase().startsWith("guest_")
                              ? () => openPlayerPeek(pl)
                              : undefined
                          }
                        />
                      </div>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                      {game.isBotThinking &&
                      game.turnIndex === idx &&
                      game.status === "live" &&
                      !viewState.isHistorical ? (
                        <>
                          <span className="animate-live-breath h-1.5 w-1.5 shrink-0 rounded-full bg-emerald" />
                          <span className="font-bold text-emerald-ink">Thinking…</span>
                        </>
                      ) : (
                        <span>
                          {idx === 0 ? "1st" : "2nd"} &middot; rating {pl.rating}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-center">
                    <div
                      className={`flex h-7 items-center justify-center rounded-[7px] text-sm font-extrabold tabular-nums ${
                        idx === 0
                          ? "bg-emerald/15 text-emerald-ink"
                          : "bg-sky/15 text-sky-ink"
                      }`}
                    >
                      {score}
                    </div>
                    <ClockPill
                      clockSec={pl.clockSec}
                      minutesPerSide={game.minutesPerSide}
                      overtimeMaxSec={game.overtimeMaxSec}
                      isDone={game.status === "done"}
                      isActive={game.status === "live" && game.turnIndex === idx && !watchPausedForReady}
                      compact
                    />
                  </div>
                </div>
              ))}
            </div>

            <div
              ref={boardRef}
              className={`relative w-full max-w-[540px] lg:max-w-[720px] ${centerWidthClass}`}
            >
              <LiveGameBoard
                flat
                board={viewState.board}
                ghostBoard={boardGhost}
                ghostTone={compareActive && koachOverlay && !analyzerGhostActive ? "best" : "analyzer"}
                sharedBestKeys={compareActive && !analyzerGhostActive && koachOverlay ? koachOverlay.sharedKeys : []}
                conflictBoard={compareActive && !analyzerGhostActive && koachOverlay ? koachOverlay.conflictBoard : {}}
                lastWordKeys={bestCompareMode ? [] : viewState.lastWordKeys}
                forceLastMoveHighlight={analyzing && !bestCompareMode}
              />
            </div>

            {compareActive ? (
              <div className={`w-full max-w-[540px] lg:max-w-[720px] ${centerWidthClass}`}>
                <KoachBoardCompareBar
                  played={compareActive.moment.playedMove}
                  best={compareActive.moment.bestMove}
                  playedSummary={compareActive.moment.playedSummary}
                  bestSummary={compareActive.moment.bestSummary}
                  mode={compareActive.mode}
                  conflicts={koachOverlay?.conflicts ?? 0}
                  onToggleMode={toggleKoachCompareMode}
                  onClose={() => {
                    if (bestCompareMode) {
                      setViewPly(
                        Math.min(totalMoves, (compareActive.moment.ply ?? 0) + 1),
                      );
                    }
                    closeKoachCompare();
                  }}
                />
              </div>
            ) : null}

            {/* Spectator racks: both players in labeled rows (stable seat order) */}
            {(() => {
              if (game.boutMeta || game.vegasScoring) return null;
              const canShowRacks = game.status === "done" || prefs.showArenaRacks;
              const tileClass = tileStyleClassName(prefs.tileStyle);
              const rackRows = [
                { pl: game.playerOne, rack: viewState.p1Rack, seat: 0 },
                { pl: game.playerTwo, rack: viewState.p2Rack, seat: 1 },
              ];
              return (
                <div className={`mt-2 flex w-full max-w-[540px] lg:max-w-[720px] flex-col items-center gap-1.5 ${centerWidthClass}`}>
                  {game.status !== "done" && (
                    <div className="flex items-center justify-center gap-2 text-[11px]">
                      <span className="font-semibold text-muted">Player racks</span>
                      <button
                        type="button"
                        onClick={() =>
                          void updatePrefs({ showArenaRacks: !prefs.showArenaRacks }, Boolean(currentUser))
                        }
                        className="cursor-pointer text-[11px] font-bold text-sky-ink hover:underline"
                      >
                        {prefs.showArenaRacks ? "Hide racks" : "Show racks"}
                      </button>
                    </div>
                  )}
                  {canShowRacks ? (
                    rackRows.map(({ pl, rack, seat }) => {
                      const isActive =
                        viewState.activeSeat === seat &&
                        game.status === "live" &&
                        !viewState.isHistorical;
                      return (
                        <div key={seat} className="flex items-center gap-2">
                          <span className="flex w-[92px] shrink-0 items-center gap-1.5">
                            <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={18} />
                            <span
                              className={`min-w-0 truncate text-[11px] ${
                                isActive ? "font-bold text-ink" : "font-semibold text-muted"
                              }`}
                            >
                              {pl.name}
                            </span>
                          </span>
                          <div className={`flex items-center gap-1 ${isActive ? "" : "opacity-70"}`}>
                            {rack.length === 0 ? (
                              <span className="text-[11px] text-muted-2">—</span>
                            ) : (
                              rack.map((t) => (
                                <span
                                  key={t.id}
                                  className={`${tileClass} relative flex h-8 w-8 items-center justify-center rounded-[7px] text-[13px] font-extrabold leading-none`}
                                >
                                  {t.letter === "?" ? "?" : t.letter}
                                  {t.letter !== "?" && (
                                    <span className="absolute right-[2.5px] bottom-[2px] text-[7px] font-bold opacity-65">
                                      {t.points}
                                    </span>
                                  )}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <span className="text-[11px] text-muted-2">Racks hidden</span>
                  )}
                </div>
              );
            })()}

            {/* Follow-rematch banner for spectators */}
            {game.status === "done" && game.rematchGameId && (
              <Link
                href={`/watch/${game.rematchGameId}`}
                className={`flex w-full max-w-[540px] lg:max-w-[720px] items-center justify-between gap-2 rounded-[12px] border border-emerald/40 bg-emerald/15 px-3.5 py-2.5 text-xs text-ink transition hover:bg-emerald/25 ${centerWidthClass}`}
              >
                <span className="inline-flex items-center gap-2 font-bold">
                  <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-emerald" />
                  Rematch started
                </span>
                <span className="font-bold text-emerald-ink">Follow the next game &rarr;</span>
              </Link>
            )}

            {/* Woogles Watch Action Strip OR Post-Game Result Card */}
            {game.status === "done" ? (
              <>
                <div className={analyzing ? "" : "lg:hidden"}>
                <PostGameCard
                  game={game}
                  viewerSeat="spectator"
                  analyzing={analyzing}
                  curPly={curPly}
                  totalMoves={totalMoves}
                  canAnalyze={!game.boutMeta && !game.vegasScoring}
                  exitHref="/watch"
                  onStartAnalyze={enterAnalyzer}
                  onStepFirst={stepFirst}
                  onStepPrev={stepPrev}
                  onStepNext={stepNext}
                  onStepLast={stepLive}
                  onExitAnalyze={exitAnalyzer}
                  extraAction={
                    game.nextArenaMatchId ? (
                      <Link
                        href={`/watch/${game.nextArenaMatchId}`}
                        className="koala-btn-slate flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-[10px] px-4 text-xs font-bold"
                      >
                        Watch Next &rarr;
                      </Link>
                    ) : null
                  }
                />
                </div>
                {!analyzing && (
                  <div className="lg:hidden">
                    <KoachPostGame
                      gameId={resolvedGameId}
                      analysis={koachBySeat[activeKoachSeat] ?? null}
                      loading={koachLoading}
                      error={koachError}
                      eligible={koachEligible}
                      seats={viewingSeat === null && humanSeats.length > 1 ? humanSeats : undefined}
                      activeSeat={activeKoachSeat}
                      onSelectSeat={viewingSeat === null ? handleSelectKoachSeat : undefined}
                      onShowMoment={handleShowPostGameMoment}
                      savedLeaksCount={koachLeaksSaved}
                      canDrill={!currentUser?.isGuest && !!currentUser}
                      onRetry={loadKoach}
                    />
                  </div>
                )}
              </>
            ) : analyzing ? (
              <div className="mt-2.5 flex items-center justify-center gap-1.5 tabular-nums">
                <button
                  type="button"
                  onClick={stepFirst}
                  disabled={curPly <= 0}
                  aria-label="First move"
                  className="koala-btn-slate flex h-10 min-w-[44px] cursor-pointer items-center justify-center rounded-[9px] px-3 text-base font-extrabold disabled:opacity-35"
                >
                  &laquo;
                </button>
                <button
                  type="button"
                  onClick={stepPrev}
                  disabled={curPly <= 0}
                  aria-label="Previous move"
                  className="koala-btn-slate flex h-10 min-w-[44px] cursor-pointer items-center justify-center rounded-[9px] px-3 text-base font-extrabold disabled:opacity-35"
                >
                  &lsaquo;
                </button>
                <button
                  type="button"
                  onClick={stepNext}
                  disabled={viewPly === null}
                  aria-label="Next move"
                  className="koala-btn-slate flex h-10 min-w-[44px] cursor-pointer items-center justify-center rounded-[9px] px-3 text-base font-extrabold disabled:opacity-35"
                >
                  &rsaquo;
                </button>
                <button
                  type="button"
                  onClick={stepLive}
                  disabled={viewPly === null}
                  aria-label="Jump to live"
                  className="koala-btn-slate flex h-10 min-w-[44px] cursor-pointer items-center justify-center rounded-[9px] px-3 text-base font-extrabold disabled:opacity-35"
                >
                  &raquo;
                </button>
                <button
                  type="button"
                  onClick={exitAnalyzer}
                  className="koala-btn-amber ml-2 min-h-[40px] cursor-pointer rounded-[9px] px-5 text-[13px] font-extrabold"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="mt-2.5 flex items-center justify-center gap-2.5">
                {!game.boutMeta && !game.vegasScoring ? (
                  <button
                    type="button"
                    onClick={enterAnalyzer}
                    className="cursor-pointer rounded-[10px] border border-sky-ink/40 bg-surface px-5 py-1.5 text-xs font-extrabold text-sky-ink transition hover:bg-sky/10"
                  >
                    Analyze
                  </button>
                ) : null}
                <Link
                  href="/watch"
                  className="rounded-[10px] border border-sky-ink/40 bg-surface px-5 py-1.5 text-xs font-bold text-sky-ink transition hover:bg-sky/10"
                >
                  Exit
                </Link>
              </div>
            )}
          </section>

          {/* ================= RIGHT COLUMN: Match Info + Turn Log + Bag + Stacked Scores ================= */}
          <aside className="flex flex-col gap-3.5 lg:col-span-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1 [scrollbar-width:thin]">
            {game.status === "done" && !postGameAnalysis && (
              <div className="hidden lg:block">
                <PostGameCard
                  game={game}
                  viewerSeat="spectator"
                  analyzing={analyzing}
                  curPly={curPly}
                  totalMoves={totalMoves}
                  canAnalyze={!game.boutMeta && !game.vegasScoring}
                  exitHref="/watch"
                  onStartAnalyze={enterAnalyzer}
                  onStepFirst={stepFirst}
                  onStepPrev={stepPrev}
                  onStepNext={stepNext}
                  onStepLast={stepLive}
                  onExitAnalyze={exitAnalyzer}
                  extraAction={
                    game.nextArenaMatchId ? (
                      <Link
                        href={`/watch/${game.nextArenaMatchId}`}
                        className="koala-btn-slate flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-[10px] px-4 text-xs font-bold"
                      >
                        Watch Next &rarr;
                      </Link>
                    ) : null
                  }
                />
              </div>
            )}
            {game.status === "done" && !postGameAnalysis && (
              <div className="hidden lg:block">
                <KoachPostGame
                  gameId={resolvedGameId}
                  analysis={koachBySeat[activeKoachSeat] ?? null}
                  loading={koachLoading}
                  error={koachError}
                  eligible={koachEligible}
                  seats={viewingSeat === null && humanSeats.length > 1 ? humanSeats : undefined}
                  activeSeat={activeKoachSeat}
                  onSelectSeat={viewingSeat === null ? handleSelectKoachSeat : undefined}
                  onShowMoment={handleShowPostGameMoment}
                  savedLeaksCount={koachLeaksSaved}
                  canDrill={!currentUser?.isGuest && !!currentUser}
                  onRetry={loadKoach}
                />
              </div>
            )}
            {postGameAnalysis && (
              <div className="hidden shrink-0 lg:block">
                <KoachCard
                  gameId={resolvedGameId}
                  analysis={koachBySeat[activeKoachSeat] ?? null}
                  loading={koachLoading}
                  error={koachError}
                  eligible={koachEligible}
                  seats={viewingSeat === null && humanSeats.length > 1 ? humanSeats : undefined}
                  activeSeat={activeKoachSeat}
                  onSelectSeat={viewingSeat === null ? handleSelectKoachSeat : undefined}
                  onJumpToPly={jumpToPly}
                  onShowMoment={handleShowKoachMoment}
                  activePly={viewPly ?? totalMoves}
                  activeMomentPly={compareActive?.moment.ply ?? null}
                  comparing={Boolean(compareActive)}
                  savedLeaksCount={koachLeaksSaved}
                  canDrillLeaks={!currentUser?.isGuest && !!currentUser}
                />
              </div>
            )}

            {!postGameAnalysis && (
              <div className="hidden shrink-0 lg:block">
                <GameInfoStrip
                  dictionary={game.dictionary}
                  minutesPerSide={game.minutesPerSide}
                  overtimeMaxSec={game.overtimeMaxSec}
                  incrementSec={game.incrementSec}
                  challengeRule={game.challengeRule}
                  rated={game.rated}
                  trailing={
                    seriesStats &&
                    (seriesStats.totalGames > 0 ||
                      Boolean(game.seriesId) ||
                      (game.seriesGameNumber ?? 1) > 1) ? (
                      <span className="text-[11px] tabular-nums">
                        <span className="font-bold text-muted">
                          {game.seriesId || (game.seriesGameNumber ?? 1) > 1
                            ? `Series #${game.seriesGameNumber ?? 1}: `
                            : "H2H: "}
                        </span>
                        <span className="font-extrabold break-words text-ink">
                          {seriesStats.leftName}{" "}
                          <span className="text-gold-ink">
                            {game.seriesId || (game.seriesGameNumber ?? 1) > 1
                              ? `${seriesStats.seriesLeftWins}–${seriesStats.seriesRightWins}`
                              : `${seriesStats.leftWins}–${seriesStats.rightWins}`}
                          </span>{" "}
                          {seriesStats.rightName}
                        </span>
                      </span>
                    ) : undefined
                  }
                />
              </div>
            )}

            <div className="mx-auto w-full max-w-[540px] lg:max-w-[720px] lg:hidden">
              <GameInfoStrip
                compactMobile
                dictionary={game.dictionary}
                minutesPerSide={game.minutesPerSide}
                overtimeMaxSec={game.overtimeMaxSec}
                incrementSec={game.incrementSec}
                challengeRule={game.challengeRule}
                rated={game.rated}
                trailing={
                  <span className="text-[11px] font-semibold text-muted">
                    {game.viewerCount} watching
                  </span>
                }
              />
            </div>

            {analyzing && (
              <div className="space-y-2.5 lg:hidden">
                <AnalyzerCard
                  candidates={candidates}
                  loading={analysisLoading}
                  hoveredIdx={hoveredCandIdx}
                  pinnedIdx={pinnedCandIdx}
                  playedMove={playedMove}
                  deepMode={deepAnalysis}
                  simIterations={analysisMeta.simIterations}
                  endgameSolved={analysisMeta.endgameSolved}
                  onToggleDeep={() => setDeepAnalysis((v) => !v)}
                  onHover={handleCandHover}
                  onSelect={handleSelectCandidate}
                />
                {game.status === "done" && (
                  <>
                    <KoachCard
                      gameId={resolvedGameId}
                      analysis={koachBySeat[activeKoachSeat] ?? null}
                      loading={koachLoading}
                      error={koachError}
                      eligible={koachEligible}
                      seats={viewingSeat === null && humanSeats.length > 1 ? humanSeats : undefined}
                      activeSeat={activeKoachSeat}
                      onSelectSeat={viewingSeat === null ? handleSelectKoachSeat : undefined}
                      onJumpToPly={jumpToPly}
                      onShowMoment={handleShowKoachMoment}
                      activePly={viewPly ?? totalMoves}
                      activeMomentPly={compareActive?.moment.ply ?? null}
                      comparing={Boolean(compareActive)}
                      savedLeaksCount={koachLeaksSaved}
                      canDrillLeaks={!currentUser?.isGuest && !!currentUser}
                    />
                  </>
                )}
              </div>
            )}

            {/* Mobile Tabs (Crowd | Moves | Bag) */}
            <div className="rounded-[16px] border border-line bg-surface p-3 lg:hidden">
              <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-rail p-1 text-[11px] font-bold">
                {(
                  [
                    { id: "crowd", label: `Crowd (${game.crowdComments.length})` },
                    { id: "moves", label: `Moves (${totalMoves})` },
                    { id: "bag", label: `Bag (${bagDisplay.count})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMobileTab(t.id);
                      if (t.id === "crowd") setUnreadCrowd(false);
                    }}
                    className={`relative cursor-pointer whitespace-nowrap rounded-[8px] px-1 py-1.5 ${
                      mobileTab === t.id ? "bg-surface-4 text-ink" : "text-muted-2"
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.id === "crowd" && unreadCrowd && (
                      <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-crimson" />
                    )}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                {mobileTab === "crowd" && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                      <button
                        type="button"
                        onClick={() => setViewerListOpen((v) => !v)}
                        className="inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 font-bold text-ink"
                      >
                        <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-crimson" />
                        {game.viewerCount} watching
                      </button>
                      {mutedHandles.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setMutedHandles([])}
                          className="cursor-pointer text-[11px] font-bold text-crimson-ink"
                        >
                          Clear {mutedHandles.length} mute{mutedHandles.length === 1 ? "" : "s"}
                        </button>
                      ) : null}
                    </div>
                    {viewerListOpen && (
                      <div className="rounded-[10px] border border-line bg-surface-2 p-2 text-[11px]">
                        {game.activeViewers && game.activeViewers.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {game.activeViewers.map((v) => (
                              <button
                                type="button"
                                key={v.handle}
                                onClick={() => openPlayerPeek(v)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-rail py-0.5 pr-2 pl-0.5 text-[11px] font-semibold text-ink-2 transition hover:bg-wash hover:text-ink"
                              >
                                <PlayerAvatar src={v.avatarUrl} name={v.name} size={16} />
                                {v.name}
                              </button>
                            ))}
                            {guestWatchers > 0 && (
                              <span className="inline-flex items-center rounded-full bg-rail px-2 py-0.5 text-[11px] font-semibold text-muted-2">
                                +{guestWatchers} guest{guestWatchers === 1 ? "" : "s"}
                              </span>
                            )}
                          </div>
                        ) : guestWatchers > 0 ? (
                          <p className="text-muted-2">
                            {guestWatchers} watching as guest{guestWatchers === 1 ? "" : "s"}.
                          </p>
                        ) : (
                          <p className="text-muted-2">No one is watching yet.</p>
                        )}
                      </div>
                    )}
                    <div
                      ref={mobileChatRef}
                      className="max-h-56 space-y-2 overflow-y-auto pr-0.5"
                    >
                      {visibleCrowd.length === 0 ? (
                        <p className="rounded-[10px] bg-surface-2 p-3 text-center text-xs text-muted">
                          {game.crowdComments.length === 0
                            ? "No comments yet."
                            : "All comments are muted. Clear mutes above to see them."}
                        </p>
                      ) : (
                        visibleCrowd.map((c) => (
                          <CrowdCommentRow
                            key={c.id}
                            comment={c}
                            muted={mutedHandles.includes(c.handle)}
                            onToggleMute={() => toggleMute(c.handle)}
                          />
                        ))
                      )}
                    </div>
                    {currentUser && !currentUser.isGuest ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void postCrowdComment(commentText);
                        }}
                        className="flex items-center gap-2 border-t border-line pt-2"
                      >
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Say something…"
                          className="min-w-0 flex-1 rounded-[10px] border border-line-strong bg-rail px-3.5 py-2 text-xs text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
                        />
                        {commentText.trim() && (
                          <button
                            type="submit"
                            className="shrink-0 cursor-pointer rounded-[10px] px-2.5 py-2 text-xs font-bold text-muted transition hover:text-ink"
                          >
                            Send
                          </button>
                        )}
                      </form>
                    ) : !authLoaded ? (
                      <div className="h-9 rounded-[10px] bg-wash-soft" aria-hidden="true" />
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs">
                        <span className="text-muted">Sign in to join crowd chat</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAuthModal("signin")}
                            className="koala-btn-slate cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-bold"
                          >
                            Sign in
                          </button>
                          <button
                            type="button"
                            onClick={() => openAuthModal("signup")}
                            className="koala-btn-amber cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-extrabold"
                          >
                            Sign up
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {mobileTab === "moves" && (
                  <div>
                    <div className="mb-2 flex items-center justify-between border-b border-line px-1 pb-2">
                      <span className="text-xs font-bold text-ink">
                        {viewState.isHistorical
                          ? `Turn ${viewState.ply} of ${totalMoves}`
                          : `Turn ${game.turnCount}`}
                      </span>
                      <div className="flex items-center gap-2.5 text-[11px] font-bold">
                        <button
                          type="button"
                          aria-pressed={detailedLog}
                          onClick={() => setDetailedLog((v) => !v)}
                          className="cursor-pointer text-sky-ink hover:underline"
                        >
                          {detailedLog ? "Hide details" : "Show details"}
                        </button>
                      </div>
                    </div>
                    <div
                      ref={mobileMovesRef}
                      className="max-h-64 space-y-1.5 overflow-y-auto tabular-nums"
                    >
                      <MoveLogList
                        moves={game.moves}
                        detailed={detailedLog}
                        showPlayerName
                        overtimeMaxSec={game.overtimeMaxSec}
                        analyzing={analyzing}
                        curPly={viewState.ply}
                        interactive
                        autoScroll
                        onSelectMove={(ply) => {
                          setAnalyzing(true);
                          setViewPly(ply);
                        }}
                      />
                    </div>
                  </div>
                )}
                {mobileTab === "bag" && (
                  <div>
                    <div className="flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-[12px] leading-relaxed text-ink-2">
                      {bagDisplay.groups.map((grp) => (
                        <span key={grp[0]}>{grp[0].repeat(grp.length)}</span>
                      ))}
                    </div>
                    {bagDisplay.count > 0 && (
                      <div className="mt-2.5 flex h-6 overflow-hidden rounded-[8px] text-[10px] font-extrabold tracking-wide tabular-nums">
                        {bagDisplay.vowels > 0 && (
                          <div
                            className="flex items-center justify-center bg-sky/20 text-sky-ink"
                            style={{
                              width: `${Math.max(14, Math.round((bagDisplay.vowels / Math.max(1, bagDisplay.count)) * 100))}%`,
                            }}
                          >
                            {bagDisplay.vowels} VOWELS
                          </div>
                        )}
                        {bagDisplay.blanks > 0 && (
                          <div
                            className="flex items-center justify-center bg-gold/40 text-ink"
                            style={{
                              width: `${Math.max(
                                8,
                                Math.round((bagDisplay.blanks / Math.max(1, bagDisplay.count)) * 100),
                              )}%`,
                            }}
                          >
                            {bagDisplay.blanks}?
                          </div>
                        )}
                        <div className="flex flex-1 items-center justify-center bg-ink text-white">
                          {bagDisplay.consonants} CONSONANTS
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Turn Log */}
            {!postGameAnalysis && (
            <div className="hidden max-h-[340px] min-h-[160px] flex-1 flex-col rounded-[12px] border border-line bg-surface lg:flex">
              <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
                <span className="text-xs font-bold text-ink">
                  {viewState.isHistorical ? `Turn ${viewState.ply} of ${totalMoves}` : `Turn ${game.turnCount}`}
                </span>
                <div className="flex items-center gap-2.5 text-[11px] font-bold">
                  <button
                    type="button"
                    aria-pressed={detailedLog}
                    onClick={() => setDetailedLog((v) => !v)}
                    className="cursor-pointer text-sky-ink hover:underline"
                  >
                    {detailedLog ? "Hide details" : "Show details"}
                  </button>
                </div>
              </div>

              <div
                ref={desktopMovesRef}
                className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden p-2 tabular-nums [scrollbar-width:thin]"
                style={{ scrollbarGutter: "stable" }}
              >
                <MoveLogList
                  moves={game.moves}
                  detailed={detailedLog}
                  showPlayerName
                  overtimeMaxSec={game.overtimeMaxSec}
                  analyzing={analyzing}
                  curPly={viewState.ply}
                  interactive
                  autoScroll
                  onSelectMove={(ply) => {
                    setAnalyzing(true);
                    setViewPly(ply);
                  }}
                />
              </div>
            </div>
            )}

            {/* Desktop Physical Tile Bag Tracker */}
            {!postGameAnalysis && (
            <div className="hidden shrink-0 rounded-[12px] border border-line bg-surface p-3.5 lg:block">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tabular-nums text-ink">
                  {bagDisplay.count} tiles in bag
                </span>
                <span className="text-[11px] font-medium text-muted">By letter</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-[12px] leading-relaxed text-ink-2">
                {bagDisplay.groups.map((grp) => (
                  <span key={grp[0]}>{grp[0].repeat(grp.length)}</span>
                ))}
              </div>
              {bagDisplay.count > 0 && (
                <div className="mt-3 flex h-6 overflow-hidden rounded-[8px] text-[10px] font-extrabold tracking-wide tabular-nums">
                  {bagDisplay.vowels > 0 && (
                    <div
                      className="flex items-center justify-center bg-sky/20 text-sky-ink"
                      style={{
                        width: `${Math.max(14, Math.round((bagDisplay.vowels / Math.max(1, bagDisplay.count)) * 100))}%`,
                      }}
                    >
                      {bagDisplay.vowels} VOWELS
                    </div>
                  )}
                  {bagDisplay.blanks > 0 && (
                    <div
                      className="flex items-center justify-center bg-gold/40 text-ink"
                      style={{
                        width: `${Math.max(
                          8,
                          Math.round((bagDisplay.blanks / Math.max(1, bagDisplay.count)) * 100),
                        )}%`,
                      }}
                    >
                      {bagDisplay.blanks}?
                    </div>
                  )}
                  <div className="flex flex-1 items-center justify-center bg-ink text-white">
                    {bagDisplay.consonants} CONSONANTS
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Desktop Stacked Symmetrical Player HUD */}
            {postGameAnalysis ? (
              <div className="hidden shrink-0 grid-cols-2 gap-2 tabular-nums lg:grid">
                {[
                  { pl: game.playerOne, score: viewState.p1Score },
                  { pl: game.playerTwo, score: viewState.p2Score },
                ].map(({ pl, score }) => (
                  <div
                    key={`post-${pl.handle}`}
                    className="flex min-w-0 items-center gap-2 rounded-[12px] border border-line bg-surface px-2.5 py-2"
                  >
                    <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={22} />
                    <div className="min-w-0 flex-1 leading-tight">
                      {!pl.botId && !pl.handle.toLowerCase().startsWith("guest_") ? (
                        <button
                          type="button"
                          onClick={() => openPlayerPeek(pl)}
                          className="block max-w-full truncate text-left text-[11px] font-bold text-ink transition hover:text-gold-ink hover:underline"
                        >
                          {pl.name}
                        </button>
                      ) : (
                        <div className="truncate text-[11px] font-bold text-ink">{pl.name}</div>
                      )}
                      <div className="text-[11px] tabular-nums text-muted">{pl.rating}</div>
                    </div>
                    <span className="shrink-0 text-sm font-extrabold tabular-nums text-ink">
                      {score}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
            <div className="hidden shrink-0 space-y-2 tabular-nums lg:block">
              {[
                { pl: game.playerTwo, score: viewState.p2Score, seatIdx: 1 },
                { pl: game.playerOne, score: viewState.p1Score, seatIdx: 0 },
              ].map(({ pl, score, seatIdx }) => {
                const active =
                  game.turnIndex === seatIdx &&
                  game.status === "live" &&
                  !viewState.isHistorical;
                const thinking = active && game.isBotThinking;
                const spread =
                  score - (seatIdx === 0 ? viewState.p2Score : viewState.p1Score);
                const spreadText =
                  spread === 0
                    ? "Level"
                    : spread > 0
                      ? `Spread +${spread}`
                      : `Spread −${Math.abs(spread)}`;
                const spreadOpen = spreadSeat === seatIdx;
                return (
                  <div
                    key={`${pl.handle}-${seatIdx}`}
                    className={`rounded-[12px] border p-3 ${
                      active ? "border-emerald bg-emerald/10" : "border-line bg-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex min-w-0 items-center gap-2">
                        <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={28} />
                        <div className="min-w-0 leading-tight">
                          <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-ink">
                            <SeatNameLine
                              name={pl.name}
                              countryCode={pl.countryCode}
                              highestBadgeId={pl.highestBadgeId}
                              isFoundingPlayer={pl.isFoundingPlayer}
                              flagSize={13}
                              badgeSize={16}
                              flagClassName=""
                              badgeClassName=""
                              onNameClick={
                                !pl.botId && !pl.handle.toLowerCase().startsWith("guest_")
                                  ? () => openPlayerPeek(pl)
                                  : undefined
                              }
                            />
                          </div>
                          <div className="text-[11px] text-muted">
                            {pl.rating}
                            {!pl.botId && !pl.handle.startsWith("guest_") && (
                              <>
                                {" · "}
                                <Link
                                  href={`/u/${encodeURIComponent(pl.handle)}`}
                                  className="font-semibold text-sky-ink hover:underline"
                                >
                                  View profile
                                </Link>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      {active && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-ink">
                          <span className="animate-live-breath h-2 w-2 rounded-full bg-emerald" />
                          {thinking && <span>Thinking…</span>}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                      <button
                        type="button"
                        onClick={() => setSpreadSeat((s) => (s === seatIdx ? null : seatIdx))}
                        aria-label={`${pl.name} score ${score}. ${spreadText}`}
                        aria-expanded={spreadOpen}
                        className={`group relative flex h-9 w-full cursor-pointer items-center justify-center rounded-[9px] text-base font-extrabold text-ink tabular-nums shadow-sm ring-1 ring-black/10 transition hover:ring-2 hover:ring-gold-ink/70 focus-visible:ring-2 focus-visible:ring-gold-ink focus-visible:outline-none ${
                          seatIdx === 0 ? "bg-emerald" : "bg-sky"
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`pointer-events-none absolute -top-7 left-1/2 z-20 -translate-x-1/2 rounded-full bg-[#2a1e05] px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-[#eecf7d] tabular-nums shadow-md transition ${
                            spreadOpen
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                          }`}
                        >
                          {spreadText}
                        </span>
                        {score}
                      </button>
                      <ClockPill
                        clockSec={pl.clockSec}
                        minutesPerSide={game.minutesPerSide}
                        overtimeMaxSec={game.overtimeMaxSec}
                        isDone={game.status === "done"}
                        isActive={active && !watchPausedForReady}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </aside>
        </main>
      </div>
      <PlayerProfilePeek
        target={peekPlayer}
        currentGameId={game?.id}
        onClose={() => setPeekPlayer(null)}
      />
    </AppShell>
  );
}
