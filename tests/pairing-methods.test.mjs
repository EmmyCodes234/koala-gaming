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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-pair-"));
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
    id: `ent_${id}`,
    tournamentId: "trn_1",
    userId: id,
    handle: id,
    handleLower: id.toLowerCase(),
    name: id.toUpperCase(),
    avatarUrl: "",
    countryCode: "NG",
    rating: 1700 - seed * 25,
    status: "active",
    divisionId: "div_1",
    seed,
    wins: 0,
    losses: 0,
    draws: 0,
    points: 0,
    spread: 0,
    firsts: 0,
    byes: 0,
    gamesPlayed: 0,
    highGame: 0,
    joinedAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function prevTable(p1, p2, round, divisionId = "div_1") {
  return {
    id: `t_${p1}_${p2}_${round}`,
    tournamentId: "trn_1",
    roundNumber: round,
    tableNumber: 1,
    divisionId,
    status: "recorded",
    playerOneUserId: p1,
    playerTwoUserId: p2,
    seats: [],
    nudges: [],
    lookers: [],
    updatedAt: 1000,
  };
}

function pairKeyOf(a, b) {
  return [a.userId, b.userId].sort().join("::");
}

/** Every active player appears exactly once across pairs + byes (partition invariant). */
function assertPartition(trn, result, entries, label) {
  const placed = [];
  for (const p of result.pairings) {
    assert.notEqual(p.p1.userId, p.p2.userId, `${label}: self-pairing`);
    placed.push(p.p1.userId, p.p2.userId);
  }
  const byes = result.byeEntries ?? (result.byeEntry ? [result.byeEntry] : []);
  for (const b of byes) placed.push(b.userId);
  assert.deepEqual([...placed].sort(), entries.map((e) => e.userId).sort(), `${label}: partition`);
  return byes;
}

function pairSet(result) {
  return new Set(result.pairings.map((p) => pairKeyOf(p.p1, p.p2)));
}

const METHOD = (method, extra = {}) => ({ intent: "similar_records", advanced: { method, ...extra } });

test("round robin: 7 rounds over 8 players meet everyone exactly once, firsts balanced", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 8 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const seen = new Set();
  const tables = [];
  const firstCount = new Map(entries.map((e) => [e.userId, 0]));
  let liveEntries = entries;
  for (let round = 1; round <= 7; round += 1) {
    const res = trn.pairRoundEntries({ entries: liveEntries, previousTables: tables, roundNumber: round, ...METHOD("round_robin") });
    assertPartition(trn, res, entries, `rr r${round}`);
    assert.equal(res.pairings.length, 4);
    for (const p of res.pairings) {
      const k = pairKeyOf(p.p1, p.p2);
      assert.ok(!seen.has(k), `rr repeat in round ${round}: ${k}`);
      seen.add(k);
      firstCount.set(p.p1.userId, firstCount.get(p.p1.userId) + 1);
      tables.push(prevTable(p.p1.userId, p.p2.userId, round));
    }
    // Mirror the server recompute: firsts counts carry into the next round.
    liveEntries = liveEntries.map((e) =>
      res.pairings.some((p) => p.p1.userId === e.userId) ? { ...e, firsts: e.firsts + 1 } : e,
    );
  }
  assert.equal(seen.size, 28);
  for (const [id, n] of firstCount) assert.ok(n === 3 || n === 4, `firsts for ${id}: ${n}`);
});

test("round robin odd field: bye rotates through the field over a full cycle", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 9 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const byesSeen = [];
  const tables = [];
  for (let round = 1; round <= 9; round += 1) {
    const res = trn.pairRoundEntries({ entries, previousTables: tables, roundNumber: round, ...METHOD("round_robin") });
    const byes = assertPartition(trn, res, entries, `rr9 r${round}`);
    assert.equal(byes.length, 1);
    byesSeen.push(byes[0].userId);
    for (const p of res.pairings) tables.push(prevTable(p.p1.userId, p.p2.userId, round));
  }
  assert.equal(new Set(byesSeen).size, 9, `bye rotation: ${byesSeen.join(",")}`);
});

test("king of the hill pairs adjacent standings; factor pattern hits the top group", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("p1", 1, { points: 3, wins: 3, spread: 100 }),
    makeEntry("p2", 2, { points: 2, wins: 2, spread: 50 }),
    makeEntry("p3", 3, { points: 2, wins: 2, spread: 10 }),
    makeEntry("p4", 4, { points: 1, wins: 1, spread: 0 }),
    makeEntry("p5", 5, { points: 1, wins: 1, spread: -20 }),
    makeEntry("p6", 6, { points: 0, wins: 0, spread: -80 }),
  ];
  const koth = trn.pairRoundEntries({ entries, previousTables: [], roundNumber: 5, ...METHOD("king_of_the_hill") });
  assert.deepEqual(pairSet(koth), new Set(["p1::p2", "p3::p4", "p5::p6"]));

  const factor = trn.pairRoundEntries({ entries, previousTables: [], roundNumber: 5, ...METHOD("factor", { factor: 2 }) });
  const keys = pairSet(factor);
  assert.ok(keys.has("p1::p3") && keys.has("p2::p4"), `factor top pattern: ${[...keys].join(" ")}`);
  assertPartition(trn, factor, entries, "factor");
});

