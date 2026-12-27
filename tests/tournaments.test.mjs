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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-trn-"));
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
    rating: 1500 - seed * 20,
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

test("computeStandings sorts by points/spread/wins/seed and formats ties as 'N='", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("ana", 1, { wins: 2, losses: 0, points: 2, spread: 90 }),
    makeEntry("ben", 2, { wins: 1, losses: 1, points: 1, spread: 12 }),
    makeEntry("cy", 3, { wins: 1, losses: 1, points: 1, spread: 12 }),
    makeEntry("dee", 4, { wins: 0, losses: 2, points: 0, spread: -114 }),
  ];

  const rows = trn.computeStandings(entries);
  assert.equal(rows.length, 4);
  assert.equal(trn.formatStandingRank(rows[0].rank, rows[0].tied), "1");
  assert.equal(trn.formatStandingRank(rows[1].rank, rows[1].tied), "2=");
  assert.equal(trn.formatStandingRank(rows[2].rank, rows[2].tied), "2=");
  assert.equal(trn.formatStandingRank(rows[3].rank, rows[3].tied), "4");
  assert.match(rows[1].tiebreakNote, /Tied on points & spread/);
});

test("pairRoundEntries balances firsts, avoids rematches, and assigns 1 bye when odd", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("ana", 1, { points: 1, firsts: 1 }),
    makeEntry("ben", 2, { points: 1, firsts: 0 }),
    makeEntry("cy", 3, { points: 0, firsts: 1 }),
    makeEntry("dee", 4, { points: 0, firsts: 0 }),
    makeEntry("eli", 5, { points: 0, firsts: 0 }),
  ];

  const prevTables = [
    {
      id: "tbl_1",
      tournamentId: "trn_1",
      roundNumber: 1,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ana",
      playerTwoUserId: "ben",
      seats: [],
      nudges: [],
      lookers: [],
      updatedAt: 1000,
    },
  ];

  const { pairings, byeEntry } = trn.pairRoundEntries({
    entries,
    previousTables: prevTables,
    roundNumber: 2,
    intent: "similar_records",
  });

  assert.equal(pairings.length, 2);
  assert.ok(byeEntry);
  assert.equal(byeEntry.userId, "eli");
  // Ana and Ben already played in round 1, so Ana must pair with someone else.
  const anaPair = pairings.find(
    (p) => p.p1.userId === "ana" || p.p2.userId === "ana",
  );
  assert.ok(anaPair);
  assert.notEqual(
    anaPair.p1.userId === "ana" ? anaPair.p2.userId : anaPair.p1.userId,
    "ben",
  );
  // Firsts balance: whoever had fewer firsts gets seat 0 (`p1`).
  for (const p of pairings) {
    assert.ok(p.p1.firsts <= p.p2.firsts);
  }
});

test("pickNextUpItem prioritizes table set > waiting/nudge > live > recorded slip", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const t1 = {
    id: "trn_1",
    slug: "club-night",
    name: "Club Night",
    kind: "swiss",
    intent: "similar_records",
    where: "online",
    visibility: "public",
    status: "live",
    rated: true,
    hostUserId: "host",
    hostHandle: "host",
    hostName: "Host",
    crew: [],
    startsAt: 1000,
    timezone: "UTC",
    capacity: 16,
    currentRound: 2,
    totalRounds: 4,
    rules: {
      dictionary: "CSW24",
      minutesPerSide: 10,
      incrementSec: 0,
      overtimeMaxSec: 300,
      challengeRule: "double",
      allowLookers: true,
      allowTableTalk: false,
    },
    divisions: [{ id: "div_1", name: "Division 1 · Open" }],
    revision: 1,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const entries = [makeEntry("ana", 1)];
  const tMap = new Map([["trn_1", t1]]);
  const tblMap = new Map([
    [
      "trn_1",
      [
        {
          id: "tbl_r2",
          tournamentId: "trn_1",
          roundNumber: 2,
          tableNumber: 3,
          divisionId: "div_1",
          status: "half_seated",
          playerOneUserId: "ana",
          playerTwoUserId: "mara",
          seats: [
            {
              seatIndex: 0,
              userId: "ana",
              handle: "ana",
              name: "Ana",
              avatarUrl: "",
              countryCode: "NG",
              rating: 1500,
            },
            {
              seatIndex: 1,
              userId: "mara",
              handle: "mara",
              name: "Mara",
              avatarUrl: "",
              countryCode: "GB",
              rating: 1520,
              seatedAt: 2000,
            },
          ],
          nudges: [{ fromUserId: "mara", toUserId: "ana", sentAt: 2500 }],
          lookers: [],
          updatedAt: 2500,
        },
      ],
    ],
  ]);

  const item = trn.pickNextUpItem({
    userId: "ana",
    entries,
    tournamentsById: tMap,
    tablesByTournamentId: tblMap,
    now: 3000,
  });

  assert.ok(item);
  assert.equal(item.ctaLabel, "Take your seat");
  assert.equal(item.href, "/tournaments/club-night/table/3");
  assert.match(item.line, /nudged you/);
});

