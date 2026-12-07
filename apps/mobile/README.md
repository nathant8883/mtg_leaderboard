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
- **Layout:** five places in the bottom bar: Pod, Stats, the raised disc (starts a game; it is
  not a tab), Events, Me. Each tab is its own stack under `src/app/(tabs)/`. The tracker, a
  game's page, the deck page and the recap open over the tabs. Settings is under Me.
- **Same on both platforms:** screens are built from the kit in `src/ui` (`src/ui/README.md`;
  see it all at `/kit` in a development build) and `@podpal/tokens`, in night and day
  (`src/theme`), with the tokens' own icon set. Platform branches only where the OS forces it,
  such as Sign in with Apple being native on iOS only. The live game keeps its own frozen look
  (`src/features/tracker/liveGameTheme.ts`) and its lucide icons.
- **In a browser:** `tools/v2-check/stack.sh native <slot>` runs the app in Chrome for
  screenshots; see `docs/plans/2026-12-06-design-v2-app-notes/native-preview.md`.
- **Still needed before store builds:**
  - Google Sign-In client IDs: iOS + Android OAuth clients, plus
    `@react-native-google-signin/google-signin`.
  - Apple Services ID for Sign in with Apple on Android.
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
