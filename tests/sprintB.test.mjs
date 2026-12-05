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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-sprintb-"));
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

test("clock precision formats tenths below 10s, checks low-time thresholds, and calculates overtime penalty", async () => {
  const clock = await loadBundle("src/lib/clock.ts");

  assert.equal(clock.formatClockPrecise(9.4, 300, true), "00:09.4");
  assert.equal(clock.formatClockPrecise(10, 300, true), "00:10");
  assert.equal(clock.formatClockPrecise(-1.6, 300, true), "-00:01.6");
  assert.equal(clock.formatClockPrecise(-12, 300, true), "-00:12");

  // max(20% of 10m = 120s, 30s) => threshold is 120s
  assert.equal(clock.isLowTimeClock(125, 10), false);
  assert.equal(clock.isLowTimeClock(120, 10), true);
  assert.equal(clock.isLowTimeClock(0, 10), false);

  // max(20% of 1m = 12s, 30s) => threshold is 30s
  assert.equal(clock.isLowTimeClock(31, 1), false);
  assert.equal(clock.isLowTimeClock(28, 1), true);

  assert.equal(clock.getOvertimePenaltyPoints(-1, 300), 10);
  assert.equal(clock.getOvertimePenaltyPoints(-61, 300), 20);
});

test("formatGameFormatLine supports increment display and buildRematchEmail formats invite safely", async () => {
  const fmt = await loadBundle("src/lib/gameFormat.ts");
  assert.equal(
    fmt.formatGameFormatLine({
      dictionary: "CSW24",
      minutesPerSide: 10,
      incrementSec: 5,
      overtimeMaxSec: 300,
    }),
    "Rapid 10+5/5 · Classic · CSW24",
  );

  const templates = await loadBundle("src/server/email/templates.ts");
  const mail = templates.buildRematchEmail({
    recipientHandle: "reedwan",
    challengerHandle: "emmanuel",
    challengerName: "Emmanuel",
    gameId: "rematch_1",
    inviteToken: "tok_99",
    dictionary: "CSW24",
    minutesPerSide: 5,
    rated: true,
    seriesGameNumber: 2,
  });
  assert.match(mail.subject, /wants a rematch \(Game 2\)/);
  assert.match(mail.html, /Game 2/);
  assert.match(mail.text, /\/game\/rematch_1\?join=1&invite=tok_99/);
});
