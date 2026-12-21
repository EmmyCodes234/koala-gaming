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

async function bundle(entry) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-rack-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, entry)],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}-${Math.random()}`);
}

const rackLib = await bundle("src/lib/rack.ts");

const mk = (letters) =>
  letters.split("").map((letter, index) => ({ id: `${letter}${index}`, letter, points: 1 }));
const lettersOf = (slots) => slots.map((tile) => tile?.letter ?? "_");

test("buildRackSlots keeps a hole where a placed tile left the rack", () => {
  const rack = mk("AWERIN"); // U already placed from slot 4
  const slots = rackLib.buildRackSlots(rack, [{ tileId: "U4", slot: 4 }]);
  assert.deepEqual(lettersOf(slots), ["A", "W", "E", "R", "_", "I", "N"]);
  assert.equal(slots.length, 7);

  const untouched = rackLib.buildRackSlots(mk("AWERUIN"), []);
  assert.deepEqual(lettersOf(untouched), ["A", "W", "E", "R", "U", "I", "N"]);
});

test("multiple placements keep their own slots regardless of order", () => {
  const slots = rackLib.buildRackSlots(mk("AWEIN"), [
    { tileId: "U4", slot: 4 },
    { tileId: "R3", slot: 3 },
  ]);
  assert.deepEqual(lettersOf(slots), ["A", "W", "E", "_", "_", "I", "N"]);
  assert.equal(slots.length, 7);
});

test("recalling one tile fills only its hole", () => {
  const rack = mk("AWEIN");
  const drafted = [
    { tileId: "U4", slot: 4 },
    { tileId: "R3", slot: 3 },
  ];
  const slots = rackLib.buildRackSlots(rack, drafted);
  const recalled = rackLib.compactRack(rackLib.fillRackSlot(slots, 3, { id: "R3", letter: "R", points: 1 }));
  assert.deepEqual(recalled.map((t) => t.letter), ["A", "W", "E", "R", "I", "N"]);

  // The remaining drafted tile still holds slot 4.
  const after = rackLib.buildRackSlots(recalled, [{ tileId: "U4", slot: 4 }]);
  assert.deepEqual(lettersOf(after), ["A", "W", "E", "R", "_", "I", "N"]);
});

test("recalling everything restores the original order, not an alphagram", () => {
  const rack = mk("AWEIN");
  const drafted = [
    { tileId: "U4", slot: 4 },
    { tileId: "R3", slot: 3 },
  ];
  let slots = rackLib.buildRackSlots(rack, drafted);
  slots = rackLib.fillRackSlot(slots, 3, { id: "R3", letter: "R", points: 1 });
  slots = rackLib.fillRackSlot(slots, 4, { id: "U4", letter: "U", points: 1 });
  assert.deepEqual(rackLib.compactRack(slots).map((t) => t.letter), ["A", "W", "E", "R", "U", "I", "N"]);
});

test("reorderRackSlots moves a tile without moving the holes", () => {
  const slots = [
    { id: "A", letter: "A", points: 1 },
    null,
    { id: "B", letter: "B", points: 1 },
    { id: "C", letter: "C", points: 1 },
  ];
  const reordered = rackLib.reorderRackSlots(slots, 2, 0);
  assert.deepEqual(reordered.map((t) => t.letter), ["B", "A", "C"]);

  // Dropping on a hole is a no-op rather than a lost tile.
  const unchanged = rackLib.reorderRackSlots(slots, 0, 1);
  assert.deepEqual(unchanged.map((t) => t.letter), ["A", "B", "C"]);
});

test("shuffleRackSlots permutes tiles among occupied slots only", () => {
  const slots = [
    { id: "A", letter: "A", points: 1 },
    null,
    { id: "B", letter: "B", points: 1 },
    { id: "C", letter: "C", points: 1 },
  ];
  const shuffled = rackLib.shuffleRackSlots(slots, () => 0);
  assert.equal(shuffled.length, 3);
  assert.deepEqual(
    shuffled.map((t) => t.letter).sort(),
    ["A", "B", "C"],
  );
});

test("restoreRackSlots brings every drafted tile home in slot order", () => {
  const rack = mk("AWEIN");
  const drafted = [
    { tileId: "U4", slot: 4 },
    { tileId: "R3", slot: 3 },
  ];
  const bySlot = {
    U4: { id: "U4", letter: "U", points: 1 },
    R3: { id: "R3", letter: "R", points: 1 },
  };
  const restored = rackLib.restoreRackSlots(rack, drafted, (entry) => bySlot[entry.tileId]);
  assert.deepEqual(restored.map((t) => t.letter), ["A", "W", "E", "R", "U", "I", "N"]);

  // No drafted tiles: the rack is returned untouched, in its own order.
  const untouched = mk("ZEBRA");
  assert.deepEqual(
    rackLib.restoreRackSlots(untouched, [], () => {
      throw new Error("no drafts to restore");
    }),
    untouched,
  );
});

test("out-of-range and colliding slots still produce a full rack", () => {
  const slots = rackLib.buildRackSlots(mk("ABCDE"), [
    { tileId: "X", slot: 99 },
    { tileId: "Y", slot: 99 },
  ]);
  assert.equal(slots.length, 7);
  assert.equal(slots.filter((t) => t === null).length, 2);
  assert.equal(slots.filter(Boolean).length, 5);
  assert.equal(rackLib.buildRackSlots([], []).length, 0);
});
