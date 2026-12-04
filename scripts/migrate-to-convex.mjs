// One-off migration: copy .koala-data JSON collections into the Convex deployment.
// Usage: node scripts/migrate-to-convex.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const dataDir = path.join(root, ".koala-data");

const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const readEnv = (name) => env.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1]?.trim();
const url = readEnv("NEXT_PUBLIC_CONVEX_URL");
const key = readEnv("KOALA_SERVER_KEY");
if (!url || !key) throw new Error("Missing NEXT_PUBLIC_CONVEX_URL or KOALA_SERVER_KEY in .env.local");

const client = new ConvexHttpClient(url);

function readJson(name, fallback) {
  const p = path.join(dataDir, name);
  if (!fs.existsSync(p)) return fallback;
  const raw = fs.readFileSync(p, "utf8").trim();
  if (!raw) return fallback;
  if (raw.charCodeAt(0) === 0) return fallback; // NUL-corrupted file
  if (!raw.startsWith("[") || !raw.endsWith("]")) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    return parsed.filter((x) => x && typeof x === "object");
  } catch {
    console.log(`skipping ${name}: unparseable`);
    return fallback;
  }
}

console.log("migrating users...");
const users = readJson("users.json", []);
for (const u of users) {
  const handleLower = String(u.handle ?? u.handleLower ?? "").toLowerCase();
  const doc = {
    ...u,
    handleLower,
    handle: String(u.handle ?? u.handleLower ?? "").replace(/^@/, ""),
  };
  try {
    await client.mutation(api.users.create, { serverKey: key, user: doc });
    console.log(`  ok user ${doc.id}`);
  } catch (e) {
    const msg = (e?.message ?? String(e));
    if (/HANDLE_TAKEN|EMAIL_TAKEN/.test(msg)) console.log(`  skip user ${doc.id} (taken)`);
    else console.log(`  FAIL user ${doc.id}: ${msg}`);
  }
}

console.log("migrating sessions...");
const sessions = readJson("sessions.json", []);
for (const s of sessions) {
  try {
    await client.mutation(api.sessions.create, {
      serverKey: key,
      session: {
        jti: String(s.jti ?? ""),
        userId: String(s.userId ?? ""),
        createdAt: Number(s.createdAt ?? Date.now()),
        expiresAt: Number(s.expiresAt ?? Date.now()),
      },
    });
    console.log(`  ok session ${s.jti}`);
  } catch (e) {
    console.log(`  skip session ${s?.jti}: ${(e?.message ?? String(e))}`);
  }
}

console.log("migrating games...");
const games = readJson("games.json", []);
for (const g of games) {
  try {
    await client.mutation(api.games.put, { serverKey: key, game: g });
  } catch (e) {
    console.log(`  FAIL game ${g?.id}: ${(e?.message ?? String(e))}`);
  }
}
console.log(`  migrated ${games.length} games`);

console.log("migrating seeks...");
const seeks = readJson("seeks.json", []);
for (const s of seeks) {
  try {
    await client.mutation(api.seeks.create, { serverKey: key, seek: s });
  } catch (e) {
    console.log(`  FAIL seek ${s?.id}: ${(e?.message ?? String(e))}`);
  }
}

console.log("migrating lobby chat...");
const chat = readJson("lobby-chat.json", []);
for (const m of chat) {
  try {
    await client.mutation(api.chat.postLobby, {
      serverKey: key,
      message: m,
    });
  } catch (e) {
    console.log(`  FAIL chat msg ${m?.id}: ${(e?.message ?? String(e))}`);
  }
}

console.log("migration complete");
process.exit(0);
