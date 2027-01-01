// Inline Woogles-style analyzer state for the play and watch rooms (web
// PlayerRoomClient / WatchRoomClient parity). No navigation: analysis runs
// against the current room's board state and replays via viewPly.
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/api/client';
import type { AnalysisCandidate, AnalysisResult } from '@/lib/analyzer';

export function useInlineAnalyzer({
  gameId,
  totalMoves,
  canAnalyze,
  watchMode,
}: {
  gameId: string;
  totalMoves: number;
  canAnalyze: boolean;
  watchMode: boolean;
}) {
  const [analyzing, setAnalyzing] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [candidates, setCandidates] = useState<AnalysisCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deepMode, setDeepMode] = useState(false);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [meta, setMeta] = useState<{ simIterations?: number; endgameSolved?: boolean }>({});
  const cacheRef = useRef(new Map<string, { analysis: AnalysisResult }>());
  const seqRef = useRef(0);
  const lastKeyRef = useRef('');

  const clampPly = useCallback((n: number) => Math.max(0, Math.min(totalMoves, Math.floor(n))), [totalMoves]);
  const curPly = viewPly === null ? totalMoves : clampPly(viewPly);
  const activePly = analyzing ? curPly : null;

  // Reset when switching games.
  useEffect(() => {
    setAnalyzing(false);
    setViewPly(null);
    setCandidates([]);
    setLoading(false);
    setError(null);
    setPinnedIdx(null);
    setMeta({});
    cacheRef.current.clear();
    lastKeyRef.current = '';
  }, [gameId]);

  useEffect(() => {
    if (!analyzing || !canAnalyze || activePly === null) return;
    const key = `${gameId}:${activePly}:${deepMode ? 'deep' : 'std'}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    setPinnedIdx(null);

    const cached = cacheRef.current.get(key);
    if (cached) {
      seqRef.current += 1;
      setCandidates(cached.analysis.candidates ?? []);
      setMeta({ simIterations: cached.analysis.simIterations, endgameSolved: cached.analysis.endgameSolved });
      setError(null);
      setLoading(false);
      return;
    }
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    apiFetch<{ analysis: AnalysisResult }>(`/api/games/${encodeURIComponent(gameId)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ view: watchMode ? 'watch' : 'play', ply: activePly, deep: deepMode }),
    })
      .then((data) => {
        if (seqRef.current !== seq) return;
        if (data.analysis) {
          cacheRef.current.set(key, { analysis: data.analysis });
          if (cacheRef.current.size > 80) {
            const oldest = cacheRef.current.keys().next().value;
            if (oldest) cacheRef.current.delete(oldest);
          }
          setCandidates(data.analysis.candidates ?? []);
          setMeta({ simIterations: data.analysis.simIterations, endgameSolved: data.analysis.endgameSolved });
        }
      })
      .catch((e: any) => {
        if (seqRef.current !== seq) return;
        lastKeyRef.current = ''; // allow retry on same ply
        setCandidates([]);
        setError(e?.message || 'Could not analyze this position.');
      })
      .finally(() => {
        if (seqRef.current === seq) setLoading(false);
      });
  }, [analyzing, canAnalyze, activePly, deepMode, gameId, watchMode]);

  const start = useCallback((ply?: number) => {
    if (!canAnalyze) return;
    setAnalyzing(true);
    setPinnedIdx(null);
    setViewPly(ply !== undefined ? clampPly(ply) : clampPly(totalMoves));
  }, [canAnalyze, clampPly, totalMoves]);

  const exit = useCallback(() => {
    setAnalyzing(false);
    setViewPly(null);
    setPinnedIdx(null);
    setError(null);
    setLoading(false);
    setCandidates([]);
  }, []);

  const stepFirst = useCallback(() => setViewPly(0), []);
  const stepPrev = useCallback(() => {
    setViewPly((p) => Math.max(0, (p === null ? totalMoves : p) - 1));
  }, [totalMoves]);
  const stepNext = useCallback(() => {
    setViewPly((p) => {
      if (p === null) return null;
      const next = Math.min(totalMoves, p + 1);
      if (watchMode && next >= totalMoves) return null; // follow live again
      return next;
    });
  }, [totalMoves, watchMode]);
  const stepLast = useCallback(
    () => setViewPly(watchMode ? null : totalMoves),
    [totalMoves, watchMode],
  );

  return {
    analyzing,
    viewPly,
    curPly,
    candidates,
    loading,
    error,
    deepMode,
    setDeepMode,
    pinnedIdx,
    setPinnedIdx,
    meta,
    start,
    exit,
    stepFirst,
    stepPrev,
    stepNext,
    stepLast,
    setViewPly,
    canAnalyze,
  };
}
