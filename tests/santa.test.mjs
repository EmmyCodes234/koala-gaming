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

async function loadSanta() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-santa-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/santa.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

test("the calendar is twelve consecutive UTC doors ending on Christmas", async () => {
  const santa = await loadSanta();
  assert.equal(santa.SANTA_DAYS.length, 12);
  assert.equal(santa.SANTA_DAYS[0].dayKey, "2026-12-14");
  assert.equal(santa.SANTA_DAYS[0].index, 1);
  assert.equal(santa.SANTA_DAYS[11].dayKey, "2026-12-25");
  assert.equal(santa.SANTA_DAYS[11].index, 12);
  for (let i = 1; i < santa.SANTA_DAYS.length; i += 1) {
    const prev = new Date(`${santa.SANTA_DAYS[i - 1].dayKey}T00:00:00.000Z`).getTime();
    const next = new Date(`${santa.SANTA_DAYS[i].dayKey}T00:00:00.000Z`).getTime();
    assert.equal(next - prev, 86_400_000);
  }
});

test("phases sit on the UTC edges of the event", async () => {
  const santa = await loadSanta();
  assert.equal(santa.santaPhase(new Date("2026-12-13T23:59:59.000Z")), "before");
  assert.equal(santa.santaPhase(new Date("2026-12-14T00:00:00.000Z")), "open");
  assert.equal(santa.santaPhase(new Date("2026-12-25T23:59:59.000Z")), "open");
  assert.equal(santa.santaPhase(new Date("2026-12-26T00:00:00.000Z")), "after");
});

test("series ids are namespaced and round-trip the day", async () => {
  const santa = await loadSanta();
  const id = santa.santaSeriesId("user_abc", "2026-12-18");
  assert.equal(id, "santa:user_abc:2026-12-18");
  assert.equal(santa.isSantaSeriesId(id), true);
  assert.equal(santa.isSantaSeriesId("game_123"), false);
  assert.equal(santa.santaDayFromSeriesId(id), "2026-12-18");
  assert.equal(santa.santaDayFromSeriesId("santa:user_abc:nope"), null);
});

test("a series ends at three wins, three losses, or five games", async () => {
  const santa = await loadSanta();

  const won = santa.santaSeriesProgress({
    gamesPlayed: 4,
    userWins: 3,
    santaWins: 1,
    draws: 0,
  });
  assert.equal(won.complete, true);
  assert.equal(won.won, true);

  const lost = santa.santaSeriesProgress({
    gamesPlayed: 4,
    userWins: 1,
    santaWins: 3,
    draws: 0,
  });
  assert.equal(lost.complete, true);
  assert.equal(lost.won, false);

  const capped = santa.santaSeriesProgress({
    gamesPlayed: 5,
    userWins: 2,
    santaWins: 2,
    draws: 1,
  });
  assert.equal(capped.complete, true);
  assert.equal(capped.won, false);
  assert.equal(capped.remainingGames, 0);

  const live = santa.santaSeriesProgress({
    gamesPlayed: 2,
    userWins: 1,
    santaWins: 1,
    draws: 0,
  });
  assert.equal(live.complete, false);
  assert.equal(live.remainingGames, 3);
});

test("a draw cannot take the series", async () => {
  const santa = await loadSanta();
  const progress = santa.santaSeriesProgress({
    gamesPlayed: 3,
    userWins: 2,
    santaWins: 0,
    draws: 1,
  });
  assert.equal(progress.complete, false);
  assert.equal(progress.won, false);
});

test("the reward ladder unlocks in order and tracks doors separately", async () => {
  const santa = await loadSanta();

  const fresh = santa.santaLadderState(0, 0);
  assert.equal(fresh.every((entry) => !entry.unlocked), true);
  assert.equal(santa.santaReachableReward(0, 0).id, "santa_slayer");

  const one = santa.santaLadderState(1, 0);
  assert.equal(one.find((e) => e.reward.id === "santa_slayer").unlocked, true);
  assert.equal(one.find((e) => e.reward.id === "santa_nice_list").unlocked, false);
  assert.equal(santa.santaReachableReward(1, 0).id, "santa_nice_list");

  const doors = santa.santaLadderState(2, 12);
  assert.equal(doors.find((e) => e.reward.id === "santa_twelve_days").unlocked, true);
  assert.equal(doors.find((e) => e.reward.id === "santa_legend").unlocked, false);

  const legend = santa.santaLadderState(12, 12);
  assert.equal(legend.every((entry) => entry.unlocked), true);
  assert.equal(santa.santaReachableReward(12, 12), null);
});

test("the next door countdown never goes negative", async () => {
  const santa = await loadSanta();
  const ms = santa.msUntilNextUtcDay(new Date("2026-12-18T23:59:59.000Z"));
  assert.equal(ms, 1000);
  assert.equal(santa.utcDayKey(new Date("2026-12-18T23:59:59.000Z")), "2026-12-18");
});
