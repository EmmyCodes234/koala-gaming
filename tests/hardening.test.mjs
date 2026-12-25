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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-hard-"));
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

function makeEntry(id, seed, overrides = {}) {
  return {
    id: `ent_${id}`, tournamentId: "trn_1", userId: id, handle: id, handleLower: id.toLowerCase(),
    name: id.toUpperCase(), avatarUrl: "", countryCode: "NG", rating: 1600 - seed * 10,
    status: "active", divisionId: "div_1", seed, wins: 0, losses: 0, draws: 0, points: 0,
    spread: 0, firsts: 0, byes: 0, gamesPlayed: 0, highGame: 0, joinedAt: 1000, updatedAt: 1000,
    ...overrides,
  };
}

function seat(userId, seatedAt) {
  return {
    seatIndex: userId === "p1" ? 0 : 1, userId, handle: userId, name: userId.toUpperCase(),
    avatarUrl: "", countryCode: "NG", rating: 1500, seatedAt, lastSeenAt: seatedAt,
  };
}

test("walkoverDue: threshold from publication or seating, guards hold/pause/disabled", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const NOW = 1_800_000_000_000;
  const tournament = { status: "live", walkoverAfterSec: 300 };
  const table = (over = {}) => ({
    id: "t1", tournamentId: "trn_1", roundNumber: 2, tableNumber: 3, divisionId: "div_1",
    status: "half_seated", playerOneUserId: "p1", playerTwoUserId: "p2",
    seats: [seat("p1", NOW - 400_000), seat("p2", undefined)], nudges: [], lookers: [], updatedAt: NOW,
    ...over,
  });

  // Seated 400s ago, published 600s ago -> due (threshold 300s from later = seating).
  let d = trn.walkoverDue({ tournament, table: table(), roundPublishedAt: NOW - 600_000, now: NOW });
  assert.deepEqual([d.due, d.winnerSeat], [true, 0]);
  assert.equal(d.dueAt, NOW - 400_000 + 300_000);

  // Seated only 100s ago -> not due even though round published long ago.
  d = trn.walkoverDue({
    tournament,
    table: table({ seats: [seat("p1", NOW - 100_000), seat("p2", undefined)] }),
    roundPublishedAt: NOW - 600_000,
    now: NOW,
  });
  assert.equal(d.due, false);
  assert.equal(d.dueAt, NOW - 100_000 + 300_000);

  // Publication resets the clock when the player sat before publication.
  d = trn.walkoverDue({
    tournament,
    table: table({ seats: [seat("p1", NOW - 900_000), seat("p2", undefined)] }),
    roundPublishedAt: NOW - 200_000,
    now: NOW,
  });
  assert.equal(d.due, false);

  // Both seated / nobody seated / hold active / paused / disabled / recorded.
  assert.equal(trn.walkoverDue({ tournament, table: table({ seats: [seat("p1", NOW - 400_000), seat("p2", NOW - 400_000)] }), roundPublishedAt: NOW - 600_000, now: NOW }).due, false);
  assert.equal(trn.walkoverDue({ tournament, table: table({ seats: [seat("p1", undefined), seat("p2", undefined)] }), roundPublishedAt: NOW - 600_000, now: NOW }).due, false);
  assert.equal(trn.walkoverDue({ tournament, table: table({ hold: { byUserId: "p1", byHandle: "p1", byName: "P1", startedAt: NOW - 1000, expiresAt: NOW + 60_000 } }), roundPublishedAt: NOW - 600_000, now: NOW }).due, false);
  assert.equal(trn.walkoverDue({ tournament: { status: "paused", walkoverAfterSec: 300 }, table: table(), roundPublishedAt: NOW - 600_000, now: NOW }).due, false);
  assert.equal(trn.walkoverDue({ tournament: { status: "live", walkoverAfterSec: 0 }, table: table(), roundPublishedAt: NOW - 600_000, now: NOW }).due, false);
  assert.equal(trn.walkoverDue({ tournament, table: table({ status: "recorded" }), roundPublishedAt: NOW - 600_000, now: NOW }).due, false);
  // Default threshold (field unset) is 300s.
  assert.equal(trn.walkoverAfterMs({}), 300_000);
  assert.equal(trn.walkoverAfterMs({ walkoverAfterSec: 0 }), 0);
});

