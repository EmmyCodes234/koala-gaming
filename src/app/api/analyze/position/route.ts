import { NextRequest, NextResponse } from "next/server";
import {
  analyzePosition,
  analyzePositionDeep,
  computeWholeGameReport,
  type GameMoveForReport,
} from "@/lib/ackee/analyzer";
import { Board } from "@/lib/ackee/board";
import type { TilePlacement } from "@/lib/ackee/constants";
import { getAckeeEvaluator, getKwgLexicon } from "@/server/ackeePool";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

interface AnalyzePositionPayload {
  mode?: "position" | "report";
  dictionary?: "CSW24" | "NWL23";
  ply?: number;
  deep?: boolean;
  rack?: string[];
  playerOneName?: string;
  playerTwoName?: string;
  /** What-If edits applied to the replayed board before analysis. */
  editPlacements?: TilePlacement[];
  editRemovals?: string[];
  moves?: Array<{
    playerIndex?: 0 | 1;
    kind?: "play" | "swap" | "pass" | "challenge" | "overtime";
    coord?: string;
    word?: string;
    points?: number;
    totalScore?: number;
    rackStr?: string;
    challenged?: boolean;
    challengeResult?: "upheld" | "denied";
    tilesPlaced?: TilePlacement[];
  }>;
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser(req);
  const ip = getClientIp(req);
  const limited = rateLimit(
    user ? `analyze-pos::${user.id}::${ip}` : `analyze-pos::guest::${ip}`,
    user ? 30 : 15,
    60_000,
  );
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many analysis requests. Slow down." }, { status: 429 });
  }

  let body: AnalyzePositionPayload = {};
  try {
    body = (await readJsonBody<AnalyzePositionPayload>(req, 120_000)) ?? {};
  } catch {
    return NextResponse.json({ error: "Payload too large or invalid." }, { status: 400 });
  }

  const dict: "CSW24" | "NWL23" = body.dictionary === "NWL23" ? "NWL23" : "CSW24";
  const kwg = getKwgLexicon(dict);
  const evaluator = getAckeeEvaluator(dict, true);
  const rawMoves = Array.isArray(body.moves) ? body.moves.slice(0, 160) : [];

  if (body.mode === "report") {
    const cleanMoves: GameMoveForReport[] = rawMoves.map((m) => ({
      playerIndex: m.playerIndex === 1 ? 1 : 0,
      kind:
        m.kind === "swap" || m.kind === "pass" || m.kind === "challenge" || m.kind === "overtime"
          ? m.kind
          : "play",
      coord: typeof m.coord === "string" ? m.coord : "-",
      word: typeof m.word === "string" ? m.word : "",
      points: typeof m.points === "number" ? m.points : 0,
      rackStr: typeof m.rackStr === "string" ? m.rackStr : "",
      challenged: !!m.challenged,
      challengeResult: m.challengeResult,
      tilesPlaced: Array.isArray(m.tilesPlaced) ? m.tilesPlaced : undefined,
    }));
    const report = computeWholeGameReport({
      gameMoves: cleanMoves,
      playerOneName:
        typeof body.playerOneName === "string" && body.playerOneName.trim()
          ? body.playerOneName.trim().slice(0, 40)
          : "Player 1",
      playerTwoName:
        typeof body.playerTwoName === "string" && body.playerTwoName.trim()
          ? body.playerTwoName.trim().slice(0, 40)
          : "Player 2",
      kwg,
      evaluator,
    });
    return NextResponse.json({ report }, { headers: { "Cache-Control": "no-store" } });
  }

  const targetPly =
    typeof body.ply === "number" && Number.isFinite(body.ply) && body.ply >= 0
      ? Math.min(rawMoves.length, Math.floor(body.ply))
      : rawMoves.length;

  const board = new Board();
  let p1Score = 0;
  let p2Score = 0;
  for (let i = 0; i < targetPly; i++) {
    const mv = rawMoves[i];
    if (mv.playerIndex === 1) {
      if (typeof mv.totalScore === "number") p2Score = mv.totalScore;
    } else if (typeof mv.totalScore === "number") {
      p1Score = mv.totalScore;
    }
    if (mv.kind === "play" && !(mv.challenged && mv.challengeResult === "upheld")) {
      for (const tp of mv.tilesPlaced ?? []) {
        if (tp.r >= 0 && tp.r < 15 && tp.c >= 0 && tp.c < 15) {
          board.placeTile(tp.r, tp.c, tp.letter, !!tp.isBlank);
        }
      }
    }
  }

  // Apply hypothetical board edits (What-If mode).
  if (Array.isArray(body.editRemovals)) {
    for (const key of body.editRemovals) {
      if (typeof key !== "string") continue;
      const [rs, cs] = key.split(",");
      const r = Number(rs);
      const c = Number(cs);
      if (Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 15 && c >= 0 && c < 15) {
        board.removeTile(r, c);
      }
    }
  }
  if (Array.isArray(body.editPlacements)) {
    for (const tp of body.editPlacements.slice(0, 225)) {
      if (
        tp &&
        Number.isInteger(tp.r) &&
        Number.isInteger(tp.c) &&
        tp.r >= 0 &&
        tp.r < 15 &&
        tp.c >= 0 &&
        tp.c < 15 &&
        typeof tp.letter === "string" &&
        tp.letter.length === 1
      ) {
        board.placeTile(tp.r, tp.c, tp.letter.toUpperCase(), !!tp.isBlank);
      }
    }
  }

  const mvAtPly = targetPly < rawMoves.length ? rawMoves[targetPly] : null;
  const rack =
    Array.isArray(body.rack) && body.rack.length > 0
      ? body.rack
      : typeof mvAtPly?.rackStr === "string"
        ? mvAtPly.rackStr.split("")
        : [];
  const activeSeat = mvAtPly?.playerIndex === 1 ? 1 : 0;
  const scoreSpread = activeSeat === 0 ? p1Score - p2Score : p2Score - p1Score;

  const analysis = body.deep
    ? analyzePositionDeep({ board, kwg, evaluator, rack, scoreSpread })
    : analyzePosition({ board, kwg, evaluator, rack });

  return NextResponse.json(
    { ply: targetPly, analysis },
    { headers: { "Cache-Control": "no-store" } },
  );
}