test("initial fontes: two groups of six, round robin strictly inside each group", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 12 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const tables = [];
  const seen = new Set();
  let groupOf = null;
  for (let round = 1; round <= 5; round += 1) {
    const res = trn.pairRoundEntries({
      entries,
      previousTables: tables,
      roundNumber: round,
      ...METHOD("initial_fontes", { fontesSize: 6 }),
    });
    assertPartition(trn, res, entries, `fontes r${round}`);
    if (!groupOf) {
      groupOf = new Map();
      // Groups are dealt across seeds: group A = seeds 1,3,5,7,9,11 (indices 0,2,4..), B = even positions.
      // Recover groups from round-1 pairings' connected components over full cycle instead below.
    }
    for (const p of res.pairings) {
      const k = pairKeyOf(p.p1, p.p2);
      assert.ok(!seen.has(k), `fontes repeat ${k} r${round}`);
      seen.add(k);
      tables.push(prevTable(p.p1.userId, p.p2.userId, round));
    }
  }
  assert.equal(seen.size, 30); // 2 groups x C(6,2)=15
  // Cross-group pairs must never occur: build graph from all pairs, expect 2 components of 6.
  const adj = new Map(entries.map((e) => [e.userId, new Set()]));
  for (const t of tables) {
    adj.get(t.playerOneUserId).add(t.playerTwoUserId);
    adj.get(t.playerTwoUserId).add(t.playerOneUserId);
  }
  const visited = new Set();
  const components = [];
  for (const e of entries) {
    if (visited.has(e.userId)) continue;
    const stack = [e.userId];
    const comp = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (comp.has(cur)) continue;
      comp.add(cur);
      visited.add(cur);
      for (const n of adj.get(cur)) stack.push(n);
    }
    components.push(comp);
  }
  assert.equal(components.length, 2);
  assert.deepEqual(components.map((c) => c.size).sort(), [6, 6]);
  for (const comp of components) {
    const seeds = [...comp].map((id) => Number(id.slice(1))).sort((a, b) => a - b);
    // Sampled across the field: each group has one player from each half.
    assert.ok(seeds.some((s) => s <= 6) && seeds.some((s) => s > 6), `group sampled: ${seeds}`);
  }
});

test("australian draw: round 1 folds seed order; later rounds are hand-checkable", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 6 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const r1 = trn.pairRoundEntries({ entries, previousTables: [], roundNumber: 1, ...METHOD("australian") });
  assert.deepEqual(pairSet(r1), new Set(["p1::p6", "p2::p5", "p3::p4"]));

  // Standings after R1 (winners p1,p3,p6 with spreads), R2: top remaining p1 must
  // meet the highest-standing legal opponent (not p6 again, already played).
  const scored = entries.map((e) =>
    e.userId === "p1" ? { ...e, points: 1, wins: 1, spread: 50 }
    : e.userId === "p3" ? { ...e, points: 1, wins: 1, spread: 30 }
    : e.userId === "p6" ? { ...e, points: 1, wins: 1, spread: 10 }
    : e.userId === "p2" ? { ...e, points: 0, losses: 1, spread: -50 }
    : e.userId === "p5" ? { ...e, points: 0, losses: 1, spread: -30 }
    : { ...e, points: 0, losses: 1, spread: -10 },
  );
  const prev = [prevTable("p1", "p6", 1), prevTable("p3", "p4", 1), prevTable("p2", "p5", 1)];
  const r2 = trn.pairRoundEntries({ entries: scored, previousTables: prev, roundNumber: 2, ...METHOD("australian") });
  assertPartition(trn, r2, scored, "australian r2");
  // p1's highest legal opponent is p3 (1pt, next standing); they have not played.
  assert.ok(pairSet(r2).has("p1::p3"), `australian r2 pairs: ${[...pairSet(r2)].join(" ")}`);
  for (const k of pairSet(r2)) assert.ok(!["p1::p6", "p3::p4", "p2::p5"].includes(k), `repeat ${k}`);
});