test("dueStartReminder fires 24h/1h windows once, only pre-live, never stale", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  const H = 60 * 60_000;
  const mk = (over) => ({ status: "registration", startsAt: now + 23 * H, startRemindersSent: [], ...over });

  assert.equal(trn.dueStartReminder(mk({ startsAt: now + 25 * H }), now), null);
  assert.equal(trn.dueStartReminder(mk({}), now), "24h");
  assert.equal(trn.dueStartReminder(mk({ startRemindersSent: ["24h"] }), now), null);
  assert.equal(trn.dueStartReminder(mk({ startsAt: now + 2 * H }), now), "24h");
  assert.equal(trn.dueStartReminder(mk({ startsAt: now + 30 * 60_000 }), now), "1h");
  assert.equal(
    trn.dueStartReminder(mk({ startsAt: now + 30 * 60_000, startRemindersSent: ["24h"] }), now),
    "1h",
  );
  assert.equal(
    trn.dueStartReminder(mk({ startsAt: now + 30 * 60_000, startRemindersSent: ["1h"] }), now),
    null,
  );
  assert.equal(
    trn.dueStartReminder(mk({ startsAt: now + 30 * 60_000, startRemindersSent: ["24h", "1h"] }), now),
    null,
  );
  // Eligible pre-live statuses.
  assert.equal(trn.dueStartReminder(mk({ status: "scheduled", startsAt: now + 30 * 60_000 }), now), "1h");
  assert.equal(trn.dueStartReminder(mk({ status: "checkin", startsAt: now + 5 * H }), now), "24h");
  // Ineligible statuses and past starts never fire.
  for (const status of ["draft", "live", "paused", "final", "archived", "cancelled", "voided"]) {
    assert.equal(trn.dueStartReminder(mk({ status, startsAt: now + 30 * 60_000 }), now), null, status);
  }
  assert.equal(trn.dueStartReminder(mk({ startsAt: now - H }), now), null);
  assert.equal(trn.dueStartReminder(mk({ startsAt: now }), now), null);
});

test("auto no-show + walkover eject helpers honour defaults, disabling, and engine-only losses", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const H = 60 * 60_000;
  const start = Date.UTC(2026, 11, 25, 17, 0, 0);

  assert.equal(trn.autoNoShowAfterMs({}), 900_000);
  assert.equal(trn.autoNoShowAfterMs({ autoNoShowAfterSec: 0 }), 0);
  assert.equal(trn.autoNoShowAfterMs({ autoNoShowAfterSec: 300 }), 300_000);

  assert.equal(trn.autoEjectWalkoverLimit({}), 2);
  assert.equal(trn.autoEjectWalkoverLimit({ autoEjectAfterWalkovers: 0 }), 0);
  assert.equal(trn.autoEjectWalkoverLimit({ autoEjectAfterWalkovers: 3.9 }), 3);

  const mk = (over) => ({ status: "registration", startsAt: start, autoNoShowAfterSec: 900, ...over });
  assert.equal(trn.autoNoShowDue(mk({}), start + 899_000), false);
  assert.equal(trn.autoNoShowDue(mk({}), start + 900_000), true);
  assert.equal(trn.autoNoShowDue(mk({ status: "scheduled" }), start + H), true);
  assert.equal(trn.autoNoShowDue(mk({ status: "checkin" }), start + H), true);
  assert.equal(trn.autoNoShowDue(mk({ status: "live" }), start + H), false);
  assert.equal(trn.autoNoShowDue(mk({ status: "final" }), start + H), false);
  assert.equal(trn.autoNoShowDue(mk({ autoNoShowAfterSec: 0 }), start + 10 * H), false);
  assert.equal(trn.autoNoShowDue(mk({ startsAt: Number.NaN }), start + H), false);

  const slip = (winnerSeat, winnerUserId, recordedBy) => ({
    version: 1, status: "recorded", p1Score: 0, p2Score: 0, spread: 0, firstSeat: 0,
    winnerSeat, winnerUserId, recordedBy, recordedAt: start,
  });
  const tbl = (p1, p2, s) => ({ playerOneUserId: p1, playerTwoUserId: p2, scoreSlip: s });
  const tables = [
    tbl("ana", "ben", slip("forfeit", "ben", "engine")), // ana auto loss
    tbl("ana", "cy", slip("forfeit", "cy", "engine")), // ana auto loss
    tbl("ana", "dee", slip("forfeit", "dee", "crew")), // crew forfeit: not counted
    tbl("ana", "eli", slip("forfeit", "ana", "engine")), // ana win: not counted
    tbl("ben", "cy", slip("forfeit", "cy", "engine")), // ben auto loss
    tbl("ana", "fay", null),
  ];
  assert.equal(trn.countAutoWalkoverLosses(tables, "ana"), 2);
  assert.equal(trn.countAutoWalkoverLosses(tables, "ben"), 1);
  assert.equal(trn.countAutoWalkoverLosses(tables, "nobody"), 0);
});

