# The mobile app in a browser

`apps/mobile` runs in a desktop browser: the real app, the seeded data, the dev login, every route.
It is a way for the build team to look at native screens and screenshot them beside the mocks. It is
not a product and not a replacement for a device: read "Differences from a device" before trusting a
picture.

Android and iOS are untouched. Everything that makes the browser work is either a web-only file
(`*.web.ts`, or a file Metro only hands to the browser) or Metro configuration that does nothing for
a native bundle. The Android and iOS bundles come out byte for byte the same with it and without it
(see "Checking Android and iOS").

## Run it

```bash
tools/v2-check/stack.sh up 1            # seeded backend on 7901 (and the web app on 5901)
tools/v2-check/stack.sh native 1        # export the mobile app, serve it on 6901
tools/v2-check/stack.sh native 1 dev    # or: Expo's dev server on 6901, with Fast Refresh
```

Open `http://127.0.0.1:6901` and press Dev Login (Nathan, the pod's creator). Ports are
`7900 + slot` for the backend and `6900 + slot` for the app. `stack.sh up` restarts the slot and
stops the native app with it, so run `native` again afterwards. `stack.sh down 1` stops everything.

Use a phone-sized window: device mode in the browser's developer tools at 390x844, and 844x390 for
the tracker (nothing rotates the window for you).

Use Chrome: it is the only browser this was checked in. The page has to be cross-origin isolated
with `Cross-Origin-Embedder-Policy: credentialless`, on `127.0.0.1`, `localhost` or https. In a
browser that does not know that value, or over plain http from another machine, the page stays
blank with "SharedArrayBuffer is not defined" in the console.

By hand, without the script (the backend has to allow the page's origin in `CORS_ORIGINS`;
`stack.sh up` allows `127.0.0.1` and `localhost` on the slot's native port):

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://127.0.0.1:7901 EXPO_PUBLIC_DEV_LOGIN=1 npx expo start --web --port 6901

EXPO_PUBLIC_API_URL=http://127.0.0.1:7901 EXPO_PUBLIC_DEV_LOGIN=1 npx expo export -p web --output-dir /tmp/podpal-native
node ../../tools/v2-check/serve-static.mjs /tmp/podpal-native 6901
```

Both variables are read at build time (`src/lib/config.ts`): change one and rebuild.

Screenshots: `node tools/v2-check/shots.mjs --slot 1 --native`, then
`node tools/v2-check/compare.mjs --slot 1 --out tools/v2-check/out/slot-1/native`. Shoot the export,
not the dev server, which draws a toast over the page for anything logged as an error. Details in
`tools/v2-check/README.md`.

## What makes it run

| File | What it does |
|---|---|
| `apps/mobile/metro.config.js` | Expo's default config plus three things for the browser: the `wasm` asset type; the two cross-origin isolation headers on what the dev server sends (not on the debugger and dev tools pages it serves for a phone); and `WEB_ONLY`, a short list of modules the browser gets a different file for. Module requests for Android and iOS pass straight through |
| `src/lib/entry.web.ts` | The app's entry in the browser, in place of `expo-router/entry-classic`. Waits for SQLite and Skia, then draws the app. Also where `Alert` and `BackHandler` get their browser behaviour |
| `src/lib/auth/secureStore.web.ts` | What the browser gets for `expo-secure-store`, which has no web side: localStorage under the same keys |
| `src/features/tracker/components/SeatBackground.web.tsx` | The seat gradient with an explicit size. A browser draws an `<svg>` pinned to its parent's edges at 300x150 otherwise |
| `src/theme/preferenceStore.web.ts` | From the foundation: the theme preference in localStorage (`podpal.theme`) |
| `tools/v2-check/serve-static.mjs` | Serves an export with the same two headers and falls back to `index.html` for app routes |

Why the entry waits. On a device SQLite and Skia are there before any app code runs. In a browser
both are WebAssembly that loads asynchronously, and two things in the app cannot wait for them:
`src/lib/offlineQueue.ts` opens its database synchronously when it is imported, and Skia reads
CanvasKit once, when its module is first evaluated. So the entry loads both first and only then
renders. Nothing in the app was changed for this.

Why the headers. expo-sqlite's synchronous calls block on a `SharedArrayBuffer`, which a browser
only allows on a cross-origin isolated page: `Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: credentialless`. `credentialless` (not `require-corp`) is what lets
Scryfall art and Google profile photos keep loading. The expo-sqlite docs add the headers in
`config.server.enhanceMiddleware`, but Expo's dev server answers `/` itself, ahead of Metro's
middleware: with the documented hook `/leaderboard` is isolated and `/` is not. So `metro.config.js`
puts the headers on at the HTTP server instead. A phone ignores them, and the pages under
`/debugger-frontend/` and `/_expo/` (React Native DevTools and dev tools plugins, opened in a browser
while working on a phone) are skipped, so they are served as before. Any other static server for an
export must send both headers or the app stops at "SharedArrayBuffer is not defined".

## What works

Checked in headless Chrome against the seeded pod, export and dev server both:

- Dev Login, the session surviving a reload, Sign Out.
- Fast Refresh on the dev server: an edit shows up in place, with the screen's state kept.
- Every route: home, leaderboard (players and decks), player, badge sheet, seasons, games, game,
  Pod Dynamics (all five tabs, with the Skia line and column charts), events list, event, event
  create, Me, edit profile, decks, new and edit deck with commander search and art picker, pods, pod,
  pod edit, invite, invites, Track.
- The tracker at 844x390: Quick Play as nobody, New Game, seat assignment with the player and deck
  pickers, first player, life taps, press and hold, the swipe into commander damage, the menu, End
  Game, the winner screen, Save Match.
- The saved game: reload mid-game and Resume brings it back (it is in SQLite, in the browser's
  origin-private file system).
- The offline queue: with the network off a saved game goes to the queue and shows on Track as
  unsynced; back online, Retry posts it. Saving online posts at once.
- The query cache: with every API call failing, a reload still opens signed in and draws the last
  data.
- Events: starting an event, its cinematics, opening a pod's match from the dashboard.
- Commander art from Scryfall, and a Google-hosted photo, under the isolation headers.
- Privacy and Terms open the backend's pages in a new window.
- Picking a profile photo (the browser's file dialog; no crop step).
- Sheets (`Modal`), the season selector, the theme preference.

## Stand-ins

These are not the device's own behaviour. Do not count them as a check of the real thing.

| On a device | In the browser |
|---|---|
| Tokens in the keychain (`expo-secure-store`) | localStorage, keys `podpal.access_token` and `podpal.refresh_token` |
| `Alert.alert` (confirmations, error notices) | The browser's `confirm` and `alert`: OK runs the action button, Cancel the cancel button. react-native-web's own `Alert` does nothing at all |
| Hardware back (`BackHandler`) | Nothing. Listeners are accepted and never called |
| System font for chart labels (Skia `matchFont`) | Archivo Regular, loaded by the entry. Skia has no system fonts in a browser |
| Theme preference in the key-value store | localStorage `podpal.theme` |
| The system tab bar (`NativeTabs`) | expo-router's web fallback: a pill bar across the top, labels only (it cannot draw the app's icons, and draws a badge that should be hidden as `0`), that covers the first 60 px of each tab screen. Gone once the shell has its own bar |

## What a browser does not do

- **Sign in with Apple.** The button is not drawn (`isAvailableAsync` is false). Dev Login only.
- **Haptics, keep-awake, orientation lock.** The calls are made and do nothing on a desktop (no
  vibration; the lock is refused; the wake lock is the browser's, if it grants one).
- **The share sheet.** Export Data stops at "Sharing isn't available on this device" and Share live
  view does nothing, because a desktop Chrome has no `navigator.share`. The file write behind Export
  Data is therefore never reached.
- **Pull to refresh.** react-native-web's `RefreshControl` is a plain view.
- **Auto-sync of queued games.** It runs on Wi-Fi or ethernet only, and a desktop browser does not
  say what it is on. Sync at save and Retry both work.
- **Status bar, safe areas, splash, app icon, embedded fonts.** Native-build things: check them on
  a device.
- **Glass effect, SF Symbols, `@expo/ui`.** Installed and imported nowhere. Untested here.

## Differences from a device

- **Fonts.** The eight token fonts load from the same TTFs (through `useFonts`), so v2 text that
  names a token font is the same cut. Text with no `fontFamily` (every screen not yet moved) gets
  the browser's sans-serif, not San Francisco or Roboto; so does the navigation header title. Chart
  labels are Archivo, loosely spaced.
- **Safe areas are zero.** No notch, no home indicator, no status bar: content starts at the top
  edge. The mocks draw a status bar and a home bar that a shot will not have.
- **Gestures.** Taps, press and hold and drags work with a mouse and with touch emulation. There
  is no edge swipe back and no scroll bounce.
- **Back.** A screen opened by its URL has nothing under it, so its header has no back arrow and
  leaving the tracker goes to `/`. Arrive by clicking through from a tab to see the arrow. The
  browser's own back button works.
- **Screens stay in the page.** Screens under the top one are still in the DOM, hidden. A text
  search finds them too: filter to what is visible (`shots.mjs --native` does).
- **Emoji** draw as empty boxes on this machine (no emoji font), as in the web shots.
- **Day theme.** A screen not yet moved to v2 draws night colours on day, as on a device.
- **The dev server** draws a toast over the page for anything logged as an error, and logs one
  warning about synchronous SQLite at start. The export does neither.
- **Storage is per browser profile and origin.** A new slot port, a private window or a Playwright
  context starts with an empty queue, no saved game and no cached queries.

## Adding a route to the shots

1. Add an entry to `tools/v2-check/routes-native/<area>.json`: `name` is the mock's name, `path` is
   the route file's path under `src/app` without the `(group)` folders.
2. `node tools/v2-check/shots.mjs --slot <n> --native --only <name>`, then
   `node tools/v2-check/compare.mjs --slot <n> --out tools/v2-check/out/slot-<n>/native --only <name>`.
3. Read `out/slot-<n>/native/compare/<area>/<name>.night.jpg`.

When a route moves, change its `path`. When you build a `pending` one, delete `pending` (and
`today`). For `click` steps give controls an `accessibilityLabel` or a `testID`; class names are
hashes. Mock patterns use the mobile API prefix, `**/api/v1/...`.

## When new code breaks the preview

The page going blank after a merge usually means a module with no web side. Look at the browser
console first.

- **A native-only module** (its web build is empty or throws): write a small web-only file beside
  the code that uses it and add one line to `WEB_ONLY` in `metro.config.js`, or give your own module
  a `name.web.ts` twin. Keep twins tiny: a twin of a file with logic in it will drift.
- **A stand-in that needs the real module** must import it by a path inside the package, not by its
  name, and not from the same folder as code that imports the name: Metro remembers a resolution per
  folder, so both would get the same answer.
- **Skia** works anywhere, with one rule: nothing may import `@shopify/react-native-skia` before the
  entry has loaded CanvasKit. Route files are fine (they load after the entry). An import from
  `src/lib/entry.web.ts` itself, or from `metro.config.js`'s swaps, is not.
- **Synchronous SQLite and key-value reads** (`openDatabaseSync`, `Storage.getItemSync`) work once
  the app has started, on an isolated page.
- **An `<Svg>` with no width and height** is 300x150 in a browser whatever its style says. Give it
  both.

## Checking Android and iOS

```bash
cd apps/mobile
npx expo export -p android -p ios --output-dir /tmp/podpal-native-export
npx expo config --type introspect
```

A bundle's file name carries a hash of its JavaScript. Exported with `metro.config.js` and again
with Expo's own default in its place (what an app with no `metro.config.js` gets), both platforms
gave the same two names. Exported a third and fourth time with `--no-bytecode`, the two bundles and
every asset were the same bytes, and `metadata.json` held the same data. The introspected config
reads none of these files and was the same with them moved out of the tree. A change to this setup
that alters a bundle's name or the config has reached the native apps.

Do not compare the `.hbc` files themselves: Hermes writes the bundler's temporary folder into them,
so they differ from one run to the next.

To export with Expo's default config, point `EXPO_OVERRIDE_METRO_CONFIG` at a file holding:

```js
const { getDefaultConfig } = require('<repo>/node_modules/expo/metro-config');
module.exports = getDefaultConfig('<repo>/apps/mobile');
```
