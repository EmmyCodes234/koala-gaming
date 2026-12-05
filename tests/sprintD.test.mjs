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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-sprintd-"));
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

async function loadEngine() {
  const sequence = await loadBundle("src/lib/ackee/sequence.ts");
  const kwgMod = await loadBundle("src/lib/ackee/kwg.ts");
  const evalMod = await loadBundle("src/lib/ackee/eval.ts");

  const bytes = fs.readFileSync(path.join(root, "data", "ackee", "CSW24.kwg"));
  const kwg = new kwgMod.KwgLexicon("CSW24").loadFromBytes(bytes);
  const evaluator = new evalMod.Evaluator(null);
  return { sequence, kwg, evaluator };
}

test("The Forge builds a winning sequence with the opponent's rack open", async () => {
  const { sequence, kwg, evaluator } = await loadEngine();

  const puzzle = sequence.generateForgePuzzle({ kwg, evaluator, seed: 11 });
  assert.ok(puzzle, "the forge should build a puzzle for the test seed");
  assert.ok(puzzle.initial.youRack.length >= 2 && puzzle.initial.youRack.length <= 5);
  assert.ok(puzzle.initial.themRack.length >= 2 && puzzle.initial.themRack.length <= 5);
  assert.ok(puzzle.difficulty.stars >= 1 && puzzle.difficulty.stars <= 5);
  assert.equal(puzzle.solution.result, "won");
  assert.ok(puzzle.solution.margin > 0);
  assert.ok(puzzle.solution.steps.length >= 3);
  assert.ok(puzzle.brief.length > 20);

  const payload = sequence.forgePayloadFromSnapshot(puzzle.initial, {
    gameId: "test-game",
    puzzleNumber: 42,
    isDaily: true,
    difficulty: puzzle.difficulty,
    brief: puzzle.brief,
    kwg,
  });
  assert.deepEqual(payload.themRack, puzzle.initial.themRack);
  assert.equal(Object.hasOwn(payload, "bagCount"), false);
  assert.equal(payload.turn, "you");
  assert.equal(payload.status, "playing");
  assert.ok(payload.hasMoves);
  assert.equal(payload.isDaily, true);
});

test("A player's move is validated and Ackee replies immediately", async () => {
  const { sequence, kwg, evaluator } = await loadEngine();

  const puzzle = sequence.generateForgePuzzle({ kwg, evaluator, seed: 11 });
  assert.ok(puzzle);

  const firstPlayerStep = puzzle.solution.steps.find((step) => step.side === "you");
  assert.ok(firstPlayerStep);

  const preview = sequence.previewForgePlacement({
    snapshot: puzzle.initial,
    kwg,
    tilesPlaced: firstPlayerStep.tilesPlaced,
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.score, firstPlayerStep.score);
  assert.ok(preview.word.length >= 2);

  const badPreview = sequence.previewForgePlacement({
    snapshot: puzzle.initial,
    kwg,
    tilesPlaced: [{ r: 0, c: 0, letter: "Z", isBlank: false }],
  });
  assert.equal(badPreview.ok, false);

  const result = sequence.playPlayerMove({
    snapshot: puzzle.initial,
    kwg,
    tilesPlaced: firstPlayerStep.tilesPlaced,
  });
  assert.equal(result.kind, "ok");
  assert.ok(result.events.player);
  assert.equal(result.events.player.score, firstPlayerStep.score);
  assert.ok(result.events.ackee, "Ackee should reply while the game is still live");
  assert.ok(result.snapshot.moveLog.length >= 2);
  assert.equal(result.snapshot.turn, "you");

  const illegal = sequence.playPlayerMove({
    snapshot: puzzle.initial,
    kwg,
    tilesPlaced: [{ r: 0, c: 0, letter: "Z", isBlank: false }],
  });
  assert.equal(illegal.kind, "illegal");
  assert.ok(illegal.error.length > 10);
});

test("The solution line is deterministic for a seed", async () => {
  const { sequence, kwg, evaluator } = await loadEngine();

  const a = sequence.generateForgePuzzle({ kwg, evaluator, seed: 9 });
  const b = sequence.generateForgePuzzle({ kwg, evaluator, seed: 9 });
  assert.ok(a && b);
  assert.deepEqual(a.initial.youRack, b.initial.youRack);
  assert.deepEqual(a.initial.themRack, b.initial.themRack);
  assert.equal(a.solution.steps.length, b.solution.steps.length);
  assert.deepEqual(
    a.solution.steps.map((step) => step.tilesPlaced),
    b.solution.steps.map((step) => step.tilesPlaced),
  );
  assert.equal(a.solution.margin, b.solution.margin);
});
