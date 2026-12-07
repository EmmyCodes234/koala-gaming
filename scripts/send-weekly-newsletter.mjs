// Safe weekly changelog & Top 3 spotlight broadcaster.
// Usage:
//   node scripts/send-weekly-newsletter.mjs --dry-run --users-jsonl=path/to/prod_users.jsonl
//   node scripts/send-weekly-newsletter.mjs --test-to=founder@example.com --users-jsonl=path/to/prod_users.jsonl
//   node scripts/send-weekly-newsletter.mjs --send --confirm --users-jsonl=path/to/prod_users.jsonl
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "..");

function parseArgs(argv) {
  const out = { dryRun: true, testTo: "", send: false, confirm: false, usersJsonl: "" };
  for (const a of argv) {
    if (a === "--send") {
      out.send = true;
      out.dryRun = false;
    } else if (a === "--confirm") {
      out.confirm = true;
    } else if (a === "--dry-run") {
      out.dryRun = true;
    } else if (a.startsWith("--test-to=")) {
      out.testTo = a.slice("--test-to=".length).trim();
      out.dryRun = false;
    } else if (a.startsWith("--users-jsonl=")) {
      out.usersJsonl = a.slice("--users-jsonl=".length).trim();
    }
  }
  return out;
}

function readEnvFile() {
  const envPath = path.join(root, ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const raw = fs.readFileSync(envPath, "utf8");
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

function readJsonLines(filePath) {
  const buf = fs.readFileSync(filePath);
  const isUtf16 = buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe;
  return buf
    .toString(isUtf16 ? "utf16le" : "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

async function loadTemplates(siteUrl) {
  process.env.NEXT_PUBLIC_SITE_URL = siteUrl;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-newsletter-"));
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
  return await import(pathToFileURL(outFile).href);
}

const args = parseArgs(process.argv.slice(2));
const env = readEnvFile();
const apiKey = (process.env.RESEND_API_KEY || env.RESEND_API_KEY || "").trim();
const fromEmail = (process.env.RESEND_FROM_EMAIL || env.RESEND_FROM_EMAIL || "Koala. <hello@koalas.lol>").trim();
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_SITE_URL || "https://www.koalas.lol").trim();

const { buildWeeklyDigestEmail } = await loadTemplates(siteUrl);

// Load production users cleanly from snapshot or Convex CLI
let userRows = [];
if (args.usersJsonl) {
  userRows = readJsonLines(args.usersJsonl).map((r) => r.data ?? r);
} else {
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  const stdout = execFileSync(
    npxBin,
    ["convex", "data", "users", "--prod", "--format", "jsonLines", "--limit", "1000"],
    { cwd: root, encoding: "utf8" },
  );
  userRows = stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .map((r) => r.data ?? r);
}

const seenEmails = new Set();
const recipients = [];
for (const u of userRows) {
  if (!u || u.isGuest || String(u.handle || "").startsWith("guest_")) continue;
  if (u.preferences?.emailNotifications === false) continue;
  const email = String(u.email || "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.endsWith("@guest.koalas.lol")) continue;
  if (seenEmails.has(email)) continue;
  seenEmails.add(email);
  recipients.push({
    email,
    handle: String(u.handle || "player"),
    fullName: String(u.fullName || u.handle || "Player"),
  });
}

console.log(`Eligible opted-in recipients: ${recipients.length}`);
console.log(`Sender: ${fromEmail} | Site URL: ${siteUrl}`);

if (args.testTo) {
  if (!apiKey) throw new Error("Missing RESEND_API_KEY in env / .env.local");
  const matched = recipients.find((r) => r.email === args.testTo.toLowerCase());
  const sample = matched || { fullName: "Emmanuel Enyi", handle: "kingso33", email: args.testTo };
  const mail = buildWeeklyDigestEmail({ fullName: sample.fullName, handle: sample.handle });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [args.testTo],
      reply_to: "hello@koalas.lol",
      subject: `[PREVIEW] ${mail.subject}`,
      html: mail.html,
      text: mail.text,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Test send failed:", res.status, data);
    process.exit(1);
  }
  console.log(`Test email sent cleanly to ${args.testTo} (Resend id: ${data.id})`);
  process.exit(0);
}

if (args.dryRun || !args.send) {
  const sample = recipients[0] || { fullName: "Ada Okafor", handle: "ada" };
  const preview = buildWeeklyDigestEmail({ fullName: sample.fullName, handle: sample.handle });
  console.log("Subject:", preview.subject);
  console.log("First 5 recipients:", recipients.slice(0, 5).map((r) => `@${r.handle} <${r.email}>`));
  console.log("Dry-run complete. Re-run with --test-to=<email> or --send --confirm to deliver.");
  process.exit(0);
}

if (!args.confirm) {
  console.error("Refusing full broadcast without --confirm flag.");
  process.exit(1);
}
if (!apiKey) throw new Error("Missing RESEND_API_KEY in env / .env.local");

let sent = 0;
let failed = 0;
for (const r of recipients) {
  const mail = buildWeeklyDigestEmail({ fullName: r.fullName, handle: r.handle });
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [r.email],
        reply_to: "hello@koalas.lol",
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      }),
    });
    if (res.ok) {
      sent += 1;
    } else {
      failed += 1;
      const errBody = await res.text().catch(() => "");
      console.error(`Failed ${r.email}: ${res.status} ${errBody}`);
    }
  } catch (err) {
    failed += 1;
    console.error(`Network error ${r.email}:`, err);
  }
  // Throttle nicely (~1.8 req/s) to respect Resend limits
  await new Promise((resolve) => setTimeout(resolve, 550));
}

console.log(`Broadcast finished: ${sent} sent, ${failed} failed (of ${recipients.length} eligible).`);
