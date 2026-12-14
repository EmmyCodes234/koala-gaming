import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");

const root = path.resolve(import.meta.dirname, "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-koach-test-"));
after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function loadTsModule(relPath) {
  const entry = path.join(root, relPath);
  const outFile = path.join(
    tmpDir,
    relPath.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"),
  );
  await esbuild.build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href);
}

test("isKoachEligibleGame blocks bot-vs-bot and live matches, allows human matches", async () => {
  const { isKoachEligibleGame } = await loadTsModule("src/lib/koach.ts");
  assert.equal(
    isKoachEligibleGame({
      status: "done",
      playerOne: { botId: "ackee" },
      playerTwo: { botId: "dropbear" },
    }),
    false,
  );
  assert.equal(
    isKoachEligibleGame({
      status: "live",
      playerOne: { userId: "u1" },
      playerTwo: { botId: "dropbear" },
    }),
    false,
  );
  assert.equal(
    isKoachEligibleGame({
      status: "done",
      playerOne: { userId: "u1" },
      playerTwo: { botId: "dropbear" },
    }),
    true,
  );
  assert.equal(
    isKoachEligibleGame({
      status: "done",
      playerOne: { userId: "u1" },
      playerTwo: { userId: "u2" },
    }),
    true,
  );
});

test("computeKoachMatchTelemetry detects missed bingo and builds playable PersonalLeak in Forge", async () => {
  const { getKwgLexicon, getAckeeEvaluator } = await loadTsModule("src/server/ackeePool.ts");
  const { computeKoachMatchTelemetry } = await loadTsModule("src/lib/ackee/analyzer.ts");
  const { createPersonalLeakPuzzle, playPersonalLeakMove } = await loadTsModule(
    "src/lib/ackee/sequence.ts",
  );
  const { extractPersonalLeaksFromTelemetry } = await loadTsModule("src/server/koach/coach.ts");

  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);

  // Turn 1: P1 misses an obvious opening 7-tile bingo on AEIRSTN (retains weak play AT on 8H)
  const gameMoves = [
    {
      playerIndex: 0,
      kind: "play",
      coord: "8H",
      word: "AT",
      points: 4,
      totalScore: 4,
      rackStr: "AEIRSTN",
      tilesPlaced: [
        { r: 7, c: 7, letter: "A", isBlank: false },
        { r: 7, c: 8, letter: "T", isBlank: false },
      ],
    },
    {
      playerIndex: 1,
      kind: "play",
      coord: "7G",
      word: "OX",
      points: 18,
      totalScore: 18,
      rackStr: "OXBCDEF",
      tilesPlaced: [
        { r: 6, c: 6, letter: "O", isBlank: false },
        { r: 6, c: 7, letter: "X", isBlank: false },
      ],
    },
  ];

  const { report, seats } = computeKoachMatchTelemetry({
    gameMoves,
    playerOneName: "Ada",
    playerTwoName: "Dropbear",
    kwg,
    evaluator,
  });

  assert.equal(report.totalPliesAnalyzed, 2);
  assert.equal(seats[0].bingosMissed, 1);
  assert.ok(seats[0].leakCandidates.length >= 1, "Missed bingo must produce a leak candidate");

  const leaks = extractPersonalLeaksFromTelemetry({
    game: { id: "g_test_1", dictionary: "CSW24" },
    telemetry: seats[0],
  });
  assert.equal(leaks.length, seats[0].leakCandidates.length);
  const bingoLeak = leaks[0];
  assert.equal(bingoLeak.isMissedBingo, true);
  assert.ok(bingoLeak.bestScore >= 60);

  // Drill the exact leak inside Personal Forge puzzle logic
  const puzzle = createPersonalLeakPuzzle(bingoLeak);
  assert.equal(puzzle.initial.youRack.length, 7);

  // Weak play should be graded lost
  const weakPlay = playPersonalLeakMove({
    snapshot: puzzle.initial,
    kwg,
    leak: bingoLeak,
    tilesPlaced: [
      { r: 7, c: 7, letter: "A", isBlank: false },
      { r: 7, c: 8, letter: "T", isBlank: false },
    ],
  });
  assert.equal(weakPlay.kind, "ok");
  assert.equal(weakPlay.events.status, "lost");

  // Finding Ackee's best play wins the drill
  const sharpPlay = playPersonalLeakMove({
    snapshot: puzzle.initial,
    kwg,
    leak: bingoLeak,
    tilesPlaced: bingoLeak.bestTilesPlaced,
  });
  assert.equal(sharpPlay.kind, "ok");
  assert.equal(sharpPlay.events.status, "won");
});

