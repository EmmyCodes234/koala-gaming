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

async function loadBiggies() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-vegas-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/vegasBiggies.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

function tile(letter, turnPlayed, isBlank = false) {
  return { letter, points: isBlank ? 0 : 1, isBlank, locked: true, turnPlayed };
}

function baseGame(overrides = {}) {
  return {
    status: "done",
    winnerIndex: 0,
    endReason: "Player One played out (+6 rack bonus)",
    board: {},
    moves: [],
    playerOne: { rack: [] },
    playerTwo: { rack: [] },
    ...overrides,
  };
}

test("played letter tile awards its Biggie to the player who played it", async () => {
  const { resolveBiggies } = await loadBiggies();
  const game = baseGame({
    board: { "7,7": tile("Q", 1), "7,8": tile("A", 1) },
    moves: [{ turn: 1, playerIndex: 0, kind: "play", tilesPlaced: [] }],
    playerOne: { rack: [{ letter: "B" }] },
    playerTwo: { rack: [{ letter: "C" }] },
  });
  const { awards, unresolved } = resolveBiggies(game);
  const q = awards.find((a) => a.category === "Q");
  assert.equal(q?.playerIndex, 0);
  assert.equal(q?.resolutionType, "PLAYED");
  assert.ok(unresolved.includes("J"));
});

test("a blank played as Q does not award the Q Biggie", async () => {
  const { resolveBiggies } = await loadBiggies();
  const game = baseGame({
    board: { "7,7": tile("Q", 1, true) },
    moves: [{ turn: 1, playerIndex: 1, kind: "play", tilesPlaced: [] }],
    playerOne: { rack: [{ letter: "Q" }] },
    playerTwo: { rack: [] },
  });
  const { awards } = resolveBiggies(game);
  const q = awards.find((a) => a.category === "Q");
  assert.equal(q?.playerIndex, 0);
  assert.equal(q?.resolutionType, "REMAINING_ON_RACK");
  const firstBlank = awards.find((a) => a.category === "FIRST_BLANK");
  assert.equal(firstBlank?.playerIndex, 1);
  assert.equal(firstBlank?.resolutionType, "PLAYED");
});

test("letter still on rack at game end awards its holder", async () => {
  const { resolveBiggies } = await loadBiggies();
  const game = baseGame({
    playerOne: { rack: [{ letter: "Z" }] },
    playerTwo: { rack: [{ letter: "J" }] },
  });
  const { awards } = resolveBiggies(game);
  assert.equal(awards.find((a) => a.category === "Z")?.playerIndex, 0);
  assert.equal(awards.find((a) => a.category === "Z")?.resolutionType, "REMAINING_ON_RACK");
  assert.equal(awards.find((a) => a.category === "J")?.playerIndex, 1);
});

test("both blanks held at end award one category each; totals are holder-true", async () => {
  const { resolveBiggies, summarizeBiggies } = await loadBiggies();
  const game = baseGame({
    playerOne: { rack: [{ letter: "?" }] },
    playerTwo: { rack: [{ letter: "?" }] },
  });
  const { awards } = resolveBiggies(game);
  const blanks = awards.filter((a) => a.category.endsWith("BLANK"));
  assert.equal(blanks.length, 2);
  assert.deepEqual(summarizeBiggies(blanks), [1, 1]);
});

test("bingo Biggies go to the first two 7-tile turns in order", async () => {
  const { resolveBiggies } = await loadBiggies();
  const board = {};
  // Turn 3 (seat 1): seven tiles. Turn 6 (seat 0): seven tiles.
  for (let i = 0; i < 7; i++) board[`7,${i}`] = tile("A", 3);
  for (let i = 0; i < 7; i++) board[`8,${i}`] = tile("B", 6);
  const game = baseGame({
    board,
    moves: [
      { turn: 3, playerIndex: 1, kind: "play", tilesPlaced: [] },
      { turn: 6, playerIndex: 0, kind: "play", tilesPlaced: [] },
    ],
  });
  const { awards } = resolveBiggies(game);
  assert.equal(awards.find((a) => a.category === "FIRST_BINGO")?.playerIndex, 1);
  assert.equal(awards.find((a) => a.category === "SECOND_BINGO")?.playerIndex, 0);
});