test("buildPlayerScorecard reconciles games, byes, walkovers, suspended results and cumulative totals", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entry = makeEntry("ana", 1);
  const slip = (p1Score, p2Score, winnerSeat, extra = {}) => ({
    version: 1, status: "recorded", p1Score, p2Score, winnerSeat,
    spread: Math.abs(p1Score - p2Score), firstSeat: 0, endReason: "x", recordedAt: 1, recordedBy: "engine", ...extra,
  });
  const tbl = (roundNumber, p1, p2, scoreSlip, extra = {}) => ({
    id: `t${roundNumber}`, tournamentId: "trn_1", roundNumber, tableNumber: roundNumber,
    divisionId: "div_1", status: scoreSlip ? "recorded" : "waiting",
    playerOneUserId: p1, playerTwoUserId: p2,
    seats: [
      { seatIndex: 0, userId: p1, handle: p1, name: p1.toUpperCase(), avatarUrl: "", countryCode: "NG", rating: 1500 },
      ...(p2 ? [{ seatIndex: 1, userId: p2, handle: p2, name: p2.toUpperCase(), avatarUrl: "", countryCode: "NG", rating: 1500 }] : []),
    ],
    nudges: [], lookers: [], scoreSlip, updatedAt: 1, ...extra,
  });
  const tables = [
    tbl(1, "ana", "ben", slip(400, 350, 0)),
    tbl(2, "cy", "ana", slip(300, 320, 1)),
    tbl(3, "ana", null, slip(0, 0, "bye", { winnerUserId: "ana" }), { isBye: true, byeUserId: "ana" }),
    tbl(4, "ana", "dee", slip(50, 0, "forfeit", { winnerUserId: "ana", recordedBy: "engine" })),
    tbl(5, "eli", "ana", slip(50, 0, "forfeit", { winnerUserId: "eli", recordedBy: "engine" })),
    tbl(6, "ana", null, slip(0, 50, "forfeit"), { isSuspended: true, byeUserId: "ana" }),
  ];
  const { rounds, played } = trn.buildPlayerScorecard({ entry, tables, totalRounds: 7 });
  assert.equal(played, 6);
  assert.deepEqual(rounds.map((r) => r.result), ["W", "W", "W", "W", "L", "L", null]);
  assert.deepEqual(
    rounds.map((r) => r.kind),
    ["game", "game", "bye", "forfeit-win", "forfeit-loss", "suspended-loss", "unplayed"],
  );
  assert.equal(rounds[3].label, "Walkover win");
  assert.equal(rounds[4].label, "Walkover loss");
  assert.equal(rounds[1].opponentHandle, "cy");
  assert.equal(rounds[6].pointsAfter, 4);
  assert.equal(rounds[6].spreadAfter, 20); // +50 +20 +0 +50 -50 -50
});

test("parseChatMentions resolves entrant handles and ignores strangers", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    { userId: "u1", handle: "kingso33" },
    { userId: "u2", handle: "Matach" },
    { userId: "u3", handle: "thor" },
  ];
  assert.deepEqual(trn.parseChatMentions("gl @kingso33 and @Matach, @thor!", entries), [
    "u1",
    "u2",
    "u3",
  ]);
  assert.deepEqual(trn.parseChatMentions("@nobody here, @kingso33 again @kingso33", entries), [
    "u1",
  ]);
  assert.deepEqual(trn.parseChatMentions("no mentions :koala-happy:", entries), []);
  assert.ok(trn.CHAT_REACTIONS.includes("🔥"));
});

