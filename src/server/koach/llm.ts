import {
  attachKoachMovePreviews,
  fixBingoWordClaims,
  hasFalseBingoWordClaim,
  koachBingoClaimValid,
  koachMomentFallbackText,
  koachMomentTag,
  scrubBingoClaims,
  type KoachAnalysis,
  type KoachKeyMoment,
  type KoachMomentTag,
  type KoachSkillMetric,
  type SeatTelemetry,
  type TurnTelemetry,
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
      note: `Scored ${telemetry.skills.rackDiscipline}/100 from the leaves you kept after each play.`,
    },
    {
      key: "boardCraft",
      label: "Board Scoring",
      score: telemetry.skills.boardCraft,
      note: `Scored ${telemetry.skills.boardCraft}/100 from points left on the table versus the best available play each turn.`,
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

function defaultMomentTitle(tag: KoachMomentTag, turn: TurnTelemetry): string {
  switch (tag) {
    case "missed_bingo":
      return "Missed 7-tile bingo";
    case "brilliant":
      return "Best play of the game";
    case "endgame":
      return "Endgame swing";
    case "turning_point":
      return "Turning point";
    default:
      return `Turn ${turn.turnNumber} — better line`;
  }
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
      playedTilesPlaced: t.playedTilesPlacedCount,
      playedIsBingo: t.playedIsBingo,
      playedLeave: t.playedLeave || "(empty)",
      bestMove: `${t.bestCoord} ${t.bestWord} (${t.bestScore} pts${t.bestIsBingo ? ", BINGO" : ""})`,
      bestTilesPlaced: t.bestTilesPlacedCount,
      bestIsBingo: t.bestIsBingo,
      bestLeave: t.bestLeave || "(empty)",
      scoreDelta: t.scoreDelta,
      leaveDelta: t.leaveDelta,
      missedValue: t.equityLoss,
    })),
  };

  const systemPrompt = [
    "You are Koach, an expert Scrabble coach on Koala (koalas.lol) who has played thousands of competitive games. You speak plainly and precisely to a strong intermediate player. You never pad, flatter generically, or sound like a beginner's textbook.",
    "DOMAIN RULES (get these exactly right):",
    "- A BINGO is a play that places ALL SEVEN tiles from the rack (score already includes the +50 bonus). It is a property of the PLAY, never of a single word: in parallel plays the main word can be 6 letters while still being a bingo. Never write 'the X bingo' naming a word shorter than 7 letters as if the word itself were the bingo; write 'a 7-tile bingo play' and cite the word it formed.",
    "- bestIsBingo/playedIsBingo booleans and tilesPlaced counts in the facts are the ONLY authority on bingos. If bestIsBingo is false, no bingo was available that turn — do not mention a missed bingo for it.",
    "- Judge turns by both score now and the leave afterwards (bestLeave vs playedLeave, leaveDelta). Name the actual leftover letters when you discuss rack management (e.g. 'leaving BE gives back too much' beats 'rack balance').",
    "- Use the bag count: with few tiles left, unseen-tile swings dominate; do not advise 'hunting bingos' when bagTilesLeft is small.",
    "STRICT RULES:",
    "1) Never use robotic terms like 'totalEquity', 'equity loss', 'ply EV', 'klv2', or spreadsheet jargon. Say 'turn value', 'leftover letters', or 'points left on the table'.",
    "2) ONLY cite words, squares, scores, racks, leaves, and turn numbers present in the supplied JSON facts. Never invent moves, words, squares, or leaves.",
    "3) Banned filler: no 'bonus squares', 'kept things steady', 'cleanly captured', 'solid play', or motivational padding. Every sentence must carry a number, a coordinate, a named leave, or a concrete board fact.",
    "4) If outcome is 'won': name what earned the win, AND pinpoint 1-2 specific turns where a better-scoring or better-leaving move existed, with coordinates and both scores.",
    "5) If outcome is 'lost' or 'draw': diagnose honestly WHY, citing the exact turns and the point/leave swings that decided it. Do not soften real mistakes.",
    "6) Format for scanning. Write the verdict as TWO short paragraphs separated by a blank line: first what happened, then the exact turn that decided it. Each howToWinNext item is one imperative sentence tied to a specific fact. Each keyMoments explanation is 1-2 sentences naming both the played move and the better move with squares, scores, and leaves.",
    "7) Use plain text only. No markdown, no asterisks, no bullet characters inside strings.",
    "8) Return valid JSON matching this exact shape:",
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
        temperature: 0.2,
        max_tokens: 2500,
        ...(cfg.provider === "groq" ? { reasoning_effort: "medium" } : {}),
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

    const bingoAllowed = telemetry.bingosPlayed + telemetry.bingosMissed > 0;
    const safeHeadline = fixBingoWordClaims(
      scrubBingoClaims(headline, bingoAllowed),
      telemetry.keyTurns,
    );
    const safeVerdict = fixBingoWordClaims(
      scrubBingoClaims(verdict, bingoAllowed),
      telemetry.keyTurns,
    );

    const howToWinNext = Array.isArray(parsed.howToWinNext)
      ? parsed.howToWinNext
          .map((item) =>
            fixBingoWordClaims(scrubBingoClaims(cleanStr(item, 220), bingoAllowed), telemetry.keyTurns),
          )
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
        const rawTitle = cleanStr(rm.title, 70) || `Turn ${turn.turnNumber}`;
        const tag = koachMomentTag(turn);
        const claimText = `${rawTitle} ${explanation}`;
        const claimValid =
          koachBingoClaimValid(claimText, turn) &&
          !hasFalseBingoWordClaim(claimText, turn) &&
          !/\b\d{1,2}[A-O]\b/.test(claimText);
        parsedMoments.push({
          ply: turn.ply,
          turnNumber: turn.turnNumber,
          tag,
          title: claimValid
            ? fixBingoWordClaims(rawTitle, [turn])
            : defaultMomentTitle(tag, turn),
          explanation: claimValid
            ? fixBingoWordClaims(explanation, [turn])
            : koachMomentFallbackText(turn),
          playedSummary: `${turn.playedCoord} ${turn.playedWord} (${turn.playedScore} pts)`,
          bestSummary: `${turn.bestCoord} ${turn.bestWord} (${turn.bestScore} pts)`,
        });
      }
    }

    const skills: KoachSkillMetric[] = buildSkillMetrics(telemetry).map((s) => {
      // Bingo vision is a count, not an opinion: keep the deterministic note.
      if (s.key === "bingoVision") return s;
      const note = fixBingoWordClaims(
        scrubBingoClaims(cleanStr(parsed.skillNotes?.[s.key], 180), bingoAllowed),
        telemetry.keyTurns,
      );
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
        headline: safeHeadline,
        verdict: safeVerdict,
        howToWinNext,
        skills,
        keyMoments: parsedMoments,
        nextPracticeFocus:
          fixBingoWordClaims(
            scrubBingoClaims(cleanStr(parsed.nextPracticeFocus, 240), bingoAllowed),
            telemetry.keyTurns,
          ) ||
          howToWinNext[0] ||
          "",
        generatedAt: Date.now(),
      },
      telemetry,
    );
  } catch {
    return null;
  }
}