test("walkoverDue: recent opponent presence (seat or looker) postpones the deadline", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const NOW = 1_800_000_000_000;
  const tournament = { status: "live", walkoverAfterSec: 300 };
  const base = (over = {}) => ({
    id: "t1", tournamentId: "trn_1", roundNumber: 2, tableNumber: 3, divisionId: "div_1",
    status: "half_seated", playerOneUserId: "p1", playerTwoUserId: "p2",
    seats: [seat("p1", NOW - 600_000), seat("p2", undefined)], nudges: [], lookers: [], updatedAt: NOW,
    ...over,
  });

  // Opponent was in the waiting room 60s ago (seat presence) -> not absent yet,
  // even though the waiting player sat 10 minutes ago.
  let d = trn.walkoverDue({
    tournament,
    table: base({
      seats: [
        seat("p1", NOW - 600_000),
        { ...seat("p2", undefined), lastSeenAt: NOW - 60_000 },
      ],
    }),
    roundPublishedAt: NOW - 600_000,
    now: NOW,
  });
  assert.equal(d.due, false);
  assert.equal(d.absenceStart, NOW - 60_000);
  assert.equal(d.dueAt, NOW - 60_000 + 300_000);

  // Opponent present as a looker 30s ago -> not due.
  d = trn.walkoverDue({
    tournament,
    table: base({
      lookers: [{ userId: "p2", sessionKey: "s1", lastSeenAt: NOW - 30_000 }],
    }),
    roundPublishedAt: NOW - 600_000,
    now: NOW,
  });
  assert.equal(d.due, false);
  assert.equal(d.absenceStart, NOW - 30_000);

  // A different user's looker presence does not count.
  d = trn.walkoverDue({
    tournament,
    table: base({
      lookers: [{ userId: "someone-else", sessionKey: "s2", lastSeenAt: NOW - 30_000 }],
    }),
    roundPublishedAt: NOW - 600_000,
    now: NOW,
  });
  assert.equal(d.due, true);
});

test("recompute: spread cap clamps per-game spread; suspended results score correctly", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [makeEntry("p1", 1), makeEntry("p2", 2), makeEntry("new1", 3)];
  const slip = (p1s, p2s, ws) => ({
    version: 1, status: "recorded", p1Score: p1s, p2Score: p2s, winnerSeat: ws,
    spread: Math.abs(p1s - p2s), firstSeat: 0, endReason: "x", recordedAt: 1, recordedBy: "engine",
  });
  const gameTable = {
    id: "t1", tournamentId: "trn_1", roundNumber: 1, tableNumber: 1, divisionId: "div_1",
    status: "recorded", playerOneUserId: "p1", playerTwoUserId: "p2", seats: [], nudges: [], lookers: [],
    scoreSlip: slip(450, 300, 0), updatedAt: 1,
  };
  const suspendedForfeit = {
    id: "t2", tournamentId: "trn_1", roundNumber: 1, tableNumber: 2, divisionId: "div_1",
    status: "recorded", playerOneUserId: "new1", seats: [], nudges: [], lookers: [],
    isSuspended: true, byeUserId: "new1",
    scoreSlip: { ...slip(0, 50, "forfeit"), spread: -50 }, updatedAt: 1,
  };
  const suspendedBye = {
    id: "t3", tournamentId: "trn_1", roundNumber: 1, tableNumber: 3, divisionId: "div_1",
    status: "recorded", playerOneUserId: "new1", seats: [], nudges: [], lookers: [],
    isBye: true, isSuspended: true, byeUserId: "new1",
    scoreSlip: { ...slip(0, 0, "bye"), winnerUserId: "new1" }, updatedAt: 1,
  };

  const capped = trn.recomputeEntriesFromTables(entries, [gameTable], [{ id: "div_1", name: "D1", spreadCap: 50 }]);
  const byId = Object.fromEntries(capped.map((e) => [e.userId, e]));
  assert.equal(byId.p1.spread, 50);
  assert.equal(byId.p2.spread, -50);

  const uncapped = trn.recomputeEntriesFromTables(entries, [gameTable]);
  assert.equal(Object.fromEntries(uncapped.map((e) => [e.userId, e])).p1.spread, 150);

  const withSuspended = trn.recomputeEntriesFromTables(entries, [suspendedForfeit, suspendedBye]);
  const n = Object.fromEntries(withSuspended.map((e) => [e.userId, e])).new1;
  assert.equal(n.losses, 1);
  assert.equal(n.wins, 1);
  assert.equal(n.byes, 1);
  assert.equal(n.gamesPlayed, 1);
  assert.equal(n.spread, -50);
  assert.equal(n.points, 1);
});

