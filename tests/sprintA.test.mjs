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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-sprinta-"));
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

test("gameFormat maps brackets, buckets, deltas, and share copy cleanly", async () => {
  const fmt = await loadBundle("src/lib/gameFormat.ts");

  assert.equal(fmt.getSpeedBracketLabel(3), "Blitz");
  assert.equal(fmt.getSpeedBracketLabel(10), "Rapid");
  assert.equal(fmt.getSpeedBracketLabel(25), "Regular");

  assert.equal(fmt.getRatingBucket("CSW24", 3), "cswBlitz");
  assert.equal(fmt.getRatingBucket("CSW24", 10), "cswRapid");
  assert.equal(fmt.getRatingBucket("CSW24", 20), "cswRegular");
  assert.equal(fmt.getRatingBucket("NWL23", 10), "nwlRapid");

  assert.equal(
    fmt.formatGameFormatLine({ dictionary: "CSW24", minutesPerSide: 10, overtimeMaxSec: 60 }),
    "Rapid 10/1 · Classic · CSW24",
  );
  assert.equal(fmt.formatChallengeRuleLabel("void"), "Void challenge");
  assert.equal(fmt.formatChallengeBadge("five"), "+5");
  assert.equal(fmt.formatRatingDelta(14), "+14");
  assert.equal(fmt.formatRatingDelta(-9), "-9");

  const share = fmt.buildPostGameShareText({
    gameId: "g123",
    p1Name: "Emmanuel",
    p2Name: "Bramble",
    p1Score: 412,
    p2Score: 368,
    winnerIndex: 0,
    dictionary: "CSW24",
    minutesPerSide: 10,
    overtimeMaxSec: 300,
    bestWord: { word: "QUARTZY", points: 92 },
  });
  assert.match(share, /Emmanuel beat Bramble \(412–368\)/);
  assert.match(share, /CSW24 · Rapid 10\/5/);
  assert.match(share, /Best word: QUARTZY \(\+92\)/);
  assert.match(share, /https:\/\/koalas\.lol\/watch\/g123\?analyze=1/);
});

test("exportGameToGcg formats headers, plays, swaps, passes, and overtime penalties", async () => {
  const gcg = await loadBundle("src/lib/gcg.ts");
  const out = gcg.exportGameToGcg({
    id: "abc",
    dictionary: "CSW24",
    minutesPerSide: 10,
    overtimeMaxSec: 60,
    endReason: "Emmanuel won",
    playerOne: { name: "Emmanuel", handle: "emma", score: 42 },
    playerTwo: { name: "Bramble", handle: "bramble", score: 10 },
    moves: [
      {
        turn: 1,
        playerIndex: 0,
        playerName: "Emmanuel",
        playerHandle: "emma",
        avatarUrl: "",
        coord: "8D",
        word: "KOALA",
        hookedWord: "KOALA",
        rackStr: "AKLOAEI",
        prevScore: 0,
        points: 22,
        totalScore: 22,
        clockSecAfter: 580,
        kind: "play",
        time: "12:00",
      },
      {
        turn: 2,
        playerIndex: 1,
        playerName: "Bramble",
        playerHandle: "bramble",
        avatarUrl: "",
        coord: "—",
        word: "Pass",
        hookedWord: "Pass",
        rackStr: "AEIOUUT",
        prevScore: 0,
        points: 0,
        totalScore: 0,
        clockSecAfter: 595,
        kind: "pass",
        time: "12:01",
      },
      {
        turn: 3,
        playerIndex: 0,
        playerName: "Emmanuel",
        playerHandle: "emma",
        avatarUrl: "",
        coord: "—",
        word: "Overtime",
        hookedWord: "Overtime",
        rackStr: "AEI",
        prevScore: 22,
        points: -10,
        totalScore: 12,
        clockSecAfter: -5,
        kind: "overtime",
        time: "12:12",
      },
    ],
  });

  assert.match(out, /#player1 emma Emmanuel/);
  assert.match(out, />emma: AKLOAEI 8D KOALA \+22 22/);
  assert.match(out, />bramble: AEIOUUT - \+0 0/);
  assert.match(out, />emma: AEI -overtime -10 12/);
  assert.match(out, /#note Result: Emmanuel won/);
});
