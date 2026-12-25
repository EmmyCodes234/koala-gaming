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
  const movegen = await loadBundle("src/lib/ackee/movegen.ts");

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
    KwgMoveGenerator: movegen.KwgMoveGenerator,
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

  for (const botId of ["pebble", "baloney", "dozey", "bramble", "gumleaf", "dropbear", "mumin", "santa"]) {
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

// Baloney's phony factory: when a bluff fires, the main word must NOT be in
// the dictionary, every cross-word MUST be, tiles come from the rack, and
// the per-game cap (phoniesPlayed=4) must suppress bluffing entirely.
test("mumin is rostered as the Twelve Doors champion bot at Santa tier", async () => {
  const data = await loadBundle("src/lib/scrabbleData.ts");
  const mumin = data.getBotById("mumin");
  assert.equal(mumin.id, "mumin");
  assert.equal(mumin.name, "Mumin");
  assert.equal(mumin.handle, "MuminBot");
  assert.equal(mumin.countryCode, "NG");
  assert.ok(mumin.rating >= 2400 && mumin.rating < 2600, `rating ${mumin.rating}`);
  assert.equal(mumin.avatarUrl, "/avatars/bot-mumin.jpg");
  const search = await loadBundle("src/lib/ackee/search.ts");
  const think = search.estimateBotThinkMs({
    botId: "mumin",
    mode: "bot",
    bagCount: 50,
    moveCount: 10,
    clockSec: 1200,
  });
  assert.ok(think >= 5400, `mumin think time ${think}ms should be boss-tier`);
});

test("Baloney bluffs believably and respects the 4-per-game cap", async () => {
  const { search, Board, kwg, evaluator, constants, KwgMoveGenerator } = await loadEngine();

  // Build a sparse early-midgame position (the realistic bluffing surface):
  // dense endgame boards reject almost every mutation on cross-words.
  const bagAll = [];
  for (const [ch, count] of Object.entries(constants.TILE_BAG_DISTRIBUTION)) {
    for (let i = 0; i < count; i++) bagAll.push(ch);
  }
  let seed = 42;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = bagAll.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [bagAll[i], bagAll[j]] = [bagAll[j], bagAll[i]];
  }
  const racks = [bagAll.splice(0, 7), bagAll.splice(0, 7)];
  const board = new Board();
  let turn = 0;
  for (let ply = 0; ply < 8; ply++) {
    const rack = racks[turn];
    const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(rack);
    if (!moves.length) {
      turn = 1 - turn;
      continue;
    }
    const byScore = [...moves].sort((a, b) => b.score - a.score);
    const pool = byScore.slice(0, Math.max(1, Math.floor(byScore.length * 0.3)));
    const mv = pool[Math.floor(rnd() * pool.length)];
    for (const t of mv.tilesPlaced) {
      board.placeTile(t.r, t.c, t.letter, t.isBlank);
      const target = t.isBlank ? "?" : t.letter;
      const idx = rack.indexOf(target);
      if (idx >= 0) rack.splice(idx, 1);
    }
    while (rack.length < 7 && bagAll.length) rack.push(bagAll.pop());
    turn = 1 - turn;
  }
  const youRack = [...racks[turn]];
  const oppRack = [...racks[1 - turn]];
  const bag = [...bagAll];
  assert.ok(bag.length > 6, "position needs a live bag for bluff eligibility");

  const crossWordsOf = (tilesPlaced, mainWord) => {
    const after = board.clone();
    for (const t of tilesPlaced) after.placeTile(t.r, t.c, t.letter, t.isBlank);
    const runWord = (r0, c0, horiz) => {
      let r = r0;
      let c = c0;
      while (true) {
        const pr = horiz ? r : r - 1;
        const pc = horiz ? c - 1 : c;
        if (pr < 0 || pc < 0 || !after.grid[pr * 15 + pc]) break;
        r = pr;
        c = pc;
      }
      let word = "";
      let cr = r;
      let cc = c;
      while (cr < 15 && cc < 15 && after.grid[cr * 15 + cc]) {
        word += after.grid[cr * 15 + cc].letter.toUpperCase();
        if (horiz) cc++;
        else cr++;
      }
      return word;
    };
    const words = new Set();
    for (const t of tilesPlaced) {
      for (const horiz of [true, false]) {
        const w = runWord(t.r, t.c, horiz);
        if (w.length >= 2) words.add(w);
      }
    }
    words.delete(mainWord.toUpperCase());
    return [...words];
  };

  let found = null;
  for (let i = 0; i < 80 && !found; i++) {
    const decision = search.chooseAckeeBotMove({
      botId: "baloney",
      board: board.clone(),
      kwg,
      evaluator,
      botRack: [...youRack],
      oppRack: [...oppRack],
      bag: [...bag],
      scoreSpread: 0,
      deadlineMs: 1200,
      bluffContext: { ply: 16, phoniesPlayed: 0, turnsSincePhony: 99, lastPhonyCaught: false },
    });
    if (decision.kind !== "play") continue;
    if (!kwg.contains(decision.move.word.toUpperCase())) found = decision;
  }
  assert.ok(found, "Baloney should produce a phony within 80 eligible trials");
  const phonyWord = found.move.word.toUpperCase();
  assert.ok(phonyWord.length >= 4, `phony should be at least 4 letters: ${phonyWord}`);
  assert.ok(moveIsFromRack(found.move, youRack), "phony tiles must come from the rack");
  for (const cross of crossWordsOf(found.move.tilesPlaced, phonyWord)) {
    assert.ok(kwg.contains(cross), `cross word must be legal: ${cross} (phony: ${phonyWord})`);
  }

  for (let i = 0; i < 10; i++) {
    const capped = search.chooseAckeeBotMove({
      botId: "baloney",
      board: board.clone(),
      kwg,
      evaluator,
      botRack: [...youRack],
      oppRack: [...oppRack],
      bag: [...bag],
      scoreSpread: 0,
      deadlineMs: 1200,
      bluffContext: { ply: 16, phoniesPlayed: 4, turnsSincePhony: 99, lastPhonyCaught: false },
    });
    if (capped.kind === "play") {
      assert.ok(
        kwg.contains(capped.move.word.toUpperCase()),
        "at the 4-phony cap Baloney must play legal words only",
      );
    }
  }
});