test("forfeit sweeps every unresolved category to the opponent, played ones stay", async () => {
  const { resolveBiggies } = await loadBiggies();
  const game = baseGame({
    winnerIndex: 1,
    endReason: "Player One resigned",
    board: { "7,7": tile("X", 2) },
    moves: [{ turn: 2, playerIndex: 0, kind: "play", tilesPlaced: [] }],
    playerOne: { rack: [{ letter: "K" }] },
    playerTwo: { rack: [{ letter: "?" }] },
  });
  const { awards, unresolved } = resolveBiggies(game);
  assert.equal(awards.find((a) => a.category === "X")?.playerIndex, 0);
  assert.equal(awards.find((a) => a.category === "X")?.resolutionType, "PLAYED");
  const swept = awards.filter((a) => a.resolutionType === "FORFEIT_RESOLUTION");
  // K (held by forfeiter), J/Q/Z (in bag), blanks are played? No: one blank
  // held by P2 resolves normally as REMAINING_ON_RACK before the sweep, the
  // other blank + both bingos sweep to P2.
  assert.ok(swept.length >= 5);
  assert.ok(swept.every((a) => a.playerIndex === 1));
  assert.equal(awards.find((a) => a.category === "K")?.playerIndex, 1);
  assert.equal(awards.find((a) => a.category === "K")?.resolutionType, "FORFEIT_RESOLUTION");
  assert.deepEqual(unresolved, []);
});

test("timeout is not a forfeit: bag tiles and unachieved bingos stay unresolved", async () => {
  const { resolveBiggies } = await loadBiggies();
  const game = baseGame({
    winnerIndex: 1,
    endReason: "Player One timed out after 5m overtime.",
    playerOne: { rack: [{ letter: "K" }] },
    playerTwo: { rack: [] },
  });
  const { awards, unresolved } = resolveBiggies(game);
  assert.equal(awards.find((a) => a.category === "K")?.playerIndex, 0);
  assert.equal(awards.find((a) => a.category === "K")?.resolutionType, "REMAINING_ON_RACK");
  assert.ok(unresolved.includes("J"));
  assert.ok(unresolved.includes("FIRST_BINGO"));
});

test("derivation is deterministic (safe to re-run for idempotent sync)", async () => {
  const { resolveBiggies } = await loadBiggies();
  const game = baseGame({
    board: { "7,7": tile("J", 1) },
    moves: [{ turn: 1, playerIndex: 0, kind: "play", tilesPlaced: [] }],
    playerOne: { rack: [{ letter: "?" }, { letter: "?" }] },
  });
  const first = resolveBiggies(game);
  const second = resolveBiggies(game);
  assert.deepEqual(first, second);
  assert.equal(first.awards.filter((a) => a.category.endsWith("BLANK")).length, 2);
});

test("live resolution only awards played Biggies, never rack-held", async () => {
  const { resolveLiveBiggies } = await loadBiggies();
  const board = { "7,7": tile("Q", 1), "7,8": tile("A", 1, true) };
  for (let i = 0; i < 7; i++) board[`8,${i}`] = tile("B", 2);
  const game = baseGame({
    status: "live",
    board,
    moves: [
      { turn: 1, playerIndex: 0, kind: "play", tilesPlaced: [] },
      { turn: 2, playerIndex: 1, kind: "play", tilesPlaced: [] },
    ],
    playerOne: { rack: [{ letter: "Z" }] },
    playerTwo: { rack: [] },
  });
  const { awards, unresolved } = resolveLiveBiggies(game);
  assert.equal(awards.find((a) => a.category === "Q")?.playerIndex, 0);
  assert.equal(awards.find((a) => a.category === "FIRST_BLANK")?.playerIndex, 0);
  assert.equal(awards.find((a) => a.category === "FIRST_BINGO")?.playerIndex, 1);
  assert.ok(!awards.some((a) => a.category === "Z"));
  assert.ok(unresolved.includes("Z"));
});
