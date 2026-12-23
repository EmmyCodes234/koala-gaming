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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-elo-"));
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

test("correctedGameEloDeltas replaces the recorded delta for the corrected outcome", async () => {
  const elo = await loadBundle("src/lib/elo.ts");
  const base = { p1Before: 1500, p2Before: 1500, hasPlays: true };

  // Original result: P1 won -> recorded deltas +12/-12 at equal ratings (K=24).
  // Amend to a P2 win: targets flip, nets are double the original delta.
  const flip = elo.correctedGameEloDeltas({
    ...base,
    currentDelta1: 12,
    currentDelta2: -12,
    outcome: { kind: "amend", winnerSeat: 1 },
  });
  assert.deepEqual(flip, { targetDelta1: -12, targetDelta2: 12, net1: -24, net2: 24 });

  // Amend to a draw at equal ratings: both targets zero.
  const draw = elo.correctedGameEloDeltas({
    ...base,
    currentDelta1: 12,
    currentDelta2: -12,
    outcome: { kind: "amend", winnerSeat: "draw" },
  });
  assert.deepEqual(draw, { targetDelta1: 0, targetDelta2: 0, net1: -12, net2: 12 });

  // Void and forfeit both reverse the full recorded delta.
  for (const kind of ["void", "forfeit"]) {
    const res = elo.correctedGameEloDeltas({
      ...base,
      currentDelta1: 12,
      currentDelta2: -12,
      outcome: { kind },
    });
    assert.deepEqual(res, { targetDelta1: 0, targetDelta2: 0, net1: -12, net2: 12 });
  }

  // Amending to the same outcome is a no-op.
  const same = elo.correctedGameEloDeltas({
    ...base,
    currentDelta1: 12,
    currentDelta2: -12,
    outcome: { kind: "amend", winnerSeat: 0 },
  });
  assert.deepEqual(same, { targetDelta1: 12, targetDelta2: -12, net1: 0, net2: 0 });

  // Repeated correction: after the flip above the recorded deltas are
  // -12/+12; amending back to a P1 win nets +24/-24. No double-reversal.
  const back = elo.correctedGameEloDeltas({
    ...base,
    currentDelta1: -12,
    currentDelta2: 12,
    outcome: { kind: "amend", winnerSeat: 0 },
  });
  assert.deepEqual(back, { targetDelta1: 12, targetDelta2: -12, net1: 24, net2: -24 });

  // No tile plays: nothing was (or should be) rated.
  const noPlays = elo.correctedGameEloDeltas({
    ...base,
    currentDelta1: 0,
    currentDelta2: 0,
    hasPlays: false,
    outcome: { kind: "amend", winnerSeat: 0 },
  });
  assert.deepEqual(noPlays, { targetDelta1: 0, targetDelta2: 0, net1: 0, net2: 0 });
});

test("correctedGameEloDeltas respects the 800-2800 rating clamp", async () => {
  const elo = await loadBundle("src/lib/elo.ts");
  // P1 rated 2795 beats a 2700: raw delta is +9, target clamps to +5 at the cap.
  const res = elo.correctedGameEloDeltas({
    p1Before: 2795,
    p2Before: 2700,
    currentDelta1: 0,
    currentDelta2: 0,
    hasPlays: true,
    outcome: { kind: "amend", winnerSeat: 0 },
  });
  assert.equal(res.targetDelta1, 5);
  assert.ok(res.targetDelta2 < 0);
});
