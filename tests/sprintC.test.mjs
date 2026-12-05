import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "..");

async function loadBundle(relPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-sprintc-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, relPath)],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: {
      "@": path.join(root, "src"),
    },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

test("parseGcgToGame parses coords, hook tiles, blanks, phony rollbacks, and overtime cleanly", async () => {
  const gcg = await loadBundle("src/lib/gcg.ts");
  const sample = `#title Test Match
#player1 alice Alice
#player2 bob Bob
#note Lexicon: NWL23
>alice: AEINSTX 8D TAXINES +90 90
>bob: CDEILOR H7 .OLDCORe +74 74
>alice: AAAAAAA 9A ZZZZZZZ +30 120
>bob: QXZ -- -30 90
>alice: AEILOU -3 +0 90
>bob: BDF -overtime -10 64
`;
  const parsed = gcg.parseGcgToGame(sample);
  assert.equal(parsed.dictionary, "NWL23");
  assert.equal(parsed.playerOne.name, "Alice");
  assert.equal(parsed.playerTwo.name, "Bob");
  assert.equal(parsed.moves.length, 6);

  // Move 1: 8D TAXINES (7 tiles placed)
  assert.equal(parsed.moves[0].kind, "play");
  assert.equal(parsed.moves[0].tilesPlaced.length, 7);

  // Move 2: H7 .OLDCORe (through row 8H already occupied, blank at lowercase 'e')
  const blankTile = parsed.moves[1].tilesPlaced.find((t) => t.isBlank);
  assert.ok(blankTile);
  assert.equal(blankTile.letter, "E");

  // Move 3 was challenged off by Move 4 (`-- -30`)
  assert.equal(parsed.moves[2].challenged, true);
  assert.equal(parsed.moves[2].challengeResult, "upheld");

  // Final board at ply 6 should NOT contain ZZZZZZZ tiles
  const boardView = gcg.buildBoardAtPly(parsed.moves, parsed.moves.length);
  assert.equal(boardView.board["8,0"], undefined);
  assert.ok(boardView.board["7,3"]); // T of TAXINES at 8D (row 7, col 3)
  assert.equal(boardView.p1Score, 90);
  assert.equal(boardView.p2Score, 64);
});

test("advanceDailyStreak handles consecutive days, idempotent same-day retries, and resets", async () => {
  const daily = await loadBundle("src/lib/dailyUtils.ts");

  const day1 = daily.advanceDailyStreak({
    currentStreak: 0,
    bestStreak: 0,
    dateKey: "2026-12-05",
  });
  assert.equal(day1.dailyStreak, 1);
  assert.equal(day1.dailyBestStreak, 1);
  assert.equal(day1.alreadySolvedToday, false);

  const retrySameDay = daily.advanceDailyStreak({
    currentStreak: day1.dailyStreak,
    bestStreak: day1.dailyBestStreak,
    lastSolvedDate: day1.dailyLastSolvedDate,
    solvedDates: day1.dailySolvedDates,
    dateKey: "2026-12-05",
  });
  assert.equal(retrySameDay.dailyStreak, 1);
  assert.equal(retrySameDay.alreadySolvedToday, true);

  const day2 = daily.advanceDailyStreak({
    currentStreak: day1.dailyStreak,
    bestStreak: day1.dailyBestStreak,
    lastSolvedDate: day1.dailyLastSolvedDate,
    solvedDates: day1.dailySolvedDates,
    dateKey: "2026-12-06",
  });
  assert.equal(day2.dailyStreak, 2);
  assert.equal(day2.dailyBestStreak, 2);

  const gapReset = daily.advanceDailyStreak({
    currentStreak: 5,
    bestStreak: 5,
    lastSolvedDate: "2026-12-01",
    dateKey: "2026-12-05",
  });
  assert.equal(gapReset.dailyStreak, 1);
  assert.equal(gapReset.dailyBestStreak, 5);
});

test("Ackee deep analysis and whole-game report compute valid sim metrics and accuracy", async () => {
  const analyzer = await loadBundle("src/lib/ackee/analyzer.ts");
  const ackeePool = await loadBundle("src/server/ackeePool.ts");
  const { Board } = await loadBundle("src/lib/ackee/board.ts");

  const kwg = ackeePool.getKwgLexicon("CSW24");
  const evaluator = ackeePool.getAckeeEvaluator("CSW24", true);
  const board = new Board();

  const deep = analyzer.analyzePositionDeep({
    board,
    kwg,
    evaluator,
    rack: ["A", "E", "I", "N", "R", "S", "T"],
    scoreSpread: 0,
    simIterations: 6,
  });
  assert.ok(deep.candidates.length >= 10);
  assert.ok(typeof deep.candidates[0].winPct === "number");
  assert.ok(typeof deep.candidates[0].bingoPct === "number");

  // Whole-game report across 1 opening bingo move
  const top = deep.candidates[0];
  const report = analyzer.computeWholeGameReport({
    gameMoves: [
      {
        playerIndex: 0,
        kind: "play",
        coord: top.coord,
        word: top.word,
        points: top.score,
        rackStr: "AEINRST",
        tilesPlaced: top.tilesPlaced,
      },
    ],
    playerOneName: "P1",
    playerTwoName: "P2",
    kwg,
    evaluator,
  });
  assert.equal(report.totalPliesAnalyzed, 1);
  assert.equal(report.players[0].accuracyPct, 100);
  assert.equal(report.players[0].avgEquityLoss, 0);
});