test("effective rules/rated: per-division overrides fall back to event rules", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const t = {
    rated: true,
    rules: { dictionary: "CSW24", minutesPerSide: 25, incrementSec: 0, overtimeMaxSec: 300, challengeRule: "double", allowLookers: true, allowTableTalk: false },
    divisions: [
      { id: "div_1", name: "Open" },
      { id: "div_2", name: "U1600", dictionary: "NWL23", minutesPerSide: 10, rated: false },
    ],
  };
  assert.equal(trn.effectiveRules(t, "div_1").dictionary, "CSW24");
  const r2 = trn.effectiveRules(t, "div_2");
  assert.equal(r2.dictionary, "NWL23");
  assert.equal(r2.minutesPerSide, 10);
  assert.equal(r2.challengeRule, "double");
  assert.equal(trn.effectiveRated(t, "div_2"), false);
  assert.equal(trn.effectiveRated(t, "div_1"), true);
  assert.equal(trn.effectiveRated(t, "missing"), true);
});

test("export goldens: TSH, TOU and archive are byte-exact for a two-round fixture", async () => {
  const exp = await loadBundle("src/lib/tournamentExport.ts");
  const tournament = {
    id: "trn_gold", slug: "golden-open", name: "Golden Open", startsAt: Date.UTC(2026, 11, 25),
    status: "final", currentRound: 2, revision: 9, lastExportedRevision: 4,
    divisions: [{ id: "div_1", name: "Division 1 · Open" }],
    rules: { dictionary: "CSW24", minutesPerSide: 25 },
  };
  const mk = (id, seed, rating, extra = {}) => ({
    id: `ent_${id}`, tournamentId: "trn_gold", userId: id, handle: id, handleLower: id,
    name: extra.name ?? id.toUpperCase(), realName: extra.realName, avatarUrl: "", countryCode: "NG",
    rating, status: "active", divisionId: "div_1", seed, wins: 0, losses: 0, draws: 0, points: 0,
    spread: 0, firsts: 0, byes: 0, gamesPlayed: 0, highGame: 0,
    bestWord: extra.bestWord, joinedAt: 1000, updatedAt: 1000,
  });
  const entries = [
    mk("ana", 1, 1700, { realName: "Ana Bello", bestWord: { word: "QUIXOTIC", points: 92 } }),
    mk("ben", 2, 1650, { realName: "Ben Cole" }),
  ];
  const slip = (p1, p2, ws, fsSeat) => ({
    version: 1, status: "recorded", p1Score: p1, p2Score: p2, winnerSeat: ws, spread: Math.abs(p1 - p2),
    firstSeat: fsSeat, endReason: "Play out", recordedAt: 1500, recordedBy: "engine",
  });
  const tables = [
    {
      id: "t1", tournamentId: "trn_gold", roundNumber: 1, tableNumber: 1, divisionId: "div_1",
      status: "recorded", playerOneUserId: "ana", playerTwoUserId: "ben", seats: [], nudges: [], lookers: [],
      scoreSlip: slip(412, 388, 0, 0), updatedAt: 1500,
    },
    {
      id: "t2", tournamentId: "trn_gold", roundNumber: 2, tableNumber: 1, divisionId: "div_1",
      status: "recorded", playerOneUserId: "ben", playerTwoUserId: "ana", seats: [], nudges: [], lookers: [],
      scoreSlip: slip(350, 410, 1, 1), updatedAt: 1900,
    },
  ];

  assert.equal(
    exp.generateTshExport(tournament, entries, tables, "div_1"),
    "Bello, Ana 1700 2 2; 412 410\nCole, Ben 1650 1 1; 388 350\n",
  );
  assert.equal(
    exp.generateTouExport(tournament, entries, tables),
    "*M25.12.2026 Golden Open\r\n*Division 1 - Open\r\n                                      92\r\nAna Bello           2412 + 2 2410 + 2\r\nBen Cole             388   1  350   1\r\n*** END OF FILE ***\r\n",
  );
  const { archive, files } = exp.generateTshArchiveExport(tournament, entries, tables);
  assert.equal(files.length, 1);
  assert.equal(files[0].filename, "Division_1_Open.t");
  assert.equal(
    archive,
    "# tsh archive file\n# automatically generated by Koala\ndivision Division1-Open Division_1_Open.t\nconfig archive_source_type = 'tsh'\nconfig event_name = \"Golden Open\"\nconfig event_date = \"25 December 2026\"\n#begin_file name=Division_1_Open.t\nBello, Ana 1700 2 2; 412 410\nCole, Ben 1650 1 1; 388 350\n#end_file name=Division_1_Open.t\n",
  );
});

