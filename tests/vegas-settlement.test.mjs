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

async function loadScorecard() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-vegas-settlement-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/vegasScorecard.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

test("stake is settled per game: 4-0 at ₦1,000 with +8 Biggies at ₦500 nets ₦8,000", async () => {
  const { computeVegasSettlement } = await loadScorecard();
  const settlement = computeVegasSettlement({
    stakePerGameKobo: 100_000, // ₦1,000 per game
    biggieValueKobo: 50_000, // ₦500 per Biggie
    gamesWon: [4, 0],
    biggieTotals: [13, 5], // +8 to player 0
  });

  assert.equal(settlement.winnerIdx, 0);
  assert.equal(settlement.stakeToWinnerKobo, 400_000); // 4 games x ₦1,000
  assert.equal(settlement.biggieToWinnerKobo, 400_000); // 8 x ₦500
  assert.equal(settlement.netToWinnerKobo, 800_000); // ₦8,000
});

test("per-game stakes offset: a 4-3 series win nets only the one-game stake differential", async () => {
  const { computeVegasSettlement } = await loadScorecard();
  const settlement = computeVegasSettlement({
    stakePerGameKobo: 100_000,
    biggieValueKobo: 50_000,
    gamesWon: [4, 3],
    biggieTotals: [6, 8], // winner trails 2 on Biggies
  });

  assert.equal(settlement.stakeToWinnerKobo, 100_000);
  assert.equal(settlement.biggieToWinnerKobo, -100_000);
  assert.equal(settlement.netToWinnerKobo, 0);
});

test("settlement reverses correctly when player 1 wins the series", async () => {
  const { computeVegasSettlement } = await loadScorecard();
  const settlement = computeVegasSettlement({
    stakePerGameKobo: 100_000,
    biggieValueKobo: 50_000,
    gamesWon: [2, 4],
    biggieTotals: [9, 7],
  });

  assert.equal(settlement.winnerIdx, 1);
  assert.equal(settlement.stakeToPlayerZeroKobo, -200_000);
  assert.equal(settlement.netToPlayerZeroKobo, -100_000);
  assert.equal(settlement.netToWinnerKobo, 100_000);
});

test("exported final scorecard breaks the stake out per game", async () => {
  const { buildVegasScorecardHtml, computeVegasSettlement } = await loadScorecard();
  const settlement = computeVegasSettlement({
    stakePerGameKobo: 100_000,
    biggieValueKobo: 50_000,
    gamesWon: [4, 0],
    biggieTotals: [13, 5],
  });
  const html = buildVegasScorecardHtml({
    playerName: "Emmanuel",
    subjectHandle: "winner",
    opponentHandle: "loser",
    stateLine: "@winner wins the series",
    gamesWonOwn: 4,
    gamesWonOpp: 0,
    stakeKobo: 100_000,
    biggieValueKobo: 50_000,
    totalsOwn: 13,
    totalsOpp: 5,
    rows: [],
    categoryRows: [],
    termsRows: [["Stake per game, each player", "₦1,000"]],
    termsNote: "",
    boutUrlPath: "/vegas/bout/test",
    net: {
      kind: "final",
      amountKobo: settlement.netToWinnerKobo,
      receiver: "winner",
      payer: "loser",
      winner: "winner",
      loser: "loser",
    },
  });

  assert.match(html, /Game stakes/);
  assert.match(html, /4-0 at ₦1,000 per game/);
  assert.match(html, /₦8,000/);
});
