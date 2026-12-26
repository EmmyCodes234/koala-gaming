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

test("tournament emails render joined, round-ready, and final states with Koala copy", async () => {
  const { buildTournamentJoinedEmail, buildTournamentRoundReadyEmail, buildTournamentFinalEmail, buildTournamentStartReminderEmail } = await loadTsModule("src/server/email/templates.ts");
  const details = {
    tournamentName: "Accra Friday Night <Open>",
    slug: "accra-friday-night",
    kindLabel: "Swiss",
    whereLabel: "Online",
    dictionary: "CSW24",
    minutesPerSide: 15,
    totalRounds: 5,
    startsAt: Date.UTC(2026, 11, 26, 18, 0, 0),
    rated: true,
  };

  const joined = buildTournamentJoinedEmail({
    recipientHandle: "ada_ok",
    recipientName: "Ada <Okafor>",
    details,
    waitlisted: false,
  });
  assert.ok(joined.subject.includes("Accra Friday Night <Open>"));
  assert.match(joined.subject, /You.*re in:/);
  assert.match(joined.html, /\/email\/banner-tournament\.png/);
  assert.match(joined.html, /Go to tournament room/);
  assert.match(joined.html, /CSW24/);
  assert.match(joined.html, /15 min\/side/);
  assert.ok(!joined.html.includes("<Okafor>"));
  assert.ok(!joined.html.includes("<Open>"));
  assert.match(joined.text, /\/tournaments\/accra-friday-night/);

  const waitlisted = buildTournamentJoinedEmail({
    recipientHandle: "ada_ok",
    recipientName: "Ada Okafor",
    details,
    waitlisted: true,
  });
  assert.match(waitlisted.subject, /Waitlist:/);
  assert.match(waitlisted.html, /waitlist/i);

  const roundReady = buildTournamentRoundReadyEmail({
    recipientHandle: "ada_ok",
    recipientName: "Ada Okafor",
    details,
    roundNumber: 2,
    opponentHandle: "mike_tiles",
    tableNumber: 4,
    tableUrl: "/tournaments/accra-friday-night/table/4",
  });
  assert.match(roundReady.subject, /Round 2: your table is ready/);
  assert.match(roundReady.html, /@mike_tiles/);
  assert.match(roundReady.html, /Go to your table/);
  assert.match(roundReady.html, /\/tournaments\/accra-friday-night\/table\/4/);
  assert.match(roundReady.text, /Table: 4/);

  const finalMail = buildTournamentFinalEmail({
    recipientHandle: "ada_ok",
    recipientName: "Ada Okafor",
    details,
    rank: 2,
    tied: true,
    wins: 4,
    losses: 1,
    draws: 0,
    spread: 312,
    totalPlayers: 24,
  });
  assert.match(finalMail.subject, /Final results: Accra Friday Night/);
  assert.match(finalMail.html, /2= of 24/);
  assert.match(finalMail.html, /4-1/);
  assert.match(finalMail.html, /\+312/);
  assert.match(finalMail.html, /See final standings/);
  assert.match(finalMail.text, /\/tournaments\/accra-friday-night\/report/);

  const reminder24 = buildTournamentStartReminderEmail({
    recipientHandle: "ada_ok",
    recipientName: "Ada <Okafor>",
    details,
    lead: "24h",
  });
  assert.match(reminder24.subject, /Coming up: Accra Friday Night/);
  assert.match(reminder24.html, /\/email\/banner-tournament\.png/);
  assert.match(reminder24.html, /Go to tournament room/);
  assert.ok(!reminder24.html.includes("<Okafor>"));
  assert.ok(!reminder24.html.includes("<Open>"));
  assert.match(reminder24.text, /\/tournaments\/accra-friday-night/);

  const reminder1 = buildTournamentStartReminderEmail({
    recipientHandle: "ada_ok",
    recipientName: "Ada Okafor",
    details,
    lead: "1h",
  });
  assert.match(reminder1.subject, /Starting soon: Accra Friday Night/);
  assert.match(reminder1.html, /Starting soon/);
  // Times render in the event zone (default Africa/Lagos) with UTC alongside.
  assert.match(reminder24.html, /(WAT|GMT\+1|West Africa)/);
  assert.match(reminder24.html, /\bUTC\b/);
  assert.match(joined.html, /(WAT|GMT\+1|West Africa)/);
});

test("patron thank-you email renders approved copy with the thank-you banner", async () => {
  const { buildPatronThankYouEmail } = await loadTsModule("src/server/email/templates.ts");
  const mail = buildPatronThankYouEmail({ fullName: "Ada <Okafor>", handle: "ada_ok" });
  assert.equal(mail.subject, "You kept Koala free in 2026");
  assert.match(mail.html, /\/email\/banner-thankyou\.png/);
  assert.match(mail.html, /Thank you\. Properly\./);
  assert.match(mail.html, /Back to the board/);
  assert.ok(!mail.html.includes("<Okafor>"));
  assert.match(mail.text, /Koala is still free because of you/);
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