test("attachKoachMovePreviews attaches played and best tiles and the overlay handles shared squares", async () => {
  const { getKwgLexicon, getAckeeEvaluator } = await loadTsModule("src/server/ackeePool.ts");
  const { computeKoachMatchTelemetry } = await loadTsModule("src/lib/ackee/analyzer.ts");
  const { attachKoachMovePreviews, KOACH_ANALYSIS_VERSION } = await loadTsModule("src/lib/koach.ts");
  const { buildKoachBoardOverlay, hasDistinctBest } = await loadTsModule("src/lib/koachPreview.ts");

  const kwg = getKwgLexicon("CSW24");
  const evaluator = getAckeeEvaluator("CSW24", true);
  const gameMoves = [
    {
      playerIndex: 0,
      kind: "play",
      coord: "8H",
      word: "AT",
      points: 4,
      totalScore: 4,
      rackStr: "AEIRSTN",
      tilesPlaced: [
        { r: 7, c: 7, letter: "A", isBlank: false },
        { r: 7, c: 8, letter: "T", isBlank: false },
      ],
    },
  ];

  const { seats } = computeKoachMatchTelemetry({
    gameMoves,
    playerOneName: "Ada",
    playerTwoName: "Dropbear",
    kwg,
    evaluator,
  });

  const turn = seats[0].keyTurns[0];
  assert.ok(turn, "a missed bingo must produce at least one key turn");
  assert.equal(turn.playedTilesPlaced.length, 2);
  assert.ok(turn.bestTilesPlaced.length >= 7, "notable miss stores the best bingo tiles");

  const analysis = attachKoachMovePreviews(
    {
      seatIndex: 0,
      playerName: "Ada",
      opponentName: "Dropbear",
      outcome: "lost",
      provider: "fallback",
      model: "test",
      headline: "Test",
      verdict: "Test",
      howToWinNext: [],
      skills: [],
      keyMoments: [
        {
          ply: turn.ply,
          turnNumber: turn.turnNumber,
          tag: "missed_bingo",
          title: "Missed bonus",
          explanation: "Test",
          playedSummary: "8H AT",
          bestSummary: "8F ASTERIN",
        },
      ],
      nextPracticeFocus: "Test",
      generatedAt: 1,
    },
    seats[0],
  );

  assert.equal(analysis.analysisVersion, KOACH_ANALYSIS_VERSION);
  assert.deepEqual(analysis.keyMoments[0].playedMove.tilesPlaced, gameMoves[0].tilesPlaced);
  assert.ok(analysis.keyMoments[0].bestMove.tilesPlaced.length >= 7);

  // Fixed overlay fixture: KI played, PUKU best, with K/I shared.
  const syntheticPlayed = {
    coord: "8H",
    word: "KI",
    score: 12,
    tilesPlaced: [
      { r: 7, c: 7, letter: "K", isBlank: false },
      { r: 7, c: 8, letter: "I", isBlank: false },
    ],
  };
  const syntheticBest = {
    coord: "8F",
    word: "PUKU",
    score: 20,
    tilesPlaced: [
      { r: 7, c: 5, letter: "P", isBlank: false },
      { r: 7, c: 6, letter: "U", isBlank: false },
      { r: 7, c: 7, letter: "K", isBlank: false },
      { r: 7, c: 8, letter: "I", isBlank: false },
    ],
  };
  assert.equal(hasDistinctBest(syntheticBest, syntheticPlayed), true);
  assert.equal(hasDistinctBest(syntheticBest, syntheticBest), false);

  const board = {
    "7,7": { letter: "K" },
    "7,8": { letter: "I" },
  };
  const overlay = buildKoachBoardOverlay({ best: syntheticBest, mode: "both", board });
  assert.deepEqual(overlay.sharedKeys.sort(), ["7,7", "7,8"]);
  assert.deepEqual(Object.keys(overlay.ghostBoard).sort(), ["7,5", "7,6"]);
  assert.equal(overlay.conflicts, 0);

  // A different letter on a played square is a conflict; best-only still renders it.
  const conflict = buildKoachBoardOverlay({
    best: syntheticBest,
    mode: "both",
    board: {
      "7,7": { letter: "Z" },
      "7,8": { letter: "I" },
    },
  });
  assert.equal(conflict.conflicts, 1);
  assert.deepEqual(conflict.sharedKeys, ["7,8"]);
  assert.equal(conflict.conflictBoard["7,7"].letter, "K");

  const bestOnly = buildKoachBoardOverlay({ best: syntheticBest, mode: "best", board: {} });
  assert.equal(Object.keys(bestOnly.ghostBoard).length, 4);
});