test("prize config: pool math, nearest-500 rounding sums exact, ties split combined places", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const cfg = trn.sanitizePrizeConfig({
    baseAmountNgn: 35000,
    perPlayerAmountNgn: 500,
    roundToNgn: 500,
    places: [28, 20, 14, 12, 10, 8, 8].map((percent, i) => ({ place: i + 1, percent })),
  });
  assert.ok(cfg);
  assert.equal(trn.prizePoolForPlayers(cfg, 32), 51000);
  assert.equal(trn.prizePoolForPlayers(cfg, 20), 45000);
  const t32 = trn.prizeTableForFieldSize(cfg, 32);
  assert.deepEqual(t32.map((r) => r.amountNgn), [15000, 10000, 7000, 6000, 5000, 4000, 4000]);
  assert.equal(t32.reduce((s, r) => s + r.amountNgn, 0), 51000);
  const t20 = trn.prizeTableForFieldSize(cfg, 20);
  assert.deepEqual(t20.map((r) => r.amountNgn), [12500, 9000, 6500, 5500, 4500, 3500, 3500]);
  assert.equal(t20.reduce((s, r) => s + r.amountNgn, 0), 45000);

  const mkRow = (userId, rank, tied) => ({ rank, tied, entry: { userId, handle: userId } });
  const awards = trn.computePrizeAwards(
    cfg,
    [mkRow("a", 1, false), mkRow("b", 2, true), mkRow("c", 2, true), mkRow("d", 4, false)],
    20,
  );
  const byUser = Object.fromEntries(awards.map((a) => [a.userId, a.amountNgn]));
  assert.equal(byUser.a, 12500);
  assert.equal(byUser.b, 7750); // (9000 + 6500) / 2
  assert.equal(byUser.c, 7750);
  assert.equal(byUser.d, 5500);

  assert.equal(trn.sanitizePrizeConfig(null), undefined);
  assert.equal(trn.sanitizePrizeConfig({ baseAmountNgn: "x" }), undefined);
  assert.equal(trn.sanitizePrizeConfig({ baseAmountNgn: 100, perPlayerAmountNgn: 0, places: [] }), undefined);
});

test("buildPairingPreview surfaces repeats and buildChooserOptions gives real 2-round lines", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("ana", 1, { points: 1 }),
    makeEntry("ben", 2, { points: 1 }),
    makeEntry("cy", 3, { points: 0 }),
    makeEntry("dee", 4, { points: 0 }),
  ];

  // Everyone has already played everyone except 1 repeat left.
  const prevTables = [
    {
      id: "t1",
      tournamentId: "trn_1",
      roundNumber: 1,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ana",
      playerTwoUserId: "cy",
      seats: [],
      nudges: [],
      lookers: [],
      updatedAt: 1000,
    },
    {
      id: "t2",
      tournamentId: "trn_1",
      roundNumber: 2,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ana",
      playerTwoUserId: "dee",
      seats: [],
      nudges: [],
      lookers: [],
      updatedAt: 1000,
    },
    {
      id: "t3",
      tournamentId: "trn_1",
      roundNumber: 3,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ana",
      playerTwoUserId: "ben",
      seats: [],
      nudges: [],
      lookers: [],
      updatedAt: 1000,
    },
  ];

  const blocked = trn.buildPairingPreview({
    entries,
    previousTables: prevTables,
    roundNumber: 4,
    intent: "similar_records",
    allowRepeat: false,
  });
  assert.equal(blocked.repeats.length, 1);
  assert.equal(blocked.hasBlocker, true);
  assert.match(blocked.blockerMessage, /repeat pairing/);

  const allowed = trn.buildPairingPreview({
    entries,
    previousTables: prevTables,
    roundNumber: 4,
    intent: "similar_records",
    allowRepeat: true,
  });
  assert.equal(allowed.hasBlocker, false);

  const options = trn.buildChooserOptions({
    entries,
    previousTables: [],
    roundNumber: 1,
    currentIntent: "similar_records",
  });
  assert.equal(options.length, 3);
  assert.ok(options.find((o) => o.intent === "everyone_plays_everyone")?.recommended);
  assert.ok(options[0].twoRoundLines.length >= 1);
});

test("buildPairingPreview simulates the full remaining schedule matrix", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("ana", 1),
    makeEntry("ben", 2),
    makeEntry("cy", 3),
    makeEntry("dee", 4),
  ];
  const preview = trn.buildPairingPreview({
    entries,
    previousTables: [],
    roundNumber: 1,
    intent: "everyone_plays_everyone",
    allowRepeat: true,
    advanced: { totalRounds: 3 },
  });
  assert.deepEqual(preview.scheduleRounds, [1, 2, 3]);
  assert.equal(preview.scheduleMatrix.length, 4);
  // 4 players over 3 rounds: everyone meets everyone exactly once, no byes.
  for (const row of preview.scheduleMatrix) {
    assert.equal(row.cells.length, 3);
    const opps = row.cells.map((c) => c.opponentHandle);
    assert.equal(new Set(opps).size, 3, `${row.handle} should meet 3 distinct opponents`);
    assert.ok(!opps.includes(null));
  }
  // Exactly one first-player per pairing per round.
  for (const rn of preview.scheduleRounds) {
    const firsts = preview.scheduleMatrix.filter(
      (r) => r.cells.find((c) => c.roundNumber === rn)?.isFirst,
    ).length;
    assert.equal(firsts, 2, `round ${rn} should have 2 firsts (one per table)`);
  }
});

