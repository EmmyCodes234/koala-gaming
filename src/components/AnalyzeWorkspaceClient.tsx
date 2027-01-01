"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalysisCandidate,
  MatchReportResult,
  PositionAnalysisResult,
} from "@/lib/ackee/analyzer";
import { LETTER_SCORES } from "@/lib/ackee/constants";
import { renderBoardCanvas } from "@/lib/boardImage";
import { buildBoardGif } from "@/lib/boardGif";
import { downloadBlob } from "@/lib/gif";
import { buildBoardAtPly, exportGameToGcg, parseGcgToGame, type ParsedGcgGame } from "@/lib/gcg";
import { BONUS_MAP } from "@/lib/scrabbleData";
import { AnalyzedTurnMove, AnalyzerCard, toAnalyzedTurnMove } from "./AnalyzerCard";
import { AppShell } from "./AppShell";
import { GifPreviewModal } from "./GifPreviewModal";
import { GhostBoardTile, LiveGameBoard } from "./LiveGameBoard";
import { MatchReportCard } from "./MatchReportCard";
import { MoveLogList } from "./MoveLogList";
import { PageHeader } from "./lobby/LobbyBits";

function GcgSourceControls({
  compact = false,
  dictOverride,
  parsedDictionary,
  onDictionaryChange,
  onFile,
}: {
  compact?: boolean;
  dictOverride: "auto" | "CSW24" | "NWL23";
  parsedDictionary: string;
  onDictionaryChange: (value: "auto" | "CSW24" | "NWL23") => void;
  onFile: (file: File | null) => void;
}) {
  const height = compact ? "h-8 text-[11px] rounded-[8px]" : "h-[42px] text-[12px] rounded-[10px]";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label
        className={
          compact
            ? `flex ${height} cursor-pointer items-center border border-line bg-rail px-2.5 font-semibold text-ink-2 hover:bg-surface-3`
            : `koala-btn-amber flex min-h-[42px] cursor-pointer items-center px-4 text-[12px] font-extrabold`
        }
      >
        Upload .gcg
        <input
          type="file"
          accept=".gcg,.txt"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </label>
      <select
        aria-label="Lexicon"
        value={dictOverride}
        onChange={(e) => onDictionaryChange(e.target.value as "auto" | "CSW24" | "NWL23")}
        className={`${height} border border-line bg-rail px-2.5 font-semibold text-ink-2`}
      >
        <option value="auto">Auto ({parsedDictionary})</option>
        <option value="CSW24">CSW24</option>
        <option value="NWL23">NWL23</option>
      </select>
    </div>
  );
}

