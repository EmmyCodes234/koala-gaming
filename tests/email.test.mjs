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
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-email-test-"));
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
  });
  return import(pathToFileURL(outFile).href);
}

test("founder welcome email uses casual Emmanuel greeting, HTML escaping, and hosted banner", async () => {
  const { buildWelcomeEmail } = await loadTsModule("src/server/email/templates.ts");
  const res = buildWelcomeEmail({ fullName: "Ada <Okafor>", handle: "ada_ok" });
  assert.match(res.subject, /Hey Ada, welcome to Koala!/);
  assert.match(res.html, /\/email\/banner-welcome\.png/);
  assert.match(res.html, /Emmanuel Enyi/);
  assert.match(res.html, /Founder, Koala/);
  assert.match(res.html, /@ada_ok/);
  assert.ok(!res.html.includes("<Okafor>"), "User-controlled text must be HTML escaped");
  assert.match(res.text, /Emmanuel Enyi/);
});

test("password reset, challenge, and security emails avoid internal jargon and link to koalas.lol", async () => {
  const {
    buildDirectChallengeEmail,
    buildPasswordResetEmail,
    buildSecurityAlertEmail,
  } = await loadTsModule("src/server/email/templates.ts");

  const reset = buildPasswordResetEmail({
    fullName: "Chidi Obi",
    handle: "chidi",
    resetUrl: "https://www.koalas.lol/reset-password?code=abc123",
  });
  assert.match(reset.html, /\/email\/banner-reset\.png/);
  assert.match(reset.html, /Choose a new password/);
  assert.ok(!/token|hash|convex|scrypt|jti/i.test(reset.html), "Reset email must not expose technical jargon");

  const challenge = buildDirectChallengeEmail({
    recipientHandle: "chidi",
    challengerHandle: "ada",
    challengerRating: 1620,
    dictionary: "CSW24",
    minutesPerSide: 10,
    rated: true,
  });
  assert.match(challenge.html, /\/email\/banner-challenge\.png/);
  assert.match(challenge.html, /@ada/);
  assert.match(challenge.text, /10 min per side/);

  const security = buildSecurityAlertEmail({
    fullName: "Chidi Obi",
    handle: "chidi",
    kind: "password_reset",
  });
  assert.match(security.html, /\/email\/banner-security\.png/);
  assert.ok(!/revoke|session|hash/i.test(security.text), "Security email must stay plain-language");
});

test("weekly PostHog-style digest escapes handles, embeds mascot art, and spotlights Top 3", async () => {
  const { buildWeeklyDigestEmail } = await loadTsModule("src/server/email/templates.ts");
  const digest = buildWeeklyDigestEmail({
    fullName: "Ada <Okafor>",
    handle: "ada_ok",
  });
  assert.match(digest.subject, /What we shipped on Koala this week/);
  assert.match(digest.html, /\/email\/banner-weekly\.png/);
  assert.match(digest.html, /\/email\/mascot-arena\.png/);
  assert.match(digest.html, /\/email\/mascot-craft\.png/);
  assert.match(digest.html, /@LifeGoesOn/);
  assert.match(digest.html, /@Chelsea/);
  assert.match(digest.html, /@Spacenet/);
  assert.match(digest.html, /323/);
  assert.match(digest.html, /6,114/);
  assert.ok(!digest.html.includes("<Okafor>"), "Recipient name must be HTML escaped");
  assert.match(digest.text, /STARRILY/);
});
