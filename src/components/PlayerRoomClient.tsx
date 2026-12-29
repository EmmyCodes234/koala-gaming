"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalysisCandidate,
  PositionAnalysisResult,
} from "@/lib/ackee/analyzer";
import { LETTER_SCORES, TilePlacement } from "@/lib/ackee/constants";
import { isLowTimeClock, OVERTIME_MAX_SEC } from "@/lib/clock";
import { formatChallengeDescription } from "@/lib/gameFormat";
import { isKoachEligibleGame, type KoachAnalysis, type KoachKeyMoment } from "@/lib/koach";
import { KOALA_BOTS, VOWELS } from "@/lib/scrabbleData";
import { isSantaSeriesId, SANTA_SERIES_TARGET } from "@/lib/santa";
import { tileStyleClassName } from "@/lib/preferences";
import {
  alphagramRack,
  buildRackSlots,
  compactRack,
  fillRackSlot,
  groupAlphabetical,
  rackStrToTiles,
  reorderRackSlots,
  restoreRackSlots,
  shuffleRackSlots,
} from "@/lib/rack";
import { playGameSound, playTactileCue } from "@/lib/soundEffects";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import { useKoachBoardCompare } from "@/lib/useKoachBoardCompare";
import type { BoardMap, ClientGameView, HeadToHeadSummary, RackTile } from "@/server/gameStore";
import { AnalyzedTurnMove, AnalyzerCard, toAnalyzedTurnMove } from "./AnalyzerCard";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { ClockPill } from "./ClockPill";
import { GameRevisionWatcher, convexRealtimeEnabled } from "./ConvexRealtime";
import { CountryFlag } from "./CountryFlag";
import { BadgeMedal } from "./badges/BadgeMedal";
import { FoundingBadge } from "./badges/FoundingBadge";
import { SeatNameLine } from "./SeatNameLine";
import { SpotifyMusicPanel } from "./SpotifyMusicPanel";
import { GameInfoStrip } from "./GameInfoStrip";
import { GhostBoardTile, LiveGameBoard } from "./LiveGameBoard";
import { ensureGuestSession } from "./lobby/lobbyApi";
import { MoveLogList } from "./MoveLogList";
import { KoachCard } from "./KoachCard";
import { KoachPostGame } from "./KoachPostGame";
import { KoachBoardCompareBar } from "./KoachBoardCompareBar";
import { PlayerAvatar } from "./PlayerAvatar";
import { WatchingNow } from "./WatchingNow";
import { BoutGamePanel } from "./vegas/BoutGamePanel";
import {
  PlayerProfilePeek,
  type PlayerPeekTarget,
} from "./PlayerProfilePeek";
import { PostGameCard } from "./PostGameCard";
import {
  ArrowTileIcon,
  PlusTileIcon,
  ShuffleTileIcon,
  StarSquareIcon,
} from "./ScrabbleIcons";
import { SkeletonRoomInner } from "./skeleton/Skeleton";

type LiveWordEval = {
  ok: boolean;
  score?: number;
  word?: string;
  isPhony?: boolean;
  reason?: string;
  /** How many tiles this preview was computed for (guards stale scores). */
  tiles?: number;
};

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

type DraftedTile = {
  r: number;
  c: number;
  letter: string;
  points: number;
  isBlank: boolean;
  tileId: string;
  /** Rack slot this tile left, so the hole stays put for the whole turn. */
  slot: number;
};

function draftedToRackTile(entry: {
  tileId: string;
  letter: string;
  points: number;
  isBlank: boolean;
}): RackTile {
  return {
    id: entry.tileId,
    letter: entry.isBlank ? "?" : entry.letter,
    points: entry.isBlank ? 0 : entry.points,
  };
}