test("win groups: round 1 is one group folded half vs half; later rounds group by points", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 8 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const r1 = trn.pairRoundEntries({ entries, previousTables: [], roundNumber: 1, ...METHOD("win_groups") });
  assert.deepEqual(pairSet(r1), new Set(["p1::p5", "p2::p6", "p3::p7", "p4::p8"]));

  const scored = entries.map((e) => {
    const win = ["p1", "p2", "p3", "p4"].includes(e.userId);
    return { ...e, points: win ? 1 : 0, wins: win ? 1 : 0, losses: win ? 0 : 1, spread: win ? 40 : -40 };
  });
  const prev = [
    prevTable("p1", "p5", 1), prevTable("p2", "p6", 1), prevTable("p3", "p7", 1), prevTable("p4", "p8", 1),
  ];
  const r2 = trn.pairRoundEntries({ entries: scored, previousTables: prev, roundNumber: 2, ...METHOD("win_groups") });
  assertPartition(trn, r2, scored, "win_groups r2");
  // Winners group (1pt) plays within itself; losers group likewise.
  for (const p of r2.pairings) {
    const aWin = ["p1", "p2", "p3", "p4"].includes(p.p1.userId);
    const bWin = ["p1", "p2", "p3", "p4"].includes(p.p2.userId);
    assert.equal(aWin, bWin, `cross-group pair ${p.p1.userId}/${p.p2.userId}`);
  }
});

test("swiss matching finds a repeat-free perfect matching a greedy pass would miss", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  // Standings order A B C D. A has already played B and C; the only repeat-free
  // perfect matching pairs A-D (greedy nearest for A would take B).
  const entries = [
    makeEntry("a", 1, { points: 2, wins: 2 }),
    makeEntry("b", 2, { points: 2, wins: 2 }),
    makeEntry("c", 3, { points: 1, wins: 1 }),
    makeEntry("d", 4, { points: 0, wins: 0 }),
  ];
  const prev = [prevTable("a", "b", 1), prevTable("a", "c", 2)];
  const res = trn.pairRoundEntries({ entries, previousTables: prev, roundNumber: 3, ...METHOD("swiss") });
  assert.ok(pairSet(res).has("a::d"), `expected a-d available in ${[...pairSet(res)].join(" ")} and no repeat forced`);
  assertPartition(trn, res, entries, "swiss");
});

test("maximum bye placement keeps byes off the top of the standings", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("p1", 1, { points: 3, wins: 3 }),
    makeEntry("p2", 2, { points: 2, wins: 2 }),
    makeEntry("p3", 3, { points: 1, wins: 1 }),
    makeEntry("p4", 4, { points: 1, wins: 1 }),
    makeEntry("p5", 5, { points: 0, wins: 0 }),
  ];
  const res = trn.pairRoundEntries({
    entries,
    previousTables: [],
    roundNumber: 4,
    ...METHOD("swiss", { maximumByePlacement: 3 }),
  });
  assert.ok(["p3", "p4", "p5"].includes(res.byeEntry.userId), `bye went to ${res.byeEntry.userId}`);
  assertPartition(trn, res, entries, "bye cutoff");
});

test("random method is deterministic for the same snapshot and seed", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 8 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const args = { entries, previousTables: [], roundNumber: 1, ...METHOD("random", { seed: 42 }) };
  const a = trn.pairRoundEntries(args);
  const b = trn.pairRoundEntries(args);
  assert.deepEqual([...pairSet(a)].sort(), [...pairSet(b)].sort());
  assertPartition(trn, a, entries, "random");
});

test("team formats: shirts&skins and snaked play only across halves; assigned teams validate", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 8 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));

  const shirts = trn.pairRoundEntries({ entries, previousTables: [], roundNumber: 1, ...METHOD("shirts_skins") });
  assertPartition(trn, shirts, entries, "shirts");
  for (const p of shirts.pairings) {
    const aIdx = Number(p.p1.userId.slice(1)) % 2;
    const bIdx = Number(p.p2.userId.slice(1)) % 2;
    assert.notEqual(aIdx, bIdx, `same-half pair ${p.p1.userId}/${p.p2.userId}`);
  }

  const snaked = trn.pairRoundEntries({ entries, previousTables: [], roundNumber: 1, ...METHOD("snaked") });
  assertPartition(trn, snaked, entries, "snaked");
  const teamOf = (id) => {
    const pos = Number(id.slice(1)) - 1;
    return [0, 3].includes(pos % 4) ? "A" : "B";
  };
  for (const p of snaked.pairings) assert.notEqual(teamOf(p.p1.userId), teamOf(p.p2.userId));

  const noTeams = trn.pairRoundEntries({
    entries,
    previousTables: [],
    roundNumber: 1,
    ...METHOD("team_round_robin"),
  });
  assert.ok(noTeams.error, "assigned teams missing must error");

  const teamed = entries.map((e, i) => ({ ...e, team: i % 2 === 0 ? "North" : "South" }));
  const assigned = trn.pairRoundEntries({ entries: teamed, previousTables: [], roundNumber: 1, ...METHOD("team_round_robin") });
  assertPartition(trn, assigned, teamed, "assigned");
  for (const p of assigned.pairings) assert.notEqual(p.p1.team, p.p2.team);
});

