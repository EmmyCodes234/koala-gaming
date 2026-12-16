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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-bots-"));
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
  const search = await loadBundle("src/lib/ackee/search.ts");
  const boardMod = await loadBundle("src/lib/ackee/board.ts");
  const kwgMod = await loadBundle("src/lib/ackee/kwg.ts");
  const klvMod = await loadBundle("src/lib/ackee/klv.ts");
  const evalMod = await loadBundle("src/lib/ackee/eval.ts");
  const constants = await loadBundle("src/lib/ackee/constants.ts");
  const sequence = await loadBundle("src/lib/ackee/sequence.ts");

  const kwg = new kwgMod.KwgLexicon("CSW24").loadFromBytes(
    fs.readFileSync(path.join(root, "data", "ackee", "CSW24.kwg")),
  );
  const klv = new klvMod.KlvLexicon("CSW24").loadFromBytes(
    fs.readFileSync(path.join(root, "data", "ackee", "CSW24.klv2")),
  );
  const evaluator = new evalMod.Evaluator(klv);

  return {
    search,
    sequence,
    Board: boardMod.Board,
    kwg,
    evaluator,
    constants,
  };
}

function bagWithout(rack, distribution) {
  const bag = [];
  for (const [ch, count] of Object.entries(distribution)) {
    for (let i = 0; i < count; i++) bag.push(ch);
  }
  for (const ch of rack) {
    const index = bag.indexOf(ch);
    if (index !== -1) bag.splice(index, 1);
  }
  return bag;
}

function moveIsFromRack(move, rack) {
  const pool = [...rack];
  for (const tile of move.tilesPlaced) {
    const target = tile.isBlank ? "?" : tile.letter;
    const index = pool.indexOf(target);
    if (index === -1) return false;
    pool.splice(index, 1);
  }
  return true;
}

test("every bot produces a legal opening play, and Dropbear finds the bingo", async () => {
  const { search, Board, kwg, evaluator, constants } = await loadEngine();
  const rack = ["A", "E", "I", "N", "R", "S", "T"];
  const bag = bagWithout(rack, constants.TILE_BAG_DISTRIBUTION);
  const oppRack = ["C", "D", "L", "N", "O", "O", "P"];

  for (const botId of ["pebble", "dozey", "bramble", "gumleaf", "dropbear", "santa"]) {
    const decision = search.chooseAckeeBotMove({
      botId,
      board: new Board(),
      kwg,
      evaluator,
      botRack: rack,
      oppRack,
      bag,
      scoreSpread: 0,
      deadlineMs: botId === "dropbear" ? 2200 : 900,
    });
    assert.equal(decision.kind, "play", `${botId} should play`);
    assert.ok(decision.move.tilesPlaced.length > 0, `${botId} should place tiles`);
    assert.ok(
      moveIsFromRack(decision.move, rack),
      `${botId} must only use tiles from its rack`,
    );

    if (botId === "dropbear") {
      assert.equal(
        decision.move.tilesPlaced.length,
        7,
        "Dropbear should take the opening bingo",
      );
    }
  }
});

test("Dropbear solves the endgame line and still uses only legal tiles", async () => {
  const { search, sequence, kwg, evaluator } = await loadEngine();
  const puzzle = sequence.generateForgePuzzle({ kwg, evaluator, seed: 11 });
  assert.ok(puzzle);

  const decision = search.chooseAckeeBotMove({
    botId: "dropbear",
    board: puzzle.initial.board,
    kwg,
    evaluator,
    botRack: puzzle.initial.youRack,
    oppRack: puzzle.initial.themRack,
    bag: [],
    scoreSpread: puzzle.initial.youScore - puzzle.initial.themScore,
    deadlineMs: 2500,
  });

  assert.equal(decision.kind, "play");
  assert.ok(decision.move.tilesPlaced.length > 0);
  assert.ok(
    moveIsFromRack(decision.move, puzzle.initial.youRack),
    "endgame move must use the actual rack",
  );
});

test("human Santa solves the endgame legally (sampled racks, within budget)", async () => {
  const { search, sequence, kwg, evaluator } = await loadEngine();
  const puzzle = sequence.generateForgePuzzle({ kwg, evaluator, seed: 11 });
  assert.ok(puzzle);

  const started = performance.now();
  const decision = search.chooseAckeeBotMove({
    botId: "santa",
    board: puzzle.initial.board,
    kwg,
    evaluator,
    botRack: puzzle.initial.youRack,
    // Deliberately wrong opponent rack: human Santa must not depend on it.
    oppRack: puzzle.initial.themRack.map(() => "A"),
    bag: [],
    scoreSpread: puzzle.initial.youScore - puzzle.initial.themScore,
    deadlineMs: 2600,
  });
  const elapsed = performance.now() - started;

  assert.equal(decision.kind, "play");
  assert.ok(decision.move.tilesPlaced.length > 0);
  assert.ok(
    moveIsFromRack(decision.move, puzzle.initial.youRack),
    "Santa endgame move must use only its own rack",
  );
  assert.ok(elapsed < 20_000, `Santa endgame took ${Math.round(elapsed)}ms`);
});

// Regression: a duplicate-heavy unseen pool (bag=[A], opp rack AAEELLN) has
// only 4 distinct 7-tile sample racks, fewer than the 5 Dropbear requests.
// The sampler used to loop forever chasing a fifth distinct sample, which
// pinned the production event loop and took the site down.
test("Dropbear returns promptly when the unseen pool has too few distinct samples", async () => {
  const { search, Board, kwg, evaluator } = await loadEngine();
  const started = performance.now();
  const decision = search.chooseAckeeBotMove({
    botId: "dropbear",
    board: new Board(),
    kwg,
    evaluator,
    botRack: ["I", "L", "N", "O", "R", "V", "X"],
    oppRack: ["A", "A", "E", "E", "L", "L", "N"],
    bag: ["A"],
    scoreSpread: -78,
    deadlineMs: 900,
  });
  const elapsed = performance.now() - started;
  assert.equal(decision.kind, "play");
  assert.ok(elapsed < 20_000, `decision took ${Math.round(elapsed)}ms — sampler loop suspected`);
});
