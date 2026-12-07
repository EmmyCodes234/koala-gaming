import {
  attachKoachMovePreviews,
  type KoachAnalysis,
  type KoachKeyMoment,
  type KoachMomentTag,
  type KoachSkillMetric,
  type SeatTelemetry,
} from "@/lib/koach";

export interface KoachLlmConfig {
  provider: "groq" | "deepseek";
  apiKey: string;
  endpoint: string;
  model: string;
}

export function resolveKoachLlmConfig(): KoachLlmConfig | null {
  const preferred = (process.env.KOACH_PROVIDER || "").trim().toLowerCase();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const deepseekKey = (process.env.DEEPSEEK_API_KEY || "").trim();

  if ((preferred === "deepseek" || (!groqKey && !preferred)) && deepseekKey) {
    return {
      provider: "deepseek",
      apiKey: deepseekKey,
      endpoint: "https://api.deepseek.com/chat/completions",
      model: (process.env.DEEPSEEK_MODEL || "deepseek-chat").trim(),
    };
  }

  if (groqKey) {
    return {
      provider: "groq",
      apiKey: groqKey,
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      model: (process.env.GROQ_MODEL || "openai/gpt-oss-120b").trim(),
    };
  }

  if (deepseekKey) {
    return {
      provider: "deepseek",
      apiKey: deepseekKey,
      endpoint: "https://api.deepseek.com/chat/completions",
      model: (process.env.DEEPSEEK_MODEL || "deepseek-chat").trim(),
    };
  }

  return null;
}

interface RawLlmMoment {
  ply?: unknown;
  tag?: unknown;
  title?: unknown;
  explanation?: unknown;
}

interface RawLlmKoachResponse {
  headline?: unknown;
  verdict?: unknown;
  howToWinNext?: unknown;
  skillNotes?: Partial<Record<KoachSkillMetric["key"], unknown>>;
  keyMoments?: RawLlmMoment[];
  nextPracticeFocus?: unknown;
}