test("auto method fits a round-robin cycle when rounds allow, else fontes/swiss", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const four = Array.from({ length: 4 }, (_, i) => makeEntry(`p${i + 1}`, i + 1));
  const res = trn.pairRoundEntries({
    entries: four,
    previousTables: [],
    roundNumber: 1,
    ...METHOD("auto", { totalRounds: 3 }),
  });
  // RR circle over seeds 1..4 round 1: 1v4, 2v3.
  assert.deepEqual(pairSet(res), new Set(["p1::p4", "p2::p3"]));
});

test("cop pairing is deterministic and partitions the field; locked leader plays down", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("p1", 1, { points: 6, wins: 6, rating: 1900 }),
    makeEntry("p2", 2, { points: 3, wins: 3, rating: 1750 }),
    makeEntry("p3", 3, { points: 3, wins: 3, rating: 1700 }),
    makeEntry("p4", 4, { points: 2, wins: 2, rating: 1650 }),
    makeEntry("p5", 5, { points: 2, wins: 2, rating: 1600 }),
    makeEntry("p6", 6, { points: 1, wins: 1, rating: 1550 }),
    makeEntry("p7", 7, { points: 1, wins: 1, rating: 1500 }),
    makeEntry("p8", 8, { points: 0, wins: 0, rating: 1450 }),
  ];
  const args = { entries, previousTables: [], roundNumber: 7, ...METHOD("cop", { totalRounds: 8, copSims: 300 }) };
  const a = trn.pairRoundEntries(args);
  const b = trn.pairRoundEntries(args);
  assert.deepEqual([...pairSet(a)].sort(), [...pairSet(b)].sort(), "cop determinism");
  assertPartition(trn, a, entries, "cop");
  const leaderPair = a.pairings.find((p) => p.p1.userId === "p1" || p.p2.userId === "p1");
  assert.ok(leaderPair, "leader paired");
  const opp = leaderPair.p1.userId === "p1" ? leaderPair.p2.userId : leaderPair.p1.userId;
  assert.notEqual(opp, "p2", "locked leader must not be paired with the #2 contender");
});

test("round controls resolve per division and override the intent mapping", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    ...Array.from({ length: 4 }, (_, i) => makeEntry(`a${i + 1}`, i + 1, { divisionId: "div_1" })),
    ...Array.from({ length: 4 }, (_, i) => makeEntry(`b${i + 1}`, i + 5, { divisionId: "div_2" })),
  ];
  entries.forEach((e, i) => { e.points = 4 - (i % 4); e.wins = e.points; });
  const res = trn.pairRoundDivisionAware({
    entries,
    previousTables: [],
    roundNumber: 3,
    intent: "similar_records",
    divisions: [{ id: "div_1" }, { id: "div_2" }],
    roundControls: [{ divisionId: "div_1", ranges: [{ fromRound: 1, toRound: 5, method: "king_of_the_hill" }] }],
  });
  const div1 = res.pairings.filter((p) => p.divisionId === "div_1");
  // KOTH in div_1: standings adjacent (points 3,2,1,0 -> a1-a2, a3-a4 by seed/standings).
  assert.deepEqual(new Set(div1.map((p) => pairKeyOf(p.p1, p.p2))), new Set(["a1::a2", "a3::a4"]));
  assert.equal(res.pairings.filter((p) => p.divisionId === "div_2").length, 2);
});

test("partition invariant holds across every method on a 13-player field", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = Array.from({ length: 13 }, (_, i) =>
    makeEntry(`p${i + 1}`, i + 1, {
      points: (i * 7) % 5,
      wins: (i * 7) % 5,
      spread: ((i * 37) % 200) - 100,
      firsts: i % 3,
      byes: i === 12 ? 1 : 0,
      team: i % 2 === 0 ? "A" : "B",
    }),
  );
  const methods = ["swiss", "round_robin", "king_of_the_hill", "factor", "initial_fontes", "australian", "win_groups", "random", "team_round_robin", "shirts_skins", "snaked", "auto"];
  for (const method of methods) {
    const res = trn.pairRoundEntries({
      entries,
      previousTables: [],
      roundNumber: 3,
      ...METHOD(method, { totalRounds: 7 }),
    });
    if (res.error) continue;
    assertPartition(trn, res, entries, `field13 ${method}`);
  }
});
