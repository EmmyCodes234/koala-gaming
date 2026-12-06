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

async function loadRack() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-rack-"));
  const outFile = path.join(tmpDir, "bundle.mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src/lib/rack.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: { "@": path.join(root, "src") },
  });
  return import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
}

test("racks are alphagrammed with the blank last", async () => {
  const { alphagramRack, groupAlphabetical } = await loadRack();
  const sorted = alphagramRack([
    { letter: "T" },
    { letter: "?" },
    { letter: "A" },
    { letter: "E" },
    { letter: "A" },
  ]);
  assert.deepEqual(
    sorted.map((tile) => tile.letter),
    ["A", "A", "E", "T", "?"],
  );
  assert.deepEqual(groupAlphabetical(["A", "A", "B", "?"]), ["?", "AA", "B"]);
});
