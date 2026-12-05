"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalysisCandidate,
  MatchReportResult,
  PositionAnalysisResult,
} from "@/lib/ackee/analyzer";
import { buildBoardAtPly, exportGameToGcg, parseGcgToGame, type ParsedGcgGame } from "@/lib/gcg";
import { AnalyzedTurnMove, AnalyzerCard, toAnalyzedTurnMove } from "./AnalyzerCard";
import { AppShell } from "./AppShell";
import { GhostBoardTile, LiveGameBoard } from "./LiveGameBoard";
import { MatchReportCard } from "./MatchReportCard";
import { MoveLogList } from "./MoveLogList";
import { PageHeader } from "./lobby/LobbyBits";

const SAMPLE_GCG = `#character-encoding UTF-8
#title Sample Club Match (Dropbear vs Opus)
#player1 dropbear Dropbear
#player2 opus Opus
#note Lexicon: CSW24 · 10/1
>dropbear: AEINSTX 8D TAXINES +90 90
>opus: CDEILOR H7 .OLDCORE +74 74
>dropbear: AEGJRUZ 10E JAU.ER +36 126
>opus: AEFINRT 15A FAINTER +83 157
`;

export function AnalyzeWorkspaceClient() {
  const [gcgInput, setGcgInput] = useState(SAMPLE_GCG);
  const [dictOverride, setDictOverride] = useState<"auto" | "CSW24" | "NWL23">("auto");
  const [curPly, setCurPly] = useState(0);
  const [rackOverride, setRackOverride] = useState("");
  const [deepMode, setDeepMode] = useState(false);
  const [candidates, setCandidates] = useState<AnalysisCandidate[]>([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisMeta, setAnalysisMeta] = useState<{
    simIterations?: number;
    endgameSolved?: boolean;
  }>({});
  const [hoveredCandIdx, setHoveredCandIdx] = useState<number | null>(null);
  const [pinnedCandIdx, setPinnedCandIdx] = useState<number | null>(null);
  const [report, setReport] = useState<MatchReportResult | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [copiedGcg, setCopiedGcg] = useState(false);

  const reqSeqRef = useRef(0);
  const reportSeqRef = useRef(0);

  const parsed: ParsedGcgGame = useMemo(
    () => parseGcgToGame(gcgInput, dictOverride === "NWL23" ? "NWL23" : "CSW24"),
    [gcgInput, dictOverride],
  );
  const effectiveDict: "CSW24" | "NWL23" =
    dictOverride === "auto" ? parsed.dictionary : dictOverride;

  const totalMoves = parsed.moves.length;
  const clampedPly = Math.max(0, Math.min(totalMoves, curPly));
  const boardView = useMemo(
    () => buildBoardAtPly(parsed.moves, clampedPly),
    [parsed.moves, clampedPly],
  );

  const mvAtPly = clampedPly < totalMoves ? parsed.moves[clampedPly] : null;
  const activeRackStr = rackOverride.trim()
    ? rackOverride.trim().toUpperCase()
    : mvAtPly?.rackStr || "";

  const playedMove: AnalyzedTurnMove | null =
    mvAtPly && mvAtPly.kind === "play" ? toAnalyzedTurnMove(mvAtPly) : null;

  // Compute match report when parsed moves or lexicon changes
  useEffect(() => {
    if (parsed.moves.length === 0) {
      setReport(null);
      return;
    }
    const seq = ++reportSeqRef.current;
    setReportLoading(true);
    void fetch("/api/analyze/position", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "report",
        dictionary: effectiveDict,
        playerOneName: parsed.playerOne.name,
        playerTwoName: parsed.playerTwo.name,
        moves: parsed.moves,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { report?: MatchReportResult };
        if (reportSeqRef.current === seq && data.report) {
          setReport(data.report);
        }
      })
      .catch(() => {
        // ignore transient error
      })
      .finally(() => {
        if (reportSeqRef.current === seq) setReportLoading(false);
      });
  }, [parsed.moves, parsed.playerOne.name, parsed.playerTwo.name, effectiveDict]);

  // Run position analysis at active ply
  useEffect(() => {
    const rackChars = activeRackStr
      .split("")
      .filter((ch) => ch === "?" || (ch >= "A" && ch <= "Z"))
      .slice(0, 7);
    if (rackChars.length === 0) {
      setCandidates([]);
      setAnalysisMeta({});
      return;
    }
    const seq = ++reqSeqRef.current;
    setHoveredCandIdx(null);
    setPinnedCandIdx(null);
    setAnalysisLoading(true);
    void fetch("/api/analyze/position", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "position",
        dictionary: effectiveDict,
        ply: clampedPly,
        deep: deepMode,
        rack: rackChars,
        moves: parsed.moves,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { analysis: PositionAnalysisResult };
        if (reqSeqRef.current === seq) {
          setCandidates(data.analysis.candidates);
          setAnalysisMeta({
            simIterations: data.analysis.simIterations,
            endgameSolved: data.analysis.endgameSolved,
          });
        }
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (reqSeqRef.current === seq) setAnalysisLoading(false);
      });
  }, [activeRackStr, clampedPly, deepMode, effectiveDict, parsed.moves]);

  // Keyboard ply stepping
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurPly((p) => Math.max(0, p - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurPly((p) => Math.min(totalMoves, p + 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [totalMoves]);

  const activeGhostBoard: Record<string, GhostBoardTile> = useMemo(() => {
    const idx = pinnedCandIdx ?? hoveredCandIdx;
    if (idx === null || !candidates[idx]) return {};
    const out: Record<string, GhostBoardTile> = {};
    for (const tp of candidates[idx].tilesPlaced) {
      out[`${tp.r},${tp.c}`] = { letter: tp.letter, points: 0, isBlank: tp.isBlank };
    }
    return out;
  }, [pinnedCandIdx, hoveredCandIdx, candidates]);

  const handleFileUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setGcgInput(reader.result);
        setCurPly(0);
        setRackOverride("");
      }
    };
    reader.readAsText(file);
  };

  const handleCopyGcg = async () => {
    const formatted = exportGameToGcg({
      id: "study",
      dictionary: effectiveDict,
      minutesPerSide: 10,
      playerOne: parsed.playerOne,
      playerTwo: parsed.playerTwo,
      moves: parsed.moves,
      endReason: parsed.endReason,
    });
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedGcg(true);
      setTimeout(() => setCopiedGcg(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <AppShell active="play">
      <div className="mx-auto w-full max-w-[1260px] px-4 pt-4 pb-8 sm:px-6 lg:py-6">
        <PageHeader
          title="GCG Study & Ackee Lab"
          description="Paste or upload any standard Quackle / Woogles .gcg file to compute full-game accuracy, inspect turns, and run 5-ply simulations."
          action={
            <Link
              href="/play"
              className="koala-btn-slate inline-flex min-h-[38px] items-center rounded-[10px] px-3.5 text-xs font-bold"
            >
              Back to lobby
            </Link>
          }
        />

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Column: Board + Ply Stepper + Rack Override */}
          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.08] bg-[#262421] px-3.5 py-2.5 text-xs tabular-nums">
              <div className="min-w-0 truncate">
                <span className="font-bold text-white">{parsed.playerOne.name}</span>{" "}
                <span className="font-extrabold text-[#4EE2A4]">{boardView.p1Score}</span>
              </div>
              <span className="text-[11px] font-semibold text-[#8C877D]">
                Turn {clampedPly} / {totalMoves}
              </span>
              <div className="min-w-0 truncate text-right">
                <span className="font-extrabold text-[#87B3D1]">{boardView.p2Score}</span>{" "}
                <span className="font-bold text-white">{parsed.playerTwo.name}</span>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[540px]">
              <LiveGameBoard
                board={boardView.board}
                ghostBoard={activeGhostBoard}
                lastWordKeys={boardView.lastWordKeys}
              />
            </div>

            {/* Ply Navigation + Rack Override */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-white/[0.08] bg-[#262421] p-2.5 tabular-nums">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurPly(0)}
                  disabled={clampedPly <= 0}
                  aria-label="First turn"
                  className="flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] text-xs font-extrabold text-[#D8D3C8] hover:bg-[#33312D] disabled:opacity-30"
                >
                  &laquo;
                </button>
                <button
                  type="button"
                  onClick={() => setCurPly((p) => Math.max(0, p - 1))}
                  disabled={clampedPly <= 0}
                  aria-label="Previous turn"
                  className="flex h-9 min-w-[40px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] text-xs font-extrabold text-[#D8D3C8] hover:bg-[#33312D] disabled:opacity-30"
                >
                  &lsaquo;
                </button>
                <button
                  type="button"
                  onClick={() => setCurPly((p) => Math.min(totalMoves, p + 1))}
                  disabled={clampedPly >= totalMoves}
                  aria-label="Next turn"
                  className="flex h-9 min-w-[40px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] text-xs font-extrabold text-[#D8D3C8] hover:bg-[#33312D] disabled:opacity-30"
                >
                  &rsaquo;
                </button>
                <button
                  type="button"
                  onClick={() => setCurPly(totalMoves)}
                  disabled={clampedPly >= totalMoves}
                  aria-label="Final turn"
                  className="flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#21201D] text-xs font-extrabold text-[#D8D3C8] hover:bg-[#33312D] disabled:opacity-30"
                >
                  &raquo;
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="rack-override" className="text-[11px] font-semibold text-[#9E998E]">
                  Rack
                </label>
                <input
                  id="rack-override"
                  type="text"
                  maxLength={7}
                  value={rackOverride}
                  onChange={(e) => setRackOverride(e.target.value.toUpperCase())}
                  placeholder={mvAtPly?.rackStr || "AEIRST?"}
                  className="h-9 w-28 rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2.5 font-mono text-xs font-bold tracking-wider uppercase text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Match Report + Analyzer + Turns + GCG Input */}
          <div className="space-y-3 lg:col-span-6">
            <MatchReportCard
              report={report}
              loading={reportLoading}
              onJumpToPly={(ply) => setCurPly(ply)}
            />

            <AnalyzerCard
              candidates={candidates}
              loading={analysisLoading}
              hoveredIdx={hoveredCandIdx}
              pinnedIdx={pinnedCandIdx}
              playedMove={playedMove}
              deepMode={deepMode}
              simIterations={analysisMeta.simIterations}
              endgameSolved={analysisMeta.endgameSolved}
              onToggleDeep={() => setDeepMode((v) => !v)}
              onHover={setHoveredCandIdx}
              onSelect={(idx) => setPinnedCandIdx((prev) => (prev === idx ? null : idx))}
            />

            <div className="rounded-[14px] border border-white/[0.08] bg-[#262421] p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-white">
                <span>Moves ({totalMoves})</span>
                <span className="text-[11px] font-semibold text-[#8C877D]">Click any turn to inspect</span>
              </div>
              <div className="max-h-[190px] overflow-y-auto pr-1">
                <MoveLogList
                  moves={parsed.moves}
                  columns={1}
                  analyzing
                  curPly={clampedPly}
                  interactive
                  onSelectMove={(ply) => setCurPly(Math.max(0, ply - 1))}
                  emptyText="Paste a .gcg transcript below to step through moves."
                />
              </div>
            </div>

            {/* GCG Paste / Upload Card */}
            <div className="rounded-[14px] border border-white/[0.08] bg-[#262421] p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">Import .gcg transcript</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Lexicon"
                    value={dictOverride}
                    onChange={(e) =>
                      setDictOverride(e.target.value as "auto" | "CSW24" | "NWL23")
                    }
                    className="h-8 rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2 text-[11px] font-semibold text-[#D8D3C8]"
                  >
                    <option value="auto">Auto ({parsed.dictionary})</option>
                    <option value="CSW24">CSW24</option>
                    <option value="NWL23">NWL23</option>
                  </select>
                  <label className="flex h-8 cursor-pointer items-center rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2.5 text-[11px] font-semibold text-[#D8D3C8] hover:bg-[#33312D]">
                    Upload .gcg
                    <input
                      type="file"
                      accept=".gcg,.txt"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyGcg}
                    className="h-8 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2.5 text-[11px] font-semibold text-[#D8D3C8] hover:bg-[#33312D]"
                  >
                    {copiedGcg ? "Copied" : "Copy .gcg"}
                  </button>
                </div>
              </div>
              <textarea
                value={gcgInput}
                onChange={(e) => {
                  setGcgInput(e.target.value);
                  setCurPly(0);
                }}
                rows={5}
                placeholder="Paste standard .gcg text here..."
                className="w-full rounded-[10px] border border-white/[0.08] bg-[#21201D] p-2.5 font-mono text-[11px] text-[#E6E2D8] placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
