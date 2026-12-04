# Koala.

Single-player + multiplayer Scrabble on Next.js 15. **Production-readiness audit:** see `AUDIT.md`.

## Requirements

- Node.js 22 LTS (`>=22.0.0 <23.0.0`)
- npm 10

## Run

```bash
npm ci
cp .env.example .env
# set SESSION_SECRET, KOALA_SERVER_KEY, NEXT_PUBLIC_CONVEX_URL, NEXT_PUBLIC_SITE_URL
npx convex dev        # local Convex backend (or point at a deployment)
npm run dev          # http://localhost:3000
```

## Build & start

```bash
npm ci
npm run typecheck
npm run build
npm run start
```

## Convex persistence & realtime

- Durable state (users/sessions/games/seeks/lobby chat) lives in **Convex** (`convex/`).
- The Next.js server is the only trusted writer; it proves itself with the shared
  `KOALA_SERVER_KEY` (32+ byte hex) via `assertServerKey`. Public browser clients only
  hit explicitly public, sanitized queries/mutations.
- Browser clients subscribe to realtime change fingerprints:
  - `api.games.revision` (`{ id }`) — per-game turn/status/move heartbeat.
  - `api.games.lobbyRevision` — whole-lobby heartbeat.
  - `api.users.listRegistered`, `api.chat.listLobby`, `api.seeks.listActive`.
- The change feed triggers an authenticated refetch of the affected `/api` view, so
  racks/bags/chat never cross a public realtime boundary.

### Data migration

```bash
node scripts/migrate-to-convex.mjs   # copies .koala-data JSON collections into Convex
node scripts/convex-smoke.mjs        # backend smoke test (public + authorized paths)
```

## Scripts

- `npm run dev` — dev server
- `npm run build` — production build (standalone output)
- `npm run start` — start production server
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — lint
- `npm test` — `node --test tests/*.test.mjs`
- `npm run audit` — `npm audit --omit=dev`

## Storage

All durable state now lives in **Convex**. The former JSON file store in
`KOALA_DATA_DIR` (`.koala-data`) is retained only as a pre-migration backup until the
final cutover is verified; see `scripts/migrate-to-convex.mjs`.

## Security notes

- Session HMAC secret: `SESSION_SECRET` (env) or `session.secret` file. Never commit.
- No `X-Forwarded-For` trust for rate limiting; `CF-Connecting-IP` / `X-Real-IP` are used.
- `view=watch` never exposes live racks. Analysis requires auth.
- Server-authoritative clocks with timeout forfeit.