export function AnalyzeWorkspaceClient() {
  const [gcgInput, setGcgInput] = useState("");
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
  const [whatIfOn, setWhatIfOn] = useState(false);
  const [whatIfAdd, setWhatIfAdd] = useState<Record<string, { letter: string; isBlank?: boolean }>>(
    {},
  );
  const [whatIfRemove, setWhatIfRemove] = useState<string[]>([]);
  const [brushLetter, setBrushLetter] = useState("A");
  const [overlay, setOverlay] = useState<"none" | "hooks" | "threats">("none");
  const [inferOpen, setInferOpen] = useState(false);
  const [exporting, setExporting] = useState<"png" | "gif" | null>(null);
  const [gifProgress, setGifProgress] = useState(0);
  const [gifPreview, setGifPreview] = useState<{
    blob: Blob;
    filename: string;
    width: number;
    height: number;
    frameCount: number;
  } | null>(null);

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

  const whatIfBoard = useMemo(() => {
    const base: Record<string, { letter: string; points: number; isBlank?: boolean; locked: boolean }> =
      { ...boardView.board };
    for (const key of whatIfRemove) delete base[key];
    for (const [key, t] of Object.entries(whatIfAdd)) {
      base[key] = {
        letter: t.letter,
        points: t.letter === "?" ? 0 : (LETTER_SCORES[t.letter] ?? 0),
        isBlank: !!t.isBlank,
        locked: true,
      };
    }
    return base;
  }, [boardView.board, whatIfAdd, whatIfRemove]);

  const hookKeys = useMemo(() => {
    const keys: string[] = [];
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const key = `${r},${c}`;
        if (whatIfBoard[key]) continue;
        const adjacent =
          whatIfBoard[`${r - 1},${c}`] ||
          whatIfBoard[`${r + 1},${c}`] ||
          whatIfBoard[`${r},${c - 1}`] ||
          whatIfBoard[`${r},${c + 1}`];
        if (adjacent) keys.push(key);
      }
    }
    return keys;
  }, [whatIfBoard]);

  const threatKeys = useMemo(
    () => hookKeys.filter((key) => Boolean(BONUS_MAP[key]) && BONUS_MAP[key] !== "STAR"),
    [hookKeys],
  );

  const overlayKeys =
    overlay === "hooks" ? hookKeys : overlay === "threats" ? threatKeys : [];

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
        editPlacements: Object.entries(whatIfAdd).map(([key, t]) => {
          const [r, c] = key.split(",").map(Number);
          return { r, c, letter: t.letter, isBlank: !!t.isBlank };
        }),
        editRemovals: whatIfRemove,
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
  }, [activeRackStr, clampedPly, deepMode, effectiveDict, parsed.moves, whatIfAdd, whatIfRemove]);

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

  const handleWhatIfClick = (r: number, c: number) => {
    const key = `${r},${c}`;
    if (whatIfAdd[key]) {
      setWhatIfAdd((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    if (boardView.board[key]) {
      setWhatIfRemove((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
      );
      return;
    }
    const letter = brushLetter.toUpperCase().slice(0, 1) || "A";
    setWhatIfAdd((prev) => ({
      ...prev,
      [key]: { letter, isBlank: letter === "?" },
    }));
    setWhatIfRemove((prev) => prev.filter((k) => k !== key));
  };

  const clearWhatIf = () => {
    setWhatIfAdd({});
    setWhatIfRemove([]);
  };

  const handleExportPng = () => {
    const canvas = renderBoardCanvas(whatIfBoard, 900, boardView.lastWordKeys);
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `koala-board-turn-${clampedPly}.png`);
    }, "image/png");
  };

  const handleExportGif = async () => {
    if (exporting) return;
    setExporting("gif");
    setGifProgress(0);
    try {
      // Let the "Building…" state paint before the heavy encode starts.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const result = await buildBoardGif(
        parsed.moves,
        { handle: parsed.playerOne.handle, name: parsed.playerOne.name },
        { handle: parsed.playerTwo.handle, name: parsed.playerTwo.name },
        { onProgress: setGifProgress },
      );
      setGifPreview({
        blob: new Blob([new Uint8Array(result.bytes)], { type: "image/gif" }),
        filename: "koala-game.gif",
        width: result.width,
        height: result.height,
        frameCount: result.frameCount,
      });
    } catch {
      window.alert("Could not build that GIF. Please try again.");
    } finally {
      setExporting(null);
      setGifProgress(0);
    }
  };

  const moverRack = (activeRackStr || "")
    .split("")
    .filter((ch) => ch === "?" || (ch >= "A" && ch <= "Z"))
    .slice(0, 7);

  if (totalMoves === 0) {
    return (
      <AppShell active="play">
        <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-12 sm:px-7 sm:pt-8 lg:pb-16">
          <PageHeader
            title="Ackee Lab"
            description="Import a finished .gcg game to review every turn, accuracy, and the best plays."
            action={
              <Link
                href="/play"
                className="text-[11.5px] font-semibold text-muted transition hover:text-ink"
              >
                Back to lobby
              </Link>
            }
          />

          <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="lg:col-span-7">
              <div className="rounded-[16px] border border-line bg-surface p-6">
                <div className="text-[11px] font-bold text-muted-2">Start a study</div>
                <h2 className="mt-1 text-[22px] font-bold text-ink">Import a finished game</h2>
                <p className="mt-2 max-w-[520px] text-[13px] leading-relaxed text-muted">
                  Paste a standard Quackle or Woogles .gcg transcript, or upload the file. The
                  board, accuracy report, and best plays will appear here.
                </p>

                <div className="mt-5">
                  <GcgSourceControls
                    dictOverride={dictOverride}
                    parsedDictionary={parsed.dictionary}
                    onDictionaryChange={setDictOverride}
                    onFile={handleFileUpload}
                  />
                </div>

                <textarea
                  value={gcgInput}
                  onChange={(e) => {
                    setGcgInput(e.target.value);
                    setCurPly(0);
                    setRackOverride("");
                  }}
                  rows={10}
                  placeholder="Paste standard .gcg text here..."
                  className="mt-4 w-full rounded-[12px] border border-line bg-rail p-3 font-mono text-[11.5px] leading-relaxed text-ink-2 placeholder:text-faint focus:border-gold focus:outline-none"
                />

                {gcgInput.trim() ? (
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                    No play lines found yet. A .gcg line looks like{" "}
                    <span className="font-mono text-ink-2">&gt;player: RACK 8D WORD +90 90</span>.
                  </p>
                ) : (
                  <p className="mt-2 text-[11.5px] text-muted-2">
                    Nothing is preloaded. Your transcript stays in this browser.
                  </p>
                )}
              </div>
            </section>

            <aside className="lg:col-span-5">
              <div className="rounded-[16px] border border-line bg-surface p-6">
                <h2 className="text-[15px] font-bold text-ink">What you get</h2>
                <ul className="mt-3 space-y-2 text-[12.5px] leading-relaxed text-muted">
                  <li>Turn-by-turn board replay</li>
                  <li>Ackee accuracy and estimated rating</li>
                  <li>Best play and points left on the table</li>
                  <li>5-ply simulations and endgame solving</li>
                </ul>
                <div className="mt-5 flex flex-wrap gap-4 border-t border-line pt-4 text-[11.5px] font-semibold">
                  <Link href="/watch" className="text-sky-ink hover:underline">
                    Watch a real game →
                  </Link>
                  <Link href="/play" className="text-muted transition hover:text-ink">
                    Play a game →
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell active="play">
      <div className="mx-auto w-full max-w-[1240px] px-5 pt-6 pb-12 sm:px-7 sm:pt-8 lg:pb-16">
        <PageHeader
          title="Ackee Lab"
          description="Step through every turn, compare the best plays, and see where the game turned."
          action={
            <Link
              href="/play"
              className="text-[11.5px] font-semibold text-muted transition hover:text-ink"
            >
              Back to lobby
            </Link>
          }
        />

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Board + Ply Stepper + Rack Override */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-2 rounded-[16px] border border-line bg-surface px-4 py-3 text-[12.5px] tabular-nums">
              <div className="min-w-0 break-words leading-snug">
                <span className="font-bold text-ink">{parsed.playerOne.name}</span>{" "}
                <span className="font-extrabold text-emerald-ink">{boardView.p1Score}</span>
              </div>
              <span className="shrink-0 text-[11px] font-semibold text-muted-2">
                Turn {clampedPly} / {totalMoves}
              </span>
              <div className="min-w-0 break-words text-right leading-snug">
                <span className="font-extrabold text-sky-ink">{boardView.p2Score}</span>{" "}
                <span className="font-bold text-ink">{parsed.playerTwo.name}</span>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[540px]">
              <LiveGameBoard
                board={whatIfBoard}
                ghostBoard={activeGhostBoard}
                lastWordKeys={boardView.lastWordKeys}
                interactive={whatIfOn}
                onCellClick={handleWhatIfClick}
                highlightKeys={overlayKeys}
                highlightTone={overlay === "threats" ? "amber" : "sky"}
              />
            </div>

            {/* Study tools: collapsed by default */}
            <details className="group rounded-[16px] border border-line bg-surface">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <div className="text-[13px] font-bold text-ink">Study tools</div>
                  <div className="mt-0.5 text-[11px] text-muted-2">
                    What-If, hooks, threats, rack inference, export
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="text-[11px] text-muted-2 transition group-open:rotate-180"
                >
                  ⌄
                </span>
              </summary>
              <div className="border-t border-line p-4">
                <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-[10px] bg-rail p-1">
                  {[
                    { id: "whatif" as const, label: "What-If", active: whatIfOn },
                    { id: "hooks" as const, label: "Hooks", active: overlay === "hooks" },
                    { id: "threats" as const, label: "Threats", active: overlay === "threats" },
                  ].map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        if (tool.id === "whatif") setWhatIfOn((v) => !v);
                        else setOverlay((v) => (v === tool.id ? "none" : tool.id));
                      }}
                      aria-pressed={tool.active}
                      className={`min-h-[36px] cursor-pointer rounded-[8px] px-3 text-[11.5px] font-bold transition ${
                        tool.active
                          ? "bg-wash text-ink"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setInferOpen((v) => !v)}
                  aria-pressed={inferOpen}
                  className={`min-h-[38px] cursor-pointer rounded-[9px] px-3 text-[11.5px] font-bold transition ${
                    inferOpen
                      ? "bg-wash text-ink"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Infer rack
                </button>
                <div className="ml-auto flex items-center gap-3 text-[11px] font-semibold text-muted">
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="cursor-pointer transition hover:text-ink"
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportGif()}
                    disabled={exporting === "gif"}
                    className="cursor-pointer transition hover:text-ink disabled:opacity-50"
                  >
                    {exporting === "gif" ? `Building… ${Math.round(gifProgress * 100)}%` : "GIF"}
                  </button>
                </div>
              </div>

              {whatIfOn && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-[9px] bg-rail px-2.5 py-2 text-[11px] text-muted">
                  <label className="flex items-center gap-1.5 font-semibold">
                    Brush
                    <input
                      value={brushLetter}
                      onChange={(e) =>
                        setBrushLetter(e.target.value.toUpperCase().replace(/[^A-Z?]/g, "").slice(0, 1))
                      }
                      maxLength={1}
                      className="h-7 w-9 rounded-[6px] border border-line-strong bg-surface text-center font-mono text-xs font-bold text-ink focus:border-gold focus:outline-none"
                    />
                  </label>
                  <span className="min-w-0 flex-1">
                    Click an empty square to place, a tile to remove.
                  </span>
                  {(Object.keys(whatIfAdd).length > 0 || whatIfRemove.length > 0) && (
                    <button
                      type="button"
                      onClick={clearWhatIf}
                      className="cursor-pointer rounded-[6px] bg-crimson/15 px-2 py-1 text-[10px] font-bold text-crimson-ink"
                    >
                      Clear edits
                    </button>
                  )}
                </div>
              )}

              {overlay !== "none" && (
                <p className="mt-2 text-[10.5px] text-muted-2">
                  {overlay === "hooks"
                    ? `${hookKeys.length} hook square${hookKeys.length === 1 ? "" : "s"} (empty squares adjacent to a tile).`
                    : `${threatKeys.length} premium hook square${threatKeys.length === 1 ? "" : "s"}, likely bingo lanes.`}
                </p>
              )}

              {inferOpen && (
                <div className="mt-2.5 rounded-[9px] border border-emerald/25 bg-emerald/10 p-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-ink">
                    <span>Infer · next mover</span>
                    <span className="text-muted-2">
                      {mvAtPly ? (mvAtPly.playerIndex === 1 ? parsed.playerTwo.name : parsed.playerOne.name) : ", "}
                    </span>
                  </div>
                  {moverRack.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {moverRack.map((ch, idx) => (
                        <span
                          key={`${ch}-${idx}`}
                          className="relative flex h-7 w-6 items-center justify-center rounded-[4px] bg-[#F3E4C6] text-[11px] font-extrabold text-[#241A0F]"
                        >
                          {ch === "?" ? "" : ch}
                          {ch !== "?" && (
                            <span className="absolute right-[2px] bottom-[1px] text-[6px] font-bold text-[#5A4A34]">
                              {LETTER_SCORES[ch] ?? 0}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-muted-2">
                      No rack recorded for this turn.
                    </p>
                  )}
                  <p className="mt-1.5 text-[10px] leading-snug text-muted-2">
                    Inferred from the .gcg transcript. Use it to plan blocks and hooks.
                  </p>
                </div>
              )}

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <label htmlFor="rack-override" className="text-[11.5px] font-semibold text-muted">
                    Rack override
                  </label>
                  <input
                    id="rack-override"
                    type="text"
                    maxLength={7}
                    value={rackOverride}
                    onChange={(e) => setRackOverride(e.target.value.toUpperCase())}
                    placeholder={mvAtPly?.rackStr || "AEIRST?"}
                    className="h-9 w-28 rounded-[8px] border border-line bg-rail px-2.5 font-mono text-xs font-bold tracking-wider uppercase text-ink placeholder:text-faint focus:border-gold focus:outline-none"
                  />
                  <span className="text-[10.5px] text-muted-2">
                    Leave blank to use the .gcg rack.
                  </span>
                </div>
              </div>
            </details>

            {/* Ply Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-line bg-surface p-3.5 tabular-nums">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurPly(0)}
                  disabled={clampedPly <= 0}
                  aria-label="First turn"
                  className="flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail text-xs font-extrabold text-ink-2 hover:bg-surface-3 disabled:opacity-30"
                >
                  &laquo;
                </button>
                <button
                  type="button"
                  onClick={() => setCurPly((p) => Math.max(0, p - 1))}
                  disabled={clampedPly <= 0}
                  aria-label="Previous turn"
                  className="flex h-9 min-w-[40px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail text-xs font-extrabold text-ink-2 hover:bg-surface-3 disabled:opacity-30"
                >
                  &lsaquo;
                </button>
                <button
                  type="button"
                  onClick={() => setCurPly((p) => Math.min(totalMoves, p + 1))}
                  disabled={clampedPly >= totalMoves}
                  aria-label="Next turn"
                  className="flex h-9 min-w-[40px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail text-xs font-extrabold text-ink-2 hover:bg-surface-3 disabled:opacity-30"
                >
                  &rsaquo;
                </button>
                <button
                  type="button"
                  onClick={() => setCurPly(totalMoves)}
                  disabled={clampedPly >= totalMoves}
                  aria-label="Final turn"
                  className="flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-[8px] border border-line bg-rail text-xs font-extrabold text-ink-2 hover:bg-surface-3 disabled:opacity-30"
                >
                  &raquo;
                </button>
              </div>

              <span className="text-[11.5px] font-semibold text-muted-2">
                Turn {clampedPly} / {totalMoves}
              </span>
            </div>
          </div>

          {/* Right Column: Match Report + Analyzer + Turns + GCG Input */}
          <div className="space-y-4 lg:col-span-6">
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

            <div className="rounded-[16px] border border-line bg-surface p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink">
                <span>Moves ({totalMoves})</span>
                <span className="text-[11px] font-semibold text-muted-2">Click any turn to inspect</span>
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

            {/* Replace game */}
            <details className="group rounded-[16px] border border-line bg-surface">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <div className="text-[13px] font-bold text-ink">Replace game</div>
                  <div className="mt-0.5 text-[11px] text-muted-2">
                    {parsed.dictionary} · {totalMoves} turns
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="text-[11px] text-muted-2 transition group-open:rotate-180"
                >
                  ⌄
                </span>
              </summary>
              <div className="border-t border-line p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <GcgSourceControls
                    compact
                    dictOverride={dictOverride}
                    parsedDictionary={parsed.dictionary}
                    onDictionaryChange={setDictOverride}
                    onFile={handleFileUpload}
                  />
                  <button
                    type="button"
                    onClick={handleCopyGcg}
                    className="h-8 cursor-pointer rounded-[8px] border border-line bg-rail px-2.5 text-[11px] font-semibold text-ink-2 hover:bg-surface-3"
                  >
                    {copiedGcg ? "Copied" : "Copy .gcg"}
                  </button>
                </div>
                <textarea
                  value={gcgInput}
                  onChange={(e) => {
                    setGcgInput(e.target.value);
                    setCurPly(0);
                  }}
                  rows={5}
                  placeholder="Paste standard .gcg text here..."
                  className="mt-3 w-full rounded-[10px] border border-line bg-rail p-2.5 font-mono text-[11px] text-ink-2 placeholder:text-faint focus:border-gold focus:outline-none"
                />
              </div>
            </details>
          </div>
        </div>
      </div>

      <GifPreviewModal
        blob={gifPreview?.blob ?? null}
        filename={gifPreview?.filename ?? "koala-game.gif"}
        width={gifPreview?.width ?? 0}
        height={gifPreview?.height ?? 0}
        frameCount={gifPreview?.frameCount ?? 0}
        onClose={() => setGifPreview(null)}
      />
    </AppShell>
  );
}
