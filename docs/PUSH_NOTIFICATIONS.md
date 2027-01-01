# Koala Push Notifications & Lock-Screen Scoreboard

Direct APNs + FCM pipeline with Convex as the durable queue and scheduler.

## What is included

- Device registry per install (`pushDevices`), multi-device, token refresh, invalid-token pruning.
- Notification outbox (`notificationJobs`) with dedupe keys, collapse/thread IDs, retries, quiet-hours deferral, active-room suppression and category preferences.
- Live lock-screen updates:
  - iOS 16.2+ Live Activities (Lock Screen + Dynamic Island) via a WidgetKit extension (`mobile/targets/koala-live-activity`) and ActivityKit module (`mobile/modules/koala-live-activity`), updated remotely through APNs `liveactivity` pushes.
  - Android ongoing scoreboard notification with a native chronometer, updated through FCM data messages handled by an Expo TaskManager headless task.
- Settings > Notifications: permission soft-ask, category toggles, lock-screen scoreboard toggle, quiet hours, pause 1h/8h, message previews, test push.

## Server environment (Convex)

Run these against the Convex deployment (`npx convex env set ...`):

- `APNS_KEY_P8` — full contents of the Apple APNs Auth Key `.p8`
- `APNS_KEY_ID` — APNs Key ID
- `APNS_TEAM_ID` — Apple Developer Team ID
- `APNS_BUNDLE_ID` — optional, defaults to `lol.koalas.app`
- `FCM_SERVICE_ACCOUNT_JSON` — full Firebase service account JSON (Firebase Console > Project settings > Service accounts > Generate new private key). Base64 is also accepted.

Deploy schema + functions:

```bash
npx convex deploy   # or npx convex dev for a dev deployment
```

Existing Next.js server env also needs `KOALA_SERVER_KEY` (already required).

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
