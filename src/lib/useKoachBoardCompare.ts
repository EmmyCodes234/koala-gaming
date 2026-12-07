"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { KoachKeyMoment } from "@/lib/koach";
import {
  buildKoachBoardOverlay,
  hasDistinctBest,
  type KoachBoardOverlay,
  type KoachPreviewMode,
} from "@/lib/koachPreview";
import type { BoardMap } from "@/server/gameStore";

export interface KoachCompareState {
  moment: KoachKeyMoment;
  mode: KoachPreviewMode;
}

/**
 * Keeps the Koach played-vs-best comparison in sync with the replay position.
 * Selecting a moment jumps to the played position; "best only" jumps one move
 * back so the full best move can be ghosted without collisions.
 */
export function useKoachBoardCompare(params: {
  board: BoardMap;
  moveCount: number;
  viewPly: number | null;
  setViewPly: (ply: number | null) => void;
}) {
  const { board, moveCount, viewPly, setViewPly } = params;
  const [state, setState] = useState<KoachCompareState | null>(null);

  const currentPly = viewPly === null ? moveCount : viewPly;
  const expectedPly = state
    ? state.mode === "best"
      ? state.moment.ply
      : state.moment.ply + 1
    : null;

  const active =
    state && expectedPly === currentPly ? state : null;

  // Any external replay step clears the comparison automatically.
  useEffect(() => {
    if (!state) return;
    const expected = state.mode === "best" ? state.moment.ply : state.moment.ply + 1;
    if (expected !== currentPly) setState(null);
  }, [state, currentPly]);

  const compare = useMemo(() => {
    if (!active) return null;
    return hasDistinctBest(active.moment.bestMove, active.moment.playedMove)
      ? active
      : null;
  }, [active]);

  const overlay = useMemo<KoachBoardOverlay | null>(() => {
    if (!compare || !compare.moment.bestMove) return null;
    return buildKoachBoardOverlay({
      best: compare.moment.bestMove,
      mode: compare.mode,
      board,
    });
  }, [compare, board]);

  const show = useCallback(
    (moment: KoachKeyMoment) => {
      setState({ moment, mode: "both" });
      setViewPly(Math.max(0, Math.min(moment.ply + 1, moveCount)));
    },
    [moveCount, setViewPly],
  );

  const toggleMode = useCallback(() => {
    if (!state) return;
    const mode: KoachPreviewMode = state.mode === "best" ? "both" : "best";
    setState({ ...state, mode });
    setViewPly(
      mode === "best"
        ? Math.max(0, Math.min(state.moment.ply, moveCount))
        : Math.max(0, Math.min(state.moment.ply + 1, moveCount)),
    );
  }, [state, moveCount, setViewPly]);

  const close = useCallback(() => setState(null), []);

  return { compare, overlay, show, toggleMode, close };
}
