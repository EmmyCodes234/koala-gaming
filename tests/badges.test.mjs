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

async function loadAchievements() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-badges-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/achievements.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

function blankSignals(overrides = {}) {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    bingosPlayed: 0,
    challengesWon: 0,
    bestPlay: 0,
    highGame: 0,
    bestRating: 0,
    dailyBestStreak: 0,
    forgeBestStreak: 0,
    formatsPlayed: 0,
    lexiconsPlayed: 0,
    ...overrides,
  };
}

test("a brand new player has earned nothing", async () => {
  const { evaluateAchievements } = await loadAchievements();
  assert.deepEqual(evaluateAchievements(blankSignals()), []);
});

test("first-step badges unlock one metric at a time", async () => {
  const { evaluateAchievements } = await loadAchievements();

  assert.deepEqual(evaluateAchievements(blankSignals({ gamesPlayed: 1 })), ["first_game"]);
  assert.deepEqual(evaluateAchievements(blankSignals({ gamesWon: 1 })), ["first_win"]);
  assert.deepEqual(evaluateAchievements(blankSignals({ bingosPlayed: 1 })), ["first_bingo"]);
  assert.deepEqual(evaluateAchievements(blankSignals({ dailyBestStreak: 1 })), ["first_daily"]);
});

test("volume badges stack once each threshold is crossed", async () => {
  const { evaluateAchievements } = await loadAchievements();

  const ten = evaluateAchievements(blankSignals({ gamesPlayed: 10 }));
  assert.ok(ten.includes("first_game"));
  assert.ok(ten.includes("games_10"));
  assert.ok(!ten.includes("fifty_games"));

  const thousand = evaluateAchievements(blankSignals({ gamesPlayed: 1000 }));
  for (const id of ["games_10", "fifty_games", "games_500", "games_1000"]) {
    assert.ok(thousand.includes(id), `${id} should be earned at 1000 games`);
  }
});

test("rating badges wait for a real sample of games", async () => {
  const { evaluateAchievements } = await loadAchievements();

  const tooEarly = evaluateAchievements(
    blankSignals({ gamesPlayed: 5, bestRating: 2000 }),
  );
  assert.ok(!tooEarly.some((id) => id.startsWith("rating_")));

  const qualified = evaluateAchievements(
    blankSignals({ gamesPlayed: 10, bestRating: 2000 }),
  );
  assert.ok(qualified.includes("rating_1600"));
  assert.ok(qualified.includes("rating_1800"));
  assert.ok(qualified.includes("rating_2000"));

  const mid = evaluateAchievements(blankSignals({ gamesPlayed: 10, bestRating: 1700 }));
  assert.ok(mid.includes("rating_1600"));
  assert.ok(!mid.includes("rating_1800"));
});

test("progress clamps at the target and reports readiness", async () => {
  const { achievementProgress } = await loadAchievements();

  const progress = achievementProgress(
    "fifty_games",
    blankSignals({ gamesPlayed: 25 }),
  );
  assert.equal(progress.current, 25);
  assert.equal(progress.target, 50);
  assert.equal(progress.ratio, 0.5);
  assert.equal(progress.unit, "games");

  const capped = achievementProgress(
    "fifty_games",
    blankSignals({ gamesPlayed: 900 }),
  );
  assert.equal(capped.current, 50);
  assert.equal(capped.ratio, 1);

  const waiting = achievementProgress(
    "rating_1800",
    blankSignals({ gamesPlayed: 3, bestRating: 1900 }),
  );
  assert.equal(waiting.ready, false);
  assert.equal(waiting.current, 3);
  assert.equal(waiting.target, 10);
  assert.equal(waiting.unit, "games");
  assert.equal(waiting.ratio, 0.3);

  assert.equal(achievementProgress("santa_slayer", blankSignals()), null);
});

test("signals derive formats and lexicons from bucket activity", async () => {
  const { achievementSignals, evaluateAchievements } = await loadAchievements();

  const signals = achievementSignals({
    stats: {
      gamesPlayed: 12,
      bucketStats: {
        cswRapid: { gamesPlayed: 4 },
        cswRegular: { gamesPlayed: 2 },
        cswBlitz: { gamesPlayed: 1 },
        nwlRapid: { gamesPlayed: 5 },
      },
    },
    ratings: { cswRapid: 1550, nwlRapid: 1490 },
  });

  assert.equal(signals.formatsPlayed, 4);
  assert.equal(signals.lexiconsPlayed, 2);
  assert.equal(signals.bestRating, 1550);

  const earned = evaluateAchievements(signals);
  assert.ok(earned.includes("all_formats"));
  assert.ok(earned.includes("two_lexicons"));
});

test("unplayed rating buckets do not inflate the peak rating", async () => {
  const { achievementSignals } = await loadAchievements();

  const signals = achievementSignals({
    stats: {
      gamesPlayed: 12,
      bucketStats: { cswRapid: { gamesPlayed: 12 } },
    },
    ratings: { cswRapid: 1483, cswRegular: 1500, cswBlitz: 1500, nwlRapid: 1500 },
  });

  assert.equal(signals.bestRating, 1483);
});

