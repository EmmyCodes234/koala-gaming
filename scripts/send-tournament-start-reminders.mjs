// Sends tournament start-reminder emails to a tournament's entrants.
// Usage:
//   node scripts/send-tournament-start-reminders.mjs --room=output/room.json --lead=1h [--test-to=you@example.com --test-name="Your Name" --test-handle=you] [--confirm] [--users-jsonl=path]
// Without --confirm, entrants are NOT mailed (a test copy to --test-to still sends).
// Entrant emails resolve from --users-jsonl or `npx convex data users --prod`.
// Requires RESEND_API_KEY in the environment. This is the manual counterpart
// of the in-app sweeper (which claims startRemindersSent before sending).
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
  const out = { room: "", lead: "1h", testTo: "", testName: "", testHandle: "", confirm: false, usersJsonl: "" };
  for (const a of argv) {
    if (a === "--confirm") out.confirm = true;
    else if (a.startsWith("--room=")) out.room = a.slice("--room=".length);
    else if (a.startsWith("--lead=")) out.lead = a.slice("--lead=".length).trim();
    else if (a.startsWith("--test-to=")) out.testTo = a.slice("--test-to=".length).trim();
    else if (a.startsWith("--test-name=")) out.testName = a.slice("--test-name=".length).trim();
    else if (a.startsWith("--handle=")) out.testHandle = a.slice("--handle=".length).trim();
    else if (a.startsWith("--users-jsonl=")) out.usersJsonl = a.slice("--users-jsonl=".length).trim();
  }
  return out;
}

function readJsonLines(filePath) {
  const buf = fs.readFileSync(filePath);
  const isUtf16 = buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe;
  return buf
    .toString(isUtf16 ? "utf16le" : "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const args = parseArgs(process.argv.slice(2));
if (!args.room) throw new Error("Usage: --room=<room.json> [--lead=24h|1h] [--test-to=...] [--confirm]");
const lead = args.lead === "24h" ? "24h" : "1h";

const apiKey = (process.env.RESEND_API_KEY || "").trim().replace(/^["']|["']$/g, "").trim();
const fromEmail = (process.env.RESEND_FROM_EMAIL || "Koala. <hello@koalas.lol>").trim().replace(/^["']|["']$/g, "").trim();
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://koalas.lol").trim().replace(/^["']|["']$/g, "").trim();
const willSend = Boolean(args.testTo) || args.confirm;
if (willSend && !apiKey) throw new Error("Missing RESEND_API_KEY in env");

process.env.NEXT_PUBLIC_SITE_URL = siteUrl;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-trn-remind-"));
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
const { buildTournamentStartReminderEmail } = await import(pathToFileURL(outFile).href);

const room = JSON.parse(fs.readFileSync(path.resolve(root, args.room), "utf8"));
const t = room.tournament;
const kindLabel = t.kind === "round_robin" ? "Round robin" : t.kind === "arena" ? "Arena" : "Swiss";
const whereLabel = t.where === "in_person" ? "In person" : t.where === "hybrid" ? "Hybrid" : "Online";
const details = {
  tournamentName: t.name,
  slug: t.slug,
  kindLabel,
  whereLabel,
  dictionary: t.rules.dictionary,
  minutesPerSide: t.rules.minutesPerSide,
  totalRounds: t.totalRounds,
  startsAt: t.startsAt,
  timezone: t.timezone,
  rated: t.rated,
};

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
  const testMail = buildTournamentStartReminderEmail({
    recipientHandle: args.testHandle || "player",
    recipientName: args.testName || args.testHandle || "Player",
    details,
    lead,
  });
  const r = await postMail(args.testTo, testMail, "[TEST] ");
  if (!r.ok) {
    console.error(`TEST copy to ${args.testTo} FAILED (${r.status}): ${r.message || ""}`);
    process.exit(1);
  }
  console.log(`TEST copy (${lead}) sent to ${args.testTo} (Resend id: ${r.id})`);
  if (!args.confirm) {
    console.log("No --confirm: entrants not mailed.");
  }
}

// Resolve production users (handles -> email/preferences).
let userRows;
if (args.usersJsonl) {
  userRows = readJsonLines(path.resolve(root, args.usersJsonl)).map((r) => r.data ?? r);
} else {
  // Node >=20 refuses to spawn .cmd shims directly on Windows (EINVAL);
  // route through cmd.exe with a fixed command string.
  const cmd = "npx convex data users --prod --format jsonLines --limit 2000";
  const stdout =
    process.platform === "win32"
      ? execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", cmd], {
          cwd: root,
          encoding: "utf8",
          maxBuffer: 64 * 1024 * 1024,
        })
      : execFileSync("npx", ["convex", "data", "users", "--prod", "--format", "jsonLines", "--limit", "2000"], {
          cwd: root,
          encoding: "utf8",
          maxBuffer: 64 * 1024 * 1024,
        });
  userRows = stdout.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line)).map((r) => r.data ?? r);
}
const byHandle = new Map();
for (const u of userRows) {
  if (u?.handle) byHandle.set(String(u.handle).toLowerCase(), u);
}

const entrants = (room.entries || []).filter(
  (e) => e.status === "registered" || e.status === "checked_in" || e.status === "active",
);
const plan = [];
const skipped = [];
const seenEmails = new Set();
for (const e of entrants) {
  const handle = String(e.handle || "");
  if (!handle || handle.toLowerCase().startsWith("guest_")) { skipped.push(`${handle || "?"} (guest)`); continue; }
  const u = byHandle.get(handle.toLowerCase());
  if (!u) { skipped.push(`${handle} (no user record)`); continue; }
  if (u.isGuest) { skipped.push(`${handle} (guest account)`); continue; }
  if (u.preferences?.emailNotifications === false) { skipped.push(`${handle} (opted out)`); continue; }
  const email = String(u.email || "").trim().toLowerCase();
  if (!email.includes("@") || email.endsWith("@guest.koalas.lol")) { skipped.push(`${handle} (no email)`); continue; }
  if (seenEmails.has(email)) { skipped.push(`${handle} (duplicate email)`); continue; }
  seenEmails.add(email);
  plan.push({ handle, email, name: String(u.fullName || e.name || handle) });
}
console.log(`Tournament "${t.name}" (${lead} reminder): ${plan.length} entrant(s) to mail, ${skipped.length} skipped${skipped.length ? ` [${skipped.join(", ")}]` : ""}`);

if (!args.confirm) {
  console.log("DRY RUN: pass --confirm to send to entrants.");
  process.exit(0);
}

const sent = [];
const failures = [];
for (const p of plan) {
  const mail = buildTournamentStartReminderEmail({ recipientHandle: p.handle, recipientName: p.name, details, lead });
  const r = await postMail(p.email, mail);
  if (r.ok) sent.push(p.handle);
  else failures.push(`${p.handle} (${r.status})`);
}
console.log(`Sent (${lead}) to ${sent.length} entrant(s): ${sent.join(", ")}`);
if (failures.length) console.log(`FAILED: ${failures.join(", ")}`);
process.exit(failures.length ? 1 : 0);
