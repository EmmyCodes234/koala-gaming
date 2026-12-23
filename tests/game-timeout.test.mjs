import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "..");

async function loadBundle(relPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-game-"));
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

function fakeGame(overrides = {}) {
  const now = 1_700_000_000_000;
  return {
    id: "game_test",
    status: "live",
    mode: "tournament",
    rated: false,
    tournamentMeta: undefined,
    dictionary: "CSW24",
    minutesPerSide: 25,
    overtimeMaxSec: 300,
    turnIndex: 0,
    turnStartedAt: now - 400_000, // 400s ago
    updatedAt: now - 400_000,
    moves: [{ kind: "play" }],
    readySeats: undefined,
    playerOne: { userId: "u1", name: "Ana", botId: undefined, clockSec: 10, score: 300, rack: [] },
    playerTwo: { userId: "u2", name: "Ben", botId: undefined, clockSec: 600, score: 280, rack: [] },
    ...overrides,
  };
}

test("isTimeoutExpiredGame fires only past the overtime cap for the seat to move", async () => {
  const gs = await loadBundle("src/server/gameStore.ts");
  const now = 1_700_000_000_000;

  // 10s left, 400s elapsed, 300s cap -> -390 <= -300: expired.
  assert.equal(gs.isTimeoutExpiredGame(fakeGame(), now), true);
  // Same clock, turn started 100s ago -> -90 > -300: alive.
  assert.equal(
    gs.isTimeoutExpiredGame(fakeGame({ turnStartedAt: now - 100_000, updatedAt: now - 100_000 }), now),
    false,
  );
  // Bot to move: bot clocks are managed separately.
  assert.equal(
    gs.isTimeoutExpiredGame(
      fakeGame({ playerOne: { userId: "u1", name: "Bot", botId: "baloney", clockSec: 0, score: 300, rack: [] } }),
      now,
    ),
    false,
  );
  // Finished games never re-settle.
  assert.equal(gs.isTimeoutExpiredGame(fakeGame({ status: "done" }), now), false);
  // Friend game still waiting on the second ready seat: clock has not started.
  assert.equal(
    gs.isTimeoutExpiredGame(
      fakeGame({ mode: "friend", moves: [], readySeats: [true, false] }),
      now,
    ),
    false,
  );
});

test("settleTimeouts ends an expired unrated game with the other seat as winner", async () => {
  const gs = await loadBundle("src/server/gameStore.ts");
  const now = 1_700_000_000_000;
  const { games, mutated } = await gs.settleTimeouts([fakeGame()], now);
  assert.equal(mutated, true);
  assert.equal(games[0].status, "done");
  assert.equal(games[0].winnerIndex, 1);
  assert.equal(games[0].playerOne.clockSec, -300);
  assert.match(games[0].endReason, /timed out/);

  const alive = fakeGame({ turnStartedAt: now - 5_000, updatedAt: now - 5_000 });
  const res2 = await gs.settleTimeouts([alive], now);
  assert.equal(res2.mutated, false);
  assert.equal(res2.games[0].status, "live");
});