function buildFallbackKoachReport(params: {
  telemetry: SeatTelemetry;
  opponentName: string;
  outcome: "won" | "lost" | "draw";
  provider?: KoachAnalysis["provider"];
  model?: string;
}): KoachAnalysis {
  const { telemetry, opponentName, outcome } = params;
  const worst = [...telemetry.keyTurns].sort((a, b) => b.equityLoss - a.equityLoss)[0];
  const missedBingo = telemetry.keyTurns.find((t) => t.bestIsBingo && !t.playedIsBingo);
  const bestTurn = [...telemetry.keyTurns]
    .filter((t) => t.kind === "play" && t.equityLoss <= 2)
    .sort((a, b) => b.playedScore - a.playedScore)[0];

  const headline =
    outcome === "won"
      ? `Nice win over ${opponentName} — ${telemetry.accuracyPct}% turn accuracy`
      : outcome === "lost"
        ? `Close fight against ${opponentName} — a couple turns swung the board`
        : `Dead-even finish with ${opponentName} at ${telemetry.accuracyPct}% accuracy`;

  const margin = Math.abs(telemetry.finalScore - telemetry.opponentFinalScore);
  let verdict = "";
  if (outcome === "won") {
    verdict = `You took the win ${telemetry.finalScore}–${telemetry.opponentFinalScore} while keeping ${telemetry.accuracyPct}% accuracy across ${telemetry.turnsAnalyzed} turns.`;
    if (bestTurn) {
      verdict += ` Your standout find was ${bestTurn.playedWord} at ${bestTurn.playedCoord} for ${bestTurn.playedScore} points.`;
    }
    if (worst && worst.equityLoss >= 8) {
      verdict += ` Even in victory, Turn ${worst.turnNumber} (${worst.bestWord} at ${worst.bestCoord} for ${worst.bestScore} instead of ${worst.playedWord}) left ${Math.round(worst.equityLoss)} extra value on the board.`;
    }
  } else {
    verdict = `You fell short ${telemetry.finalScore}–${telemetry.opponentFinalScore} (by ${margin} points) against ${opponentName}, playing at roughly ${telemetry.accuracyPct}% accuracy.`;
    if (missedBingo) {
      verdict += ` The biggest swing came on Turn ${missedBingo.turnNumber}: your rack ${missedBingo.rackStr} had the 7-tile bonus ${missedBingo.bestWord} at ${missedBingo.bestCoord} for ${missedBingo.bestScore} points instead of ${missedBingo.playedWord} (${missedBingo.playedScore}).`;
    } else if (worst) {
      verdict += ` On Turn ${worst.turnNumber}, playing ${worst.bestWord} at ${worst.bestCoord} (${worst.bestScore} pts) instead of ${worst.playedWord} (${worst.playedScore} pts) would have put you right back in contention.`;
    }
  }

  const howToWinNext: string[] = [];
  if (missedBingo) {
    howToWinNext.push(
      `Watch your 7-tile racks when common letters appear — ${missedBingo.bestWord} on Turn ${missedBingo.turnNumber} was worth ${missedBingo.bestScore} points.`,
    );
  }
  if (worst && (!missedBingo || worst.ply !== missedBingo.ply)) {
    howToWinNext.push(
      `Around Turn ${worst.turnNumber}, check ${worst.bestCoord} for ${worst.bestWord} (+${worst.bestScore} pts) rather than settling early for ${worst.playedWord}.`,
    );
  }
  if (telemetry.endgameLoss >= 12) {
    howToWinNext.push(
      `Slow down slightly once fewer than 9 tiles remain in the bag — you gave up ${Math.round(telemetry.endgameLoss)} endgame value late.`,
    );
  }
  if (howToWinNext.length === 0) {
    howToWinNext.push(
      `Keep balancing vowels and consonants on short plays so strong racks convert into big bingos on the next turn.`,
    );
  }

  const keyMoments: KoachKeyMoment[] = [];
  if (bestTurn) {
    keyMoments.push({
      ply: bestTurn.ply,
      turnNumber: bestTurn.turnNumber,
      tag: "brilliant",
      title: `Sharp find: ${bestTurn.playedWord}`,
      explanation: `At ${bestTurn.playedCoord}, you nailed the top play for ${bestTurn.playedScore} points while keeping your rack healthy.`,
      playedSummary: `${bestTurn.playedCoord} ${bestTurn.playedWord} (+${bestTurn.playedScore})`,
      bestSummary: `${bestTurn.bestCoord} ${bestTurn.bestWord} (+${bestTurn.bestScore})`,
    });
  }
  for (const t of telemetry.keyTurns) {
    if (bestTurn && t.ply === bestTurn.ply) continue;
    if (keyMoments.length >= 3) break;
    const tag: KoachMomentTag =
      t.bestIsBingo && !t.playedIsBingo
        ? "missed_bingo"
        : t.bagCountBefore <= 9
          ? "endgame"
          : t.ply === worst?.ply
            ? "turning_point"
            : "better_line";
    keyMoments.push({
      ply: t.ply,
      turnNumber: t.turnNumber,
      tag,
      title:
        tag === "missed_bingo"
          ? `Missed bonus: ${t.bestWord}`
          : tag === "endgame"
            ? `Endgame slip on Turn ${t.turnNumber}`
            : `Turning point on Turn ${t.turnNumber}`,
      explanation: `With rack ${t.rackStr}, ${t.bestWord} at ${t.bestCoord} scored ${t.bestScore} points instead of ${t.playedWord} (${t.playedScore}).`,
      playedSummary: `${t.playedCoord} ${t.playedWord} (${t.playedScore} pts)`,
      bestSummary: `${t.bestCoord} ${t.bestWord} (${t.bestScore} pts)`,
    });
  }

  return attachKoachMovePreviews(
    {
      seatIndex: telemetry.seat,
      playerName: telemetry.name,
      opponentName,
      outcome,
      provider: params.provider ?? "fallback",
      model: params.model ?? "ackee-deterministic",
      headline,
      verdict,
      howToWinNext,
    skills: [
      {
        key: "bingoVision",
        label: "Bingo Vision",
        score: telemetry.skills.bingoVision,
        note:
          telemetry.bingosMissed > 0
            ? `Played ${telemetry.bingosPlayed} bingo(s), missed ${telemetry.bingosMissed} available on your rack.`
            : `Spotted ${telemetry.bingosPlayed} full-rack bonus play(s).`,
      },
      {
        key: "rackDiscipline",
        label: "Rack Balance",
        score: telemetry.skills.rackDiscipline,
        note: "Measures whether leftover tiles set up smooth follow-up turns.",
      },
      {
        key: "boardCraft",
        label: "Board Scoring",
        score: telemetry.skills.boardCraft,
        note: "Tracks how cleanly you captured bonus squares across the match.",
      },
      {
        key: "endgamePrecision",
        label: "Endgame Control",
        score: telemetry.skills.endgamePrecision,
        note:
          telemetry.endgameLoss >= 10
            ? `Lost about ${Math.round(telemetry.endgameLoss)} endgame value once the bag ran low.`
            : "Kept things steady when the tile bag emptied.",
      },
    ],
    keyMoments,
    nextPracticeFocus:
      telemetry.bingosMissed > 0
        ? "Drill missed 7-letter racks in The Forge so those patterns jump out immediately."
        : "Replay your biggest turning point in The Forge and spot the stronger lane without rushing.",
      generatedAt: Date.now(),
    },
    telemetry,
  );
}

