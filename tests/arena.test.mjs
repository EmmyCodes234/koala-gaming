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

async function loadArena() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-arena-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/arena.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

test("the arena is one board: Santa Koalaus vs Dropbear", async () => {
  const { ARENA_MATCHUPS } = await loadArena();
  assert.equal(ARENA_MATCHUPS.length, 1);
  const [main] = ARENA_MATCHUPS;
  assert.equal(main.slot, 1);
  assert.equal(main.aliasId, "arena-1");
  assert.equal(main.bot1, "santa");
  assert.equal(main.bot2, "dropbear");
});

test("retired arena links resolve to the main event", async () => {
  const { arenaSlotForAlias } = await loadArena();
  assert.equal(arenaSlotForAlias("arena-1"), 1);
  assert.equal(arenaSlotForAlias("arena-2"), 1);
  assert.equal(arenaSlotForAlias("arena-3"), 1);
  assert.equal(arenaSlotForAlias("not-an-arena"), null);
});

test("arena meta names the matchup and drops the retired slots", async () => {
  const { arenaMetaForSlot } = await loadArena();
  const meta = arenaMetaForSlot(1);
  assert.ok(meta);
  assert.equal(meta.name, "Championship");
  assert.match(meta.blurb, /Santa Koalaus vs Dropbear/);
  assert.equal(arenaMetaForSlot(2), null);
  assert.equal(arenaMetaForSlot(3), null);
});

test("the head-to-head ledger counts wins, points and the biggest margin", async () => {
  const { appendArenaResult, emptyArenaSummary, arenaWinner } = await loadArena();

  let summary = emptyArenaSummary();
  summary = appendArenaResult(summary, {
    id: "g1",
    santaScore: 470,
    dropbearScore: 380,
    at: 1,
  });
  summary = appendArenaResult(summary, {
    id: "g2",
    santaScore: 410,
    dropbearScore: 420,
    at: 2,
  });
  summary = appendArenaResult(summary, {
    id: "g3",
    santaScore: 500,
    dropbearScore: 300,
    at: 3,
  });

  assert.equal(summary.games, 3);
  assert.equal(summary.santaWins, 2);
  assert.equal(summary.dropbearWins, 1);
  assert.equal(summary.santaPoints, 1380);
  assert.equal(summary.dropbearPoints, 1100);
  assert.equal(summary.biggestMargin, 200);
  assert.equal(summary.biggestMarginWinner, "santa");
  assert.equal(summary.lastResults[0].id, "g3");
  assert.equal(arenaWinner(summary.lastResults[0]), "santa");
});

test("the recent list is capped and the streak reads newest first", async () => {
  const { appendArenaResult, emptyArenaSummary, arenaStreak, ARENA_RECENT_LIMIT } =
    await loadArena();

  let summary = emptyArenaSummary();
  for (let i = 0; i < ARENA_RECENT_LIMIT + 5; i += 1) {
    summary = appendArenaResult(summary, {
      id: `g${i}`,
      santaScore: 400,
      dropbearScore: 300,
      at: i,
    });
  }
  assert.equal(summary.games, ARENA_RECENT_LIMIT + 5);
  assert.equal(summary.lastResults.length, ARENA_RECENT_LIMIT);
  assert.deepEqual(arenaStreak(summary), { winner: "santa", count: ARENA_RECENT_LIMIT });
});

test("a draw does not count as a win", async () => {
  const { appendArenaResult, emptyArenaSummary, arenaWinner, arenaStreak } = await loadArena();
  const summary = appendArenaResult(emptyArenaSummary(), {
    id: "draw",
    santaScore: 400,
    dropbearScore: 400,
    at: 1,
  });
  assert.equal(summary.games, 1);
  assert.equal(summary.draws, 1);
  assert.equal(summary.santaWins, 0);
  assert.equal(summary.dropbearWins, 0);
  assert.equal(summary.biggestMarginWinner, null);
  assert.equal(arenaWinner(summary.lastResults[0]), "draw");
  assert.deepEqual(arenaStreak(summary), { winner: "draw", count: 1 });
});

test("bootstrapping sorts games oldest first before totalling", async () => {
  const { buildArenaSummary } = await loadArena();
  const summary = buildArenaSummary([
    { id: "new", santaScore: 500, dropbearScore: 300, at: 20 },
    { id: "old", santaScore: 300, dropbearScore: 500, at: 10 },
  ]);
  assert.equal(summary.games, 2);
  assert.equal(summary.santaWins, 1);
  assert.equal(summary.dropbearWins, 1);
  assert.equal(summary.lastResults[0].id, "new");
});
