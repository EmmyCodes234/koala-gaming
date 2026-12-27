import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");

const root = path.resolve(import.meta.dirname, "..");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-test-"));
after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function loadTsModule(relPath) {
  const entry = path.join(root, relPath);
  const outFile = path.join(
    tmpDir,
    relPath.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"),
  );
  await esbuild.build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    alias: {
      "@": path.join(root, "src"),
    },
    plugins: [
      {
        name: "stub-next-runtime",
        setup(build) {
          build.onResolve({ filter: /^next\/(headers|server)$/ }, (args) => ({
            path: args.path,
            namespace: "next-stub",
          }));
          build.onLoad({ filter: /.*/, namespace: "next-stub" }, () => ({
            contents: "export const cookies = () => ({ get: () => null }); export class NextResponse {};",
            loader: "js",
          }));
        },
      },
    ],
  });
  return import(pathToFileURL(outFile).href);
}

const { Board } = await loadTsModule("src/lib/ackee/board.ts");
const { KwgLexicon } = await loadTsModule("src/lib/ackee/kwg.ts");
const { validateHumanPlacement } = await loadTsModule("src/lib/ackee/validator.ts");
const { KwgMoveGenerator } = await loadTsModule("src/lib/ackee/movegen.ts");
const {
  validateHandleFormat,
  validatePasswordStrength,
  isSafeAvatarUrl,
} = await loadTsModule("src/server/authStore.ts");
const { rateLimit, getClientIp } = await loadTsModule("src/server/rateLimit.ts");
const { isSameOriginRequest } = await loadTsModule("src/server/httpAuth.ts");
const { sanitizePreferences, mergePreferences, DEFAULT_PREFERENCES } = await loadTsModule(
  "src/lib/preferences.ts",
);

const kwgBytes = fs.readFileSync(path.join(root, "data", "ackee", "CSW24.kwg"));
const kwg = new KwgLexicon("CSW24").loadFromBytes(kwgBytes);

test("validator enforces Scrabble rules, scoring, blanks, and bingos", () => {
  const board = new Board();

  // First word must cover H8 (7,7)
  const offCenter = validateHumanPlacement(
    board,
    kwg,
    [
      { r: 0, c: 0, letter: "Q", isBlank: false },
      { r: 0, c: 1, letter: "I", isBlank: false },
    ],
    ["Q", "I", "A", "E", "R", "T", "S"],
  );
  assert.equal(offCenter.ok, false);

  // Reject fractional coordinates and multi-letter strings
  const badCoord = validateHumanPlacement(
    board,
    kwg,
    [{ r: 7.5, c: 7, letter: "A", isBlank: false }],
    ["A"],
  );
  assert.equal(badCoord.ok, false);

  // Valid 7-letter bingo through H8 with a blank (Z=10, A=1, T=1, E=1, S=1, ?=0, R=1 -> 15 * 2 (H8) + 50 = 80)
  // Using tiles: R(1) E(1) T(1) A(1) I(1) N(1) ?=0 -> S at 7,7 (2W) -> 7*2 + 50 = 64
  const bingo = validateHumanPlacement(
    board,
    kwg,
    [
      { r: 7, c: 4, letter: "R", isBlank: false },
      { r: 7, c: 5, letter: "E", isBlank: false },
      { r: 7, c: 6, letter: "T", isBlank: false },
      { r: 7, c: 7, letter: "A", isBlank: false },
      { r: 7, c: 8, letter: "I", isBlank: false },
      { r: 7, c: 9, letter: "N", isBlank: false },
      { r: 7, c: 10, letter: "S", isBlank: true },
    ],
    ["R", "E", "T", "A", "I", "N", "?"],
  );
  assert.equal(bingo.ok, true);
  assert.equal(bingo.isPhony, false);
  // (1 + 1 + 1 + 1 + 1 + 1 + 0) * 2 (STAR) + 50 = 62
  // Note: (7,10) is normal square, (7,3) & (7,11) are 2L -> here 4..10 hits STAR(7,7) only
  assert.equal(bingo.score, 62);

  // Phony detection
  const phony = validateHumanPlacement(
    board,
    kwg,
    [
      { r: 7, c: 7, letter: "Q", isBlank: false },
      { r: 7, c: 8, letter: "Z", isBlank: false },
    ],
    ["Q", "Z"],
  );
  assert.equal(phony.ok, true);
  assert.equal(phony.isPhony, true);
  assert.deepEqual(phony.invalidWords, ["QZ"]);
});