test("buildPairingPreview is division-aware: no cross-division pairs, one bye per odd division", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  // Division 1: 3 players (odd -> 1 bye). Division 2: 5 players (odd -> 1 bye).
  const entries = [
    makeEntry("ana", 1, { divisionId: "div_1" }),
    makeEntry("ben", 2, { divisionId: "div_1" }),
    makeEntry("cy", 3, { divisionId: "div_1" }),
    makeEntry("dee", 4, { divisionId: "div_2" }),
    makeEntry("eli", 5, { divisionId: "div_2" }),
    makeEntry("fay", 6, { divisionId: "div_2" }),
    makeEntry("gus", 7, { divisionId: "div_2" }),
    makeEntry("hal", 8, { divisionId: "div_2" }),
  ];
  const divisionOf = new Map(entries.map((e) => [e.userId, e.divisionId]));
  const preview = trn.buildPairingPreview({
    entries,
    previousTables: [],
    roundNumber: 1,
    intent: "similar_records",
    allowRepeat: true,
    divisions: [
      { id: "div_1", name: "Division 1" },
      { id: "div_2", name: "Division 2" },
    ],
  });
  for (const tbl of preview.tables) {
    assert.equal(divisionOf.get(tbl.p1UserId), tbl.divisionId);
    assert.equal(divisionOf.get(tbl.p2UserId), tbl.divisionId);
  }
  // 3 players in div_1 -> 1 table + 1 bye; 5 in div_2 -> 2 tables + 1 bye.
  assert.equal(preview.tables.length, 3);
  assert.equal(preview.byeUsers.length, 2);
  assert.deepEqual(
    preview.byeUsers.map((b) => b.divisionId).sort(),
    ["div_1", "div_2"],
  );
  // Every player is placed exactly once across tables + byes.
  const placed = [
    ...preview.tables.flatMap((tbl) => [tbl.p1UserId, tbl.p2UserId]),
    ...preview.byeUsers.map((b) => b.userId),
  ].sort();
  assert.deepEqual(placed, entries.map((e) => e.userId).sort());
  // The published draw uses the same helper, so it cannot diverge.
  const published = trn.pairRoundDivisionAware({
    entries,
    previousTables: [],
    roundNumber: 1,
    intent: "similar_records",
    divisions: [
      { id: "div_1" },
      { id: "div_2" },
    ],
  });
  assert.deepEqual(
    published.pairings.map((p) => [p.p1.userId, p.p2.userId, p.divisionId]),
    preview.tables.map((tbl) => [tbl.p1UserId, tbl.p2UserId, tbl.divisionId]),
  );
  assert.deepEqual(
    published.byeEntries.map((e) => e.userId),
    preview.byeUsers.map((b) => b.userId),
  );
});

test("latestDirectorAnnouncement pins the newest director note, ignoring escalations", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const feed = [
    { id: "f1", tournamentId: "t", kind: "round_paired", text: "Round 2 paired", createdAt: 1 },
    { id: "f2", tournamentId: "t", kind: "director_note", text: '@host: "Lunch at 1pm"', createdAt: 2 },
    { id: "f3", tournamentId: "t", kind: "director_note", text: "Table 4 asked for a director.", createdAt: 3 },
    { id: "f4", tournamentId: "t", kind: "score_slip", text: "Table 1 · 410-390", createdAt: 4 },
  ];
  assert.equal(trn.latestDirectorAnnouncement(feed)?.id, "f2");
  assert.equal(trn.latestDirectorAnnouncement([]), null);
  assert.equal(
    trn.latestDirectorAnnouncement([
      { id: "f5", tournamentId: "t", kind: "director_note", text: "Table 9 asked for a director.", createdAt: 5 },
    ]),
    null,
  );
});

test("recomputeEntriesFromTables derives canonical standings across amendments and voids", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("ana", 1, { wins: 99, points: 99 }), // stale cached values must be ignored
    makeEntry("ben", 2),
  ];

  const tables = [
    {
      id: "t1",
      tournamentId: "trn_1",
      roundNumber: 1,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ana",
      playerTwoUserId: "ben",
      seats: [],
      nudges: [],
      lookers: [],
      scoreSlip: {
        version: 2,
        status: "amended",
        p1Score: 410,
        p2Score: 390,
        winnerSeat: 0,
        winnerUserId: "ana",
        spread: 20,
        firstSeat: 0,
        endReason: "Edited · Score correction",
        recordedAt: 2000,
        recordedBy: "crew",
      },
      updatedAt: 2000,
    },
    {
      id: "t2",
      tournamentId: "trn_1",
      roundNumber: 2,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ben",
      playerTwoUserId: "ana",
      seats: [],
      nudges: [],
      lookers: [],
      scoreSlip: {
        version: 1,
        status: "voided",
        p1Score: 400,
        p2Score: 300,
        winnerSeat: "void",
        spread: 0,
        firstSeat: 0,
        endReason: "Cancelled game · technical failure",
        recordedAt: 3000,
        recordedBy: "crew",
      },
      updatedAt: 3000,
    },
  ];

  const recomputed = trn.recomputeEntriesFromTables(entries, tables);
  const ana = recomputed.find((e) => e.userId === "ana");
  const ben = recomputed.find((e) => e.userId === "ben");
  assert.equal(ana.wins, 1);
  assert.equal(ana.losses, 0);
  assert.equal(ana.points, 1);
  assert.equal(ana.spread, 20);
  assert.equal(ana.gamesPlayed, 1);
  assert.equal(ben.wins, 0);
  assert.equal(ben.losses, 1);
  assert.equal(ben.spread, -20);
});

