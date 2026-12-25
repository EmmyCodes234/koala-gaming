// One-off test sender: renders a tournament start-reminder email from a
// saved room payload and sends it to a single test inbox via Resend.
// Usage:
//   node scripts/send-tournament-reminder-test.mjs --room=output/room.json --to=you@example.com --lead=1h --name="Your Name" --handle=you
// Requires RESEND_API_KEY in the environment (never hardcode it here).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "..");

function parseArgs(argv) {
  const out = { room: "", to: "", lead: "1h", name: "", handle: "" };
  for (const a of argv) {
    if (a.startsWith("--room=")) out.room = a.slice("--room=".length);
    else if (a.startsWith("--to=")) out.to = a.slice("--to=".length).trim();
    else if (a.startsWith("--lead=")) out.lead = a.slice("--lead=".length).trim();
    else if (a.startsWith("--name=")) out.name = a.slice("--name=".length).trim();
    else if (a.startsWith("--handle=")) out.handle = a.slice("--handle=".length).trim();
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.room || !args.to) {
  throw new Error("Usage: --room=<room.json> --to=<email> [--lead=24h|1h] [--name=...] [--handle=...]");
}
const apiKey = (process.env.RESEND_API_KEY || "").trim();
if (!apiKey) throw new Error("Missing RESEND_API_KEY in env");
const fromEmail = (process.env.RESEND_FROM_EMAIL || "Koala. <hello@koalas.lol>").trim();
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://koalas.lol").trim();

process.env.NEXT_PUBLIC_SITE_URL = siteUrl;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "koala-trn-mail-"));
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
  rated: t.rated,
};

const mail = buildTournamentStartReminderEmail({
  recipientHandle: args.handle || "player",
  recipientName: args.name || args.handle || "Player",
  details,
  lead: args.lead === "24h" ? "24h" : "1h",
});

const res = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from: fromEmail,
    to: [args.to],
    subject: `[TEST] ${mail.subject}`,
    html: mail.html,
    text: mail.text,
  }),
});
const data = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error("Test send failed:", res.status, JSON.stringify(data));
  process.exit(1);
}
console.log(`TEST start-reminder (${args.lead}) for "${t.name}" sent to ${args.to} (Resend id: ${data.id})`);
