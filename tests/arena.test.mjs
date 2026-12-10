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

test("the arena is one board: Santa Claus vs Dropbear", async () => {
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
  assert.match(meta.blurb, /Santa Claus vs Dropbear/);
  assert.equal(arenaMetaForSlot(2), null);
  assert.equal(arenaMetaForSlot(3), null);
});
