# Koala Push Notifications & Lock-Screen Scoreboard

Direct APNs + FCM pipeline with Convex as the durable queue and scheduler.

## What is included

- Device registry per install (`pushDevices`), multi-device, token refresh, invalid-token pruning.
- Notification outbox (`notificationJobs`) with dedupe keys, collapse/thread IDs, retries, quiet-hours deferral, active-room suppression and category preferences.
- Live lock-screen updates:
  - iOS 16.2+ Live Activities (Lock Screen + Dynamic Island) via a WidgetKit extension (`mobile/targets/koala-live-activity`) and ActivityKit module (`mobile/modules/koala-live-activity`), updated remotely through APNs `liveactivity` pushes.
  - Android ongoing scoreboard notification with a native chronometer, updated through FCM data messages handled by an Expo TaskManager headless task.
- Settings > Notifications: permission soft-ask, category toggles, lock-screen scoreboard toggle, quiet hours, pause 1h/8h, message previews, test push.

## Server environment (self-hosted Convex)

Koala runs a **self-hosted** Convex backend at `https://convex.koalas.lol`
(site actions at `https://convex-site.koalas.lol`). Deploy and set env vars
with the self-hosted CLI variables — do not use a Convex Cloud deployment
slug. The admin key is never committed.

Generate an admin key on the server next to the Convex docker compose file:

```bash
docker compose exec backend ./generate_admin_key.sh
```

Put the URL and key in the repo's gitignored `.env.local`:

```dotenv
CONVEX_SELF_HOSTED_URL=https://convex.koalas.lol
CONVEX_SELF_HOSTED_ADMIN_KEY=convex-self-hosted|<generated-key>
```

Deploy schema + functions from the repo root:

```powershell
npx convex deploy
```

The established server-side flow stages code under `/opt/koala-convex/app`,
builds `/opt/koala-convex/server.env` from `/opt/koala-convex/admin-key.txt`
(localhost URL `http://127.0.0.1:3210`), then runs
`npx -y convex@latest deploy --env-file /opt/koala-convex/server.env` over SSH
(`ubuntu@13.48.220.211`, key in `C:\koala-backup\koala-convex-eu-north-1.pem`).
When SSH/22 is unreachable, the equivalent local deploy works with the backup
admin key (`C:\koala-backup\convex-admin-key.txt`) against
`https://convex.koalas.lol` via a temp `--env-file`.

Then set the push secrets on the deployment (pipe file contents via stdin so
they stay out of shell history):

```powershell
Get-Content "$HOME\Downloads\koala-548c1-firebase-adminsdk-fbsvc-*.json" -Raw | npx convex env set FCM_SERVICE_ACCOUNT_JSON
Get-Content "$HOME\Downloads\AuthKey_XXXXXXXXXX.p8" -Raw | npx convex env set APNS_KEY_P8
npx convex env set APNS_KEY_ID
npx convex env set APNS_TEAM_ID
npx convex env set APNS_BUNDLE_ID lol.koalas.app
```

Verify the names only (prints no values):

```powershell
npx convex env list --names-only
```

Existing Next.js server env also needs `KOALA_SERVER_KEY` (already required),
and the Convex deployment env must keep the same `KOALA_SERVER_KEY` value.

## Apple Developer / Firebase setup

- App ID `lol.koalas.app`: enable Push Notifications, Live Activities, App Groups (`group.lol.koalas.app`).
- Android app `lol.koalas.app` is configured in Firebase project `koala-548c1`; `mobile/google-services.json` is committed.
- Enable Cloud Messaging API (V1) in Firebase and create the service-account key for Convex.
- Live Activity extension bundle id: `lol.koalas.app.liveactivity` (handled by `@bacons/apple-targets` during prebuild).
- Add your Apple Team ID to `mobile/app.json` under `expo.ios.appleTeamId` (Xcode > Signing & Capabilities) before prebuilding on macOS so the widget target signs correctly.

## Building & testing

Remote push, Live Activities and the Android native module do **not** work in Expo Go. Build a dev/preview client:

```bash
cd mobile
npx expo prebuild --clean
eas build --profile development --platform ios
eas build --profile development --platform android
```

Test on physical devices:

1. Sign in, open Settings > Notifications, enable Push notifications (allow OS permission).
2. Tap "Send test notification" — confirm delivery with the app open, backgrounded and killed.
3. Enable "Lock-screen scoreboard", open a live game or Watch table, lock the phone — confirm the scoreboard updates on every move and ends when the game finishes.
4. Verify Android lock-screen visibility depends on the device's lock-screen notification setting.

## Event triggers currently wired

- Game: your-turn alerts (4s delay, suppressed if the table is already open) and finished-game results.
- Seeks: direct challenge received, match found.
- Tournaments: round pairings published, final standings.
- Clubs: join requests for directors, club board announcements, `@mentions` in club chat.
- Vegas: direct bout invites.

## Deep links

Push payloads carry app paths: `game/:id`, `play?challenge=@handle`, `tournaments/:slug`, `tournaments/:slug/table/:n`, `tournaments/:slug/report`, `clubs/:slug`, `watch/:id`, `u/:handle`. They route inside the app via the navigation ref (cold and warm start) and fall back to the website for unknown paths.
