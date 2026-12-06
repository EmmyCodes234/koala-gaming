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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-canopy-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, relPath)],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

const HOUR = 60 * 60_000;
const EVENT_START = Date.UTC(2026, 11, 6, 16, 0, 0, 0);
const EVENT_ID = `canopy-${EVENT_START}`;

function seat(userId, handle, score) {
  return {
    userId,
    handle,
    name: handle,
    avatarUrl: "",
    countryCode: "NG",
    score,
  };
}

function game({ winner, p1Score, p2Score, createdAt = EVENT_START + 5 * 60_000, plays = 1, endReason }) {
  return {
    status: "done",
    canopyEventId: EVENT_ID,
    createdAt,
    ...(endReason ? { endReason } : {}),
    winnerIndex: winner,
    moves: Array.from({ length: plays }, () => ({ kind: "play" })),
    playerOne: seat("u1", "alpha", p1Score),
    playerTwo: seat("u2", "beta", p2Score),
  };
}

test("Canopy schedule derives the lobby, live hour, and next event", async () => {
  const canopy = await loadBundle("src/lib/canopy.ts");

  const before = canopy.getCanopyEvent(EVENT_START - 30 * 60_000);
  assert.equal(before.live, false);
  assert.equal(before.joinable, true);
  assert.equal(before.startsAt, EVENT_START);
  assert.equal(before.endsAt, EVENT_START + HOUR);
  assert.equal(before.id, EVENT_ID);
  assert.equal(canopy.formatCanopyCountdown(before.startsInMs), "30m");

  const during = canopy.getCanopyEvent(EVENT_START + 30 * 60_000);
  assert.equal(during.live, true);
  assert.equal(during.nextStartsAt, EVENT_START + 2 * HOUR);
  assert.equal(canopy.formatCanopyCountdown(during.endsInMs), "30m");

  const after = canopy.getCanopyEvent(EVENT_START + HOUR + 60_000);
  assert.equal(after.live, false);
  assert.equal(after.joinable, true);
  assert.equal(after.startsAt, EVENT_START + 2 * HOUR);

  const midnight = canopy.getCanopyEvent(Date.UTC(2026, 11, 6, 23, 30));
  assert.equal(midnight.startsAt, Date.UTC(2026, 11, 7, 0, 0));
  assert.equal(canopy.formatCanopyCountdown(90 * 60_000), "1h 30m");
  assert.equal(canopy.formatCanopyWins(2, 1), "2.5");
  assert.equal(canopy.formatCanopySpread(4), "+4");
});

test("Canopy scoring ignores aborts, empty games, and games started after the hour", async () => {
  const { aggregateCanopyGames } = await loadBundle("src/lib/canopyScoring.ts");

  const standings = aggregateCanopyGames([
    game({ winner: 0, p1Score: 30, p2Score: 20 }),
    game({ winner: 0, p1Score: 25, p2Score: 10 }),
    game({ winner: 1, p1Score: 15, p2Score: 22 }),
    // Excluded: aborted, zero plays, and a late-created game.
    game({ winner: "draw", p1Score: 0, p2Score: 0, endReason: "Game aborted" }),
    game({ winner: 0, p1Score: 100, p2Score: 0, plays: 0 }),
    game({ winner: 0, p1Score: 100, p2Score: 0, createdAt: EVENT_START + HOUR + 1 }),
  ]);

  assert.equal(standings.length, 2);
  const alpha = standings.find((entry) => entry.userId === "u1");
  const beta = standings.find((entry) => entry.userId === "u2");
  assert.equal(alpha.games, 3);
  assert.equal(alpha.wins, 2);
  assert.equal(alpha.losses, 1);
  assert.equal(alpha.rank, 1);
  assert.equal(beta.games, 3);
  assert.equal(beta.wins, 1);
  assert.equal(beta.rank, 2);
});

test("Canopy ties share a rank and placements need two qualified players", async () => {
  const { aggregateCanopyGames, placementFor } = await loadBundle("src/lib/canopyScoring.ts");

  const tied = aggregateCanopyGames([
    game({ winner: 0, p1Score: 20, p2Score: 10 }),
    game({ winner: 1, p1Score: 10, p2Score: 20 }),
    game({ winner: "draw", p1Score: 15, p2Score: 15 }),
  ]);
  assert.equal(tied.length, 2);
  assert.deepEqual(tied.map((entry) => entry.rank), [1, 1]);
  assert.equal(placementFor(tied, tied[0]), "first");
  assert.equal(placementFor(tied, tied[1]), "first");

  const oneQualified = aggregateCanopyGames([
    game({ winner: 0, p1Score: 20, p2Score: 10 }),
    { ...game({ winner: 0, p1Score: 20, p2Score: 10 }), playerTwo: seat("u3", "gamma", 10) },
    { ...game({ winner: 0, p1Score: 20, p2Score: 10 }), playerTwo: seat("u4", "delta", 10) },
  ]);
  const qualified = oneQualified.filter((entry) => entry.games >= 3);
  assert.equal(qualified.length, 1);
  assert.equal(placementFor(oneQualified, qualified[0]), null);
});
