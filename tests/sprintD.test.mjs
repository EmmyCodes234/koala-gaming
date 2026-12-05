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

test("The Forge builds a four-play endgame with exactly one winning option", async () => {
  const training = await loadBundle("src/lib/ackee/training.ts");
  const kwgMod = await loadBundle("src/lib/ackee/kwg.ts");
  const evalMod = await loadBundle("src/lib/ackee/eval.ts");

  const bytes = fs.readFileSync(path.join(root, "data", "ackee", "CSW24.kwg"));
  const kwg = new kwgMod.KwgLexicon("CSW24").loadFromBytes(bytes);
  const evaluator = new evalMod.Evaluator(null);

  const puzzle = training.forgeTrainingPuzzle({
    kwg,
    evaluator,
    seed: 11,
  });

  assert.ok(puzzle, "the forge should build a puzzle for the test seed");
  assert.equal(puzzle.options.length, 4);
  assert.ok(puzzle.rack.length >= 2 && puzzle.rack.length <= 5);
  assert.ok(puzzle.opponentRack.length >= 2 && puzzle.opponentRack.length <= 5);
  assert.ok(puzzle.difficulty.stars >= 1 && puzzle.difficulty.stars <= 5);

  const answer = puzzle.options.find((option) => option.key === puzzle.answerKey);
  assert.ok(answer, "the answer must be one of the plays");
  assert.ok(answer.finalSpread > 0, "the winning play must finish ahead");

  const winners = puzzle.options.filter((option) => option.finalSpread > 0);
  assert.equal(winners.length, 1, "only one of the four plays may win");

  const payload = training.trainingPuzzlePayload(puzzle, {
    id: "practice.11.0",
    isDaily: false,
  });
  assert.equal(payload.options.length, 4);
  assert.equal(payload.opponentTileCount, puzzle.opponentRack.length);
  assert.equal(Object.hasOwn(payload, "opponentRack"), false);
  assert.equal(payload.bagCount, 0);
  assert.ok(payload.brief.length > 20);

  const correct = training.gradeTrainingAnswer(puzzle, answer.key, puzzle.opponentRack);
  assert.ok(correct);
  assert.equal(correct.correct, true);
  assert.equal(correct.answer.key, answer.key);
  assert.ok(correct.explanation.length >= 3);
  assert.ok(correct.perfectLine.length >= 1);
  assert.ok(correct.rackRead);
  assert.equal(correct.rackRead.exact, true);
  assert.equal(correct.rackRead.correct, puzzle.opponentRack.length);

  let wrongGuess = puzzle.opponentRack.map(
    (_, index) => ["Q", "X", "Z", "J", "V"][index % 5],
  );
  if ([...wrongGuess].sort().join("") === [...puzzle.opponentRack].sort().join("")) {
    wrongGuess = [...wrongGuess];
    wrongGuess[0] = wrongGuess[0] === "A" ? "B" : "A";
  }
  const read = training.gradeTrainingAnswer(puzzle, answer.key, wrongGuess);
  assert.ok(read);
  assert.equal(read.rackRead.exact, false);
  assert.ok(read.rackRead.correct < puzzle.opponentRack.length);

  const wrongOption = puzzle.options.find((option) => option.key !== answer.key);
  const wrong = training.gradeTrainingAnswer(puzzle, wrongOption.key);
  assert.ok(wrong);
  assert.equal(wrong.correct, false);
});

test("The Forge metadata is deterministic for a seed", async () => {
  const training = await loadBundle("src/lib/ackee/training.ts");
  const kwgMod = await loadBundle("src/lib/ackee/kwg.ts");
  const evalMod = await loadBundle("src/lib/ackee/eval.ts");

  const bytes = fs.readFileSync(path.join(root, "data", "ackee", "CSW24.kwg"));
  const kwg = new kwgMod.KwgLexicon("CSW24").loadFromBytes(bytes);
  const evaluator = new evalMod.Evaluator(null);

  const a = training.forgeTrainingPuzzle({ kwg, evaluator, seed: 9 });
  const b = training.forgeTrainingPuzzle({ kwg, evaluator, seed: 9 });
  assert.ok(a && b);
  assert.equal(a.answerKey, b.answerKey);
  assert.equal(a.currentSpread, b.currentSpread);
  assert.deepEqual(a.rack, b.rack);
  assert.deepEqual(a.opponentRack, b.opponentRack);
});
