// Sends the 2026 patron thank-you email to donors from a donors JSONL file
// (rows: { handle, fullName, email, isGuest, emailNotifications, tier }).
// Usage:
//   node scripts/send-patron-thanks.mjs --donors=output/donors.jsonl [--test-to=you@example.com] [--confirm]
// Without --confirm, donors are NOT mailed (a test copy to --test-to still sends).
// Requires RESEND_API_KEY in the environment.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "..");

function parseArgs(argv) {
  const out = { donors: "", testTo: "", confirm: false };
  for (const a of argv) {
    if (a === "--confirm") out.confirm = true;
    else if (a.startsWith("--donors=")) out.donors = a.slice("--donors=".length);
    else if (a.startsWith("--test-to=")) out.testTo = a.slice("--test-to=".length).trim();
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.donors) throw new Error("Usage: --donors=<donors.jsonl> [--test-to=...] [--confirm]");

const apiKey = (process.env.RESEND_API_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
const fromEmail = (process.env.RESEND_FROM_EMAIL || "Koala. <hello@koalas.lol>").trim().replace(/^["']|["']$/g, "").trim();
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://koalas.lol").trim().replace(/^["']|["']$/g, "").trim();
const willSend = Boolean(args.testTo) || args.confirm;
if (willSend && !apiKey) throw new Error("Missing RESEND_API_KEY in env");

process.env.NEXT_PUBLIC_SITE_URL = siteUrl;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-thanks-"));
const outFile = path.join(tmpDir, "templates.mjs");
await esbuild.build({
  entryPoints: [path.join(root, "src/server/email/templates.ts")],
  outfile: outFile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  alias: { "@": path.join(root, "src") },
});
const { buildPatronThankYouEmail } = await import(pathToFileURL(outFile).href);

async function postMail(to, mail, subjectPrefix = "") {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: fromEmail, to: [to], subject: `${subjectPrefix}${mail.subject}`, html: mail.html, text: mail.text }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, id: data.id, message: data.message };
}

if (args.testTo) {
  const testMail = buildPatronThankYouEmail({ fullName: "Emmanuel Enyi", handle: "kingso33" });
  const r = await postMail(args.testTo, testMail, "[TEST] ");
  if (!r.ok) {
    console.error(`TEST copy to ${args.testTo} FAILED (${r.status}): ${r.message || ""}`);
    process.exit(1);
  }
  console.log(`TEST thank-you sent to ${args.testTo} (Resend id: ${r.id})`);
}

const rows = fs
  .readFileSync(path.resolve(root, args.donors), "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));

const plan = [];
const skipped = [];
const seen = new Set();
for (const u of rows) {
  const handle = String(u.handle || "");
  const email = String(u.email || "").trim().toLowerCase();
  if (u.isGuest || handle.toLowerCase().startsWith("guest_")) { skipped.push(`${handle} (guest)`); continue; }
  if (u.emailNotifications === false) { skipped.push(`${handle} (opted out)`); continue; }
  if (!email.includes("@") || email.endsWith("@guest.koalas.lol")) { skipped.push(`${handle} (no email)`); continue; }
  if (seen.has(email)) { skipped.push(`${handle} (duplicate email)`); continue; }
  seen.add(email);
  plan.push({ handle, email, name: String(u.fullName || handle) });
}
console.log(`Patron thank-you: ${plan.length} recipient(s), ${skipped.length} skipped${skipped.length ? ` [${skipped.join(", ")}]` : ""}`);

if (!args.confirm) {
  console.log("DRY RUN: pass --confirm to send to donors.");
  process.exit(0);
}

const sent = [];
const failures = [];
for (const p of plan) {
  const mail = buildPatronThankYouEmail({ fullName: p.name, handle: p.handle });
  const r = await postMail(p.email, mail);
  if (r.ok) sent.push(p.handle);
  else failures.push(`${p.handle} (${r.status})`);
}
console.log(`Sent thank-you to ${sent.length} donor(s): ${sent.join(", ")}`);
if (failures.length) console.log(`FAILED: ${failures.join(", ")}`);
process.exit(failures.length ? 1 : 0);