function applySavedRackOrder(gameId: string, rack: RackTile[]): RackTile[] {
  try {
    const raw = window.localStorage.getItem(`rack_${gameId}`);
    if (!raw) return alphagramRack(rack);
    const saved = JSON.parse(raw) as unknown;
    if (!Array.isArray(saved)) return alphagramRack(rack);
    const order = new Map<string, number>();
    saved.forEach((id, idx) => {
      if (typeof id === "string") order.set(id, idx);
    });
    if (order.size === 0) return alphagramRack(rack);
    // A new tile means a draw happened; sort the whole rack again.
    if (rack.some((tile) => !order.has(tile.id))) return alphagramRack(rack);
    return [...rack].sort((a, b) => {
      const ai = order.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const bi = order.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
  } catch {
    return rack;
  }
}

/**
 * The one seat identity used by every game-room HUD (mobile top cards,
 * desktop side panel, desktop board HUD): avatar, name with flag and highest
 * trophy, and the 1st/2nd turn chip. Sub-lines differ per surface and stay
 * with the caller.
 */
function HudSeatIdentity({
  player,
  turnOrderLabel,
  avatarSize,
  showTurnChip = false,
  onNameClick,
}: {
  player: ClientGameView["playerOne"];
  turnOrderLabel?: string;
  avatarSize: number;
  showTurnChip?: boolean;
  onNameClick?: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <PlayerAvatar src={player.avatarUrl} name={player.name} size={avatarSize} />
      <SeatNameLine
        name={player.name}
        countryCode={player.countryCode}
        highestBadgeId={player.highestBadgeId}
        isFoundingPlayer={player.isFoundingPlayer}
        flagSize={13}
        badgeSize={16}
        onNameClick={onNameClick}
        trailing={
          showTurnChip && turnOrderLabel ? (
            <span className="ml-1 rounded bg-wash px-1 py-0.5 text-[11px] font-bold text-ink-3">
              {turnOrderLabel}
            </span>
          ) : undefined
        }
      />
    </div>
  );
}

export function PlayerRoomClient({ gameId }: { gameId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const isInviteJoin = params.get("join") === "1";
  const inviteToken = params.get("invite");

  const [game, setGame] = useState<ClientGameView | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [authGateMsg, setAuthGateMsg] = useState<string | null>(null);
  const [localRack, setLocalRack] = useState<RackTile[]>([]);
  const [drafted, setDrafted] = useState<DraftedTile[]>([]);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [aimCell, setAimCell] = useState<{ r: number; c: number; dir: "H" | "V" } | null>(null);

  const [liveEval, setLiveEval] = useState<LiveWordEval | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [blankPromptCell, setBlankPromptCell] = useState<{
    r: number;
    c: number;
    tileId: string;
    advanceAim?: boolean;
  } | null>(null);
  const [confirmChallenge, setConfirmChallenge] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [rackDrag, setRackDrag] = useState<{ id: string; from: number; over: number } | null>(null);

  const [leftTab, setLeftTab] = useState<"players" | "chat" | "notes">("players");
  const [mobileTab, setMobileTab] = useState<"moves" | "chat" | "notes">("moves");
  const [bagView, setBagView] = useState<"alpha" | "counts" | "hidden">("alpha");
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [blindfold, setBlindfold] = useState(false);
  const [wordCheckOpen, setWordCheckOpen] = useState(false);
  const [wordCheckText, setWordCheckText] = useState("");
  const [wordCheckLoading, setWordCheckLoading] = useState(false);
  const [wordCheckResult, setWordCheckResult] = useState<{
    valid: boolean;
    word: string;
    reason?: string;
  } | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  );
  const wasMyTurnRef = useRef(false);
  const [detailedLog, setDetailedLog] = useState(true);
  const [spreadSeat, setSpreadSeat] = useState<number | null>(null);
  const [chatText, setChatText] = useState("");
  const [unreadChat, setUnreadChat] = useState(false);
  const [notes, setNotes] = useState("");

  const [prefs] = useKoalaPreferences();
  const [seriesStats, setSeriesStats] = useState<HeadToHeadSummary | null>(null);
  const seriesFetchKeyRef = useRef<string>("");
  const [armedConfirm, setArmedConfirm] = useState(false);
  const autoAnalyzerRef = useRef<string>("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [peekPlayer, setPeekPlayer] = useState<PlayerPeekTarget | null>(null);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchangeSelectedIds, setExchangeSelectedIds] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [analysisCandidates, setAnalysisCandidates] = useState<AnalysisCandidate[]>([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [deepAnalysis, setDeepAnalysis] = useState(false);
  const [analysisMeta, setAnalysisMeta] = useState<{ simIterations?: number; endgameSolved?: boolean }>({});
  const [koachBySeat, setKoachBySeat] = useState<Partial<Record<0 | 1, KoachAnalysis>>>({});
  const [koachLoading, setKoachLoading] = useState(false);
  const [koachError, setKoachError] = useState<string | null>(null);
  const [koachLeaksSaved, setKoachLeaksSaved] = useState(0);
  const koachFetchedRef = useRef<string>("");
  const [hoveredCandIdx, setHoveredCandIdx] = useState<number | null>(null);
  const [pinnedCandIdx, setPinnedCandIdx] = useState<number | null>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const desktopMovesRef = useRef<HTMLDivElement>(null);
  const mobileMovesRef = useRef<HTMLDivElement>(null);
  const mobileChatRef = useRef<HTMLDivElement>(null);
  const prevMovesLenRef = useRef<number>(-1);
  const prevChatLenRef = useRef<number>(-1);
  const evalSeqRef = useRef(0);
  const gameStartSoundIdRef = useRef<string>("");
  const lastMoveSoundKeyRef = useRef<string | null>(null);
  const rackDragRef = useRef<{
    pointerId: number;
    id: string;
    from: number;
    startX: number;
    startY: number;
    over: number;
    active: boolean;
  } | null>(null);
  const suppressRackClickRef = useRef(false);
  const { user: currentUser } = useAuth();
  const [isOffline, setIsOffline] = useState(false);
  const [syncDegraded, setSyncDegraded] = useState(false);
  const [joiningAsGuest, setJoiningAsGuest] = useState(false);
  const [finishedGameBadges, setFinishedGameBadges] = useState<
    { badgeId: string; earnedAt: number }[]
  >([]);
  const badgesClaimedRef = useRef<string>("");
  const pollErrorsRef = useRef(0);
  const fetchInFlightRef = useRef(false);
  const fetchQueuedRef = useRef(false);
  const readySentGameRef = useRef<string>("");
  const lowTimeSoundRef = useRef<string>("");
  const timeoutCheckRef = useRef<string>("");
  const lastAnalyzedKeyRef = useRef<string>("");
  const analysisReqSeqRef = useRef<number>(0);
  const notesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mySeat: 0 | 1 = game?.viewerSeat === 1 ? 1 : 0;
  const myPlayer = game ? (mySeat === 0 ? game.playerOne : game.playerTwo) : null;
  const oppPlayer = game ? (mySeat === 0 ? game.playerTwo : game.playerOne) : null;
  const isMyTurn = !!game && game.status === "live" && game.turnIndex === mySeat;
  // Spectators can't draft; seated players can pre-place tiles even when it's not their turn.
  const isSeatedPlayer = !!game && (game.viewerSeat === 0 || game.viewerSeat === 1);

  // Track browser connectivity for live sync banner
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!window.navigator.onLine);
    const goOffline = () => setIsOffline(true);
    const goOnline = () => {
      setIsOffline(false);
      pollErrorsRef.current = 0;
      setSyncDegraded(false);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  // Load saved local notes per match
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`koala-notes-${gameId}`);
      if (saved) setNotes(saved);
    } catch {
      // ignore
    }
  }, [gameId]);

  // Persist rack order across refreshes and warn before leaving a live rated game.
  useEffect(() => {
    if (localRack.length === 0) return;
    try {
      window.localStorage.setItem(
        `rack_${gameId}`,
        JSON.stringify(localRack.map((t) => t.id)),
      );
    } catch {
      // storage may be unavailable
    }
  }, [gameId, localRack]);

  // Claim the badges this specific game crossed, once, while the result card is
  // fresh. Missing this (closed tab, guest, spectator) is harmless — the next
  // profile view backfills the same badges as retroactive.
  useEffect(() => {
    if (!game || game.status !== "done") {
      setFinishedGameBadges((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    if (!currentUser || currentUser.isGuest || !isSeatedPlayer) return;

    const claimKey = `${game.id}:${currentUser.id}`;
    if (badgesClaimedRef.current === claimKey) return;
    badgesClaimedRef.current = claimKey;

    setFinishedGameBadges([]);
    void (async () => {
      try {
        const res = await fetch("/api/badges/game-end", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId: game.id }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { badges?: unknown };
        if (!Array.isArray(data.badges)) return;
        const badges = data.badges.filter(
          (entry): entry is { badgeId: string; earnedAt: number } =>
            Boolean(entry) &&
            typeof entry === "object" &&
            typeof (entry as Record<string, unknown>).badgeId === "string" &&
            typeof (entry as Record<string, unknown>).earnedAt === "number",
        );
        setFinishedGameBadges(badges);
      } catch {
        // The moment is optional; profile sync still catches up.
      }
    })();
  }, [game?.id, game?.status, currentUser?.id, currentUser?.isGuest, isSeatedPlayer]);

  useEffect(() => {
    if (!game || game.status !== "live" || !game.rated) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [game?.status, game?.rated]);

  // Browser turn alerts: title flash plus a desktop notification when the tab
  // is hidden and the turn flips to us.
  useEffect(() => {
    if (typeof Notification === "undefined") {
      setNotifPermission("unsupported");
      return;
    }
    setNotifPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!game) return;
    const was = wasMyTurnRef.current;
    wasMyTurnRef.current = isMyTurn;
    if (isMyTurn && !was) {
      document.title = "Your turn — Koala";
      if (document.visibilityState === "hidden") {
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("Your turn on Koala", {
              body: `${oppPlayer?.name ?? "Your opponent"} has moved.`,
              tag: `koala-turn-${game.id}`,
            });
          }
        } catch {
          // notifications can be blocked by the platform
        }
      }
    } else if (!isMyTurn && was) {
      document.title = "Koala";
    }
    return () => {
      document.title = "Koala";
    };
  }, [isMyTurn, game?.id, oppPlayer?.name]);

  // Fetch initial game + poll for friend joins, opponent moves, or chat
  const fetchGame = useCallback(
    async (withJoin = false) => {
      if (fetchInFlightRef.current) {
        // A revision landed mid-fetch: queue one trailing fetch instead of
        // dropping the update (the dropped update previously waited for the
        // 8s fallback poll — the "move appears late" symptom).
        fetchQueuedRef.current = true;
        return;
      }
      do {
        fetchQueuedRef.current = false;
        fetchInFlightRef.current = true;
        try {
        const res = await fetch(
          `/api/games/${encodeURIComponent(gameId)}?view=play`,
          { cache: "no-store" },
        );
        let next: ClientGameView | null = null;
        if (res.status === 403 && withJoin) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string; canJoin?: boolean };
          if (errData.canJoin) {
            const joinRes = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "join", inviteToken }),
            });
            if (joinRes.ok) {
              const joined = (await joinRes.json()) as { game: ClientGameView };
              next = joined.game;
            } else {
              const joinErr = (await joinRes.json().catch(() => ({}))) as { error?: string };
              setAuthGateMsg(joinErr.error ?? "Invalid or expired friend invite link.");
              return;
            }
          } else {
            setAuthGateMsg(errData.error ?? "You are not a player in this match.");
            return;
          }
        } else if (res.status === 401 || res.status === 403 || res.status === 404) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setAuthGateMsg(errData.error ?? "Sign in or create an account to play.");
          return;
        } else if (!res.ok) {
          return;
        } else {
          const data = (await res.json()) as { game: ClientGameView };
          next = data.game;
        }

        if (!next) return;
        pollErrorsRef.current = 0;
        setSyncDegraded(false);
        setAuthGateMsg(null);
        setGame((prev) => {
          // Overlapping fetches can land out of order; never regress state.
          if (prev && next.updatedAt < prev.updatedAt) return prev;
          if (prev) {
            const unchanged =
              prev.updatedAt === next.updatedAt &&
              prev.status === next.status &&
              prev.turnCount === next.turnCount &&
              prev.moves.length === next.moves.length &&
              prev.playerChat.length === next.playerChat.length &&
              prev.isBotThinking === next.isBotThinking &&
              prev.abortRequestedBy === next.abortRequestedBy &&
              Boolean(prev.readySeats?.[0]) === Boolean(next.readySeats?.[0]) &&
              Boolean(prev.readySeats?.[1]) === Boolean(next.readySeats?.[1]);
            if (unchanged) return prev;
          }
          const nextMy = next.viewerSeat === 1 ? next.playerTwo : next.playerOne;
          // Sync rack only when server rack changes (turn commit/swap/reload)
          const prevMy = prev ? (prev.viewerSeat === 1 ? prev.playerTwo : prev.playerOne) : null;
          const rackChanged =
            !prevMy ||
            prevMy.rack.map((t) => t.id).join(",") !== nextMy.rack.map((t) => t.id).join(",");
          if (rackChanged) {
            setLocalRack(applySavedRackOrder(gameId, nextMy.rack));
            setDrafted([]);
          }
          if (
            prev &&
            prev.turnCount === next.turnCount &&
            prev.moves.length === next.moves.length &&
            prev.status === next.status &&
            !(
              prev.readySeats &&
              next.readySeats &&
              (!prev.readySeats[0] || !prev.readySeats[1]) &&
              next.readySeats[0] &&
              next.readySeats[1]
            )
          ) {
            return {
              ...next,
              playerOne: { ...next.playerOne, clockSec: prev.playerOne.clockSec },
              playerTwo: { ...next.playerTwo, clockSec: prev.playerTwo.clockSec },
            };
          }
          return next;
        });
        } catch {
          pollErrorsRef.current += 1;
          if (pollErrorsRef.current >= 2) setSyncDegraded(true);
        } finally {
          fetchInFlightRef.current = false;
        }
      } while (fetchQueuedRef.current);
    },
    [gameId, inviteToken],
  );

  useEffect(() => {
    void fetchGame(isInviteJoin);
    // Convex realtime pushes the change instantly; this slower poll is a
    // fallback for dropped sockets and for the bot-think scheduler.
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchGame(false);
    }, convexRealtimeEnabled ? 8000 : 2500);
    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void fetchGame(false);
      }
    };
    const onAuthChanged = () => {
      void fetchGame(isInviteJoin);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("koala-auth-changed", onAuthChanged);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("koala-auth-changed", onAuthChanged);
    };
  }, [fetchGame, isInviteJoin]);

  // Auto-trigger Phase 2 deep Ackee bot turn after realistic human-like think duration
  useEffect(() => {
    if (!game || game.status !== "live" || !game.isBotThinking || !game.botThinkUntil) return;
    const waitMs = Math.max(80, game.botThinkUntil - Date.now() + 90);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bot_tick" }),
        });
        if (res.ok) {
          const data = (await res.json()) as { game?: ClientGameView };
          if (data.game) {
            setGame(data.game);
          }
        }
      } catch {
        // polling recovers cleanly if transient
      }
    }, waitMs);
    return () => clearTimeout(timer);
  }, [game?.status, game?.isBotThinking, game?.botThinkUntil, gameId]);

  // Auto-scroll Turn Log ONLY when new moves arrive while not scrubbing history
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
  }, [game?.moves.length, mobileTab, viewPly]);

  // Gameplay audio: match start fanfare.
  useEffect(() => {
    if (!game || game.status !== "live") return;
    if (gameStartSoundIdRef.current === game.id) return;
    gameStartSoundIdRef.current = game.id;
    // Only celebrate an actual start, not opening a match that is already deep.
    if (game.moves.length <= 1) playGameSound("gameStart");
  }, [game?.id, game?.status, game?.moves.length]);

  // Gameplay audio: challenge outcomes and bingos, for both seats.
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
  const canChallenge =
    !!game &&
    game.status === "live" &&
    isMyTurn &&
    !!lastMove &&
    lastMove.kind === "play" &&
    !lastMove.challenged &&
    lastMove.playerIndex !== mySeat;

  // Opponent has emptied their rack; the rules wait on this seat to pass
  // (or challenge the final play) before the result can be scored.
  const awaitingOutplay =
    !!game && game.status === "live" && isMyTurn && game.pendingOutplay;

  useEffect(() => {
    if (!lastMove || !lastMoveSoundKey) return;
    // Seed on mount so opening an old match does not replay its history.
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
      playGameSound(lastMove.playerIndex === mySeat ? "makeMove" : "oppMove");
    }
  }, [lastMove, lastMoveSoundKey, game?.status, mySeat]);

  // Auto-scroll mobile chat & show unread indicator if viewing another tab
  useEffect(() => {
    if (!game) return;
    const prevLen = prevChatLenRef.current;
    const curLen = game.playerChat.length;
    if (curLen > prevLen) {
      if (mobileChatRef.current) {
        mobileChatRef.current.scrollTop = mobileChatRef.current.scrollHeight;
      }
      if (prevLen >= 0) {
        const newest = game.playerChat[curLen - 1];
        if (newest && newest.handle !== myPlayer?.handle) {
          playGameSound("chat");
        }
        if (mobileTab !== "chat") {
          setUnreadChat(true);
        }
      }
    }
    prevChatLenRef.current = curLen;
  }, [game?.playerChat.length, mobileTab, myPlayer?.handle]);

  const postGameActivePly =
    game && analyzing ? (viewPly === null ? game.moves.length : viewPly) : null;
  const isGameDone = game?.status === "done";

  // Automatically run Woogles-style post-game Ackee analysis ONLY when position changes
  useEffect(() => {
    if (!analyzing || !isGameDone || postGameActivePly === null) return;
    const key = `${gameId}:${postGameActivePly}:${deepAnalysis ? "deep" : "std"}`;
    if (lastAnalyzedKeyRef.current === key) return;
    lastAnalyzedKeyRef.current = key;

    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
    setAnalysisLoading(true);
    const seq = ++analysisReqSeqRef.current;

    void fetch(`/api/games/${encodeURIComponent(gameId)}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ view: "play", ply: postGameActivePly, deep: deepAnalysis }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { analysis: PositionAnalysisResult };
        if (analysisReqSeqRef.current === seq) {
          setAnalysisCandidates(data.analysis.candidates);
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
  }, [analyzing, isGameDone, postGameActivePly, gameId, deepAnalysis]);

  const koachEligible = !!game && isKoachEligibleGame(game);
  const humanSeats = useMemo(() => {
    if (!game) return [] as Array<{ index: 0 | 1; name: string }>;
    const list: Array<{ index: 0 | 1; name: string }> = [];
    if (!game.playerOne.botId) list.push({ index: 0, name: game.playerOne.name });
    if (!game.playerTwo.botId) list.push({ index: 1, name: game.playerTwo.name });
    return list;
  }, [game]);
  const activeKoachSeat: 0 | 1 = useMemo(() => {
    if (!game) return 0;
    if (isSeatedPlayer && humanSeats.some((s) => s.index === mySeat)) return mySeat;
    return humanSeats[0]?.index ?? 0;
  }, [game, humanSeats, isSeatedPlayer, mySeat]);

  useEffect(() => {
    // Load the post-game read as soon as the game ends so the Koach moment is
    // ready before the player has to ask for it.
    if (!isGameDone || !koachEligible) return;
    const key = `${gameId}:${activeKoachSeat}`;
    if (koachFetchedRef.current === key || koachBySeat[activeKoachSeat]) return;
    koachFetchedRef.current = key;
    setKoachLoading(true);
    setKoachError(null);
    void fetch(`/api/games/${encodeURIComponent(gameId)}/koach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seat: activeKoachSeat }),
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
          setKoachBySeat((prev) => ({ ...prev, [activeKoachSeat]: data.analysis! }));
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
  }, [isGameDone, koachEligible, gameId, activeKoachSeat, koachBySeat]);

  const handleSelectCandidate = useCallback((idx: number) => {
    setPinnedCandIdx((prev) => (prev === idx ? null : idx));
  }, []);

  const pausedForReady =
    !!game &&
    game.status === "live" &&
    (game.mode === "friend" || game.mode === "seek") &&
    game.moves.length === 0 &&
    Boolean(game.readySeats && (!game.readySeats[0] || !game.readySeats[1]));
  const activeClockSec = game
    ? game.turnIndex === 0
      ? game.playerOne.clockSec
      : game.playerTwo.clockSec
    : 600;
  const activeSeatObj = game ? (game.turnIndex === 0 ? game.playerOne : game.playerTwo) : null;
  const useFastClockTick =
    !!game &&
    game.status === "live" &&
    !pausedForReady &&
    activeClockSec < 10 &&
    activeClockSec > -(game.overtimeMaxSec ?? OVERTIME_MAX_SEC);

  // Signal pre-game clock readiness once both players enter 2-player live matches
  useEffect(() => {
    if (!game || game.status !== "live" || !isSeatedPlayer) return;
    if (game.mode !== "friend" && game.mode !== "seek") return;
    if (game.moves.length > 0 || game.readySeats?.[mySeat]) return;
    const key = `${game.id}:${mySeat}`;
    if (readySentGameRef.current === key) return;
    readySentGameRef.current = key;
    void fetch(`/api/games/${encodeURIComponent(gameId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ready" }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { game?: ClientGameView };
        if (data.game) setGame(data.game);
      })
      .catch(() => {
        readySentGameRef.current = "";
      });
  }, [game?.id, game?.status, game?.mode, game?.moves.length, game?.readySeats, isSeatedPlayer, mySeat, gameId]);

  // Trigger subtle low-time audio warning once per turn when entering threshold
  useEffect(() => {
    if (!game || game.status !== "live" || pausedForReady || !isMyTurn) return;
    if (!isLowTimeClock(activeClockSec, game.minutesPerSide)) return;
    const key = `${game.id}:${game.turnCount}`;
    if (lowTimeSoundRef.current === key) return;
    lowTimeSoundRef.current = key;
    playGameSound("lowTime");
  }, [game?.id, game?.status, game?.turnCount, game?.minutesPerSide, pausedForReady, isMyTurn, activeClockSec]);

  // Trigger server-side timeout settlement immediately when an active human clock hits overtime limit
  useEffect(() => {
    if (!game || game.status !== "live" || pausedForReady || !activeSeatObj || activeSeatObj.botId) {
      return;
    }
    const ot = game.overtimeMaxSec ?? OVERTIME_MAX_SEC;
    if (activeClockSec > -ot) return;
    const key = `${game.id}:${game.turnCount}`;
    if (timeoutCheckRef.current === key) return;
    timeoutCheckRef.current = key;
    void fetch(`/api/games/${encodeURIComponent(gameId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "check_timeout" }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { game?: ClientGameView };
        if (data.game) setGame(data.game);
      })
      .catch(() => {});
  }, [game?.id, game?.status, game?.turnCount, game?.overtimeMaxSec, pausedForReady, activeSeatObj, activeClockSec, gameId]);

  // Local active clock countdown (100ms below 10s; paused during initial ready
  // handshake and while a move is in flight, since the server charges time at
  // the moment it receives the request, not when its response arrives).
  useEffect(() => {
    if (!game || game.status !== "live" || pausedForReady || submitting) return;
    const step = useFastClockTick ? 0.1 : 1;
    const ms = useFastClockTick ? 100 : 1000;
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
  }, [game?.status, game?.turnIndex, pausedForReady, useFastClockTick, submitting]);

  // Close Options menu on outside click + Escape closes open modals
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target as Node)) {
        setOptionsOpen(false);
      }
    };
    if (optionsOpen) document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [optionsOpen]);

  useEffect(() => {
    if (!exchangeOpen && !shortcutsOpen && !blankPromptCell && !optionsOpen && !confirmResign) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExchangeOpen(false);
        setShortcutsOpen(false);
        setBlankPromptCell(null);
        setOptionsOpen(false);
        setConfirmResign(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exchangeOpen, shortcutsOpen, blankPromptCell, optionsOpen, confirmResign]);

  // Post-game history reconstruction when scrubbing << < > >>
  const replayState = useMemo(() => {
    if (!game || !analyzing || viewPly === null || viewPly >= game.moves.length) {
      return null;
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
    const activeSeat = mvNext ? mvNext.playerIndex : game.turnIndex;
    const firstP1Rack = game.initialP1Rack || game.moves.find((m) => m.playerIndex === 0)?.rackStr || "";
    const firstP2Rack = game.initialP2Rack || game.moves.find((m) => m.playerIndex === 1)?.rackStr || "";
    const rawRack =
      mvNext?.rackStr ||
      (viewPly === 0
        ? activeSeat === 0
          ? firstP1Rack
          : firstP2Rack
        : activeSeat === 0
          ? mvAtPrev?.p1RackAfter
          : mvAtPrev?.p2RackAfter) ||
      "";
    const rackTiles: RackTile[] = rackStrToTiles(rawRack, `replay_${viewPly}`);

    return {
      ply: viewPly,
      board,
      lastWordKeys,
      p1Score,
      p2Score,
      rackTiles,
      bagLetters: mvAtPrev?.bagLettersAfter ?? game.unseenLetters,
    };
  }, [game, analyzing, viewPly]);

  const activeGhostBoard = useMemo(() => {
    const idx = hoveredCandIdx ?? pinnedCandIdx;
    if (!analyzing || idx === null || !analysisCandidates[idx]) return {};
    const ghost: Record<string, GhostBoardTile> = {};
    for (const tp of analysisCandidates[idx].tilesPlaced) {
      ghost[`${tp.r},${tp.c}`] = {
        letter: tp.letter,
        points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter] ?? 0),
        isBlank: tp.isBlank,
      };
    }
    return ghost;
  }, [analyzing, hoveredCandIdx, pinnedCandIdx, analysisCandidates]);

  // Merged display board combining locked server tiles + uncommitted local drafted tiles
  const mergedBoard = useMemo(() => {
    if (!game) return {};
    if (replayState) return replayState.board;
    const b = { ...game.board };
    for (const d of drafted) {
      b[`${d.r},${d.c}`] = {
        letter: d.letter,
        points: d.isBlank ? 0 : d.points,
        isBlank: d.isBlank,
        locked: false,
      };
    }
    return b;
  }, [game, drafted, replayState]);

  const {
    compare: koachCompareActive,
    overlay: koachOverlay,
    show: showKoachMoment,
    toggleMode: toggleKoachCompareMode,
    close: closeKoachCompare,
  } = useKoachBoardCompare({
    board: mergedBoard,
    moveCount: game?.moves.length ?? 0,
    viewPly,
    setViewPly,
  });

  // Pre-move support: placing tiles is allowed on any live turn. Cancelled/recalled logic
  // needs game status, seat, and analyze state rather than "is it my turn".
  const canDraft =
    !!game && game.status === "live" && isSeatedPlayer && !analyzing && !awaitingOutplay;

  // If the opponent occupies a cell we pre-drafted on, cancel that pre-move tile and return it to the rack.
  // We keep a ref to the current drafted state so we can read it in the effect without
  // adding `drafted` as a dependency (which would cause infinite loops).
  const draftedRef = useRef(drafted);
  draftedRef.current = drafted;
  const localRackRef = useRef(localRack);
  localRackRef.current = localRack;
  const premoveBackupRef = useRef<Record<string, DraftedTile>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const prevBoardRef = useRef<BoardMap>({});
  const aimClickRef = useRef<{ r: number; c: number; clicks: number }>({ r: -1, c: -1, clicks: 0 });

  useEffect(() => {
    if (!game) return;
    const board = game.board;
    const prevBoard = prevBoardRef.current;
    prevBoardRef.current = board;
    const currentDrafted = draftedRef.current;

    // Snapshot pre-move tiles that collide with an incoming play so they can be
    // restored if that play is later challenged off the board.
    const removed = currentDrafted.filter((d) => board[`${d.r},${d.c}`]);
    if (removed.length > 0) {
      const nextBackup = { ...premoveBackupRef.current };
      for (const d of removed) nextBackup[`${d.r},${d.c}`] = d;
      premoveBackupRef.current = nextBackup;
      setDrafted(currentDrafted.filter((d) => !board[`${d.r},${d.c}`]));
      setLocalRack((rack) =>
        alphagramRack([
          ...rack,
          ...removed.map((d) => ({
            id: d.tileId,
            letter: d.isBlank ? "?" : d.letter,
            points: d.isBlank ? 0 : d.points,
          })),
        ]),
      );
    }

    // Restore a queued pre-move when the contested square clears again.
    const rackIds = new Set(localRackRef.current.map((t) => t.id));
    const restorable: typeof currentDrafted = [];
    const nextBackup = { ...premoveBackupRef.current };
    for (const [key, d] of Object.entries(nextBackup)) {
      if (prevBoard[key] && !board[key] && rackIds.has(d.tileId)) {
        restorable.push(d);
        delete nextBackup[key];
      }
    }
    if (restorable.length > 0) {
      premoveBackupRef.current = nextBackup;
      const restoreIds = new Set(restorable.map((d) => d.tileId));
      setLocalRack((rack) => rack.filter((t) => !restoreIds.has(t.id)));
      setDrafted((prev) => [...prev, ...restorable]);
      setNotice("Pre-move restored after the challenge.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.board]);

  // Validate drafted placements against Ackee server endpoint.
  // Responses can return out of order on mobile networks: a 6-tile preview
  // (base score, no bingo bonus) must never overwrite the final 7-tile preview
  // (base + 50). Sequence + AbortController guarantees the newest request wins.
  useEffect(() => {
    setArmedConfirm(false);
    if (drafted.length === 0 || !prefs.showLiveWordCheck) {
      evalSeqRef.current += 1;
      setLiveEval(null);
      return;
    }
    const seq = ++evalSeqRef.current;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const placements: TilePlacement[] = drafted.map((d) => ({
          r: d.r,
          c: d.c,
          letter: d.letter,
          isBlank: d.isBlank,
        }));
        const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/validate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ placements }),
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as LiveWordEval;
        if (seq === evalSeqRef.current) {
          setLiveEval({ ...data, tiles: placements.length });
        }
      } catch {
        // aborted or transient network error
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [drafted, gameId, prefs.showLiveWordCheck, game?.board]);

  useEffect(() => {
    if (!game) return;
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
  }, [game?.id, game?.status]);

  useEffect(() => {
    if (!game || game.status !== "done" || !prefs.autoOpenAnalyzer) return;
    if (autoAnalyzerRef.current === game.id) return;
    autoAnalyzerRef.current = game.id;
    setAnalyzing(true);
    setViewPly(game.moves.length > 0 && myPlayer?.rack.length === 0 ? game.moves.length - 1 : game.moves.length);
  }, [game?.id, game?.status, game?.moves.length, myPlayer?.rack.length, prefs.autoOpenAnalyzer]);

  const bagDisplay = useMemo(() => {
    const sourceLetters = replayState ? replayState.bagLetters : (game?.unseenLetters ?? []);
    let vowels = 0;
    let consonants = 0;
    let blanks = 0;
    for (const ch of sourceLetters) {
      if (ch === "?") blanks++;
      else if (VOWELS.has(ch)) vowels++;
      else consonants++;
    }
    return {
      count: sourceLetters.length,
      groups: groupAlphabetical(sourceLetters),
      vowels,
      consonants,
      blanks,
    };
  }, [game, replayState]);

  const isCellOccupied = useCallback(
    (r: number, c: number) => Boolean(mergedBoard[`${r},${c}`]),
    [mergedBoard],
  );

  const handleRecall = useCallback(() => {
    setSelectedRackId(null);
    setAimCell(null);
    if (drafted.length === 0) return;
    playTactileCue("tick");
    // Put every tile back in its own slot instead of re-sorting the rack.
    setLocalRack((prev) => restoreRackSlots(prev, drafted, draftedToRackTile));
    setDrafted([]);
    setNotice(null);
  }, [drafted]);

  const recallDraftAt = useCallback(
    (r: number, c: number) => {
      const idx = drafted.findIndex((d) => d.r === r && d.c === c);
      if (idx === -1) return;
      const removed = drafted[idx];
      playTactileCue("tick");
      setLocalRack((prev) =>
        compactRack(
          fillRackSlot(buildRackSlots(prev, drafted), removed.slot, draftedToRackTile(removed)),
        ),
      );
      setDrafted((prev) => prev.filter((_, i) => i !== idx));
      setAimCell((prev) => ({ r, c, dir: prev?.dir ?? "H" }));
    },
    [drafted],
  );

  const handleShuffle = useCallback(() => {
    playTactileCue("tile");
    // Shuffle the tiles among the occupied slots; holes stay where they are.
    setLocalRack((prev) => shuffleRackSlots(buildRackSlots(prev, drafted)));
  }, [drafted]);

  const advanceAimFrom = useCallback(
    (r: number, c: number, dir: "H" | "V") => {
      let nr = dir === "H" ? r : r + 1;
      let nc = dir === "H" ? c + 1 : c;
      while (nr < 15 && nc < 15 && (isCellOccupied(nr, nc) || (nr === r && nc === c))) {
        if (dir === "H") nc++;
        else nr++;
      }
      return nr < 15 && nc < 15 ? { r: nr, c: nc, dir } : null;
    },
    [isCellOccupied],
  );

  const placeRackTileAt = useCallback(
    (
      tile: RackTile,
      r: number,
      c: number,
      chosenLetter?: string,
      advanceAim = false,
      dir: "H" | "V" = "H",
    ) => {
      if (!canDraft || isCellOccupied(r, c)) return;
      if (tile.letter === "?" && !chosenLetter) {
        setBlankPromptCell({ r, c, tileId: tile.id, advanceAim });
        return;
      }
      playTactileCue("tile");
      const isBlank = tile.letter === "?";
      const letter = (chosenLetter ?? tile.letter).toUpperCase();
      const slot = Math.max(
        0,
        buildRackSlots(localRack, drafted).findIndex((entry) => entry?.id === tile.id),
      );
      setLocalRack((prev) => prev.filter((t) => t.id !== tile.id));
      setDrafted((prev) => [
        ...prev,
        { r, c, letter, points: isBlank ? 0 : tile.points, isBlank, tileId: tile.id, slot },
      ]);
      setSelectedRackId(null);
      if (advanceAim) {
        setAimCell(advanceAimFrom(r, c, dir));
      }
    },
    [canDraft, isCellOccupied, advanceAimFrom, localRack, drafted],
  );

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (!game || !canDraft) return;
      setNotice(null);
      if (drafted.some((d) => d.r === r && d.c === c)) {
        recallDraftAt(r, c);
        return;
      }

      if (game.board[`${r},${c}`]) return;

      // If a rack tile was explicitly clicked/selected first (without an active aim cursor), drop it here
      if (selectedRackId) {
        const tile = localRack.find((t) => t.id === selectedRackId);
        if (tile) {
          placeRackTileAt(tile, r, c);
          return;
        }
      }

      // Woogles click-to-aim: 1st click sets the cursor, 2nd flips H <-> V,
      // 3rd clears the cursor so mobile players can dismiss it without a keyboard.
      playTactileCue("tick");
      const lastClick = aimClickRef.current;
      const sameCell = lastClick.r === r && lastClick.c === c;
      const clicks = sameCell ? lastClick.clicks + 1 : 1;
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
    [game, canDraft, drafted, recallDraftAt, selectedRackId, localRack, placeRackTileAt],
  );

  const handleBoardDrop = useCallback(
    (r: number, c: number, e: React.DragEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (!canDraft || isCellOccupied(r, c)) return;
      const rackTileId = e.dataTransfer.getData("koala-rack-id");
      const draftFromKey = e.dataTransfer.getData("koala-draft-key");

      if (rackTileId) {
        const tile = localRack.find((t) => t.id === rackTileId);
        if (tile) placeRackTileAt(tile, r, c);
        return;
      }

      if (draftFromKey) {
        const [sr, sc] = draftFromKey.split(",").map(Number);
        setDrafted((prev) =>
          prev.map((d) => (d.r === sr && d.c === sc ? { ...d, r, c } : d)),
        );
        playTactileCue("tile");
      }
    },
    [canDraft, isCellOccupied, localRack, placeRackTileAt],
  );

  const handleReorderRack = useCallback((sourceIdx: number, targetIdx: number) => {
    setLocalRack((prev) => reorderRackSlots(buildRackSlots(prev, drafted), sourceIdx, targetIdx));
    playTactileCue("tile");
  }, [drafted]);

  // Thumb reordering: HTML5 drag-and-drop does not fire on touch devices, so
  // rack tiles use pointer events (touch/pen) with a small movement threshold.
  const handleRackPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, tile: RackTile, idx: number) => {
      if (e.pointerType === "mouse" || !canDraft || analyzing || replayState) return;
      // Capture immediately so the drag keeps tracking even when the finger
      // leaves the tile it started on.
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // pointer capture is best-effort
      }
      rackDragRef.current = {
        pointerId: e.pointerId,
        id: tile.id,
        from: idx,
        startX: e.clientX,
        startY: e.clientY,
        over: idx,
        active: false,
      };
    },
    [analyzing, replayState, canDraft],
  );

  const handleRackPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = rackDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 8) return;
      drag.active = true;
    }
    e.preventDefault();
    const target = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-rack-index]");
    if (!target) return;
    const over = Number(target.dataset.rackIndex);
    if (Number.isNaN(over) || over === drag.over) return;
    drag.over = over;
    setRackDrag({ id: drag.id, from: drag.from, over });
  }, []);

  const finishRackPointerDrag = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = rackDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      rackDragRef.current = null;
      setRackDrag(null);
      if (!drag.active) return;
      // The browser still emits a click after pointerup; swallow it so the tile
      // is reordered, not placed or selected.
      suppressRackClickRef.current = true;
      window.setTimeout(() => {
        suppressRackClickRef.current = false;
      }, 80);
      if (drag.over !== drag.from) handleReorderRack(drag.from, drag.over);
    },
    [handleReorderRack],
  );

  const submitPlayMove = useCallback(async () => {
    if (!game || !isMyTurn || drafted.length === 0 || submitting) return;
    if (prefs.confirmMoves && !armedConfirm) {
      setArmedConfirm(true);
      setNotice("Confirm play? Tap Play or press Enter again.");
      return;
    }
    setArmedConfirm(false);
    setSubmitting(true);
    setNotice(null);
    try {
      const placements: TilePlacement[] = drafted.map((d) => ({
        r: d.r,
        c: d.c,
        letter: d.letter,
        isBlank: d.isBlank,
      }));
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "play",
          placements,
          
        }),
      });
      const data = (await res.json()) as {
        game?: ClientGameView;
        notice?: string;
        error?: string;
      };
      if (!res.ok || !data.game) {
        setNotice(data.error ?? "Invalid move.");
        return;
      }
      const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
      setGame(data.game);
      setLocalRack(applySavedRackOrder(gameId, nextMy.rack));
      setDrafted([]);
      setAimCell(null);
      setNotice(null);
    } catch {
      setNotice("Network error submitting move. Please retry.");
        void fetchGame(false);
    } finally {
      setSubmitting(false);
    }
  }, [game, isMyTurn, drafted, submitting, gameId, prefs.confirmMoves, armedConfirm]);

  // Woogles / Ackee Keyboard Controller (typing A-Z, Backspace, Esc, Space, Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (peekPlayer) return;
      if (confirmChallenge) {
        if (e.key === "Escape") {
          e.preventDefault();
          setConfirmChallenge(false);
        }
        return;
      }
      if (blankPromptCell) {
        if (e.key === "Escape") {
          e.preventDefault();
          setBlankPromptCell(null);
          return;
        }
        const upper = e.key.toUpperCase();
        if (/^[A-Z]$/.test(upper) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          const tile = localRack.find((t) => t.id === blankPromptCell.tileId);
          if (tile) {
            placeRackTileAt(
              tile,
              blankPromptCell.r,
              blankPromptCell.c,
              upper,
              Boolean(blankPromptCell.advanceAim),
              aimCell?.dir ?? "H",
            );
          }
          setBlankPromptCell(null);
        }
        return;
      }
      if (game?.status === "done" && analyzing && game.moves.length > 0 && !exchangeOpen && !shortcutsOpen) {
        const cur = viewPly === null ? game.moves.length : viewPly;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setViewPly(Math.max(0, cur - 1));
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setViewPly(Math.min(game.moves.length, cur + 1));
          return;
        }
      }
      if (!canDraft || exchangeOpen || shortcutsOpen) return;

      if (e.key === "Backspace") {
        e.preventDefault();
        if (drafted.length === 0) return;
        const last = drafted[drafted.length - 1];
        playTactileCue("tick");
        setLocalRack((prev) =>
          compactRack(
            fillRackSlot(buildRackSlots(prev, drafted), last.slot, draftedToRackTile(last)),
          ),
        );
        setDrafted((prev) => prev.slice(0, -1));
        setAimCell((prev) => ({ r: last.r, c: last.c, dir: prev?.dir ?? "H" }));
        return;
      }

      if (e.key === "Escape" || e.key === "ArrowDown") {
        e.preventDefault();
        handleRecall();
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        handleShuffle();
        return;
      }

      if (e.key === " ") {
        e.preventDefault();
        if (aimCell) {
          setAimCell(advanceAimFrom(aimCell.r, aimCell.c, aimCell.dir) ?? aimCell);
        } else {
          handleShuffle();
        }
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        void submitPlayMove();
        return;
      }

      // Numeric / power hotkeys (Woogles parity): 2 pass, 3 challenge,
      // 4 exchange, $ exchange all seven, 6 board flip is handled by the toolbar.
      if (e.key === "2" && isMyTurn) {
        e.preventDefault();
        void handlePass();
        return;
      }
      if (e.key === "3" && isMyTurn) {
        e.preventDefault();
        setConfirmChallenge(true);
        return;
      }
      if (e.key === "4" && isMyTurn && localRack.length > 0) {
        e.preventDefault();
        setExchangeSelectedIds([]);
        setExchangeOpen(true);
        return;
      }
      if (e.key === "$" && isMyTurn && localRack.length > 0) {
        e.preventDefault();
        setExchangeSelectedIds(localRack.map((t) => t.id));
        setExchangeOpen(true);
        return;
      }
      if (e.key === "6") {
        e.preventDefault();
        setBoardFlipped((v) => !v);
        return;
      }
      if (e.key === ";") {
        e.preventDefault();
        setBlindfold((v) => !v);
        return;
      }

      const upper = e.key.toUpperCase();
      if (/^[A-Z]$/.test(upper) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        let r = aimCell ? aimCell.r : 7;
        let c = aimCell ? aimCell.c : 7;
        const dir = aimCell ? aimCell.dir : "H";

        while (r < 15 && c < 15 && isCellOccupied(r, c)) {
          if (dir === "H") c++;
          else r++;
        }
        if (r >= 15 || c >= 15) return;

        // Direct keyboard play: Hold Shift + Letter to force Blank '?', otherwise use matching tile (or auto-fallback to Blank if you don't hold that letter)
        const exactTile = localRack.find((t) => t.letter === upper);
        const blankTile = localRack.find((t) => t.letter === "?");
        const chosenTile = e.shiftKey && blankTile ? blankTile : (exactTile ?? blankTile);
        if (!chosenTile) return;

        placeRackTileAt(chosenTile, r, c, upper, true, dir);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isMyTurn,
    canDraft,
    analyzing,
    game?.status,
    game?.moves.length,
    viewPly,
    blankPromptCell,
    confirmChallenge,
    exchangeOpen,
    shortcutsOpen,
    peekPlayer,
    drafted,
    aimCell,
    localRack,
    isCellOccupied,
    handleRecall,
    handleShuffle,
    advanceAimFrom,
    placeRackTileAt,
    submitPlayMove,
  ]);

  const handleGiftTime = async () => {
    if (!game || game.rated || submitting) return;
    setOptionsOpen(false);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "gift_time" }),
      });
      const data = (await res.json()) as { game?: ClientGameView; notice?: string; error?: string };
      if (data.game) {
        setGame(data.game);
        setNotice(data.notice ?? "Time gifted.");
      } else if (data.error) {
        setNotice(data.error);
      }
    } catch {
      setNotice("Network error gifting time.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePass = async () => {
    if (!isMyTurn || submitting) return;
    handleRecall();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pass",  }),
      });
      const data = (await res.json()) as { game?: ClientGameView; notice?: string; error?: string };
      if (data.game) {
        const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
        setGame(data.game);
        setLocalRack(applySavedRackOrder(gameId, nextMy.rack));
        setNotice(data.notice ?? null);
      } else if (data.error) {
        setNotice(data.error);
      }
    } catch {
      setNotice("Network error passing turn.");
      void fetchGame(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmExchange = async () => {
    if (!isMyTurn || exchangeSelectedIds.length === 0 || submitting) return;
    handleRecall();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "swap",
          tileIds: exchangeSelectedIds,
        }),
      });
      const data = (await res.json()) as { game?: ClientGameView; notice?: string; error?: string };
      if (data.game) {
        const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
        setGame(data.game);
        setLocalRack(applySavedRackOrder(gameId, nextMy.rack));
        setExchangeOpen(false);
        setExchangeSelectedIds([]);
        setNotice(data.notice ?? null);
      } else if (data.error) {
        setNotice(data.error);
      }
    } catch {
      setNotice("Network error exchanging tiles.");
      void fetchGame(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Exchange modal keyboard picking: A–Z toggles a matching tile, "−" toggles
  // all seven, Enter swaps, Backspace clears the selection.
  useEffect(() => {
    if (!exchangeOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        void handleConfirmExchange();
        return;
      }
      if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        setExchangeSelectedIds((prev) =>
          prev.length === localRack.length ? [] : localRack.map((t) => t.id),
        );
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        setExchangeSelectedIds([]);
        return;
      }
      const upper = e.key.toUpperCase();
      if (/^[A-Z]$/.test(upper) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const match = localRack.find((t) => t.letter === upper);
        if (match) {
          setExchangeSelectedIds((prev) =>
            prev.includes(match.id)
              ? prev.filter((id) => id !== match.id)
              : [...prev, match.id],
          );
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exchangeOpen, localRack, handleConfirmExchange]);

  const requestTurnNotifications = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      setNotice(
        permission === "granted"
          ? "Turn alerts enabled for this browser."
          : "Turn alerts were not enabled.",
      );
    } catch {
      setNotice("Could not enable turn alerts.");
    }
  };

  const handleWordCheck = async () => {
    const word = wordCheckText.trim().toUpperCase();
    if (!word || wordCheckLoading) return;
    setWordCheckLoading(true);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/wordcheck`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        valid?: boolean;
        word?: string;
        reason?: string;
      };
      setWordCheckResult({
        valid: Boolean(data.valid),
        word: data.word ?? word,
        reason: data.reason,
      });
    } catch {
      setWordCheckResult({ valid: false, word, reason: "Network error." });
    } finally {
      setWordCheckLoading(false);
    }
  };

  const handleChallenge = () => {
    if (!game) return;
    if (game.status !== "live") {
      setNotice("This match has ended.");
      return;
    }
    if (!isMyTurn) {
      setNotice("Wait for your turn to challenge.");
      return;
    }
    if (!lastMove || lastMove.kind !== "play") {
      setNotice("No play to challenge yet.");
      return;
    }
    if (lastMove.playerIndex === mySeat) {
      setNotice("You cannot challenge your own play.");
      return;
    }
    if (lastMove.challenged) {
      setNotice("That play has already been challenged.");
      return;
    }
    setConfirmChallenge(true);
  };

  const executeChallenge = async () => {
    setConfirmChallenge(false);
    if (!game) return;

    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "challenge" }),
      });
      const data = (await res.json()) as { game?: ClientGameView; notice?: string; error?: string };
      if (data.game) {
        const nextMy = data.game.viewerSeat === 1 ? data.game.playerTwo : data.game.playerOne;
        setGame(data.game);
        setLocalRack(applySavedRackOrder(gameId, nextMy.rack));
        setNotice(data.notice ?? null);
      } else if (data.error) {
        setNotice(data.error);
      }
    } catch {
      setNotice("Network error sending challenge.");
      void fetchGame(false);
    }
  };

  const handleResign = async () => {
    if (!confirmResign) {
      setOptionsOpen(false);
      setConfirmResign(true);
      return;
    }
    setConfirmResign(false);
    setOptionsOpen(false);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resign" }),
      });
      const data = (await res.json()) as { game?: ClientGameView; notice?: string };
      if (data.game) {
        setGame(data.game);
        setNotice(data.notice ?? null);
      }
    } catch {
      setNotice("Network error resigning match.");
    }
  };

  const handleAbort = async () => {
    setOptionsOpen(false);
    setShortcutsOpen(false);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "abort" }),
      });
      const data = (await res.json()) as { game?: ClientGameView; notice?: string; error?: string };
      if (data.game) {
        setGame(data.game);
      }
      if (data.notice) setNotice(data.notice);
      else if (data.error) setNotice(data.error);
    } catch {
      setNotice("Network error sending abort.");
    }
  };

  const handleJoinInviteAsGuest = async () => {
    setJoiningAsGuest(true);
    const guestRes = await ensureGuestSession();
    setJoiningAsGuest(false);
    if (!guestRes.ok) {
      openAuthModal("signup");
      return;
    }
    window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: guestRes.data.user }));
    await fetchGame(true);
  };

  const handleRematch = async () => {
    if (!game) return;
    // In a Vegas bout the next official game is created by the bout itself,
    // so "continue" goes back to the bout centre instead of starting an
    // off-the-books friendly rematch.
    if (game.boutMeta) {
      router.push(`/vegas/bout/${game.boutMeta.boutId}`);
      return;
    }
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rematchFromGameId: game.id,
        }),
      });
      const data = (await res.json()) as { gameId?: string; error?: string };
      if (data.gameId) router.push(`/game/${data.gameId}`);
      else if (data.error) setNotice(data.error);
    } catch {
      setNotice("Could not create rematch.");
    }
  };

  const nextLadderBot = useMemo(() => {
    if (!game || game.mode !== "bot" || game.status !== "done" || game.winnerIndex !== mySeat) {
      return null;
    }
    const botId = oppPlayer?.botId;
    if (!botId) return null;
    // Santa belongs to his own event, not the practice ladder.
    const ladder = KOALA_BOTS.filter((bot) => bot.id !== "santa");
    const idx = ladder.findIndex((b) => b.id === botId);
    if (idx === -1 || idx + 1 >= ladder.length) return null;
    return ladder[idx + 1];
  }, [game, mySeat, oppPlayer?.botId]);

  const handleChallengeNextBot = async () => {
    if (!game || !nextLadderBot) return;
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "bot",
          botId: nextLadderBot.id,
          dictionary: game.dictionary,
          minutesPerSide: game.minutesPerSide,
          incrementSec: game.incrementSec ?? 0,
          overtimeMaxSec: game.overtimeMaxSec ?? OVERTIME_MAX_SEC,
          challengeRule: game.challengeRule,
        }),
      });
      const data = (await res.json()) as { gameId?: string; error?: string };
      if (data.gameId) router.push(`/game/${data.gameId}`);
      else if (data.error) setNotice(data.error);
    } catch {
      setNotice("Could not start next bot match.");
    }
  };

  const handleSendPlayerChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    const text = chatText.trim();
    setChatText("");
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "player_chat", text }),
      });
      if (!res.ok) {
        setChatText(text);
        return;
      }
      const data = (await res.json()) as { game?: ClientGameView };
      if (data.game) setGame(data.game);
    } catch {
      setChatText(text);
    }
  };

  const totalMovesPre = game?.moves.length ?? 0;
  const curPlyPre = viewPly === null ? totalMovesPre : viewPly;
  // Move actually made at this ply (for comparing against analyzer suggestions); fall back to last move at game end.
  // NOTE: must run before any early return so the hook count stays stable (React error #310).
  const playedMove = useMemo<AnalyzedTurnMove | null>(() => {
    if (totalMovesPre === 0 || !game) return null;
    const mv = game.moves[curPlyPre] ?? game.moves[curPlyPre - 1] ?? null;
    return mv ? toAnalyzedTurnMove(mv) : null;
  }, [game, curPlyPre, totalMovesPre]);

  const realtimeWatcher = (
    <GameRevisionWatcher gameId={gameId} onChange={() => void fetchGame(false)} />
  );

  const jumpToPly = useCallback(
    (ply: number) => {
      const max = game?.moves.length ?? 0;
      setViewPly(Math.max(0, Math.min(ply, max)));
      requestAnimationFrame(() => {
        boardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    },
    [game?.moves.length],
  );

  if (!game || !myPlayer || !oppPlayer) {
    if (authGateMsg) {
      return (
        <AppShell active="play" compact lockDesktopHeight focus>
          {realtimeWatcher}
          <div className="flex h-full items-center justify-center px-4">
            <div className="w-full max-w-[440px] rounded-[20px] border border-line-strong bg-surface p-6 text-center shadow-float">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-gold/15 text-gold-ink">
                <StarSquareIcon size={24} />
              </div>
              <h2
                className="mt-4 text-lg font-bold text-ink"
                style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
              >
                Account required to play
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {authGateMsg} Guests can watch any live game and use the position Analyzer, while playing requires a Koala account.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {isInviteJoin && (
                  <button
                    type="button"
                    disabled={joiningAsGuest}
                    onClick={() => void handleJoinInviteAsGuest()}
                    className="koala-btn-emerald cursor-pointer rounded-[10px] px-4 py-2 text-xs font-extrabold disabled:opacity-60"
                  >
                    {joiningAsGuest ? "Joining…" : "Join as Guest"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAuthModal("signup")}
                  className="koala-btn-amber cursor-pointer rounded-[10px] px-4 py-2 text-xs font-extrabold"
                >
                  Create account
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal("signin")}
                  className="koala-btn-slate cursor-pointer rounded-[10px] px-4 py-2 text-xs font-bold"
                >
                  Sign in
                </button>
              </div>
              <Link
                href={`/watch/${encodeURIComponent(gameId)}`}
                className="mt-3 inline-block text-xs font-bold text-emerald-ink hover:underline"
              >
                Watch this table instead
              </Link>
            </div>
          </div>
        </AppShell>
      );
    }

    return (
      <AppShell active="play" compact lockDesktopHeight focus>
        {realtimeWatcher}
        <SkeletonRoomInner />
      </AppShell>
    );
  }

  const playLabel = armedConfirm
    ? "Confirm?"
    : prefs.showLiveWordCheck &&
        liveEval?.ok &&
        drafted.length > 0 &&
        liveEval.tiles === drafted.length
      ? `Play (+${liveEval.score})`
      : "Play";
  const totalMoves = game.moves.length;
  const curPly = viewPly === null ? totalMoves : viewPly;
  const postGameAnalysis = game.status === "done" && analyzing;
  const compareActive = analyzing ? koachCompareActive : null;
  const handleShowKoachMoment = (moment: KoachKeyMoment) => {
    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
    showKoachMoment(moment);
    requestAnimationFrame(() => {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };
  // From the post-game card: enter review mode, then land on the exact turn.
  const handleShowPostGameMoment = (moment: KoachKeyMoment) => {
    closeKoachCompare();
    setAnalyzing(true);
    handleShowKoachMoment(moment);
  };
  const handleCandHover = (idx: number | null) => {
    if (idx !== null) closeKoachCompare();
    setHoveredCandIdx(idx);
  };
  const handleCandSelect = (idx: number) => {
    closeKoachCompare();
    handleSelectCandidate(idx);
  };
  const candidateGhostIdx = hoveredCandIdx ?? pinnedCandIdx;
  const analyzerGhostActive =
    analyzing && candidateGhostIdx !== null && !!analysisCandidates[candidateGhostIdx];
  const boardGhost = analyzerGhostActive
    ? activeGhostBoard
    : compareActive
      ? (koachOverlay?.ghostBoard ?? {})
      : {};
  const bestCompareMode = compareActive?.mode === "best";
  const centerWidthClass = compareActive
    ? "lg:w-[min(100%,calc(100dvh-224px))]"
    : "lg:w-[min(100%,calc(100dvh-180px))]";
  const displayedRack: (RackTile | null)[] = replayState
    ? replayState.rackTiles
    : buildRackSlots(localRack, drafted);
  const displayedP1Score = replayState ? replayState.p1Score : game.playerOne.score;
  const displayedP2Score = replayState ? replayState.p2Score : game.playerTwo.score;
  const orderedHudSeats: {
    seat: 0 | 1;
    player: ClientGameView["playerOne"];
    score: number;
    isSelf: boolean;
    turnOrderLabel: string;
  }[] = [
    {
      seat: 0,
      player: game.playerOne,
      score: displayedP1Score,
      isSelf: mySeat === 0,
      turnOrderLabel: "1st",
    },
    {
      seat: 1,
      player: game.playerTwo,
      score: displayedP2Score,
      isSelf: mySeat === 1,
      turnOrderLabel: "2nd",
    },
  ];

  const openPlayerPeek = (pl: PlayerLike, isSelf = false) => {
    if (pl.botId || !pl.handle || pl.handle.toLowerCase().startsWith("guest_")) return;
    setPeekPlayer({
      handle: pl.handle,
      name: pl.name,
      avatarUrl: pl.avatarUrl,
      countryCode: pl.countryCode,
      highestBadgeId: pl.highestBadgeId,
      isFoundingPlayer: pl.isFoundingPlayer,
      rating: pl.rating,
      isSelf,
    });
  };

  const startAnalyzeMode = () => {
    closeKoachCompare();
    setAnalyzing(true);
    setViewPly(totalMoves > 0 && myPlayer.rack.length === 0 ? totalMoves - 1 : totalMoves);
  };
  const exitAnalyzeMode = () => {
    closeKoachCompare();
    setAnalyzing(false);
    setViewPly(null);
    lastAnalyzedKeyRef.current = "";
    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
  };

  return (
    <AppShell active="play" compact lockDesktopHeight focus>
      {realtimeWatcher}
      <div className="h-full overflow-y-auto lg:overflow-hidden">
        <main className="mx-auto grid w-full max-w-[1280px] lg:max-w-[1440px] grid-cols-1 gap-4 p-4 lg:h-full lg:min-h-0 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-5 lg:p-5">
          {/* ================= LEFT COLUMN (Desktop): Back + Players/Chat/Notes ================= */}
          <aside className="hidden flex-col gap-3 lg:col-span-3 lg:flex lg:min-h-0 lg:overflow-y-auto">
            <Link
              href={
                game.boutMeta
                  ? `/vegas/bout/${game.boutMeta.boutId}`
                  : game.tournamentMeta
                    ? `/tournaments/${game.tournamentMeta.slug}`
                    : "/play"
              }
              className="flex shrink-0 items-center justify-between rounded-[16px] border border-line bg-surface px-4 py-3 text-[12.5px] font-bold text-ink transition hover:bg-surface-3"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <ArrowTileIcon size={15} direction="left" />
                <span className="truncate">
                  {game.boutMeta
                    ? "Back to bout"
                    : game.tournamentMeta
                      ? `Back to ${game.tournamentMeta.name}`
                      : "Back to lobby"}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {game.boutMeta || game.vegasScoring ? (
                  <span className="rounded-full bg-[#F1D100] px-2 py-0.5 text-[9px] font-extrabold tracking-[0.12em] whitespace-nowrap text-black">
                    {game.boutMeta ? "VEGAS BOUT" : "VEGAS SCORING"}
                  </span>
                ) : null}
                <span className="text-[11px] font-semibold whitespace-nowrap text-muted-2">
                  {game.boutMeta
                    ? `Game ${game.boutMeta.gameNumber} · ${game.dictionary}`
                    : game.tournamentMeta
                      ? `Round ${game.tournamentMeta.roundNumber} · Table ${game.tournamentMeta.tableNumber}`
                      : game.dictionary}
                </span>
              </span>
            </Link>

            {game.boutMeta ? (
              <BoutGamePanel boutId={game.boutMeta.boutId} gameNumber={game.boutMeta.gameNumber} />
            ) : null}

            {game.activeViewers && game.activeViewers.length > 0 ? (
              <WatchingNow
                viewers={game.activeViewers}
                count={game.viewerCount}
              />
            ) : null}

            {prefs.musicEnabled && <SpotifyMusicPanel uri={prefs.musicPlaylistUri} />}

            {!postGameAnalysis && (
            <div className="flex min-h-0 flex-1 flex-col rounded-[16px] border border-line bg-surface">
              <div className="grid shrink-0 grid-cols-3 border-b border-line text-[12.5px] font-bold">
                {(["players", "chat", "notes"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLeftTab(t)}
                    className={`cursor-pointer border-b-2 py-3 capitalize transition ${
                      leftTab === t
                        ? "border-ink/40 text-ink"
                        : "border-transparent text-muted-2 hover:text-ink"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {leftTab === "players" && (
                <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
                  {orderedHudSeats.map(({ seat, player: pl, isSelf, turnOrderLabel }) => (
                    <div
                      key={`${pl.handle}-${seat}`}
                      className="flex items-center justify-between rounded-[11px] bg-surface-2 p-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-ink">
                          <HudSeatIdentity
                            player={pl}
                            turnOrderLabel={turnOrderLabel}
                            avatarSize={32}
                            showTurnChip
                            onNameClick={
                              !pl.botId && !pl.handle.toLowerCase().startsWith("guest_")
                                ? () => openPlayerPeek(pl, isSelf)
                                : undefined
                            }
                          />
                        </div>
                        <div className="mt-1 text-[11px] tabular-nums text-muted">
                          @{pl.handle} · {pl.rating}
                        </div>
                      </div>
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald" />
                    </div>
                  ))}
                  <p className="pt-1 text-[11px] text-muted-2">
                    Crowd comments are strictly isolated from active players.
                  </p>
                </div>
              )}

              {leftTab === "chat" && (
                <div className="flex min-h-0 flex-1 flex-col justify-between p-4">
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
                    <div className="text-xs font-bold text-ink">
                      {myPlayer.name} vs {oppPlayer.name}
                    </div>
                    <p className="text-[11px] text-muted-2">
                      Private table chat. Spectators cannot see this feed.
                    </p>
                    {game.playerChat.length === 0 ? (
                      <div className="rounded-[10px] border border-dashed border-line-strong bg-surface-2 px-3 py-4 text-center">
                        <p className="text-xs font-bold text-ink">No messages yet.</p>
                        <p className="mt-0.5 text-[11px] text-muted-2">
                          Say hello to {oppPlayer.name} below.
                        </p>
                      </div>
                    ) : null}
                    {game.playerChat.map((c) => (
                      <div key={c.id} className="rounded-[10px] bg-surface-2 px-3 py-2 text-xs">
                        <span className="font-bold text-ink">{c.sender}</span>
                        {c.isFoundingPlayer && <FoundingBadge size={14} />}
                        {c.highestBadgeId && <BadgeMedal badgeId={c.highestBadgeId} size={14} />}
                        <span className="text-ink-2">: {c.text}</span>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendPlayerChat} className="mt-3 flex gap-1.5 pt-2">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Message opponent..."
                      className="min-w-0 flex-1 rounded-[10px] border border-line-strong bg-rail px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="koala-btn-amber cursor-pointer rounded-[10px] px-3 py-2 text-xs font-extrabold"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}

              {leftTab === "notes" && (
                <div className="flex min-h-0 flex-1 flex-col p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                    <span>Private notepad</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotes("");
                        window.localStorage.removeItem(`koala-notes-${gameId}`);
                      }}
                      className="cursor-pointer font-bold hover:text-ink"
                    >
                      Clear
                    </button>
                  </div>
                  <textarea
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      const val = e.target.value;
                      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current);
                      notesSaveTimerRef.current = setTimeout(() => {
                        try { window.localStorage.setItem(`koala-notes-${gameId}`, val); } catch { /* quota */ }
                      }, 400);
                    }}
                    placeholder="Track anagrams, racks, or setups..."
                    className="flex-1 resize-none rounded-[10px] border border-line bg-rail p-3 text-xs text-ink placeholder:text-faint focus:border-gold focus:outline-none"
                  />
                </div>
              )}
            </div>
            )}

            {/* Post-game analysis lives in the (otherwise empty) left rail on
                desktop so it is visible without scrolling past the board. */}
            <div className="order-first flex shrink-0 flex-col gap-3">
            {game.status === "done" && !analyzing && !game.boutMeta && (
              <KoachPostGame
                gameId={game.id}
                analysis={koachBySeat[activeKoachSeat] ?? null}
                loading={koachLoading}
                error={koachError}
                eligible={koachEligible}
                onShowMoment={handleShowPostGameMoment}
                savedLeaksCount={koachLeaksSaved}
              />
            )}

            {game.status === "done" && analyzing && (
              <>
                <AnalyzerCard
                  candidates={analysisCandidates}
                  loading={analysisLoading}
                  hoveredIdx={hoveredCandIdx}
                  pinnedIdx={pinnedCandIdx}
                  playedMove={playedMove}
                  deepMode={deepAnalysis}
                  simIterations={analysisMeta.simIterations}
                  endgameSolved={analysisMeta.endgameSolved}
                  onToggleDeep={() => setDeepAnalysis((v) => !v)}
                  onHover={handleCandHover}
                  onSelect={handleCandSelect}
                />
                <KoachCard
                  gameId={game.id}
                  analysis={koachBySeat[activeKoachSeat] ?? null}
                  loading={koachLoading}
                  error={koachError}
                  eligible={koachEligible}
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
          </aside>

          {/* ================= CENTER COLUMN: Mobile Top HUD -> Board -> Rack -> Action Bar ================= */}
          <section className="flex min-h-0 flex-col items-center justify-start lg:col-span-6 lg:min-h-0 lg:justify-start lg:overflow-y-auto">
            {(isOffline || syncDegraded) && (
              <div className="mb-2 flex w-full max-w-[540px] lg:max-w-[720px] items-center justify-center gap-2 rounded-[10px] border border-crimson/40 bg-crimson/15 px-3 py-1.5 text-center text-[11px] font-bold text-crimson-ink lg:w-[min(100%,calc(100dvh-180px))]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-crimson" />
                <span>
                  {isOffline ? "You appear offline — reconnecting…" : "Reconnecting to live table…"}
                </span>
              </div>
            )}

            {pausedForReady && (
              <div className="mb-2 w-full max-w-[540px] lg:max-w-[720px] rounded-[10px] border border-sky/35 bg-sky/10 px-3 py-1.5 text-center text-[11px] font-bold text-sky-ink lg:w-[min(100%,calc(100dvh-180px))]">
                Waiting for both players to load — Turn 1 clock starts automatically once ready.
              </div>
            )}

            {game.status === "live" &&
              game.abortRequestedBy !== undefined &&
              game.abortRequestedBy !== mySeat && (
                <div className="mb-2 flex w-full max-w-[540px] lg:max-w-[720px] flex-wrap items-center justify-between gap-2 rounded-[11px] border border-gold/45 bg-gold/10 px-3.5 py-2 text-xs lg:w-[min(100%,calc(100dvh-180px))]">
                  <span className="font-bold text-gold-ink">
                    {oppPlayer.name} offered to abort the match.
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleAbort()}
                    className="koala-btn-amber cursor-pointer rounded-[8px] px-3 py-1 text-[11px] font-extrabold"
                  >
                    Accept Abort
                  </button>
                </div>
              )}

            {/* MOBILE TOP HUD (Turn-order: 1st player Left, 2nd player Right) */}
            <div className="mb-3 grid w-full max-w-[540px] lg:max-w-[720px] grid-cols-2 gap-3 tabular-nums lg:hidden">
              {orderedHudSeats.map(({ seat, player: pl, score, isSelf, turnOrderLabel }) => {
                const isTurn = game.status === "live" && game.turnIndex === seat;
                const activeBorder = isSelf
                  ? "border-emerald bg-emerald/10"
                  : "border-sky bg-sky/10";
                const scoreTone = isSelf
                  ? "bg-emerald/15 text-emerald-ink"
                  : "bg-sky/15 text-sky-ink";
                const spread =
                  score - (seat === 0 ? game.playerTwo.score : game.playerOne.score);
                const spreadText =
                  spread === 0
                    ? "Level"
                    : spread > 0
                      ? `Spread +${spread}`
                      : `Spread −${Math.abs(spread)}`;
                const spreadOpen = spreadSeat === seat;
                return (
                  <div
                    key={`mhud-${seat}`}
                    className={`flex flex-col justify-between rounded-[14px] border p-3 ${
                      isTurn ? activeBorder : "border-line bg-surface"
                    }`}
                  >
                    <div>
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1 text-[12px] font-bold leading-snug text-ink">
                          <HudSeatIdentity
                            player={pl}
                            avatarSize={24}
                            onNameClick={
                              !pl.botId && !pl.handle.toLowerCase().startsWith("guest_")
                                ? () => openPlayerPeek(pl, isSelf)
                                : undefined
                            }
                          />
                        </div>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                        {isTurn && !isSelf && game.isBotThinking ? (
                          <>
                            <span className="animate-live-breath h-1.5 w-1.5 shrink-0 rounded-full bg-sky" />
                            <span className="font-bold text-sky-ink">Thinking…</span>
                          </>
                        ) : (
                          <span>
                            {turnOrderLabel} · {pl.rating}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => setSpreadSeat((s) => (s === seat ? null : seat))}
                        aria-label={`${pl.name} score ${score}. ${spreadText}`}
                        aria-expanded={spreadOpen}
                        className={`group relative flex h-7 w-full cursor-pointer items-center justify-center rounded-[7px] text-sm font-extrabold tabular-nums ring-1 ring-black/10 transition hover:ring-2 hover:ring-gold-ink/70 focus-visible:ring-2 focus-visible:ring-gold-ink focus-visible:outline-none ${scoreTone}`}
                      >
                        <span
                          aria-hidden
                          className={`pointer-events-none absolute -top-6 left-1/2 z-20 -translate-x-1/2 rounded-full bg-[#2a1e05] px-1.5 py-0.5 text-[9.5px] font-extrabold whitespace-nowrap text-[#eecf7d] tabular-nums shadow-md transition ${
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
                        isActive={isTurn && !pausedForReady}
                        compact
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {game.activeViewers && game.activeViewers.length > 0 ? (
              <WatchingNow
                viewers={game.activeViewers}
                count={game.viewerCount}
                compact
                className="mb-3 w-full max-w-[540px] lg:max-w-[720px] lg:hidden"
              />
            ) : null}

            {!game.boutMeta && seriesStats &&
              (seriesStats.totalGames > 0 ||
                Boolean(game.seriesId) ||
                (game.seriesGameNumber ?? 1) > 1) && (
                <div className="mb-2 flex w-full max-w-[540px] lg:max-w-[720px] flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-[10px] border border-line bg-rail px-3 py-1.5 text-[11px] tabular-nums lg:hidden">
                  <span className="font-bold text-muted">
                    {game.seriesId || (game.seriesGameNumber ?? 1) > 1
                      ? `Series · Game ${game.seriesGameNumber ?? 1}`
                      : `H2H · ${seriesStats.totalGames} ${seriesStats.totalGames === 1 ? "game" : "games"}`}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-ink">
                    <span>{seriesStats.leftName}</span>
                    <span className="rounded-[5px] bg-gold/8 px-1.5 py-0.5 text-gold-ink">
                      {game.seriesId || (game.seriesGameNumber ?? 1) > 1
                        ? `${seriesStats.seriesLeftWins}–${seriesStats.seriesRightWins}`
                        : `${seriesStats.leftWins}–${seriesStats.rightWins}`}
                    </span>
                    <span>{seriesStats.rightName}</span>
                  </div>
                </div>
              )}

            {game.status === "waiting" && (
              <div className="mb-2 flex w-full max-w-[540px] lg:max-w-[720px] items-center justify-between gap-3 rounded-[12px] border border-gold/35 bg-gold/10 px-3.5 py-2 text-xs">
                <div className="min-w-0 flex-1 leading-snug">
                  <div className="font-bold text-gold-ink">Waiting for opponent</div>
                  <div className="mt-0.5 break-all text-[11px] font-medium text-gold-ink">
                    /game/{game.id}?join=1
                    {game.inviteToken ? `&invite=${game.inviteToken}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const path = `/game/${game.id}?join=1${game.inviteToken ? `&invite=${game.inviteToken}` : ""}`;
                    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
                    try {
                      await navigator.clipboard.writeText(url);
                      setInviteCopied(true);
                      setTimeout(() => setInviteCopied(false), 2000);
                    } catch {
                      // ignore clipboard denial
                    }
                  }}
                  className="koala-btn-amber shrink-0 cursor-pointer whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-[11px] font-extrabold"
                >
                  {inviteCopied ? "Copied!" : "Copy invite"}
                </button>
              </div>
            )}

            <div
              ref={boardRef}
              className={`relative w-full max-w-[540px] lg:max-w-[720px] ${centerWidthClass}`}
            >
              <LiveGameBoard
                board={mergedBoard}
                ghostBoard={boardGhost}
                ghostTone={compareActive && koachOverlay && !analyzerGhostActive ? "best" : "analyzer"}
                sharedBestKeys={compareActive && !analyzerGhostActive && koachOverlay ? koachOverlay.sharedKeys : []}
                conflictBoard={compareActive && !analyzerGhostActive && koachOverlay ? koachOverlay.conflictBoard : {}}
                lastWordKeys={
                  bestCompareMode
                    ? []
                    : replayState
                      ? replayState.lastWordKeys
                      : game.lastWordKeys
                }
                aimCell={canDraft ? aimCell : null}
                interactive={canDraft}
                flipped={boardFlipped}
                blindfold={blindfold}
                forceLastMoveHighlight={analyzing && viewPly !== null && !bestCompareMode}
                draftTitle="Click, or drag back to your rack, to withdraw this tile"
                onCellClick={handleCellClick}
                onTileDrop={handleBoardDrop}
                onDraftDragStart={(key, e) => {
                  e.dataTransfer.setData("koala-draft-key", key);
                }}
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
                        Math.min(totalMoves, (compareActive?.moment.ply ?? 0) + 1),
                      );
                    }
                    closeKoachCompare();
                  }}
                />
              </div>
            ) : null}

            {notice && (
              <div className="mt-1.5 w-full max-w-[540px] lg:max-w-[720px] rounded-[10px] bg-rail px-3 py-1.5 text-center text-[11px] font-bold leading-snug text-gold-ink ring-1 ring-line lg:w-[min(100%,calc(100dvh-180px))]">
                {notice}
              </div>
            )}

            {awaitingOutplay && (
              <div className="mt-1.5 w-full max-w-[540px] lg:max-w-[720px] rounded-[12px] bg-gold/[0.12] px-3.5 py-2.5 text-left text-[11.5px] leading-snug text-ink ring-1 ring-gold/40 lg:w-[min(100%,calc(100dvh-180px))]">
                <span className="font-extrabold">
                  {oppPlayer?.name ?? "Your opponent"} played their last tiles.
                </span>{" "}
                <span className="text-ink-2">
                  Pass to finish the game — or challenge the last play.
                </span>
              </div>
            )}

            {canDraft && !isMyTurn && (
              <div className="mt-1.5 w-full max-w-[540px] lg:max-w-[720px] rounded-[10px] bg-sky/20 px-3 py-1.5 text-center text-[11px] font-bold leading-snug text-sky-ink ring-1 ring-sky/30 lg:w-[min(100%,calc(100dvh-180px))]">
                Pre-move: place tiles now — press Play on your turn
                {drafted.length > 0 ? ` (${drafted.length} queued)` : ""}
              </div>
            )}

            {/* Woogles Rack Row: Recall (↓) + 7 Draggable Tiles + Shuffle (↻) */}
            <div className={`mt-2.5 flex w-full max-w-[540px] lg:max-w-[720px] items-center justify-between gap-2 ${centerWidthClass}`}>
              <button
                type="button"
                onClick={handleRecall}
                disabled={analyzing}
                aria-label="Recall all drafted tiles"
                title="Recall all drafted tiles (Esc / Down Arrow)"
                className="koala-btn-slate flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] disabled:opacity-40 sm:h-10 sm:w-10"
              >
                <ArrowTileIcon size={16} direction="down" />
              </button>

              <div
                className="grid min-w-0 flex-1 grid-cols-7 justify-items-center gap-1 sm:gap-1.5"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const draftKey = e.dataTransfer.getData("koala-draft-key");
                  if (!draftKey) return;
                  e.preventDefault();
                  const [dr, dc] = draftKey.split(",").map(Number);
                  if (Number.isFinite(dr) && Number.isFinite(dc)) recallDraftAt(dr, dc);
                }}
              >
                {displayedRack.map((tile, idx) => {
                  if (!tile) {
                    return (
                      <span
                        key={`rack-hole-${idx}`}
                        aria-hidden="true"
                        className="aspect-square w-full max-w-[44px] rounded-[10px] bg-wash/70"
                      />
                    );
                  }
                  const selected = tile.id === selectedRackId;
                  const dragging = rackDrag?.id === tile.id;
                  const dropTarget = !!rackDrag && rackDrag.id !== tile.id && rackDrag.over === idx;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      data-rack-index={idx}
                      draggable={canDraft}
                      onPointerDown={(e) => handleRackPointerDown(e, tile, idx)}
                      onPointerMove={handleRackPointerMove}
                      onPointerUp={finishRackPointerDrag}
                      onPointerCancel={finishRackPointerDrag}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("koala-rack-id", tile.id);
                        e.dataTransfer.setData("koala-rack-idx", String(idx));
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.stopPropagation();
                        const draftKey = e.dataTransfer.getData("koala-draft-key");
                        if (draftKey) {
                          const [dr, dc] = draftKey.split(",").map(Number);
                          if (Number.isFinite(dr) && Number.isFinite(dc)) recallDraftAt(dr, dc);
                          return;
                        }
                        const srcStr = e.dataTransfer.getData("koala-rack-idx");
                        if (srcStr !== "") {
                          const srcIdx = Number(srcStr);
                          if (!Number.isNaN(srcIdx) && srcIdx !== idx) {
                            handleReorderRack(srcIdx, idx);
                          }
                        }
                      }}
                      onClick={() => {
                        if (suppressRackClickRef.current) return;
                        if (canDraft && aimCell) {
                          placeRackTileAt(
                            tile,
                            aimCell.r,
                            aimCell.c,
                            undefined,
                            true,
                            aimCell.dir,
                          );
                          return;
                        }
                        playTactileCue("tile");
                        setSelectedRackId((prev) => (prev === tile.id ? null : tile.id));
                      }}
                      style={{ touchAction: canDraft ? "none" : "pan-y" }}
                      onContextMenu={(e) => e.preventDefault()}
                      title="Drag to reorder"
                      className={`${tileStyleClassName(
                        prefs.tileStyle,
                      )} relative flex aspect-square w-full max-w-[44px] select-none cursor-pointer items-center justify-center rounded-[10px] transition duration-150 ${
                        dragging
                          ? "z-10 scale-105 opacity-90 ring-2 ring-gold"
                          : dropTarget
                            ? "z-10 -translate-y-1 ring-2 ring-gold"
                            : selected
                              ? "-translate-y-1.5 ring-2 ring-gold"
                              : "hover:-translate-y-0.5"
                      }`}
                    >
                      <span className="text-sm font-extrabold leading-none sm:text-base">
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
                aria-label="Shuffle rack"
                title="Shuffle rack (Space / Up Arrow)"
                className="koala-btn-slate flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] sm:h-10 sm:w-10"
              >
                <ShuffleTileIcon size={16} />
              </button>
            </div>

            {canDraft && drafted.length > 0 && (
              <p className="mt-1 text-center text-[11px] font-semibold text-muted-2">
                Tap or drag a placed tile to take it back.
              </p>
            )}

            {/* Action Bar: Live Play controls OR Woogles-style Post-Game Result Card + Actions */}
            {game.status === "done" ? (
              <>
                <PostGameCard
                  game={game}
                  viewerSeat={mySeat}
                  newBadges={finishedGameBadges}
                  analyzing={analyzing}
                  curPly={curPly}
                  totalMoves={totalMoves}
                  exitHref={
                    game.boutMeta
                      ? `/vegas/bout/${game.boutMeta.boutId}`
                      : game.tournamentMeta
                        ? `/tournaments/${game.tournamentMeta.slug}`
                        : "/play"
                  }
                  exitLabel={
                    game.boutMeta
                      ? "Back to bout"
                      : game.tournamentMeta
                        ? "Return to room"
                        : "Exit"
                  }
                  onStartAnalyze={startAnalyzeMode}
                  onStepFirst={() => setViewPly(0)}
                  onStepPrev={() => setViewPly(Math.max(0, curPly - 1))}
                  onStepNext={() => setViewPly(Math.min(totalMoves, curPly + 1))}
                  onStepLast={() => setViewPly(totalMoves)}
                  onExitAnalyze={exitAnalyzeMode}
                  onRematch={
                    game.tournamentMeta ||
                    (seriesStats &&
                      isSantaSeriesId(game.seriesId) &&
                      Math.max(seriesStats.seriesLeftWins, seriesStats.seriesRightWins) >=
                        SANTA_SERIES_TARGET)
                      ? undefined
                      : handleRematch
                  }
                  rematchLabel={
                    game.boutMeta
                      ? "Continue bout →"
                      : isSantaSeriesId(game.seriesId)
                        ? "Next game →"
                        : game.mode !== "bot" && game.rematchGameId
                          ? "Accept Rematch →"
                          : "Rematch"
                  }
                  extraAction={
                    isSantaSeriesId(game.seriesId) ? (
                      <Link
                        href="/santa"
                        className="koala-btn-slate flex min-h-[38px] items-center justify-center whitespace-nowrap rounded-[10px] px-4 text-xs font-bold"
                      >
                        The twelve doors &rarr;
                      </Link>
                    ) : nextLadderBot ? (
                      <button
                        type="button"
                        onClick={handleChallengeNextBot}
                        className="koala-btn-slate flex min-h-[38px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[10px] px-4 text-xs font-bold"
                      >
                        Next: {nextLadderBot.name} &rarr;
                      </button>
                    ) : null
                  }
                />
                {!analyzing && (
                  <div className="flex w-full justify-center lg:hidden">
                    <KoachPostGame
                      gameId={game.id}
                      analysis={koachBySeat[activeKoachSeat] ?? null}
                      loading={koachLoading}
                      error={koachError}
                      eligible={koachEligible}
                      onShowMoment={handleShowPostGameMoment}
                      savedLeaksCount={koachLeaksSaved}
                    />
                  </div>
                )}
                {currentUser?.isGuest && (
                  <div className="mt-2 flex w-full max-w-[540px] lg:max-w-[720px] flex-col gap-2 rounded-[12px] border border-line bg-rail px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between lg:w-[min(100%,calc(100dvh-180px))]">
                    <span className="text-ink-3">
                      Playing as a guest — claim your handle to keep this game &amp; track ratings.
                    </span>
                    <button
                      type="button"
                      onClick={() => openAuthModal("signup")}
                      className="koala-btn-slate flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] px-3 text-[11px] font-bold sm:h-auto sm:py-1.5"
                    >
                      Claim account
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Desktop 5-Button Action Strip: Options | Pass | Challenge | Exchange | Play */}
                <div className="relative mt-2 hidden w-full max-w-[540px] lg:max-w-[720px] grid-cols-5 gap-2 lg:grid lg:w-[min(100%,calc(100dvh-180px))]">
              <div className="relative" ref={optionsRef}>
                <button
                  type="button"
                  onClick={() => setOptionsOpen((v) => !v)}
                  className="koala-btn-slate w-full cursor-pointer rounded-[11px] py-2 text-xs font-bold"
                >
                  Options
                </button>
                {optionsOpen && (
                  <div className="absolute bottom-full left-0 z-30 mb-2 w-48 overflow-hidden rounded-[12px] border border-line-strong bg-rail p-1 text-xs shadow-float">
                    <button
                      type="button"
                      onClick={() => {
                        setOptionsOpen(false);
                        setShortcutsOpen(true);
                      }}
                      className="w-full cursor-pointer rounded-[8px] px-3 py-2 text-left font-semibold text-ink hover:bg-surface-3"
                    >
                      Keyboard shortcuts
                    </button>
                    <div className="grid grid-cols-2 gap-1 px-1 py-1">
                      <button
                        type="button"
                        onClick={() => setBoardFlipped((v) => !v)}
                        aria-pressed={boardFlipped}
                        className={`min-h-[32px] cursor-pointer rounded-[7px] text-[11px] font-bold ${
                          boardFlipped
                            ? "bg-gold text-[#181715]"
                            : "bg-surface-3 text-ink-3 hover:text-ink"
                        }`}
                      >
                        Flip (6)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBlindfold((v) => !v)}
                        aria-pressed={blindfold}
                        className={`min-h-[32px] cursor-pointer rounded-[7px] text-[11px] font-bold ${
                          blindfold
                            ? "bg-gold text-[#181715]"
                            : "bg-surface-3 text-ink-3 hover:text-ink"
                        }`}
                      >
                        Blind (;)
                      </button>
                    </div>
                    {game.challengeRule === "void" && (
                      <button
                        type="button"
                        onClick={() => {
                          setOptionsOpen(false);
                          setWordCheckResult(null);
                          setWordCheckOpen(true);
                        }}
                        className="w-full cursor-pointer rounded-[8px] px-3 py-2 text-left font-semibold text-sky-ink hover:bg-surface-3"
                      >
                        Word check
                      </button>
                    )}
                    {notifPermission !== "granted" && notifPermission !== "unsupported" && (
                      <button
                        type="button"
                        onClick={() => {
                          setOptionsOpen(false);
                          void requestTurnNotifications();
                        }}
                        className="w-full cursor-pointer rounded-[8px] px-3 py-2 text-left font-semibold text-emerald-ink hover:bg-surface-3"
                      >
                        Enable turn alerts
                      </button>
                    )}
                    <Link
                      href="/settings"
                      onClick={() => setOptionsOpen(false)}
                      className="block w-full rounded-[8px] px-3 py-2 text-left font-semibold text-ink hover:bg-surface-3"
                    >
                      Board &amp; sound settings
                    </Link>
                    {!game.rated && game.status === "live" && isSeatedPlayer && (
                      <button
                        type="button"
                        onClick={() => void handleGiftTime()}
                        className="w-full cursor-pointer rounded-[8px] px-3 py-2 text-left font-bold text-sky-ink hover:bg-surface-3"
                      >
                        Gift opponent +15s
                      </button>
                    )}
                    {game.status === "live" &&
                      game.moves.filter((m) => m.kind === "play").length <= 6 && (
                        <button
                          type="button"
                          onClick={() => void handleAbort()}
                          className="w-full cursor-pointer rounded-[8px] px-3 py-2 text-left font-bold text-gold-ink hover:bg-surface-3"
                        >
                          {game.mode === "bot" ||
                          (game.mode !== "tournament" &&
                            game.moves.filter((m) => m.kind === "play").length < 2)
                            ? "Abort game"
                            : "Offer abort"}
                        </button>
                      )}
                    {game.status === "live" && (
                      confirmResign ? (
                        <div className="flex items-center gap-1.5 rounded-[8px] bg-crimson/10 px-3 py-2">
                          <span className="flex-1 text-xs font-semibold text-crimson-ink">Resign this game?</span>
                          <button
                            type="button"
                            onClick={() => void handleResign()}
                            className="cursor-pointer rounded-[6px] bg-crimson px-2 py-0.5 text-xs font-bold text-white"
                          >
                            Yes, resign
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResign(false)}
                            className="cursor-pointer text-[11px] text-muted hover:text-ink"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setConfirmResign(true); setOptionsOpen(false); }}
                          className="w-full cursor-pointer rounded-[8px] px-3 py-2 text-left font-bold text-crimson-ink hover:bg-surface-3"
                        >
                          Resign match
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!isMyTurn || submitting}
                onClick={handlePass}
                className={`koala-btn-slate cursor-pointer rounded-[11px] py-2 text-xs font-bold disabled:opacity-40 ${
                  awaitingOutplay ? "ring-2 ring-gold text-gold-ink" : ""
                }`}
              >
                {awaitingOutplay ? "Pass to finish" : "Pass"}
              </button>

              <button
                type="button"
                onClick={handleChallenge}
                disabled={!canChallenge}
                title={
                  canChallenge
                    ? "Challenge the opponent's last play"
                    : "No play available to challenge"
                }
                className="koala-btn-slate cursor-pointer rounded-[11px] py-2 text-xs font-bold disabled:opacity-40"
              >
                Challenge
              </button>

              <button
                type="button"
                disabled={!isMyTurn || game.bagCount < 7 || submitting || awaitingOutplay}
                onClick={() => {
                  setExchangeSelectedIds([]);
                  setExchangeOpen(true);
                }}
                className="koala-btn-slate cursor-pointer rounded-[11px] py-2 text-xs font-bold disabled:opacity-40"
              >
                Exchange
              </button>

              <button
                type="button"
                disabled={!isMyTurn || drafted.length === 0 || submitting || awaitingOutplay}
                onClick={() => void submitPlayMove()}
                className="koala-btn-amber cursor-pointer rounded-[11px] py-2 text-xs font-extrabold disabled:opacity-40"
              >
                {playLabel}
              </button>
            </div>

            {/* Mobile 3-Column Woogles Action Grid: [Options/Pass] | [Tall Play] | [Challenge/Exchange] */}
            <div className="mt-2.5 grid w-full max-w-[540px] lg:max-w-[720px] grid-cols-3 gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                className="koala-btn-slate cursor-pointer whitespace-nowrap rounded-[10px] px-2 py-2 text-xs font-bold"
              >
                Options
              </button>
              <button
                type="button"
                disabled={!isMyTurn || drafted.length === 0 || submitting || awaitingOutplay}
                onClick={() => void submitPlayMove()}
                className="koala-btn-amber row-span-2 flex cursor-pointer flex-col items-center justify-center rounded-[12px] px-2 py-2 text-sm font-extrabold leading-tight disabled:opacity-40"
              >
                {armedConfirm ? (
                  <span>Confirm?</span>
                ) : (
                  <>
                    <span>Play</span>
                    {prefs.showLiveWordCheck &&
                      liveEval?.ok &&
                      drafted.length > 0 &&
                      liveEval.tiles === drafted.length && (
                        <span className="mt-0.5 text-[11px] font-extrabold tabular-nums opacity-90">
                          +{liveEval.score}
                        </span>
                      )}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleChallenge}
                disabled={!canChallenge}
                title={
                  canChallenge
                    ? "Challenge the opponent's last play"
                    : "No play available to challenge"
                }
                className="koala-btn-slate cursor-pointer whitespace-nowrap rounded-[10px] px-2 py-2 text-xs font-bold disabled:opacity-40"
              >
                Challenge
              </button>

              <button
                type="button"
                disabled={!isMyTurn || submitting}
                onClick={handlePass}
                className={`koala-btn-slate cursor-pointer rounded-[10px] px-2 py-2 text-xs font-bold disabled:opacity-40 ${
                  awaitingOutplay
                    ? "ring-2 ring-gold text-gold-ink leading-tight"
                    : "whitespace-nowrap"
                }`}
              >
                {awaitingOutplay ? "Pass to finish" : "Pass"}
              </button>
              <button
                type="button"
                disabled={!isMyTurn || game.bagCount < 7 || submitting || awaitingOutplay}
                onClick={() => {
                  setExchangeSelectedIds([]);
                  setExchangeOpen(true);
                }}
                className="koala-btn-slate cursor-pointer whitespace-nowrap rounded-[10px] px-2 py-2 text-xs font-bold disabled:opacity-40"
              >
                Exchange
              </button>
            </div>
              </>
            )}
          </section>

          {/* ================= RIGHT COLUMN (Desktop) + MOBILE BELOW-BOARD DECK ================= */}
          <aside className="flex flex-col gap-2.5 lg:col-span-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            {!postGameAnalysis && (
            <div className="hidden shrink-0 lg:order-1 lg:block">
              <GameInfoStrip
                dictionary={game.dictionary}
                minutesPerSide={game.minutesPerSide}
                overtimeMaxSec={game.overtimeMaxSec}
                incrementSec={game.incrementSec}
                challengeRule={game.challengeRule}
                rated={game.rated}
                trailing={
                  game.status === "live" ? (
                    confirmResign ? (
                      <span className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => void handleResign()}
                          className="cursor-pointer font-bold text-crimson-ink hover:text-ink"
                        >
                          Confirm resign
                        </button>
                        <span className="text-muted">·</span>
                        <button
                          type="button"
                          onClick={() => setConfirmResign(false)}
                          className="cursor-pointer text-muted hover:text-ink"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResign(true)}
                        className="cursor-pointer text-[11px] font-semibold text-muted hover:text-ink"
                      >
                        Resign
                      </button>
                    )
                  ) : null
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
              />
            </div>

            {/* Mobile Bag + Back + Tabs */}
            <div className="rounded-[14px] border border-line bg-surface p-3.5 lg:hidden">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-xs font-bold tabular-nums text-ink">
                  {game.status === "done"
                    ? `${game.bagCount} tiles in bag`
                    : `${game.unseenCount} unseen (${game.bagCount} in bag)`}
                </span>
                <div className="flex shrink-0 items-center gap-0.5 rounded-[7px] bg-rail p-0.5">
                  {(
                    [
                      { id: "alpha", label: "A–Z" },
                      { id: "counts", label: "V/C" },
                      { id: "hidden", label: "Hide" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBagView(opt.id)}
                      aria-pressed={bagView === opt.id}
                      className={`min-h-[26px] cursor-pointer rounded-[5px] px-1.5 text-[11px] font-bold transition ${
                        bagView === opt.id
                          ? "bg-surface-4 text-ink"
                          : "text-muted-2 hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {bagView === "alpha" && (
                <div className="mt-2 grid grid-cols-9 gap-1">
                  {bagDisplay.groups.map((grp) => (
                    <div
                      key={grp[0]}
                      className="flex items-center justify-between gap-0.5 rounded-[5px] bg-surface-2 px-1 py-1 font-mono text-[11px] leading-none"
                    >
                      <span className="font-bold text-ink-2">{grp[0]}</span>
                      <span className="text-[11px] tabular-nums text-muted-2">{grp.length}</span>
                    </div>
                  ))}
                </div>
              )}
              {bagView === "counts" && (
                <div className="mt-2.5 overflow-hidden rounded-full bg-rail">
                  <div className="flex h-5 text-[11px] font-bold uppercase tabular-nums">
                    <div
                      className="flex items-center justify-center bg-sky/35 text-sky-ink"
                      style={{
                        width: `${Math.max(
                          24,
                          Math.round(
                            (bagDisplay.vowels / Math.max(1, game.unseenLetters.length)) * 100,
                          ),
                        )}%`,
                      }}
                    >
                      {bagDisplay.vowels}V
                    </div>
                    <div className="flex flex-1 items-center justify-center bg-surface-4 text-ink">
                      {bagDisplay.consonants}C
                    </div>
                    {bagDisplay.blanks > 0 && (
                      <div className="flex items-center justify-center bg-surface-3 px-2.5 text-ink-3">
                        {bagDisplay.blanks}?
                      </div>
                    )}
                  </div>
                </div>
              )}
              {bagView === "hidden" && (
                <p className="mt-2 text-[11px] text-muted-2">
                  Pool hidden — count {bagDisplay.count} still shown above.
                </p>
              )}
            </div>

            <Link
              href={
                game.boutMeta
                  ? `/vegas/bout/${game.boutMeta.boutId}`
                  : game.tournamentMeta
                    ? `/tournaments/${game.tournamentMeta.slug}`
                    : "/play"
              }
              className="flex items-center justify-center gap-2 rounded-[14px] border border-line bg-surface py-3 text-[12.5px] font-bold text-ink lg:hidden"
            >
              <ArrowTileIcon size={14} direction="left" />
              <span>
                {game.boutMeta
                  ? "Back to bout"
                  : game.tournamentMeta
                    ? `Back to ${game.tournamentMeta.name}`
                    : "Back to lobby"}
              </span>
            </Link>

            {game.boutMeta ? (
              <div className="lg:hidden">
                <BoutGamePanel boutId={game.boutMeta.boutId} gameNumber={game.boutMeta.gameNumber} />
              </div>
            ) : null}

            {/* Mobile analyzer sits above the turns/chat tabs once Analyze is triggered to cut scrolling. */}
            {game.status === "done" && analyzing && (
              <div className="space-y-2.5 lg:hidden">
                <AnalyzerCard
                  candidates={analysisCandidates}
                  loading={analysisLoading}
                  hoveredIdx={hoveredCandIdx}
                  pinnedIdx={pinnedCandIdx}
                  playedMove={playedMove}
                  deepMode={deepAnalysis}
                  simIterations={analysisMeta.simIterations}
                  endgameSolved={analysisMeta.endgameSolved}
                  onToggleDeep={() => setDeepAnalysis((v) => !v)}
                  onHover={handleCandHover}
                  onSelect={handleCandSelect}
                />
                <KoachCard
                  gameId={game.id}
                  analysis={koachBySeat[activeKoachSeat] ?? null}
                  loading={koachLoading}
                  error={koachError}
                  eligible={koachEligible}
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

            <div className="rounded-[14px] border border-line bg-surface p-3 lg:hidden">
              <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-rail p-1 text-[11px] font-bold">
                {(
                  [
                    { id: "moves", label: "Moves" },
                    { id: "chat", label: `Chat (${game.playerChat.length})` },
                    { id: "notes", label: "Notes" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMobileTab(t.id);
                      if (t.id === "chat") setUnreadChat(false);
                    }}
                    className={`cursor-pointer whitespace-nowrap rounded-[8px] px-1 py-1.5 ${
                      mobileTab === t.id ? "bg-surface-4 text-ink" : "text-muted-2"
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.id === "chat" && unreadChat && (
                      <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-gold" />
                    )}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                {mobileTab === "moves" && (
                  <div>
                    <div className="mb-2 flex items-center justify-between border-b border-line px-1 pb-2">
                      <span className="text-xs font-bold text-ink">
                        {analyzing && replayState
                          ? `Turn ${replayState.ply} of ${totalMoves}`
                          : `Turn ${game.turnCount}`}
                      </span>
                      <div className="flex items-center gap-2.5 text-[11px] font-bold">
                        <button
                          type="button"
                          aria-pressed={detailedLog}
                          onClick={() => setDetailedLog((v) => !v)}
                          className="cursor-pointer text-sky-ink hover:underline"
                        >
                          {detailedLog ? "Detailed" : "Compact"}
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
                        overtimeMaxSec={game.overtimeMaxSec}
                        analyzing={analyzing}
                        curPly={curPly}
                        interactive={game.status === "done"}
                        autoScroll
                        onSelectMove={(ply) => {
                          setAnalyzing(true);
                          setViewPly(ply);
                        }}
                      />
                    </div>
                  </div>
                )}
                {mobileTab === "chat" && (
                  <div className="flex flex-col gap-2.5">
                    {prefs.musicEnabled && (
                      <SpotifyMusicPanel uri={prefs.musicPlaylistUri} />
                    )}
                    <div ref={mobileChatRef} className="max-h-52 space-y-2 overflow-y-auto pr-0.5">
                      {game.playerChat.length === 0 ? (
                        <p className="rounded-[10px] bg-surface-2 p-3 text-center text-xs text-muted">
                          No messages yet — say hi to {oppPlayer.name}.
                        </p>
                      ) : (
                        game.playerChat.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-[11px] border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <PlayerAvatar src={c.avatarUrl} name={c.sender} size={18} />
                                <span className="font-bold text-ink">{c.sender}</span>
                                {c.isFoundingPlayer && <FoundingBadge size={14} />}
                                {c.highestBadgeId && (
                                  <BadgeMedal badgeId={c.highestBadgeId} size={14} />
                                )}
                              </div>
                              <span className="text-[11px] text-muted-2">{c.time}</span>
                            </div>
                            <p className="mt-1 text-ink-2">{c.text}</p>
                          </div>
                        ))
                      )}
                    </div>
                    <form
                      onSubmit={handleSendPlayerChat}
                      className="flex items-center gap-2 border-t border-line pt-2"
                    >
                      <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder={`Message ${oppPlayer.name}...`}
                        className="min-w-0 flex-1 rounded-[10px] border border-line-strong bg-rail px-3.5 py-2 text-xs text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="koala-btn-amber shrink-0 cursor-pointer rounded-[10px] px-4 py-2 text-xs font-extrabold"
                      >
                        Send
                      </button>
                    </form>
                  </div>
                )}
                {mobileTab === "notes" && (
                  <textarea
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      const val = e.target.value;
                      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current);
                      notesSaveTimerRef.current = setTimeout(() => {
                        try { window.localStorage.setItem(`koala-notes-${gameId}`, val); } catch { /* quota */ }
                      }, 400);
                    }}
                    placeholder="Track words or racks..."
                    className="h-28 w-full resize-none rounded-[10px] border border-line bg-rail p-2.5 text-xs text-ink"
                  />
                )}
              </div>
            </div>

            {/* Desktop: Detailed Turn Log (Woogles Hooked Notation + Rack + Clock) */}
            {!postGameAnalysis && (
            <div className="hidden min-h-[180px] flex-1 flex-col rounded-[14px] border border-line bg-surface lg:order-3 lg:flex">
              <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
                <span className="text-xs font-bold text-ink">
                  {analyzing && replayState ? `Turn ${replayState.ply} of ${totalMoves}` : `Turn ${game.turnCount}`}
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
                className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden p-3 tabular-nums"
                style={{ scrollbarGutter: "stable" }}
              >
                <MoveLogList
                  moves={game.moves}
                  detailed={detailedLog}
                  overtimeMaxSec={game.overtimeMaxSec}
                  analyzing={analyzing}
                  curPly={curPly}
                  interactive={game.status === "done"}
                  autoScroll
                  onSelectMove={(ply) => {
                    setAnalyzing(true);
                    setViewPly(ply);
                  }}
                />
              </div>
            </div>
            )}

            {/* Desktop: Unseen Tile Bag Tracker */}
            {!postGameAnalysis && (
            <div className="hidden shrink-0 rounded-[14px] border border-line bg-surface p-3.5 lg:order-4 lg:block">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-xs font-bold tabular-nums text-ink">
                  {game.status === "done"
                    ? `${game.bagCount} tiles in bag`
                    : `${game.unseenCount} unseen`}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-[11px] font-medium tabular-nums text-muted">
                    {game.bagCount} bag · {oppPlayer.rackCount} opp
                  </span>
                  <div className="flex items-center gap-0.5 rounded-[7px] bg-rail p-0.5">
                    {(
                      [
                        { id: "alpha", label: "A–Z" },
                        { id: "counts", label: "V/C" },
                        { id: "hidden", label: "Hide" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBagView(opt.id)}
                        aria-pressed={bagView === opt.id}
                        className={`min-h-[24px] cursor-pointer rounded-[5px] px-1.5 text-[11px] font-bold transition ${
                          bagView === opt.id
                            ? "bg-surface-4 text-ink"
                            : "text-muted-2 hover:text-ink"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {bagView === "alpha" && (
                <div className="mt-2 grid grid-cols-9 gap-1">
                  {bagDisplay.groups.map((grp) => (
                    <div
                      key={grp[0]}
                      className="flex items-center justify-between gap-0.5 rounded-[5px] bg-surface-2 px-1 py-0.5 font-mono text-[11px] leading-none"
                    >
                      <span className="font-bold text-ink-2">{grp[0]}</span>
                      <span className="text-[11px] tabular-nums text-muted-2">{grp.length}</span>
                    </div>
                  ))}
                </div>
              )}

              {bagView === "counts" && (
                <div className="mt-2.5 overflow-hidden rounded-full bg-rail">
                  <div className="flex h-5 text-[11px] font-bold uppercase tabular-nums">
                    <div
                      className="flex min-w-0 items-center justify-center overflow-hidden whitespace-nowrap bg-sky/35 text-sky-ink"
                      style={{
                        width: `${Math.max(
                          24,
                          Math.round(
                            (bagDisplay.vowels / Math.max(1, game.unseenLetters.length)) * 100,
                          ),
                        )}%`,
                      }}
                    >
                      {bagDisplay.vowels} vowels
                    </div>
                    <div className="flex min-w-0 flex-1 items-center justify-center overflow-hidden whitespace-nowrap bg-surface-4 text-ink">
                      {bagDisplay.consonants} consonants
                    </div>
                    {bagDisplay.blanks > 0 && (
                      <div className="flex shrink-0 items-center justify-center whitespace-nowrap bg-surface-3 px-1.5 text-ink-3">
                        {bagDisplay.blanks}?
                      </div>
                    )}
                  </div>
                </div>
              )}

              {bagView === "hidden" && (
                <p className="mt-2 text-[11px] text-muted-2">
                  Pool hidden — {bagDisplay.count} unseen tiles still tracked.
                </p>
              )}
            </div>
            )}

            {/* Desktop: Series / Head-to-Head Scoreboard + Symmetrical HUD (Turn-order: 1st Top, 2nd Bottom) */}
            {!postGameAnalysis &&
              !game.boutMeta &&
              seriesStats &&
              (seriesStats.totalGames > 0 ||
                Boolean(game.seriesId) ||
                (game.seriesGameNumber ?? 1) > 1) && (
                <div className="hidden shrink-0 rounded-[16px] border border-line bg-rail px-4 py-3 text-xs tabular-nums lg:order-2 lg:block">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-muted-2">
                    <span>
                      {game.seriesId || (game.seriesGameNumber ?? 1) > 1
                        ? `Rematch Series · Game ${game.seriesGameNumber ?? 1}`
                        : "Head-to-Head"}
                    </span>
                    <span>
                      {seriesStats.totalGames} {seriesStats.totalGames === 1 ? "game" : "games"}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 font-extrabold text-ink">
                    <span className="min-w-0 break-words">{seriesStats.leftName}</span>
                    <span className="shrink-0 rounded-[7px] bg-gold/8 px-2 py-0.5 text-gold-ink">
                      {game.seriesId || (game.seriesGameNumber ?? 1) > 1
                        ? `${seriesStats.seriesLeftWins} – ${seriesStats.seriesRightWins}`
                        : `${seriesStats.leftWins} – ${seriesStats.rightWins}`}
                    </span>
                    <span className="min-w-0 break-words text-right">{seriesStats.rightName}</span>
                  </div>
                  {seriesStats.totalGames > 0 && (
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted-2">
                      <span>Avg {seriesStats.leftAvgScore}</span>
                      {(game.seriesId || (game.seriesGameNumber ?? 1) > 1) && (
                        <span>
                          All-time {seriesStats.leftWins}–{seriesStats.rightWins}
                          {seriesStats.draws > 0 ? `–${seriesStats.draws}` : ""}
                        </span>
                      )}
                      <span>Avg {seriesStats.rightAvgScore}</span>
                    </div>
                  )}
                </div>
              )}

            {postGameAnalysis ? (
              <div className="hidden shrink-0 grid-cols-2 gap-2 tabular-nums lg:order-2 lg:grid">
                {orderedHudSeats.map(({ seat, player: pl, score, isSelf }) => (
                  <div
                    key={`post-${seat}`}
                    className={`flex min-w-0 items-center gap-2 rounded-[12px] border px-2.5 py-2 ${
                      isSelf ? "border-emerald/40 bg-emerald/5" : "border-line bg-surface"
                    }`}
                  >
                    <PlayerAvatar src={pl.avatarUrl} name={pl.name} size={22} />
                    <div className="min-w-0 flex-1 leading-tight">
                      {!pl.botId && !pl.handle.toLowerCase().startsWith("guest_") ? (
                        <button
                          type="button"
                          onClick={() => openPlayerPeek(pl, isSelf)}
                          className="block max-w-full truncate text-left text-[11px] font-bold text-ink transition hover:text-gold-ink hover:underline"
                        >
                          {isSelf ? "You" : pl.name}
                        </button>
                      ) : (
                        <div className="truncate text-[11px] font-bold text-ink">
                          {isSelf ? "You" : pl.name}
                        </div>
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
            <div className="hidden shrink-0 space-y-2 tabular-nums lg:order-2 lg:block">
              {orderedHudSeats.map(({ seat, player: pl, score, isSelf, turnOrderLabel }) => {
                const isTurn = game.status === "live" && game.turnIndex === seat;
                const activeBorder = isSelf
                  ? "border-emerald bg-emerald/10"
                  : "border-sky bg-sky/10";
                const scoreTone = isSelf
                  ? "bg-emerald/15 text-emerald-ink"
                  : "bg-sky/15 text-sky-ink";
                const spread =
                  score - (seat === 0 ? game.playerTwo.score : game.playerOne.score);
                const spreadText =
                  spread === 0
                    ? "Level"
                    : spread > 0
                      ? `Spread +${spread}`
                      : `Spread −${Math.abs(spread)}`;
                const spreadOpen = spreadSeat === seat;
                return (
                  <div
                    key={`dhud-${seat}`}
                    className={`rounded-[16px] border p-4 transition ${
                      isTurn ? activeBorder : "border-line bg-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 leading-tight">
                        <div className="text-xs font-bold text-ink">
                          <HudSeatIdentity
                            player={pl}
                            turnOrderLabel={turnOrderLabel}
                            avatarSize={28}
                            showTurnChip
                            onNameClick={
                              !pl.botId && !pl.handle.toLowerCase().startsWith("guest_")
                                ? () => openPlayerPeek(pl, isSelf)
                                : undefined
                            }
                          />
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted">
                            {pl.rating} · @{pl.handle}
                            {isSelf ? (
                              <>
                                {" · "}
                                <Link href="/profile" className="font-semibold text-sky-ink hover:underline">
                                  View profile
                                </Link>
                              </>
                            ) : !pl.botId && !pl.handle.startsWith("guest_") ? (
                              <>
                                {" · "}
                                <Link
                                  href={`/u/${encodeURIComponent(pl.handle)}`}
                                  className="font-semibold text-sky-ink hover:underline"
                                >
                                  View profile
                                </Link>
                              </>
                            ) : null}
                          </div>
                      </div>
                      {isTurn && (
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                            isSelf ? "text-emerald-ink" : "text-sky-ink"
                          }`}
                        >
                          <span
                            className={`animate-live-breath h-2 w-2 rounded-full ${
                              isSelf ? "bg-emerald" : "bg-sky"
                            }`}
                          />
                          {!isSelf && game.isBotThinking && <span>Thinking…</span>}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                      <button
                        type="button"
                        onClick={() => setSpreadSeat((s) => (s === seat ? null : seat))}
                        aria-label={`${pl.name} score ${score}. ${spreadText}`}
                        aria-expanded={spreadOpen}
                        className={`group relative flex h-9 w-full cursor-pointer items-center justify-center rounded-[9px] text-base font-extrabold tabular-nums shadow-sm ring-1 ring-black/10 transition hover:ring-2 hover:ring-gold-ink/70 focus-visible:ring-2 focus-visible:ring-gold-ink focus-visible:outline-none ${scoreTone}`}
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
                        isActive={isTurn && !pausedForReady}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </aside>
        </main>

        {/* Void-rule dictionary word check */}
        {wordCheckOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
            onClick={() => setWordCheckOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Word check"
              className="w-full max-w-[360px] rounded-[20px] border border-line-strong bg-surface p-5 text-ink shadow-float"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink">Word check</h3>
                <button
                  type="button"
                  onClick={() => setWordCheckOpen(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] bg-surface-3"
                >
                  <PlusTileIcon size={14} className="rotate-45" />
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">
                Void rules only — validity is public, so look up any word before you play it.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleWordCheck();
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  autoFocus
                  value={wordCheckText}
                  onChange={(e) => setWordCheckText(e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 15))}
                  placeholder="e.g. QAT"
                  aria-label="Word to check"
                  className="min-h-[40px] flex-1 rounded-[10px] border border-line-strong bg-rail px-3 text-sm font-bold uppercase tracking-widest text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-faint focus:border-gold focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!wordCheckText.trim() || wordCheckLoading}
                  className="koala-btn-amber min-h-[40px] cursor-pointer rounded-[10px] px-3 text-xs font-extrabold disabled:opacity-40"
                >
                  {wordCheckLoading ? "…" : "Check"}
                </button>
              </form>
              {wordCheckResult && (
                <div
                  className={`mt-3 rounded-[10px] border px-3 py-2.5 text-xs font-semibold ${
                    wordCheckResult.valid
                      ? "border-emerald/40 bg-emerald/15 text-emerald-ink"
                      : "border-crimson/40 bg-crimson/12 text-crimson-ink"
                  }`}
                  role="status"
                >
                  <span className="font-mono text-sm font-extrabold tracking-widest">
                    {wordCheckResult.word}
                  </span>{" "}
                  {wordCheckResult.valid
                    ? `is valid in ${game.dictionary}.`
                    : wordCheckResult.reason ?? `is not valid in ${game.dictionary}.`}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Selective 1-7 Tile Exchange Modal */}
        {exchangeOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
            onClick={() => setExchangeOpen(false)}
          >
            <div
              className="w-full max-w-[380px] rounded-[20px] border border-line-strong bg-surface p-6 text-ink shadow-float"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-ink">Exchange tiles</h3>
                <button
                  type="button"
                  onClick={() => setExchangeOpen(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] bg-surface-3"
                >
                  <PlusTileIcon size={14} className="rotate-45" />
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">
                Pick 1–7 tiles to swap. Press a letter to toggle it, − for all, Enter to swap.
              </p>

              {(() => {
                const selected = localRack.filter((t) => exchangeSelectedIds.includes(t.id));
                const kept = localRack.filter((t) => !exchangeSelectedIds.includes(t.id));
                const renderTile = (tile: RackTile, active: boolean) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() =>
                      setExchangeSelectedIds((prev) =>
                        prev.includes(tile.id)
                          ? prev.filter((id) => id !== tile.id)
                          : [...prev, tile.id],
                      )
                    }
                    className={`koala-tile-ivory relative flex h-11 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[9px] transition ${
                      active ? "ring-2 ring-gold" : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    <span className="text-base font-extrabold">
                      {tile.letter === "?" ? "" : tile.letter}
                    </span>
                    {tile.letter !== "?" && (
                      <span className="absolute right-1 bottom-0.5 text-[7px] font-bold">
                        {tile.points}
                      </span>
                    )}
                  </button>
                );
                return (
                  <div className="mt-4 space-y-2.5">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide">
                        <span className="text-crimson-ink">Exchange ({selected.length})</span>
                        <span className="text-muted-2">back to bag</span>
                      </div>
                      <div className="flex min-h-[54px] flex-wrap items-center gap-1.5 rounded-[10px] border border-crimson/25 bg-crimson/10 p-2">
                        {selected.length === 0 ? (
                          <span className="px-1 text-[11px] text-crimson-ink">
                            Tap tiles below to move them here.
                          </span>
                        ) : (
                          selected.map((t) => renderTile(t, true))
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide">
                        <span className="text-emerald-ink">Keep ({kept.length})</span>
                        <span className="text-muted-2">stays on rack</span>
                      </div>
                      <div className="flex min-h-[54px] flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-rail p-2">
                        {kept.length === 0 ? (
                          <span className="px-1 text-[11px] text-muted-2">No tiles kept.</span>
                        ) : (
                          kept.map((t) => renderTile(t, false))
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="mt-3 flex items-center justify-between gap-2 rounded-[9px] bg-rail px-2.5 py-2 text-[11px] text-muted">
                <span>
                  Bag <strong className="tabular-nums text-ink">{game.bagCount}</strong> left
                </span>
                <span className="truncate font-mono text-[11px] text-ink-3">
                  {bagDisplay.groups.slice(0, 10).join(" ")}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setExchangeSelectedIds((prev) =>
                      prev.length === localRack.length ? [] : localRack.map((t) => t.id),
                    )
                  }
                  className="koala-btn-slate min-h-[38px] cursor-pointer rounded-[10px] text-xs font-bold"
                >
                  {exchangeSelectedIds.length === localRack.length ? "Keep all" : "Exchange all"}
                </button>
                <button
                  type="button"
                  disabled={exchangeSelectedIds.length === 0 || submitting}
                  onClick={handleConfirmExchange}
                  className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[10px] text-xs font-extrabold disabled:opacity-40"
                >
                  Swap {exchangeSelectedIds.length || ""}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Keyboard Shortcuts Modal */}
        {shortcutsOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
            onClick={() => setShortcutsOpen(false)}
          >
            <div
              className="w-full max-w-[360px] rounded-[20px] border border-line-strong bg-surface p-6 text-ink shadow-float"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink">Keyboard & Mouse</h3>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(false)}
                  aria-label="Close"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] bg-surface-3"
                >
                  <PlusTileIcon size={13} className="rotate-45" />
                </button>
              </div>
              <div className="mt-4 space-y-2 text-xs text-ink-2">
                <div className="flex justify-between">
                  <span>Click square</span>
                  <span className="font-bold text-gold-ink">Aim → / Flip ↓</span>
                </div>
                <div className="flex justify-between">
                  <span>Type A–Z</span>
                  <span className="font-bold text-gold-ink">Place tile</span>
                </div>
                <div className="flex justify-between">
                  <span>Shift + A–Z</span>
                  <span className="font-bold text-gold-ink">Place Blank</span>
                </div>
                <div className="flex justify-between">
                  <span>Backspace</span>
                  <span className="font-bold text-gold-ink">Step back</span>
                </div>
                <div className="flex justify-between">
                  <span>Esc / ↓</span>
                  <span className="font-bold text-gold-ink">Recall rack</span>
                </div>
                <div className="flex justify-between">
                  <span>Space</span>
                  <span className="font-bold text-gold-ink">Advance aim / shuffle</span>
                </div>
                <div className="flex justify-between">
                  <span>↑</span>
                  <span className="font-bold text-gold-ink">Shuffle rack</span>
                </div>
                <div className="flex justify-between">
                  <span>Enter</span>
                  <span className="font-bold text-gold-ink">Play word</span>
                </div>
                <div className="flex justify-between">
                  <span>2 / 3 / 4</span>
                  <span className="font-bold text-gold-ink">Pass / Challenge / Exchange</span>
                </div>
                <div className="flex justify-between">
                  <span>$</span>
                  <span className="font-bold text-gold-ink">Exchange all seven</span>
                </div>
                <div className="flex justify-between">
                  <span>In exchange: A–Z / − / Enter</span>
                  <span className="font-bold text-gold-ink">Pick / toggle all / swap</span>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBoardFlipped((v) => !v)}
                  aria-pressed={boardFlipped}
                  className={`min-h-[38px] cursor-pointer rounded-[10px] text-xs font-bold transition ${
                    boardFlipped
                      ? "bg-gold text-[#181715]"
                      : "bg-surface-3 text-ink-2 hover:text-ink"
                  }`}
                >
                  Flip board (6)
                </button>
                <button
                  type="button"
                  onClick={() => setBlindfold((v) => !v)}
                  aria-pressed={blindfold}
                  className={`min-h-[38px] cursor-pointer rounded-[10px] text-xs font-bold transition ${
                    blindfold
                      ? "bg-gold text-[#181715]"
                      : "bg-surface-3 text-ink-2 hover:text-ink"
                  }`}
                >
                  Blindfold (;)
                </button>
              </div>
              <div className="mt-3 flex flex-col gap-2">
                <Link
                  href="/settings"
                  onClick={() => setShortcutsOpen(false)}
                  className="koala-btn-slate block w-full rounded-[10px] py-2 text-center text-xs font-bold"
                >
                  Board &amp; sound settings
                </Link>
                {game.status === "live" &&
                  game.moves.filter((m) => m.kind === "play").length <= 6 && (
                    <button
                      type="button"
                      onClick={() => void handleAbort()}
                      className="koala-btn-amber w-full cursor-pointer rounded-[10px] py-2 text-xs font-bold"
                    >
                      {game.mode === "bot" ||
                      game.moves.filter((m) => m.kind === "play").length < 2
                        ? "Abort game"
                        : "Offer abort"}
                    </button>
                  )}
                {game.status === "live" && (
                  <button
                    type="button"
                    onClick={() => {
                      setShortcutsOpen(false);
                      setConfirmResign(true);
                    }}
                    className="koala-btn-crimson w-full cursor-pointer rounded-[10px] py-2 text-xs font-bold"
                  >
                    Resign match
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Resign Confirmation Modal */}
        {confirmResign && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={() => setConfirmResign(false)}
          >
            <div
              className="w-full max-w-[320px] rounded-[18px] border border-line-strong bg-surface p-5 shadow-float"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-bold text-ink">Resign this game?</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {game?.rated
                  ? "This is a rated game — resigning will count as a loss."
                  : "You will lose this game. This cannot be undone."}
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleResign()}
                  className="flex-1 cursor-pointer rounded-[10px] bg-crimson py-2.5 text-xs font-extrabold text-white hover:bg-crimson/90"
                >
                  Yes, resign
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="flex-1 cursor-pointer rounded-[10px] bg-surface-3 py-2.5 text-xs font-bold text-ink-3 hover:bg-surface-3"
                >
                  Keep playing
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Challenge Confirmation Modal */}
        {confirmChallenge && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-4 backdrop-blur-[2px] sm:items-center"
            onClick={() => setConfirmChallenge(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Confirm challenge"
              className="w-full max-w-[360px] rounded-[20px] border border-line-strong bg-surface p-5 text-ink shadow-float"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-bold text-ink">
                Challenge {oppPlayer.name}&apos;s last play?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
                {formatChallengeDescription(game.challengeRule)}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmChallenge(false)}
                  className="koala-btn-slate cursor-pointer rounded-[11px] py-2.5 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void executeChallenge()}
                  className="koala-btn-amber cursor-pointer rounded-[11px] py-2.5 text-xs font-extrabold"
                >
                  Yes, challenge
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile-Friendly Blank Tile Picker */}
        {blankPromptCell && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
            onClick={() => setBlankPromptCell(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pick blank letter"
              className="w-full max-w-[380px] rounded-[20px] border border-line-strong bg-surface p-4 text-ink shadow-float sm:p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-ink">Pick blank letter</h3>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Square {String.fromCharCode(65 + blankPromptCell.c)}
                    {blankPromptCell.r + 1} · Tap a tile or type A–Z
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBlankPromptCell(null)}
                  aria-label="Cancel blank"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] bg-surface-3 text-ink"
                >
                  <PlusTileIcon size={14} className="rotate-45" />
                </button>
              </div>

              <div className="mt-3.5 grid grid-cols-6 gap-2 sm:grid-cols-7">
                {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      const tile = localRack.find((t) => t.id === blankPromptCell.tileId);
                      if (tile) {
                        placeRackTileAt(
                          tile,
                          blankPromptCell.r,
                          blankPromptCell.c,
                          ch,
                          Boolean(blankPromptCell.advanceAim),
                          aimCell?.dir ?? "H",
                        );
                      }
                      setBlankPromptCell(null);
                    }}
                    className={`${tileStyleClassName(
                      prefs.tileStyle,
                    )} flex min-h-[44px] cursor-pointer items-center justify-center rounded-[10px] text-base font-extrabold transition active:scale-95 hover:ring-2 hover:ring-gold`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      <PlayerProfilePeek
        target={peekPlayer}
        currentGameId={game?.id}
        onClose={() => setPeekPlayer(null)}
      />
    </AppShell>
  );
}