test("sanitizers reject malformed divisions and round controls", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  assert.equal(trn.sanitizeDivisions("nope"), null);
  assert.equal(trn.sanitizeDivisions([{ name: "" }]), null);
  const ok = trn.sanitizeDivisions([
    { id: "div_1", name: "Open", dictionary: "NWL23", minutesPerSide: 25.6, spreadCap: -5, suspendedResult: "bye" },
  ]);
  assert.equal(ok[0].dictionary, "NWL23");
  assert.equal(ok[0].minutesPerSide, 26);
  assert.equal(ok[0].spreadCap, 0);
  assert.equal(ok[0].suspendedResult, "bye");

  assert.equal(trn.sanitizeRoundControls([{ divisionId: "div_1", ranges: [{ fromRound: 3, toRound: 2, method: "swiss" }] }]), null);
  assert.equal(trn.sanitizeRoundControls([{ divisionId: "div_1", ranges: [{ fromRound: 1, toRound: 3, method: "bogus" }] }]), null);
  const controls = trn.sanitizeRoundControls([
    { divisionId: "div_1", ranges: [{ fromRound: 1, toRound: 3, method: "initial_fontes", fontesSize: 6, factor: 99 }] },
  ]);
  assert.equal(controls[0].ranges[0].method, "initial_fontes");
  assert.equal(controls[0].ranges[0].factor, 8);
  assert.equal(trn.resolveRoundControl(controls, "div_1", 2)?.method, "initial_fontes");
  assert.equal(trn.resolveRoundControl(controls, "div_1", 4), undefined);
  assert.equal(trn.resolveRoundControl(controls, "div_2", 2), undefined);
});

test("preview with explicit methods partitions and simulates future rounds", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 8 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  for (const method of ["round_robin", "australian", "win_groups", "cop"]) {
    const preview = trn.buildPairingPreview({
      entries,
      previousTables: [],
      roundNumber: 1,
      intent: "similar_records",
      allowRepeat: true,
      advanced: { method, totalRounds: 4, copSims: 200 },
    });
    assert.equal(preview.hasBlocker, false, `${method} blocker: ${preview.blockerMessage}`);
    assert.equal(preview.tables.length, 4, `${method} tables`);
    assert.ok(preview.scheduleRounds.length >= 2, `${method} simulation rounds`);
    const placed = [
      ...preview.tables.flatMap((t) => [t.p1UserId, t.p2UserId]),
      ...preview.byeUsers.map((b) => b.userId),
    ].sort();
    assert.deepEqual(placed, entries.map((e) => e.userId).sort(), `${method} partition`);
  }
});

test("qr token is deterministic, scoped per tournament+user, and rejects tampering", async () => {
  process.env.KOALA_SERVER_KEY = "test-server-key-at-least-24-chars-long!!";
  const store = await loadBundle("src/server/tournamentStore.ts");
  const a = store.qrTokenFor("trn_1", "user_1");
  const b = store.qrTokenFor("trn_1", "user_1");
  const otherUser = store.qrTokenFor("trn_1", "user_2");
  const otherEvent = store.qrTokenFor("trn_2", "user_1");
  assert.equal(a, b);
  assert.equal(a.length, 40);
  assert.notEqual(a, otherUser);
  assert.notEqual(a, otherEvent);
  const restored = process.env.KOALA_SERVER_KEY;
  process.env.KOALA_SERVER_KEY = "a-different-server-key-at-least-24-chars!!";
  assert.notEqual(store.qrTokenFor("trn_1", "user_1"), a);
  process.env.KOALA_SERVER_KEY = restored;
});
