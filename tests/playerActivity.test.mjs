import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");

const root = path.resolve(import.meta.dirname, "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-activity-test-"));
after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function loadTsModule(relPath) {
  const entry = path.join(root, relPath);
  const outFile = path.join(
    tmpDir,
    relPath.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"),
  );
  await esbuild.build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href);
}

function game(overrides = {}) {
  return {
    id: "seek_demo",
    mode: "seek",
    dictionary: "CSW24",
    minutesPerSide: 10,
    rated: true,
    status: "live",
    turnIndex: 0,
    moveCount: 7,
    viewerCount: 3,
    updatedAt: 1,
    playerOne: {
      name: "Alpha",
      handle: "alpha",
      avatarUrl: "",
      countryCode: "NG",
      rating: 1500,
      score: 42,
      isBot: false,
    },
    playerTwo: {
      name: "Beta",
      handle: "beta",
      avatarUrl: "",
      countryCode: "GB",
      rating: 1480,
      score: 38,
      isBot: false,
    },
    ...overrides,
  };
}

test("describePlayerActivity names a live table as playing", async () => {
  const { describePlayerActivity } = await loadTsModule("src/lib/playerActivity.ts");
  const info = describePlayerActivity({
    online: true,
    activity: { kind: "playing", game: game() },
  });
  assert.equal(info.tone, "playing");
  assert.equal(info.label, "Playing now");
  assert.equal(info.game?.id, "seek_demo");
});

test("describePlayerActivity distinguishes a waiting table", async () => {
  const { describePlayerActivity } = await loadTsModule("src/lib/playerActivity.ts");
  const info = describePlayerActivity({
    online: true,
    activity: { kind: "playing", game: game({ status: "waiting", moveCount: 0 }) },
  });
  assert.equal(info.label, "Waiting at a table");
  assert.match(info.detail, /open for an opponent/i);
});

test("describePlayerActivity reports spectating separately", async () => {
  const { describePlayerActivity } = await loadTsModule("src/lib/playerActivity.ts");
  const info = describePlayerActivity({
    online: true,
    activity: { kind: "watching", game: game() },
  });
  assert.equal(info.tone, "watching");
  assert.equal(info.label, "Watching live");
});

test("describePlayerActivity separates idle online from offline", async () => {
  const { describePlayerActivity } = await loadTsModule("src/lib/playerActivity.ts");
  const idle = describePlayerActivity({ online: true, activity: { kind: "idle" } });
  const offline = describePlayerActivity({ online: false, activity: { kind: "idle" } });
  assert.equal(idle.tone, "idle");
  assert.equal(idle.label, "Online · idle");
  assert.equal(offline.tone, "offline");
  assert.equal(offline.label, "Offline");
  assert.equal(offline.game, null);
});

test("describePlayerActivity handles a missing snapshot", async () => {
  const { describePlayerActivity } = await loadTsModule("src/lib/playerActivity.ts");
  const info = describePlayerActivity(null);
  assert.equal(info.label, "Checking…");
  assert.equal(info.game, null);
});

test("playerActivityHref follows the player's live board", async () => {
  const { describePlayerActivity, playerActivityHref } = await loadTsModule(
    "src/lib/playerActivity.ts",
  );
  const playing = describePlayerActivity({
    online: true,
    activity: { kind: "playing", game: game() },
  });
  const idle = describePlayerActivity({ online: true, activity: { kind: "idle" } });
  assert.equal(playerActivityHref(playing), "/watch/seek_demo");
  assert.equal(playerActivityHref(idle), null);
});

test("isPlayerActivityFresh ignores abandoned tables and keeps slow clocks", async () => {
  const { isPlayerActivityFresh } = await loadTsModule("src/lib/playerActivity.ts");
  const now = 10_000_000;
  const live = (minutesPerSide, ageMs) =>
    isPlayerActivityFresh(
      { status: "live", minutesPerSide, updatedAt: now - ageMs },
      now,
    );
  const waiting = (ageMs) =>
    isPlayerActivityFresh(
      { status: "waiting", minutesPerSide: 5, updatedAt: now - ageMs },
      now,
    );

  assert.equal(live(5, 2 * 60_000), true);
  assert.equal(live(5, 20 * 60_000), false);
  assert.equal(live(20, 30 * 60_000), true);
  assert.equal(waiting(10 * 60_000), true);
  assert.equal(waiting(45 * 60_000), false);
  assert.equal(
    isPlayerActivityFresh({ status: "live", minutesPerSide: 5, updatedAt: now + 1_000 }, now),
    true,
  );
});

test("findFreshLiveGameForUser picks the newest fresh live seat and ignores the rest", async () => {
  const { findFreshLiveGameForUser } = await loadTsModule("src/lib/playerActivity.ts");
  const now = 10_000_000;
  const seat = (userId) => ({ userId });
  const mk = (overrides = {}) => ({
    id: "g",
    mode: "bot",
    status: "live",
    minutesPerSide: 10,
    updatedAt: now - 60_000,
    playerOne: seat("u1"),
    playerTwo: seat("u2"),
    ...overrides,
  });

  const older = mk({ id: "older", updatedAt: now - 5 * 60_000 });
  const newer = mk({ id: "newer", updatedAt: now - 30_000 });
  assert.equal(findFreshLiveGameForUser([older, newer], "u1", now)?.id, "newer");
  assert.equal(findFreshLiveGameForUser([older, newer], "u2", now)?.id, "newer");
  assert.equal(findFreshLiveGameForUser([older, newer], "u9", now), null);

  // Stale live tables do not block a new game.
  const stale = mk({ id: "stale", minutesPerSide: 5, updatedAt: now - 30 * 60_000 });
  assert.equal(findFreshLiveGameForUser([stale], "u1", now), null);

  // Waiting lobbies and arena boards never block.
  assert.equal(
    findFreshLiveGameForUser([mk({ id: "w", status: "waiting" })], "u1", now),
    null,
  );
  assert.equal(
    findFreshLiveGameForUser([mk({ id: "a", mode: "arena" })], "u1", now),
    null,
  );

  // A slow-clock game still counts as live inside its window.
  const slow = mk({ id: "slow", minutesPerSide: 25, updatedAt: now - 30 * 60_000 });
  assert.equal(findFreshLiveGameForUser([slow], "u1", now)?.id, "slow");
});