test("getFieldLocks locks start fields on live and rules/format after first pairing", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const draft = {
    id: "trn_1",
    slug: "club",
    name: "Club Night",
    kind: "swiss",
    intent: "similar_records",
    where: "online",
    visibility: "public",
    status: "registration",
    rated: true,
    hostUserId: "h1",
    hostHandle: "h1",
    hostName: "Host",
    crew: [],
    startsAt: 1000,
    timezone: "UTC",
    capacity: 16,
    currentRound: 0,
    totalRounds: 4,
    rules: {
      dictionary: "CSW24",
      minutesPerSide: 10,
      incrementSec: 0,
      overtimeMaxSec: 300,
      challengeRule: "double",
      allowLookers: true,
      allowTableTalk: false,
    },
    divisions: [{ id: "div_1", name: "Division 1 · Open" }],
    revision: 1,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const preLocks = trn.getFieldLocks(draft, false);
  assert.equal(preLocks.name.locked, false);
  assert.equal(preLocks.rules.locked, false);
  assert.equal(trn.computePublishChecklist(draft).every((i) => i.ok), true);

  const liveLocks = trn.getFieldLocks({ ...draft, status: "live", currentRound: 1 }, true);
  assert.equal(liveLocks.name.locked, true);
  assert.equal(liveLocks.rated.locked, true);
  assert.equal(liveLocks.rules.locked, true);
  assert.equal(liveLocks.where.locked, true);
});

test("suggestDivisionSplit creates rating-balanced flights without 'General'", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const entries = [
    makeEntry("p1", 1, { rating: 1900 }),
    makeEntry("p2", 2, { rating: 1820 }),
    makeEntry("p3", 3, { rating: 1650 }),
    makeEntry("p4", 4, { rating: 1480 }),
    makeEntry("p5", 5, { rating: 1320 }),
    makeEntry("p6", 6, { rating: 1200 }),
  ];

  const split = trn.suggestDivisionSplit(entries, 2);
  assert.equal(split.divisions.length, 2);
  assert.equal(split.divisions[0].name, "Division 1 · Open");
  assert.match(split.divisions[1].name, /^Division 2 · Under \d+$/);
  assert.equal(split.assignments.p1, "div_1");
  assert.equal(split.assignments.p6, "div_2");
});