test("movegen generates edge-anchored extensions flush against column A / row 1", () => {
  const board = new Board();
  board.placeTile(0, 0, "A", false);
  board.placeTile(0, 1, "T", false);

  const moves = new KwgMoveGenerator(board, kwg).generateAllMoves(["E", "S", "R", "N", "D", "L", "I"]);
  const hasAtes = moves.some((m) => m.word === "ATES" && m.startRow === 0 && m.startCol === 0 && m.isHorizontal);
  assert.equal(hasAtes, true, "expected ATES extending AT flush at (0,0)");
});

test("auth validators reject reserved handles, weak passwords, and unsafe avatar URLs", () => {
  assert.equal(validateHandleFormat("koala").ok, false);
  assert.equal(validateHandleFormat("dropbear").ok, false);
  assert.equal(validateHandleFormat("ab").ok, false);
  assert.equal(validateHandleFormat("@good_name1").ok, true);

  assert.equal(validatePasswordStrength("short1").ok, false);
  assert.equal(validatePasswordStrength("allletters").ok, false);
  assert.equal(validatePasswordStrength("12345678").ok, false);
  assert.equal(validatePasswordStrength("aaaaaaaa").ok, false);
  assert.equal(validatePasswordStrength("koala2026").ok, true);

  assert.equal(isSafeAvatarUrl("/avatars/bot-bramble.jpg"), true);
  assert.equal(isSafeAvatarUrl("https://api.dicebear.com/9.x/thumbs/svg?seed=koala"), true);
  assert.equal(isSafeAvatarUrl("https://evil.example/track.png"), false);
  assert.equal(isSafeAvatarUrl("/api/games/123?join=1"), false);
  assert.equal(isSafeAvatarUrl("//evil.example/a.png"), false);
  assert.equal(isSafeAvatarUrl("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(isSafeAvatarUrl("data:image/png;base64,iVBORw0KGgo="), true);
});

test("rateLimit and same-origin checks enforce boundaries", () => {
  const key = `test_${Date.now()}`;
  assert.equal(rateLimit(key, 2, 10_000).allowed, true);
  assert.equal(rateLimit(key, 2, 10_000).allowed, true);
  assert.equal(rateLimit(key, 2, 10_000).allowed, false);

  const fakeReq = (hdrs) => ({
    headers: {
      get: (k) => hdrs[k.toLowerCase()] ?? null,
    },
  });
  assert.equal(
    getClientIp(fakeReq({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" })),
    "1.2.3.4",
  );
  assert.equal(
    isSameOriginRequest(fakeReq({ host: "koalas.lol", origin: "https://koalas.lol" })),
    true,
  );
  assert.equal(
    isSameOriginRequest(fakeReq({ host: "koalas.lol", origin: "https://evil.example" })),
    false,
  );
  assert.equal(
    isSameOriginRequest(fakeReq({ host: "koalas.lol", origin: "null" })),
    false,
  );
});

test("preferences sanitizer validates themes, tile styles, clocks, and spectator flags", () => {
  const clean = sanitizePreferences({
    defaultDictionary: "NWL23",
    defaultMinutes: 15,
    boardTheme: "walnut",
    tileStyle: "onyx",
    showArenaRacks: false,
    confirmMoves: true,
    soundVolume: "crisp",
    musicEnabled: true,
    musicPlaylistUri: "https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn?si=abc",
    // Invalid values should be ignored
    evilKey: "xss",
    defaultMinutesBad: 999,
    boardThemeBad: "neon",
  });
  assert.equal(clean.defaultDictionary, "NWL23");
  assert.equal(clean.defaultMinutes, 15);
  assert.equal(clean.boardTheme, "walnut");
  assert.equal(clean.tileStyle, "onyx");
  assert.equal(clean.showArenaRacks, false);
  assert.equal(clean.confirmMoves, true);
  assert.equal("evilKey" in clean, false);

  const merged = mergePreferences(clean, { boardTheme: "invalid_theme" });
  assert.equal(merged.boardTheme, "walnut");
  assert.equal(merged.soundEnabled, DEFAULT_PREFERENCES.soundEnabled);

  // Music prefs: opt-in embed, Spotify URI normalized, junk rejected.
  assert.equal(clean.musicEnabled, true);
  assert.equal(clean.musicPlaylistUri, "spotify:playlist:37i9dQZF1DWWQRwui0ExPn");
  const junk = sanitizePreferences({
    musicEnabled: "yes",
    musicPlaylistUri: "https://evil.example/playlist/37i9dQZF1DWWQRwui0ExPn",
  });
  assert.equal("musicEnabled" in junk, false);
  assert.equal("musicPlaylistUri" in junk, false);
  assert.equal(mergePreferences({}, junk).musicEnabled, false);
  assert.equal(
    mergePreferences({}).musicPlaylistUri,
    DEFAULT_PREFERENCES.musicPlaylistUri,
  );
});
