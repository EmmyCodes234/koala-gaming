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

/**
 * Deterministic skill scores from Ackee turn math. These are measurements, not
 * coaching copy: they come straight from the game's telemetry.
 */
function buildSkillMetrics(telemetry: SeatTelemetry): KoachSkillMetric[] {
  return [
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
  ];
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

/** Like cleanStr, but keeps intentional paragraph breaks so prose can breathe. */
function cleanProse(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLen);
}

/**
 * Ask the coach model to narrate the match. Returns null when Koach is not
 * configured or the model cannot produce a usable read — callers surface a
 * friendly "not available" message instead of inventing one.
 */
export async function generateKoachNarrative(params: {
  telemetry: SeatTelemetry;
  opponentName: string;
  outcome: "won" | "lost" | "draw";
  dictionary: string;
}): Promise<KoachAnalysis | null> {
  const { telemetry, opponentName, outcome, dictionary } = params;
  const cfg = resolveKoachLlmConfig();
  if (!cfg) return null;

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
    "5) Format for scanning. Write the verdict as TWO short paragraphs separated by a blank line: first what happened, then the exact turn that decided it. Each howToWinNext item is one imperative sentence. Each keyMoments explanation is 1-2 sentences naming both the played move and the better move with squares and scores.",
    "6) Use plain text only. No markdown, no asterisks, no bullet characters inside strings.",
    "7) Return valid JSON matching this exact shape:",
    "{",
    '  "headline": "short punchy 6-12 word takeaway",',
    '  "verdict": "two short paragraphs separated by a blank line: what happened, then where it turned",',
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

    if (!res.ok) return null;

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) return null;

    const parsed = JSON.parse(rawContent) as RawLlmKoachResponse;
    const headline = cleanStr(parsed.headline, 140);
    const verdict = cleanProse(parsed.verdict, 1200);
    // Without a real read there is nothing worth showing. Let the caller say
    // "not available" rather than printing a hollow shell.
    if (!headline || !verdict) return null;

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
        const explanation = cleanProse(rm.explanation, 420);
        if (!explanation) continue;
        parsedMoments.push({
          ply: turn.ply,
          turnNumber: turn.turnNumber,
          tag: normalizeTag(rm.tag),
          title: cleanStr(rm.title, 70) || `Turn ${turn.turnNumber}`,
          explanation,
          playedSummary: `${turn.playedCoord} ${turn.playedWord} (${turn.playedScore} pts)`,
          bestSummary: `${turn.bestCoord} ${turn.bestWord} (${turn.bestScore} pts)`,
        });
      }
    }

    const skills: KoachSkillMetric[] = buildSkillMetrics(telemetry).map((s) => {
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
        howToWinNext,
        skills,
        keyMoments: parsedMoments,
        nextPracticeFocus:
          cleanStr(parsed.nextPracticeFocus, 240) || howToWinNext[0] || "",
        generatedAt: Date.now(),
      },
      telemetry,
    );
  } catch {
    return null;
  }
}