test("badgesCrossed reports only the thresholds this game pushed over", async () => {
  const { badgesCrossed } = await loadAchievements();

  const firstWin = badgesCrossed(
    blankSignals(),
    blankSignals({ gamesPlayed: 1, gamesWon: 1 }),
  );
  assert.deepEqual(firstWin.sort(), ["first_game", "first_win"]);

  const bingoMilestone = badgesCrossed(
    blankSignals({ bingosPlayed: 24 }),
    blankSignals({ bingosPlayed: 25 }),
  );
  assert.deepEqual(bingoMilestone, ["bingo_25"]);

  assert.deepEqual(
    badgesCrossed(blankSignals({ gamesPlayed: 12 }), blankSignals({ gamesPlayed: 12 })),
    [],
  );
});

test("a thousandth game celebrates Thousand, not the unclaimed backlog", async () => {
  const { badgesCrossed } = await loadAchievements();

  const crossed = badgesCrossed(
    blankSignals({ gamesPlayed: 999 }),
    blankSignals({ gamesPlayed: 1000 }),
  );
  assert.deepEqual(crossed, ["games_1000"]);
});

test("rating crosses respect the ten-game sample guard", async () => {
  const { badgesCrossed } = await loadAchievements();

  // Ninth game: the rating rose but the sample is still short.
  assert.deepEqual(
    badgesCrossed(
      blankSignals({ gamesPlayed: 8, bestRating: 1580 }),
      blankSignals({ gamesPlayed: 9, bestRating: 1620 }),
    ),
    [],
  );

  // Tenth game unlocks both the win and the rating threshold.
  const qualified = badgesCrossed(
    blankSignals({ gamesPlayed: 9, bestRating: 1580 }),
    blankSignals({ gamesPlayed: 10, bestRating: 1620 }),
  );
  assert.deepEqual(qualified.sort(), ["games_10", "rating_1600"]);

  // Same sample, higher peak: only the newly reached clubs.
  assert.deepEqual(
    badgesCrossed(
      blankSignals({ gamesPlayed: 12, bestRating: 1550 }),
      blankSignals({ gamesPlayed: 12, bestRating: 1810 }),
    ),
    ["rating_1800", "rating_1600"],
  );
});

test("the HUD slot never leaves the trophy catalogue", async () => {
  const { highestBadgeId, evaluateAchievements } = await loadAchievements();

  const strongBadges = evaluateAchievements(
    blankSignals({
      gamesPlayed: 1000,
      gamesWon: 200,
      bingosPlayed: 100,
      bestPlay: 120,
      highGame: 700,
      bestRating: 2100,
      dailyBestStreak: 40,
      forgeBestStreak: 20,
      formatsPlayed: 4,
      lexiconsPlayed: 2,
    }),
  );
  assert.ok(strongBadges.length > 10);
  assert.equal(
    highestBadgeId(strongBadges.map((badgeId, index) => ({ badgeId, earnedAt: index }))),
    undefined,
  );

  const withTrophy = [
    { badgeId: "santa_nice_list", earnedAt: 1 },
    { badgeId: "santa_slayer", earnedAt: 2 },
    { badgeId: "santa_legend", earnedAt: 3 },
  ];
  assert.equal(highestBadgeId(withTrophy), "santa_legend");
});

test("sanitize drops unknown ids and keeps one award per badge per event", async () => {
  const { sanitizeAchievements } = await loadAchievements();

  const clean = sanitizeAchievements([
    { badgeId: "first_game", earnedAt: 10 },
    { badgeId: "first_game", earnedAt: 20 },
    { badgeId: "not_a_badge", earnedAt: 30 },
    { badgeId: "santa_slayer", earnedAt: 40, eventId: "santa-1" },
    { badgeId: "santa_slayer", earnedAt: 50, eventId: "santa-1" },
    { badgeId: "santa_slayer", earnedAt: 60, eventId: "santa-2" },
    null,
    "nope",
  ]);

  assert.equal(clean.length, 3);
  assert.equal(clean[0].earnedAt, 10);
  assert.equal(clean.filter((entry) => entry.badgeId === "santa_slayer").length, 2);
});

test("catalogue stays internally consistent", async () => {
  const { BADGES, BADGE_FAMILIES, TROPHY_IDS, BADGE_IDS } = await loadAchievements();

  const families = new Set(BADGE_FAMILIES.map((entry) => entry.id));
  const familiesUsed = new Set();
  const maxBadgePriority = Math.max(
    ...Object.values(BADGES)
      .filter((badge) => badge.kind === "badge")
      .map((badge) => badge.priority),
  );
  const minTrophyPriority = Math.min(
    ...Object.values(BADGES)
      .filter((badge) => badge.kind === "trophy")
      .map((badge) => badge.priority),
  );

  assert.ok(minTrophyPriority > maxBadgePriority, "trophies must outrank every badge");

  for (const badge of Object.values(BADGES)) {
    assert.equal(badge.id, BADGES[badge.id].id);
    assert.ok(families.has(badge.family), `${badge.id} has an unknown family`);
    familiesUsed.add(badge.family);
    if (badge.kind === "badge") {
      if (badge.metric) {
        assert.ok(badge.target !== undefined && badge.target > 0, `${badge.id} needs a target`);
        assert.ok(badge.unit, `${badge.id} needs a unit label`);
      }
    }
  }

  // Every family must actually own at least one badge, or the filter chip is dead.
  for (const entry of BADGE_FAMILIES) {
    assert.ok(familiesUsed.has(entry.id), `${entry.id} has no badges`);
  }

  assert.equal(TROPHY_IDS.length + BADGE_IDS.length, Object.keys(BADGES).length);
  assert.ok(BADGE_IDS.includes("santa_nice_list"));
  assert.ok(BADGE_IDS.includes("founding_player"));
  assert.ok(TROPHY_IDS.includes("santa_slayer"));
});