test("tournamentExport generates preflight, TSH, TOU, and CSV from canonical results", async () => {
  const exp = await loadBundle("src/lib/tournamentExport.ts");
  const tournament = {
    id: "trn_exp",
    slug: "lagos-open",
    name: "Lagos Open — May",
    kind: "swiss",
    intent: "similar_records",
    where: "online",
    visibility: "public",
    status: "final",
    rated: true,
    hostUserId: "h1",
    hostHandle: "h1",
    hostName: "Host",
    crew: [],
    startsAt: Date.UTC(2026, 4, 15, 18, 0, 0),
    timezone: "UTC",
    capacity: 16,
    currentRound: 2,
    totalRounds: 2,
    rules: {
      dictionary: "CSW24",
      minutesPerSide: 10,
      incrementSec: 0,
      overtimeMaxSec: 300,
      challengeRule: "double",
      allowLookers: true,
      allowTableTalk: false,
    },
    divisions: [{ id: "div_1", name: "Division 1 · Open" }],
    lastExportedRevision: 1,
    revision: 2,
    createdAt: 1000,
    updatedAt: 2000,
  };

  const entries = [
    makeEntry("ana", 1, {
      name: "Ana Bello",
      rating: 1700,
      wins: 1,
      points: 1,
      spread: 24,
      firsts: 1,
      bestWord: { word: "QUARTZ", points: 92 },
    }),
    makeEntry("ben", 2, {
      name: "Ben",
      rating: 1600,
      losses: 1,
      points: 0,
      spread: -24,
    }),
  ];

  const tables = [
    {
      id: "tbl_1",
      tournamentId: "trn_exp",
      roundNumber: 1,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ana",
      playerTwoUserId: "ben",
      seats: [],
      nudges: [],
      lookers: [],
      scoreSlip: {
        version: 1,
        status: "recorded",
        p1Score: 412,
        p2Score: 388,
        winnerSeat: 0,
        winnerUserId: "ana",
        spread: 24,
        firstSeat: 0,
        endReason: "Play out",
        recordedAt: 1500,
        recordedBy: "engine",
      },
      updatedAt: 1500,
    },
    {
      id: "tbl_2",
      tournamentId: "trn_exp",
      roundNumber: 2,
      tableNumber: 1,
      divisionId: "div_1",
      status: "recorded",
      playerOneUserId: "ben",
      playerTwoUserId: "ana",
      seats: [],
      nudges: [],
      lookers: [],
      scoreSlip: {
        version: 1,
        status: "recorded",
        p1Score: 0,
        p2Score: 50,
        winnerSeat: "forfeit",
        winnerUserId: "ana",
        spread: 50,
        firstSeat: 0,
        endReason: "Forfeit win for @ana",
        recordedAt: 1900,
        recordedBy: "crew",
      },
      updatedAt: 1900,
    },
  ];

  const preflight = exp.buildExportPreflight(tournament, entries, tables);
  assert.equal(preflight.playerCount, 2);
  assert.equal(preflight.roundCount, 2);
  assert.equal(preflight.forfeitCount, 1);
  assert.equal(preflight.changedSinceLastExport, true);
  assert.equal(preflight.missingRealNames.length, 1);
  assert.equal(preflight.missingRealNames[0].handle, "ben");

  const tsh = exp.generateTshExport(tournament, entries, tables, "div_1");
  assert.match(tsh, /Bello, Ana 1700 2 0; 412 50/);

  const tou = exp.generateTouExport(tournament, entries, tables);
  assert.match(tou, /\*M15\.05\.2026 Lagos Open - May/);
  assert.match(tou, /\*Division 1 - Open/);
  assert.match(tou, /\s+92\r\n/);
  assert.match(tou, /\*\*\* END OF FILE \*\*\*/);

  const csv = exp.generateStandingsCsv(tournament, entries);
  assert.match(csv, /division,rank,handle,name,wins,losses,draws,points,spread,firsts/);
  assert.match(csv, /Division 1 · Open,1,ana,Ana Bello,1,0,0,1,\+24,1/);
});

