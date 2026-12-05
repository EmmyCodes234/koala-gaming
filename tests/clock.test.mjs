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

async function loadClock() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "clock-test-"));
  const outFile = path.join(tmpDir, "clock.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/clock.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

test("formatClock shows remaining time and negative overtime", async () => {
  const { formatClock } = await loadClock();
  assert.equal(formatClock(5), "00:05");
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(65), "01:05");
  assert.equal(formatClock(-1), "-00:01");
  assert.equal(formatClock(-59), "-00:59");
  assert.equal(formatClock(-60), "-01:00");
  assert.equal(formatClock(-300), "-05:00");
  // Overtime display is capped at the 5-minute floor.
  assert.equal(formatClock(-9999), "-05:00");
});

test("overtime penalty accrues per started minute, capped at 5 minutes", async () => {
  const { computeOvertimeMinutes, OVERTIME_MAX_SEC, OVERTIME_PENALTY_PER_MIN } = await loadClock();
  assert.equal(OVERTIME_MAX_SEC, 300);
  assert.equal(OVERTIME_PENALTY_PER_MIN, 10);
  assert.equal(computeOvertimeMinutes(0), 0);
  assert.equal(computeOvertimeMinutes(5), 0); // no loss with 5 seconds left
  assert.equal(computeOvertimeMinutes(-1), 1); // first started minute
  assert.equal(computeOvertimeMinutes(-60), 1);
  assert.equal(computeOvertimeMinutes(-61), 2);
  assert.equal(computeOvertimeMinutes(-300), 5);
  assert.equal(computeOvertimeMinutes(-9999), 5); // capped
});

test("custom overtime cap is honored by formatting and penalties", async () => {
  const { formatClock, computeOvertimeMinutes } = await loadClock();
  // 2-minute (120s) cap
  assert.equal(formatClock(-90, 120), "-01:30");
  assert.equal(formatClock(-9999, 120), "-02:00");
  assert.equal(computeOvertimeMinutes(-60, 120), 1);
  assert.equal(computeOvertimeMinutes(-120, 120), 2);
  assert.equal(computeOvertimeMinutes(-500, 120), 2); // capped at 2 started minutes
  // 10-minute (600s) cap
  assert.equal(formatClock(-360, 600), "-06:00");
  assert.equal(computeOvertimeMinutes(-361, 600), 7);
  assert.equal(computeOvertimeMinutes(-9999, 600), 10);
});