function normalizeTag(raw: unknown): KoachMomentTag {
  if (
    raw === "turning_point" ||
    raw === "missed_bingo" ||
    raw === "brilliant" ||
    raw === "better_line" ||
    raw === "endgame"
  ) {
    return raw;
  }
  return "turning_point";
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

export async function generateKoachNarrative(params: {
  telemetry: SeatTelemetry;
  opponentName: string;
  outcome: "won" | "lost" | "draw";
  dictionary: string;
}): Promise<KoachAnalysis> {
  const { telemetry, opponentName, outcome, dictionary } = params;
  const fallback = buildFallbackKoachReport({ telemetry, opponentName, outcome });
  const cfg = resolveKoachLlmConfig();
  if (!cfg) {
    return fallback;
  }

  const factPayload = {
    player: telemetry.name,
    opponent: opponentName,
    outcome,
    finalScore: telemetry.finalScore,
    opponentScore: telemetry.opponentFinalScore,
    dictionary,
    turnsPlayed: telemetry.turnsAnalyzed,
    accuracyPct: telemetry.accuracyPct,
    estimatedStrength: telemetry.estimatedElo,
    bingosPlayed: telemetry.bingosPlayed,
    bingosMissed: telemetry.bingosMissed,
    endgameLoss: telemetry.endgameLoss,
    skillScores: telemetry.skills,
    notableTurns: telemetry.keyTurns.map((t) => ({
      ply: t.ply,
      turnNumber: t.turnNumber,
      rack: t.rackStr,
      bagTilesLeft: t.bagCountBefore,
      scoreBefore: `${t.playerScoreBefore}-${t.opponentScoreBefore}`,
      played: `${t.playedCoord} ${t.playedWord} (${t.playedScore} pts)`,
      bestMove: `${t.bestCoord} ${t.bestWord} (${t.bestScore} pts${t.bestIsBingo ? ", BINGO" : ""})`,
      bestRemainingLetters: t.bestLeave || "(empty)",
      missedValue: t.equityLoss,
    })),
  };

  const systemPrompt = [
    "You are Koach, a warm, clear, deeply insightful Scrabble coach on Koala (koalas.lol).",
    "Speak in crisp PLAIN ENGLISH to the player who just finished a match.",
    "STRICT RULES:",
    "1) Never use robotic terms like 'totalEquity', 'equity loss', 'ply EV', 'klv2', or spreadsheet jargon. Say 'turn value', 'leftover letters', or 'points left on the table'.",
    "2) ONLY cite words, squares, scores, racks, and turn numbers present in the supplied JSON facts. Never invent moves or words.",
    "3) If outcome is 'won': warmly praise what earned the win, AND constructively point out 1-2 specific turns where they could have scored even higher or kept tighter control.",
    "4) If outcome is 'lost' or 'draw': be encouraging, diagnose honestly WHY they lost, and explain clearly how specific better choices on the board would have won the game.",
    "5) Return valid JSON matching this exact shape:",
    "{",
    '  "headline": "short punchy 6-12 word takeaway",',
    '  "verdict": "2-4 plain-English sentences telling the honest story of the game",',
    '  "howToWinNext": ["1-3 concrete, specific habits/corrections tied to this match"],',
    '  "skillNotes": {',
    '    "bingoVision": "one concise plain sentence",',
    '    "rackDiscipline": "one concise plain sentence",',
    '    "boardCraft": "one concise plain sentence",',
    '    "endgamePrecision": "one concise plain sentence"',
    "  },",
    '  "keyMoments": [',
    '    { "ply": <exact number from notableTurns>, "tag": "turning_point|missed_bingo|brilliant|better_line|endgame", "title": "short 3-6 word title", "explanation": "1-2 plain sentences citing exact word/square/rack" }',
    "  ],",
    '  "nextPracticeFocus": "1 encouraging sentence pointing them to \'My Leaks\' in The Forge (never invent feature names)"',
    "}",
  ].join("\n");

  try {
    const res = await fetch(cfg.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.35,
        max_tokens: 2500,
        ...(cfg.provider === "groq" ? { reasoning_effort: "low" } : {}),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Analyze this finished Scrabble match for ${telemetry.name}:\n${JSON.stringify(factPayload)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(18_000),
    });

    if (!res.ok) {
      return {
        ...fallback,
        provider: cfg.provider,
        model: `${cfg.model}:fallback-${res.status}`,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      return fallback;
    }

    const parsed = JSON.parse(rawContent) as RawLlmKoachResponse;
    const headline = cleanStr(parsed.headline, 140) || fallback.headline;
    const verdict = cleanStr(parsed.verdict, 900) || fallback.verdict;
    const howToWinNext = Array.isArray(parsed.howToWinNext)
      ? parsed.howToWinNext
          .map((item) => cleanStr(item, 220))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    const turnsByPly = new Map(telemetry.keyTurns.map((t) => [t.ply, t]));
    const parsedMoments: KoachKeyMoment[] = [];
    if (Array.isArray(parsed.keyMoments)) {
      for (const rm of parsed.keyMoments.slice(0, 4)) {
        const ply = typeof rm?.ply === "number" ? rm.ply : -1;
        const turn = turnsByPly.get(ply);
        if (!turn) continue;
        parsedMoments.push({
          ply: turn.ply,
          turnNumber: turn.turnNumber,
          tag: normalizeTag(rm.tag),
          title: cleanStr(rm.title, 70) || `Turn ${turn.turnNumber}`,
          explanation:
            cleanStr(rm.explanation, 320) ||
            `${turn.bestWord} at ${turn.bestCoord} scored ${turn.bestScore} pts instead of ${turn.playedWord}.`,
          playedSummary: `${turn.playedCoord} ${turn.playedWord} (${turn.playedScore} pts)`,
          bestSummary: `${turn.bestCoord} ${turn.bestWord} (${turn.bestScore} pts)`,
        });
      }
    }

    const skills: KoachSkillMetric[] = fallback.skills.map((s) => {
      const note = cleanStr(parsed.skillNotes?.[s.key], 180);
      return note ? { ...s, note } : s;
    });

    return attachKoachMovePreviews(
      {
        seatIndex: telemetry.seat,
        playerName: telemetry.name,
        opponentName,
        outcome,
        provider: cfg.provider,
        model: cfg.model,
        headline,
        verdict,
        howToWinNext: howToWinNext.length > 0 ? howToWinNext : fallback.howToWinNext,
        skills,
        keyMoments: parsedMoments.length > 0 ? parsedMoments : fallback.keyMoments,
        nextPracticeFocus:
          cleanStr(parsed.nextPracticeFocus, 240) || fallback.nextPracticeFocus,
        generatedAt: Date.now(),
      },
      telemetry,
    );
  } catch {
    return fallback;
  }
}
