# Koala Mobile (Expo)

React Native + Expo companion app for Koala. Fully online (login required).

## Flow
Open app → splash/onboarding → log in / sign up → choose bot → set match settings → play → result + analyze.

## Run (Expo Go, SDK 58)
```bash
cd mobile
npm install
npx expo start
```
Then scan the QR code with Expo Go (iPhone v58.0.10 / Android).

## Config
- API base defaults to `https://koalas.lol`.
- Override with `EXPO_PUBLIC_API_BASE=https://your-host` in `mobile/.env`.

## Notes
- Android + iPhone from day 1.
- Expo-Go-safe libs only (no custom native modules).
- Server auth supports Bearer tokens for mobile (`Authorization: Bearer <sessionToken>`); login/signup also return `token`.
- Bot turns are triggered client-side via `POST /api/games/:id { action: "bot_tick" }` (same as web).