test("resolveKoachLlmConfig switches between Groq and DeepSeek, and reports unavailable offline", async () => {
  const { resolveKoachLlmConfig, generateKoachNarrative } = await loadTsModule(
    "src/server/koach/llm.ts",
  );

  const prevProv = process.env.KOACH_PROVIDER;
  const prevGroq = process.env.GROQ_API_KEY;
  const prevDs = process.env.DEEPSEEK_API_KEY;

  try {
    process.env.KOACH_PROVIDER = "groq";
    process.env.GROQ_API_KEY = "gsk_test_only";
    delete process.env.DEEPSEEK_API_KEY;
    const groqCfg = resolveKoachLlmConfig();
    assert.equal(groqCfg?.provider, "groq");
    assert.match(groqCfg?.endpoint ?? "", /api\.groq\.com/);

    process.env.KOACH_PROVIDER = "deepseek";
    process.env.DEEPSEEK_API_KEY = "sk_ds_test_only";
    const dsCfg = resolveKoachLlmConfig();
    assert.equal(dsCfg?.provider, "deepseek");
    assert.match(dsCfg?.endpoint ?? "", /api\.deepseek\.com/);

    // No keys: Koach must report unavailable rather than invent a report.
    delete process.env.KOACH_PROVIDER;
    delete process.env.GROQ_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    const offline = await generateKoachNarrative({
      telemetry: {
        seat: 0,
        name: "Ada",
        finalScore: 340,
        opponentFinalScore: 392,
        turnsAnalyzed: 12,
        accuracyPct: 79,
        avgEquityLoss: 5.8,
        estimatedElo: 1860,
        bingosPlayed: 1,
        bingosMissed: 1,
        endgameLoss: 14,
        totalLoss: 69.6,
        skills: {
          bingoVision: 77,
          rackDiscipline: 82,
          boardCraft: 78,
          endgamePrecision: 74,
        },
        keyTurns: [
          {
            ply: 8,
            turnNumber: 9,
            seat: 0,
            kind: "play",
            rackStr: "AEIRSTN",
            bagCountBefore: 44,
            playerScoreBefore: 160,
            opponentScoreBefore: 185,
            playedWord: "RAT",
            playedCoord: "8H",
            playedScore: 14,
            playedIsBingo: false,
            bestWord: "RETINAS",
            bestCoord: "H4",
            bestScore: 76,
            bestIsBingo: true,
            bestLeave: "",
            bestTilesPlaced: [],
            equityLoss: 62,
            scoreDelta: 62,
          },
        ],
        leakCandidates: [],
      },
      opponentName: "Dropbear",
      outcome: "lost",
      dictionary: "CSW24",
    });

    assert.equal(offline, null);
  } finally {
    if (prevProv === undefined) delete process.env.KOACH_PROVIDER;
    else process.env.KOACH_PROVIDER = prevProv;
    if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevGroq;
    if (prevDs === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevDs;
  }
});

test("koachMomentTag is deterministic from telemetry facts, never the model's guess", async () => {
  const { koachMomentTag } = await loadTsModule("src/lib/koach.ts");
  const base = { bagCountBefore: 40, equityLoss: 20, playedScore: 30 };
  assert.equal(
    koachMomentTag({ ...base, bestIsBingo: true, playedIsBingo: false }),
    "missed_bingo",
  );
  assert.equal(
    koachMomentTag({ ...base, bestIsBingo: true, playedIsBingo: true }),
    "brilliant",
  );
  assert.equal(
    koachMomentTag({ ...base, bagCountBefore: 4, bestIsBingo: false, playedIsBingo: false }),
    "endgame",
  );
  assert.equal(
    koachMomentTag({ ...base, equityLoss: 0.5, playedScore: 62, bestIsBingo: false, playedIsBingo: false }),
    "brilliant",
  );
  assert.equal(
    koachMomentTag({ ...base, bestIsBingo: false, playedIsBingo: false }),
    "turning_point",
  );
  assert.equal(
    koachMomentTag({ ...base, equityLoss: 5, bestIsBingo: false, playedIsBingo: false }),
    "better_line",
  );
});

test("bingo claims validate against tiles placed, and fallbacks never call a short word a bingo", async () => {
  const { koachBingoClaimValid, koachMomentFallbackText, scrubBingoClaims } =
    await loadTsModule("src/lib/koach.ts");

  // ABOLLA shape: a 7-tile parallel play whose longest word is 6 letters.
  const abollaTurn = {
    turnNumber: 17,
    playedWord: "CALF",
    playedCoord: "3G",
    playedScore: 18,
    playedIsBingo: false,
    playedLeave: "AE",
    bestWord: "ABOLLA",
    bestCoord: "F10",
    bestScore: 82,
    bestIsBingo: true,
    bestLeave: "",
    equityLoss: 38.4,
  };
  assert.equal(koachBingoClaimValid("you missed a bingo here", abollaTurn), true);
  const fallback = koachMomentFallbackText(abollaTurn);
  assert.match(fallback, /7-tile bingo play/);
  assert.doesNotMatch(fallback, /ABOLLA bingo/);
  assert.match(fallback, /ABOLLA at F10 \(82 pts\)/);

  const noBingoTurn = { ...abollaTurn, bestIsBingo: false, bestTilesPlacedCount: 6 };
  assert.equal(koachBingoClaimValid("you missed the ABOLLA bingo", noBingoTurn), false);
  assert.equal(koachBingoClaimValid("you missed a better play", noBingoTurn), true);

  assert.equal(scrubBingoClaims("Great bingo hunting", false), "Great big play hunting");
  assert.equal(scrubBingoClaims("Great bingo hunting", true), "Great bingo hunting");
});

test("fixBingoWordClaims rephrases word-as-bingo claims by tiles actually placed", async () => {
  const { fixBingoWordClaims, hasFalseBingoWordClaim } = await loadTsModule("src/lib/koach.ts");
  const abollaTurn = {
    playedWord: "CALF",
    playedTilesPlacedCount: 4,
    bestWord: "ABOLLA",
    bestTilesPlacedCount: 7,
  };
  // 7-tile play, 6-letter word: "ABOLLA bingo" becomes "bingo play ABOLLA".
  assert.equal(
    fixBingoWordClaims("the missed 82-point ABOLLA bingo on turn 17", [abollaTurn]),
    "the missed 82-point bingo play ABOLLA on turn 17",
  );
  assert.equal(hasFalseBingoWordClaim("the missed ABOLLA bingo", abollaTurn), false);
  // 6-tile play: claiming a bingo at all is false.
  const sixTileTurn = { ...abollaTurn, bestTilesPlacedCount: 6 };
  assert.equal(hasFalseBingoWordClaim("the missed ABOLLA bingo", sixTileTurn), true);
  assert.equal(
    fixBingoWordClaims("the missed ABOLLA bingo", [sixTileTurn]),
    "the missed ABOLLA big play",
  );
});
