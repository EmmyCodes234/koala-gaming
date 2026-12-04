// One-off backend smoke test for the Convex data layer.
// Usage: node scripts/convex-smoke.mjs
import fs from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const env = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const read = (name) => env.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1]?.trim();
const url = read("NEXT_PUBLIC_CONVEX_URL");
const key = read("KOALA_SERVER_KEY");
if (!url || !key) throw new Error("Missing NEXT_PUBLIC_CONVEX_URL or KOALA_SERVER_KEY in .env.local");

const client = new ConvexHttpClient(url);
const assert = (cond, msg) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`ok - ${msg}`);
};

const revision = await client.query(api.games.lobbyRevision, {});
assert(typeof revision === "string", "public lobbyRevision query works");

let unauthorized = false;
try {
  await client.query(api.games.listMeta, {});
} catch (e) {
  unauthorized = /serverKey|UNAUTHORIZED|ArgumentValidation/i.test(String(e));
}
assert(unauthorized, "server-only query rejects a caller without the server key");

const meta = await client.query(api.games.listMeta, { serverKey: key });
assert(Array.isArray(meta), "server key authorizes listMeta");

const testId = `smoke_${Date.now()}`;
const game = {
  id: testId,
  mode: "bot",
  dictionary: "CSW24",
  minutesPerSide: 10,
  challengeRule: "void",
  rated: false,
  status: "live",
  turnIndex: 0,
  turnCount: 1,
  consecutivePasses: 0,
  playerOne: { userId: "u1", name: "A", handle: "a", avatarUrl: "", countryCode: "NG", rating: 1500, score: 0, clockSec: 600, rack: [] },
  playerTwo: { botId: "bramble", name: "B", handle: "b", avatarUrl: "", countryCode: "NG", rating: 1500, score: 0, clockSec: 600, rack: [] },
  bag: ["A"],
  board: {},
  lastWordKeys: [],
  moves: [],
  playerChat: [],
  crowdComments: [],
  viewerCount: 0,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  lastAutoTickAt: Date.now(),
};
await client.mutation(api.games.put, { serverKey: key, game });
const raw = await client.query(api.games.getRaw, { serverKey: key, id: testId });
assert(raw && raw.id === testId && raw.playerOne.rack.length === 0, "put/getRaw round-trips a game");

const rev = await client.query(api.games.revision, { id: testId });
assert(rev && rev.status === "live" && !("playerOne" in rev), "public revision leaks no player data");

await client.mutation(api.games.remove, { serverKey: key, ids: [testId] });
const gone = await client.query(api.games.getRaw, { serverKey: key, id: testId });
assert(gone === null, "remove deletes the game");

console.log("convex smoke: all checks passed");
