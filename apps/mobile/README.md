# Pod Pal mobile (`@podpal/mobile`)

Expo (SDK 58) app for iOS and Android. It shares logic with the web app through
`@podpal/core`, `@podpal/api-client` and `@podpal/tokens`.

```bash
npm install                # from the repo root (npm workspaces)
npm run dev:mobile         # Expo dev server
npx tsc --noEmit && npx expo lint   # from apps/mobile
```

- **API:** `EXPO_PUBLIC_API_URL` selects the backend (default `https://podpal.app`).
  `EXPO_PUBLIC_DEV_LOGIN=1` shows the dev login button, which works against
  staging, `https://mtg-staging.turner-labs.net`. Staging is LAN-only.
- **Builds:** EAS (`npx eas-cli@latest build --profile development|preview|production`).
  `development` and `preview` point at staging; `production` points at podpal.app.
- **Same on both platforms:** UI is built from `src/components/ui.tsx` and
  `@podpal/tokens`, with one icon set (lucide). Platform branches only where
  the OS forces it, such as Sign in with Apple being native on iOS only.
- **Still needed before store builds:**
  - Google Sign-In client IDs: iOS + Android OAuth clients, plus
    `@react-native-google-signin/google-signin`.
  - Apple Services ID for Sign in with Apple on Android.
  - Android adaptive icon artwork.
  - Sentry DSN.

## Testing

```bash
npm test                   # from apps/mobile (or: npm test -w @podpal/mobile)
```

Vitest runs the pure TypeScript pieces under `test/` in Node, with no React
Native runtime: the SQLite queue storage (against Node's built-in `node:sqlite`,
plus a full `@podpal/core` queue round trip on it), the expo-crypto hasher
(checked against core's pinned hash vector through expo-crypto's own digest
code), the API-client adapter for the queue, and the tracker's match-state
transitions. Gestures, rotation, haptics and orientation need a device.
