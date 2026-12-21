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

async function bundle(entry) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-santa-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, entry)],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  const mod = await import(pathToFileURL(outFile).href + `?t=${Date.now()}-${Math.random()}`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return mod;
}

const santa = await bundle("src/lib/santa.ts");
const achievements = await bundle("src/lib/achievements.ts");

const row = (handle, doorsOpened, gamesPlayed, rank = 0) => ({
  rank,
  userId: handle,
  handle,
  name: handle,
  avatarUrl: "",
  countryCode: "",
  seriesWon: 0,
  doorsOpened,
  patronBadgeId: null,
  wins: 0,
  santaWins: 0,
  draws: 0,
  margin: 0,
  gamesPlayed,
});

test("podium eligibility needs three doors or ten games", () => {
  assert.equal(santa.santaPodiumEligible(row("a", 3, 0)), true);
  assert.equal(santa.santaPodiumEligible(row("a", 0, 10)), true);
  assert.equal(santa.santaPodiumEligible(row("a", 2, 9)), false);
  assert.equal(santa.santaPodiumEligible(row("a", 0, 0)), false);
});

test("podium takes the top three eligible rows in leaderboard order", () => {
  const rows = [
    row("first", 7, 28, 1),
    row("casual", 1, 5, 2), // not eligible
    row("second", 1, 12, 3),
    row("third", 4, 6, 4),
    row("fourth", 3, 20, 5), // eligible but past three places
  ];
  const podium = santa.santaPodiumRows(rows);
  assert.deepEqual(podium.map((r) => r.handle), ["first", "second", "third"]);
});

test("podium is empty before anyone qualifies and capped at three", () => {
  assert.deepEqual(santa.santaPodiumRows([]), []);
  assert.deepEqual(santa.santaPodiumRows([row("new", 1, 2)]), []);
  const many = Array.from({ length: 6 }, (_, i) => row(`p${i}`, 5, 10, i + 1));
  assert.equal(santa.santaPodiumRows(many).length, santa.SANTA_PODIUM.places);
});

test("podium config is three places locking after Christmas Day", () => {
  assert.equal(santa.SANTA_PODIUM.places, 3);
  assert.equal(santa.SANTA_PODIUM.locksOn, "2026-12-26");
  assert.equal(santa.SANTA_PODIUM_PRIZES.length, 3);
});

test("runner-up and third-place trophies exist in the badge catalog", () => {
  for (const id of ["santa_runner_up", "santa_third_place"]) {
    const badge = achievements.BADGES[id];
    assert.ok(badge, `missing ${id}`);
    assert.equal(badge.kind, "trophy");
    assert.equal(badge.family, "events");
  }
  assert.ok(
    achievements.BADGES.santa_legend.priority > achievements.BADGES.santa_runner_up.priority,
    "the champion trophy outranks second place",
  );
});
