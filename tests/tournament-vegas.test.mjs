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

async function loadLeaderboard() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-trn-vegas-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/tournamentVegas.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

function entry(userId, handle, name, seed, wins, losses, spread) {
  return {
    id: `e-${userId}`,
    tournamentId: "t1",
    userId,
    handle,
    handleLower: handle,
    name,
    avatarUrl: "",
    countryCode: "NG",
    rating: 1500,
    status: "active",
    divisionId: "d1",
    seed,
    wins,
    losses,
    draws: 0,
    points: wins,
    spread,
    firsts: 0,
    byes: 0,
    gamesPlayed: wins + losses,
    highGame: 400,
    joinedAt: 1,
    updatedAt: 1,
  };
}

function seat(seatIndex, userId, handle, name) {
  return { seatIndex, userId, handle, name, avatarUrl: "", countryCode: "NG", rating: 1500 };
}

function table(id, roundNumber, p1, p2, gameId, slip) {
  return {
    id,
    tournamentId: "t1",
    roundNumber,
    tableNumber: roundNumber,
    divisionId: "d1",
    status: "recorded",
    playerOneUserId: p1.userId,
    playerTwoUserId: p2.userId,
    seats: [
      seat(0, p1.userId, p1.handle, p1.name),
      seat(1, p2.userId, p2.handle, p2.name),
    ],
    gameId,
    nudges: [],
    lookers: [],
    scoreSlip: slip,
    updatedAt: 1,
  };
}

test("leaderboard aggregates Biggies across rounds from the subject perspective", async () => {
  const { buildTournamentVegasLeaderboard } = await loadLeaderboard();
  const ann = entry("ua", "aaa", "Ann A", 1, 2, 0, 60);
  const bob = entry("ub", "bbb", "Bob B", 2, 0, 2, -60);
  const tables = [
    table("t1", 1, ann, bob, "g1", {
      version: 1, status: "recorded", p1Score: 400, p2Score: 380, winnerSeat: 0,
      spread: 20, firstSeat: 0, endReason: "played out", gameId: "g1", recordedAt: 1, recordedBy: "engine",
    }),
    table("t2", 2, bob, ann, "g2", {
      version: 1, status: "recorded", p1Score: 350, p2Score: 390, winnerSeat: 1,
      spread: -40, firstSeat: 0, endReason: "played out", gameId: "g2", recordedAt: 1, recordedBy: "engine",
    }),
  ];
  const awardsByTableId = new Map([
    ["t1", { awards: [{ category: "J", playerIndex: 0 }, { category: "FIRST_BINGO", playerIndex: 1 }], live: false }],
    ["t2", { awards: [{ category: "K", playerIndex: 1 }, { category: "Z", playerIndex: 1 }, { category: "FIRST_BLANK", playerIndex: 0 }], live: false }],
  ]);

  const { players } = buildTournamentVegasLeaderboard({
    entries: [bob, ann],
    tables,
    totalRounds: 3,
    awardsByTableId,
  });

  assert.equal(players.length, 2);
  const [first, second] = players;
  assert.equal(first.handle, "aaa");
  assert.equal(first.rank, 1);
  assert.equal(first.biggiesWon, 3);
  assert.equal(first.biggiesConceded, 2);
  assert.equal(first.diff, 1);
  assert.equal(second.handle, "bbb");
  assert.equal(second.diff, -1);

  assert.equal(first.rounds[0].result, "W");
  assert.equal(first.rounds[0].scoreOwn, 400);
  assert.equal(first.rounds[0].scoreOpp, 380);
  assert.equal(first.rounds[0].biggiesOwn, 1);
  assert.equal(first.rounds[0].biggiesOpp, 1);

  assert.equal(first.rounds[1].result, "W");
  assert.equal(first.rounds[1].scoreOwn, 390);
  assert.equal(first.rounds[1].scoreOpp, 350);
  assert.equal(first.rounds[1].biggiesOwn, 2);
  assert.equal(first.rounds[1].biggiesOpp, 1);

  assert.equal(first.rounds[2].result, "pending");
  assert.equal(first.rounds[2].biggiesOwn, null);

  const j = first.categories.find((c) => c.key === "J");
  assert.deepEqual([j.own, j.opp], [1, 0]);
  const fb = first.categories.find((c) => c.key === "FIRST_BINGO");
  assert.deepEqual([fb.own, fb.opp], [0, 1]);
});