test("generateTshArchiveExport embeds one .t file per division (never Division 1 only)", async () => {
  const exp = await loadBundle("src/lib/tournamentExport.ts");
  const tournament = {
    id: "trn_exp2",
    slug: "lagos-open-2",
    name: "Lagos Open",
    startsAt: Date.UTC(2026, 4, 15),
    status: "final",
    currentRound: 1,
    revision: 5,
    lastExportedRevision: 3,
    divisions: [
      { id: "div_1", name: "Division 1 · Open" },
      { id: "div_2", name: "Division 2 · Under 1600" },
      { id: "div_3", name: "Division 3 · Empty" },
    ],
    rules: { dictionary: "CSW24", minutesPerSide: 25 },
  };
  const entries = [
    makeEntry("ana", 1, { divisionId: "div_1", realName: "Ana Bello", rating: 1700 }),
    makeEntry("ben", 2, { divisionId: "div_1", rating: 1650 }),
    makeEntry("cy", 3, { divisionId: "div_2", rating: 1400 }),
    makeEntry("dee", 4, { divisionId: "div_2", rating: 1350 }),
  ];
  const mkTable = (id, p1, p2, div, p1s, p2s) => ({
    id,
    tournamentId: "trn_exp2",
    roundNumber: 1,
    tableNumber: 1,
    divisionId: div,
    status: "recorded",
    playerOneUserId: p1,
    playerTwoUserId: p2,
    seats: [],
    nudges: [],
    lookers: [],
    scoreSlip: {
      version: 1,
      status: "recorded",
      p1Score: p1s,
      p2Score: p2s,
      winnerSeat: p1s > p2s ? 0 : 1,
      spread: Math.abs(p1s - p2s),
      firstSeat: 0,
      endReason: "Play out",
      recordedAt: 1500,
      recordedBy: "engine",
    },
    updatedAt: 1500,
  });
  const tables = [mkTable("t1", "ana", "ben", "div_1", 412, 388), mkTable("t2", "cy", "dee", "div_2", 350, 410)];

  const { archive, files } = exp.generateTshArchiveExport(tournament, entries, tables);
  // Empty third division omitted; both populated divisions present.
  assert.equal(files.length, 2);
  assert.deepEqual(files.map((f) => f.divisionId), ["div_1", "div_2"]);
  assert.equal(new Set(files.map((f) => f.filename)).size, 2);
  for (const f of files) assert.match(f.filename, /\.t$/);
  assert.match(files[0].content, /Bello, Ana 1700 2; 412/);
  assert.match(files[1].content, /410|350/);

  assert.match(archive, /^# tsh archive file\n# automatically generated by Koala\n/);
  assert.match(archive, /division Division1-Open \S+\.t/);
  assert.match(archive, /division Division2-Under1600 \S+\.t/);
  assert.match(archive, /config event_name = "Lagos Open"/);
  assert.match(archive, /config event_date = "15 May 2026"/);
  for (const f of files) {
    assert.match(archive, new RegExp(`#begin_file name=${f.filename.replace(/\./g, "\\.")}`));
    assert.match(archive, new RegExp(`#end_file name=${f.filename.replace(/\./g, "\\.")}`));
    assert.ok(archive.includes(f.content.trim()), `archive should embed ${f.filename}`);
  }
  assert.ok(!archive.includes("Empty"), "empty division must not appear in archive");
});

test("advanced pairing supports top-down byes, resetRound, and gibsonize", async () => {
  const trn = await loadBundle("src/lib/tournaments.ts");
  const e1 = makeEntry("p1", 1, { points: 3, wins: 3, spread: 180 });
  const e2 = makeEntry("p2", 2, { points: 1, wins: 1, spread: 20 });
  const e3 = makeEntry("p3", 3, { points: 1, wins: 1, spread: -30 });
  const e4 = makeEntry("p4", 4, { points: 0, wins: 0, spread: -170 });

  // Top-down bye gives the bye to #1 when odd and no byes yet.
  const topBye = trn.pairRoundEntries({
    entries: [e1, e2, e3],
    previousTables: [],
    roundNumber: 2,
    intent: "keep_it_fair",
    advanced: { byePlacement: "top_down" },
  });
  assert.equal(topBye.byeEntry?.userId, "p1");
  assert.equal(topBye.pairings.length, 1);

  // resetRound ignores previous pairings from rounds <= resetRound so p1 can play p2 again.
  const prevTable = {
    id: "tbl_1",
    tournamentId: "trn_1",
    roundNumber: 1,
    divisionId: "div_1",
    tableNumber: 1,
    isBye: false,
    playerOneUserId: "p1",
    playerTwoUserId: "p2",
    status: "recorded",
    seats: [],
    nudges: [],
    lookers: [],
    updatedAt: 1000,
  };
  const resetResult = trn.pairRoundEntries({
    entries: [e1, e2, e3, e4],
    previousTables: [prevTable],
    roundNumber: 4,
    intent: "keep_it_fair",
    advanced: { resetRound: 1 },
  });
  assert.equal(
    resetResult.pairings.some(
      (p) =>
        (p.p1.userId === "p1" && p.p2.userId === "p2") ||
        (p.p1.userId === "p2" && p.p2.userId === "p1"),
    ),
    true,
  );

  // Gibsonize on final round pairs leader (#1, 3 pts) vs lowest contender (#4, 0 pts)
  // when #1 leads #2 by > 1 full point.
  const gibResult = trn.pairRoundEntries({
    entries: [e1, e2, e3, e4],
    previousTables: [],
    roundNumber: 4,
    intent: "keep_it_fair",
    advanced: { gibsonize: true, totalRounds: 4 },
  });
  assert.equal(
    gibResult.pairings.some(
      (p) =>
        (p.p1.userId === "p1" && p.p2.userId === "p4") ||
        (p.p1.userId === "p4" && p.p2.userId === "p1"),
    ),
    true,
  );
});

test("offlineQueue deduplicates actions, replays in order, and surfaces 409 conflicts", async () => {
  const oq = await loadBundle("src/lib/offlineQueue.ts");
  const store = new Map();
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;

  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
  };

  try {
    oq.enqueueOfflineAction({
      id: "act_1",
      url: "/api/tournaments/open/tables/1",
      body: { action: "seat" },
      label: "Seat Table 1",
    });
    oq.enqueueOfflineAction({
      id: "act_1",
      url: "/api/tournaments/open/tables/1",
      body: { action: "seat" },
      label: "Seat Table 1",
    });
    oq.enqueueOfflineAction({
      id: "act_2",
      url: "/api/tournaments/open/tables/2/result",
      body: { action: "post_result", p1Score: 410, p2Score: 390 },
      label: "Result Table 2",
    });

    assert.equal(oq.readOfflineQueue().length, 2);

    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(url);
      if (url.endsWith("/tables/1")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "Score already recorded." }), {
        status: 409,
      });
    };

    const res = await oq.flushOfflineQueue();
    assert.deepEqual(calls, [
      "/api/tournaments/open/tables/1",
      "/api/tournaments/open/tables/2/result",
    ]);
    assert.equal(res.sent, 1);
    assert.equal(res.conflictError, "Score already recorded.");
    assert.equal(oq.readOfflineQueue().length, 0);
  } finally {
    globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
  }
});
