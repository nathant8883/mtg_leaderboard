# v2-check

Tools for looking at the app beside the v2 mocks: a seeded local stack, screenshots of every mock's
screen in night and day, side-by-sides against the mock renders, a pixel diff, a fixed live game and
its states for proving the tracker hasn't changed, and a check of the production build as an
installed PWA.

Needs the throwaway MongoDB on `127.0.0.1:27099`, `uv`, Node, the worktree's dependencies installed
(`npm ci` at its root), and Chrome at `/usr/bin/google-chrome` (set `CHROME` for another). Mock renders come from `docs/design/v2/after/` in this repo if it is
there, otherwise `~/mtg_leaderboard-design/docs/design/v2/after/` (set `V2_DESIGN_DIR` for another).

## The usual run

```bash
SEED_TODAY=2026-12-06 tools/v2-check/stack.sh up 1   # seed, backend, web app for slot 1 (this worktree)
node tools/v2-check/shots.mjs --slot 1               # every route, night and day
node tools/v2-check/compare.mjs --slot 1             # mock beside app, and a sheet per area
tools/v2-check/stack.sh down 1
```

`SEED_TODAY=2026-12-06` is the day the mocks show: with it the app's dates, the season's day count
and "2d ago" match them. Leave it out and the seed is as of today (see The demo pod).

Pictures land in `tools/v2-check/out/slot-1/` (ignored by git), or under `--out <dir>`:

| Path | What |
|---|---|
| `shots/<area>/<name>.<theme>.png` | the app, 780x1688 (390x844 at 2x), or 1688x780 for landscape entries |
| `shots/manifest.json` | what was shot, from which path, with any warnings |
| `compare/<area>/<name>.<theme>.jpg` | mock and app side by side, labelled |
| `compare/<area>.jpg` | every pair of the area on one sheet |

Narrow a run with `--area home,me`, `--only home,profile`, `--theme night`. A partial run keeps the
rest of the manifest, so `compare.mjs` still sees earlier shots.

Other screens: `--size 320x568` shoots every entry on that screen (given upright; landscape entries
get it turned; 1000 wide or more is a desktop window with a mouse and no touch), and
`--reduced-motion` asks the app for less motion. Give those runs their own `--out`, or they
overwrite the 390x844 shots the side-by-sides are made from:

```bash
node tools/v2-check/shots.mjs --slot 1 --size 320x568 --theme night --out /tmp/w320
node tools/v2-check/shots.mjs --slot 1 --size 1280x800 --theme night --out /tmp/wide
node tools/v2-check/shots.mjs --slot 1 --reduced-motion --out /tmp/still
```

## Slots and ports

A slot is a number. Pick one nobody else is using; `stack.sh status` lists the ones in use.

| | |
|---|---|
| backend | `7900 + slot` |
| web | `5900 + slot` |
| native web | `6900 + slot` |
| database | `podpal_v2_demo_<slot>` on `mongodb://127.0.0.1:27099`, dropped and reseeded on every `up` |

```bash
tools/v2-check/stack.sh up <slot> [worktree]   # default worktree: the one this script is in
tools/v2-check/stack.sh down <slot>
tools/v2-check/stack.sh status
```

- `up` on a slot that is already up restarts it. It refuses a port something else is listening on.
- `down` stops only the process groups `up` recorded, and only while they are still the same processes.
- The backend runs with `ENVIRONMENT=development`, a throwaway JWT secret, no Logfire token and CORS
  for the slot's web origins. It is started from the state directory, so `backend/.env` plays no part.
- The web app is the worktree's own `vite` with a generated config that proxies `/api` to the slot's
  backend. Nothing in the worktree is changed, so it works on any commit.
- A worktree without `backend/scripts/seed_v2_demo.py` (an older commit) is seeded by this checkout's
  seed against that worktree's backend code.
- Pids, logs and the generated config are in `/tmp/podpal-v2-check/slot-<slot>/`.

Environment: `V2_STATE_DIR` moves the state directory; `V2_BACKEND_PORT`, `V2_WEB_PORT`,
`V2_NATIVE_PORT`, `V2_DATABASE`, `V2_MONGODB_URL` override a slot's defaults (the other tools read
what `up` recorded, so pass `V2_STATE_DIR` to them too if you move it).

## The demo pod

`backend/scripts/seed_v2_demo.py` replays the pod's history through the app's own routes and
services, so every derived number is the app's:

- "Thursday Night Magic": Nathan, Jess, Priya, Theo, Owen, Kai; 16 decks named as in the mocks.
- 43 games this season (40 on game nights, 3 in the event) with first player, knockout order, who
  knocked out whom or scooped, and lengths. Standings: Jess, Priya, Nathan, Theo, Owen; Kai unranked.
- The season before: 5 games, finalised, with its awards. Nathan has seen his recap.
- "Fall Brawl", a finished 3-round event, and "Winter Cup", 8 days out.
- Moxfield lists linked on Extra Turns, Sorry (two versions) and Ninja Tax, with sideboards and
  maybeboards, card data and bracket estimates.

The dev login lands on Nathan, who is the pod's creator and a superuser (so `/admin` opens).

```bash
cd backend && uv run python scripts/seed_v2_demo.py     # mongodb://127.0.0.1:27099, podpal_v2_demo
```

`MONGODB_URL` and `DATABASE_NAME` choose the target; that database is dropped first. Every date is
relative to `SEED_TODAY` (default today). The mocks show 6 December 2026: to get the same dates on
another day, pin it, and the backend and the screenshots follow:

```bash
SEED_TODAY=2026-12-06 tools/v2-check/stack.sh up 1
```

Without a pin, a season younger than the story gets the same games squeezed into the days it has.

The story is `seed/`: `pod.json`, `decklists.json`, and `games.json`, which `seed/plan_games.py`
writes (it searches for games that add up to the records the mocks show). After changing
`decklists.json`, `seed/record_cards.py` re-records the Scryfall and Commander Spellbook answers the
seed reads instead of the network. Both say how to run them at the top.

A stack left up for more than two days will have its backend try the real Moxfield for the two demo
lists (the weekly refresh) and record an error on them. `up` again clears it.

## Route tables

`routes/<area>.json` (`home`, `stats`, `me`, `games`, `play`, `shell`) is a list of entries: one per
mock, named as the mock is, and one for every other screen and state worth looking at (151 in all).
Entries whose name is not a mock's have no side-by-side, only the shot:

```json
{ "name": "leaderboard-decks", "path": "/leaderboard", "steps": [{ "click": "Decks" }] }
```

| Field | |
|---|---|
| `name` | the mock's file name without `.html`; the shot is compared with `after/<name>.jpg` |
| `path` | where the screen is. Placeholders below |
| `landscape` | `true` for 844x390 |
| `steps` | what to do after the page has loaded, in order |
| `via` | open this path first, then move to `path` inside the app, as a tap on a link would. No entry needs it today: every route opens cold |
| `full` | `true` for the whole scroll, not just the first screen |
| `element` | a CSS selector: shoot only that element |
| `at` | milliseconds. Shoot that long after the page opens with every animation held at that moment, instead of settled |
| `as` | `"player"` (default, the dev login), `"guest"`, or `"nobody"` (signed out). Placeholders work for all three: the dev login looks them up |
| `storage` | localStorage to set before the app starts; objects are stored as JSON |
| `mock` | API answers to fake: `{ "**/api/pods/": { "json": [] } }`, or `"hold"` to leave a request unanswered |
| `pending` | `true` while `path` is a planned route that doesn't exist yet. No web entry is pending today |
| `today` | for a pending entry: `path`, `via`, `steps`, `storage`, `mock` that reach the same screen in today's app |

Steps:

| | |
|---|---|
| `{ "click": "Recap" }` | a button, link, tab or text with exactly those words |
| `{ "click": { "role": "button", "name": "Decks", "exact": false } }` | by role and name |
| `{ "click": { "selector": "button[title*='Champion']", "nth": 0 } }` | by CSS |
| `{ "type": "Narset", "into": { "selector": "input" } }` | fill a field (the first visible one without `into`) |
| `{ "wait": 4000 }` | let that many milliseconds pass |
| `{ "wait": "Final Standings" }` | until that shows up |
| `{ "scroll": 400 }`, `{ "scroll": "bottom" }`, `{ "scroll": "Decks" }` | by pixels, to an end, or to something |

Placeholders, filled from the API as Nathan: `{me}`, `{pod}`, `{player:Jess}`, `{deck:Ninja Tax}`,
`{art:Ninja Tax}` (that deck's art URL), `{event:Fall Brawl}`, `{match:1}` (1 is the latest game).
They work in `path`, `via`, `steps`, `storage` and `mock`.

Day shots are compared with `after/<name>-day.jpg` where the design has one (`home-day`,
`profile-day`), so those two mocks have no entries of their own.

### Adding or changing a route

1. Add or edit the entry in your area's file. `name` is the mock's name.
2. `node tools/v2-check/shots.mjs --slot <n> --only <name> && node tools/v2-check/compare.mjs --slot <n> --only <name>`
3. Read `out/slot-<n>/compare/<area>/<name>.night.jpg`.

A pending entry without `today` is skipped unless you name it with `--only` or pass `--pending`.

### How a shot is taken

The page's clock (dates, timers, animation frames) is held still and moved forward by hand: 3
seconds to load, 0.6 after each step, with the network left to go quiet in between. CSS and Web
animations are ended where they can end. So the same app gives the same pixels twice, and
`pixeldiff.mjs` on two runs means something. `podpal.theme` is set to `night` or `day` in
localStorage and the browser's colour scheme is set to match.

Warnings in the output and the manifest: images that failed to load, page errors, a page that never
stopped loading, a page wider than its screen, and anything cut off at the screen's right edge
(outside a strip that scrolls sideways).

Two entries are not the same pixels twice: `loading` is shot mid-animation (`at`), and its glow lands
differently each run.

This machine has no emoji font, so emoji in today's app draw as empty boxes.

## Pixel diff

```bash
node tools/v2-check/pixeldiff.mjs a.png b.png --out diff.png
```

Prints one JSON line (`different`, `total`, `percent`, sizes) and exits 1 when anything differs.
`--tolerance 2` forgives small per-channel differences. The diff picture is written only when `--out`
is given.

## The live game check

Two tools, both driving the web tracker in a guest session with the clock held:

```bash
node tools/v2-check/live-game.mjs --slot 1 [--players 2,3,4,5,6] [--facing across,outward,oneway] [--out dir]
node tools/v2-check/live-states.mjs --slot 1 [--players 2,3,4,5,6] [--facing across,outward,oneway]
     [--size 844x390,667x375,568x320] [--states first,table,menu,damage,out,question] [--out dir]
```

**`live-game.mjs`** plays a game: it opens Quick Play at 844x390, picks the players, 40 life and the
facing, taps seat 1 to go first, plays a fixed run of taps and one press-and-hold, checks the totals
(38, 42, 33, 29 for four players) and shoots the table and then the open menu. Without `--players`
and `--facing` it is one 4-player game facing across, saved as `live-game/table.png` and `menu.png`;
with either it is one game per count and facing, saved as `table-<players>-<facing>.png` and
`menu-<players>-<facing>.png`.

**`live-states.mjs`** opens each state straight from a saved game (written to `mtg_active_match`, as
the tracker saves one) at each size asked for: before anyone goes first, the table, the open menu,
commander damage, seats knocked out and scooped, and "Who took them out?" in every seat. Output:
`live-states/<width>x<height>/<players>-<facing>-<state>.png`. For every question shot the card is
measured (each answer, the title and the line under it inside the card; none of them, the revive
button, the first-player marker or the centre menu overlapping another); what does not fit is
printed and the exit code is 1. The seats' arrival animation and the centre ring's glow are held
still, because Chrome draws them a fraction of a pixel differently from run to run.

To prove a change left the live game alone, run both on the baseline and on the change and compare:

```bash
tools/v2-check/stack.sh up 1                         # the commit under test
tools/v2-check/stack.sh up 2 ../podpal-at-baseline   # a worktree of the baseline, with its own npm ci
for slot in 1 2; do
  node tools/v2-check/live-game.mjs --slot $slot --players 2,3,4,5,6 --facing across,outward,oneway
  node tools/v2-check/live-states.mjs --slot $slot --players 2,3,4,5,6 --size 844x390,667x375,568x320
done
node tools/v2-check/pixeldiff.mjs out/slot-1/live-game/table-4-across.png out/slot-2/live-game/table-4-across.png
```

(The same slot works too: stash the change, run with `--out before`, restore it, run with `--out after`.)

What they depend on in the app:

| Where | What |
|---|---|
| Session | localStorage `mtg_guest_mode = "true"`; path `/match-tracker?mode=quick`, or `/match-tracker` with a saved game in `mtg_active_match` |
| Setup | buttons named `2` to `6`, `40`, `Across`, `Outward`, `One way`; then the first of `Start Game`, `Quick Play`, `Skip seats`, `Start`, `Play` it can see, pressed until the seats are on screen |
| Live game (frozen, so class names are safe) | `.players-grid .player-slot`, `.life-btn-left`, `.life-btn-right`, `.life-total`, `.floating-menu-btn`, `.elimination-selection-card`, `.killer-btn-with-color`, `.revive-btn-corner`, `.crown-badge` |

If setup grows a different way into a Quick Play game, add its button name to `START` in
`live-game.mjs`.

Known today: facing across, the card fits at every table size from 568x320 up. Facing outward and
one way it fits from 667x375 up, and at 568x320 with five or six players it does not (19 of the 20
question shots fail there).

## The PWA check

```bash
npm run build:web
tools/v2-check/stack.sh up 1
node tools/v2-check/pwa.mjs --slot 1 [--dist apps/web/dist] [--port 6901] [--only launch,queue] [--out dir]
```

A copy of the build is served by `serve-static.mjs` the way `apps/web/nginx.conf` serves it (the SPA
fallback, `/api` passed on to the slot's backend) on the slot's native preview port, which must be
free, and each check runs in a browser profile of its own:

| Check | Passes when |
|---|---|
| `manifest` | name and short name are PodPal, both colours are the night canvas, every icon is there at its declared size, `any` and `maskable` at 192 and 512 |
| `ios` | `apple-touch-icon` is 180px, the home-screen title is PodPal, and every `apple-touch-startup-image` is there at its screen's pixel size, in night and in day. Files only: nothing here runs iOS |
| `installable` | Chrome's `Page.getAppManifest` reports no errors and `Page.getInstallabilityErrors` is empty |
| `worker` | the service worker takes control and its precache holds `index.html`, the script, the styles, both fonts, the manifest and an icon |
| `launch` | night and day, with the app's script held back: every frame Chrome paints is the canvas with the knot and the wordmark; no frame of another colour comes first |
| `offline` | signed in: with the connection lost the open app keeps the pod under "You're offline"; opened cold with no connection the shell loads from the precache in Offline mode, and the session is kept |
| `quickplay` | offline and cold: Quick Play opens, a 4-player game starts, life totals change, the centre menu has its picture |
| `queue` | a game saved offline is queued and nothing is sent; when two `online` events arrive together it is posted once and the pod has one more game |
| `metered` | on a metered connection the queued game waits; home offers "Sync now"; pressing it syncs the game once |
| `update` | `index.html` and the worker that lists it are changed in place, as a new build would: the Update banner shows, and pressing it loads the new build |

Pictures of each go to `<out>/pwa/`. `queue` and `metered` each add a game to the slot's database:
run `stack.sh up` again before shooting. Not covered: a real install on a phone, and anything on iOS.

## Native in the browser

The mobile app (`apps/mobile`) runs in a desktop browser for checking screens: the real app, real
data, the dev login. What is real there, what is a stand-in and how it differs from a device is in
`docs/plans/2026-12-06-design-v2-app-notes/native-preview.md`.

```bash
tools/v2-check/stack.sh up 1                       # seed and backend, as for the web app
tools/v2-check/stack.sh native 1                   # export the mobile app and serve it on 6900 + slot
node tools/v2-check/shots.mjs --slot 1 --native    # every native route, night and day
node tools/v2-check/compare.mjs --slot 1 --out tools/v2-check/out/slot-1/native
```

| | |
|---|---|
| `stack.sh native <slot>` | `npx expo export -p web`, served by `serve-static.mjs`. Rebuild by running it again. Use this one for screenshots |
| `stack.sh native <slot> dev` | `npx expo start` on the same port, with Fast Refresh. Returns once the first bundle is built |

Both build the app with `EXPO_PUBLIC_API_URL` set to the slot's backend and `EXPO_PUBLIC_DEV_LOGIN=1`,
so the sign-in screen has a Dev Login button, which lands on Nathan. `stack.sh up` stops the native
app along with everything else in the slot; run `native` again after it. `down` and `status` cover it.

Shoot against the export, not the dev server: in development the app draws a toast over the page
for anything logged as an error.

### What `--native` changes in `shots.mjs`

- Tables come from `routes-native/<area>.json`, the origin is the slot's native port, and the API is
  the slot's backend itself (the export has no `/api` proxy).
- Pictures go to `out/slot-<n>/native/`, so the web app's shots of the same slot stay. Pass the same
  folder to `compare.mjs` with `--out`.
- A signed-in entry gets the dev login's tokens in localStorage as `podpal.access_token` and
  `podpal.refresh_token`, which is where the mobile app keeps its session in a browser. `"as": "nobody"`
  is signed out. There is no guest flag: Quick Play opens for anyone at `/tracker?mode=quick`.
- Steps only find what is on screen. The mobile app keeps the screens under the top one in the page,
  hidden, and their text would otherwise match first.
- Each shot waits for the app to begin before the 3 seconds of loading start, because the app loads
  SQLite and Skia before it draws anything.

### Native route tables

Same fields, steps and placeholders as the web tables. `routes-native/` has an entry for every mock
with the path its screen has in the mobile app, and entries for the other screens and states (155 in
all). None is `pending` today.

A path is the route file's path under `apps/mobile/src/app` without the `(group)` folders:
`(stats)/matches/[matchId].tsx` is `/matches/{match:1}`. When a route moves, change `path`.

- `mock` patterns need the mobile app's API prefix: `**/api/v1/pods/`, not `**/api/pods/`.
- `storage` sets localStorage. The saved game and the query cache are in SQLite, out of its reach:
  `winner` gets to its screen by playing a game through steps.
- A screen opened by its path has nothing under it, so its header has no back arrow. To see it the
  way a person arrives, start at the tab and get there with `click` steps. `via` does not help here.
- Names for `click` steps: a `Pressable` with `accessibilityRole="button"` and an
  `accessibilityLabel` is `{ "role": "button", "name": "<label>" }`. A `testID` becomes
  `data-testid`, for `element` and `selector`. Class names are hashes and change between builds.
- Two runs give the same pixels, with one exception: a control that pulses for ever is drawn from
  JavaScript and lands a few milliseconds apart each run. Today that is the ring around GO on
  `seats`. `pixeldiff.mjs` on that shot always finds the ring.

## Android on the emulator

`android/` builds the native app, runs it on a headless emulator on this machine and shoots it route
by route, night and day, for side-by-sides against the mocks. Nothing is written to the worktree: the
build happens in a copy under `/mnt/hdisk1`.

```bash
tools/v2-check/stack.sh up 1                          # the seeded backend the app talks to
tools/v2-check/android/emulator.sh up                 # boot the podpal-v2 emulator (creates it the first time)
tools/v2-check/android/build.sh --slot 1 --mock       # a debug APK that talks to slot 1's backend through mock-proxy.mjs
node tools/v2-check/android/shots.mjs --slot 1        # install, sign in, every route, night and day
node tools/v2-check/android/compare.mjs --slot 1      # mock beside app, and a sheet per area
tools/v2-check/android/emulator.sh down
tools/v2-check/stack.sh down 1
```

Pictures land in `tools/v2-check/out/slot-1/android/` (ignored by git), or in `<dir>/android/` with `--out <dir>`:

| Path | What |
|---|---|
| `shots/<area>/<name>.<theme>.png` | the screen as the emulator shows it: 1080x2340 (393x851 dp at 2.75x), 2340x1080 for the tracker |
| `shots/<area>/<name>.<theme>.failed.png` | what was on the screen when an entry failed |
| `shots/manifest.json` | what was shot, from which link, with warnings and errors |
| `compare/<area>/<name>.<theme>.jpg` | mock and app side by side, both drawn at the same size per dp |
| `compare/<area>.jpg` | every pair of the area on one sheet |

`shots.mjs` and `compare.mjs` take `--area`, `--only` and `--theme` like the web tools, and a partial
run keeps the rest of the manifest. `shots.mjs` exits 1 when an entry failed. The whole table, both
themes, takes about two hours (RUNTIME).

Bring the stack up with `SEED_TODAY=2026-12-06` so the data has the mocks' dates: `shots.mjs` then sets the
emulator's own clock to noon of that day for the run ("This week", "2d ago" and the season's days left are
worked out on the device) and gives the real time back when it ends.

Needs the toolchain at `/mnt/hdisk1/toolchains` (JDK 17, Android SDK with platform 37, build-tools
37.0.0, NDK 27.1, the API 35 `google_apis` x86_64 image, and the Gradle home), KVM, and for
`compare.mjs` Chrome as the web tools use it. The scripts load `env.sh` themselves.

### The emulator

`emulator.sh up | down | status`. The AVD is `podpal-v2`: a Pixel 5 on Android 15 (API 35, Google APIs,
x86_64), 1080x2340 at 440 dpi, in its own `ANDROID_AVD_HOME`, with no window, no sound and software
graphics. It listens on console port 5580, so its serial is `emulator-5580`. It boots in 20 to 35
seconds (40 the first time, when the AVD is made).

- Every adb call in these tools names that serial. Nothing here lists, starts, stops or talks to another
  emulator (`nexus-phone` belongs to another system), and nothing stops the adb server.
- It runs with its own `XDG_RUNTIME_DIR`, `ANDROID_TMP` and `TMPDIR` (under `podpal-avd/run/`), so it has a
  `netsimd` of its own. Emulators of one user otherwise share the first one's `netsimd`, the process
  their Wi-Fi goes through: `podpal-v2` hung at boot on `nexus-phone`'s, and would have lent its own to
  `nexus-phone` had it started first. Start it only through `emulator.sh`.
- `down` stops only the process `up` recorded, and only while it is still that process.
- Each `up` is a cold boot (no snapshot is loaded or saved); what is installed and signed in stays.
- `up` waits until Android answers or the emulator has exited, however long that is, and says every
  30 seconds that it is still waiting.
- `V2_ANDROID_PORT` picks another even console port from 5580 to 5588. adb finds 5580 to 5584 by itself;
  an emulator on 5586 or 5588 is only known to an adb server that was running when it booted.

### The build

`build.sh --slot <n> [worktree]` (or `--api-url http://10.0.2.2:<port>`; `10.0.2.2` is this machine as
the emulator sees it). It prints the APK's path and how long it took. The steps, each skipped when its
inputs have not changed:

1. `rsync` the worktree to `/mnt/hdisk1/tmp/podpal-android/<worktree folder name>/`, without `.git`,
   `node_modules`, `backend`, `docs`, `tools` or any `.env` file.
2. `npm ci` there (when `package-lock.json` changed).
3. `npx expo prebuild -p android` there, from nothing (when `app.json`, `package.json`, the lockfile or
   anything under `apps/mobile/assets` changed). The `android/` folder only ever exists in the copy.
4. `./gradlew :app:assembleDebug` for x86_64 with `EXPO_PUBLIC_API_URL` set to the slot's backend and
   `EXPO_PUBLIC_DEV_LOGIN=1`.

The APK is a **standalone debug build**, not a development client served by Metro:

- The JS bundle (Hermes bytecode, `__DEV__` off) is built into the APK. `embed-bundle.init.gradle` empties
  React Native's `debuggableVariants`, which is what makes a debug variant carry its bundle.
- `expo-dev-client` is left out of the native build (autolinking `exclude`, written into the copy's
  `package.json` only), so the app opens on its own first screen instead of the launcher.
- It stays a debug variant because that one allows plain HTTP, which the stack's backend needs, and is
  signed with the debug key with no setup.
- A debug build still asks for Metro before using its own bundle. It is told to ask on port 8859, where
  nothing listens, so another engineer's Metro on 8081 is never picked up. Do not start Metro on 8859.
- Gradle re-makes the bundle only for files under `apps/mobile`. `build.sh` drops the old bundle itself
  when `packages/*`, the lockfile or the API origin changed.

Why: with a development client every shot depends on a Metro process staying up, on the launcher and
its first-run sheet being tapped through, and on bundling finishing before the first frame; redboxes,
the dev menu and warning toasts can land in a picture; and the screen can change under a run when a
file is saved. The standalone APK is a fixed build of one commit that starts the same way every time.
The price is a rebuild for every change, about a minute for JS.

| Build | Time here |
|---|---|
| Cold: new copy, `npm ci`, prebuild, full Gradle build (Gradle's download cache already filled) | 4 to 5 min (0:15 to 0:23 `npm ci`, under 0:10 prebuild, 3:48 to 4:27 Gradle) |
| Nothing changed | about 20 s |
| JS under `apps/mobile`, a workspace package, or the API origin changed | 1 to 1.5 min |
| `app.json` or an asset changed (prebuild again, the app module rebuilt) | about 2.5 min |
| A dependency changed (`npm ci` again, then everything) | as cold |

`--clean` throws the copy's `node_modules` and `android/` away first. `--name <name>` uses another
copy folder (and APK name) for the same worktree.

### Where things live

| | |
|---|---|
| Toolchain | `/mnt/hdisk1/toolchains` (`env.sh`, `jdk-17`, `android-sdk`) |
| Gradle home (download and build caches) | `/mnt/hdisk1/toolchains/gradle` |
| AVD | `/mnt/hdisk1/toolchains/podpal-avd/podpal-v2.avd` (about 2 GB); its pid, log, runtime and temp folders in `podpal-avd/run/` |
| Build copies | `/mnt/hdisk1/tmp/podpal-android/<name>/` (about 6 GB each, with `node_modules` and `apps/mobile/android`) |
| Build logs and stamps | `<copy>/.v2-android/` (`npm-ci.log`, `prebuild.log`, `gradle.log`) |
| APKs | `/mnt/hdisk1/tmp/podpal-android/apk/<name>-debug.apk`, and `<name>-debug.apk.json` saying what it was built from |
| Metro's cache and Node's temp files | `/mnt/hdisk1/tmp/podpal-android/tmp/` |

`V2_ANDROID_TOOLCHAIN`, `V2_ANDROID_AVD_HOME`, `V2_ANDROID_BUILD_ROOT` and `V2_ANDROID_PORT` move these
(see `android/common.sh`). `shots.mjs` installs `apk/<folder name of the worktree it is run from>-debug.apk`;
after building another worktree, pass `--apk <file>`.

### How a shot is taken

`shots.mjs` installs the APK (skipped when that very file is already on the device), puts the device in
order (lock screen gone, upright, soft keyboard down, battery unplugged and full so Android has no
charging chip to slide across the status bar, and a status bar that always reads 9:41 with Wi-Fi and a
full battery), then for each theme
sets Android's night mode (`cmd uimode night yes|no`; the app follows the system), clears the app's
data, opens it and presses its dev login button. For each entry it stops the app, opens it on its first
screen, opens the entry's route as a `podpal://` link on top of that, does the steps, waits until four
screencaps in a row are the same picture, and saves the last one. The tracker turns the screen itself,
so `landscape` in an entry only says what to expect.

Words on screen are read with `uiautomator`, which needs the screen to hold still for a second. On a
screen that keeps moving (the live game's open menu shows a running clock; the seats screen's start
button pulses) words cannot be read, so those steps tap by position.

### Android route tables

`android/routes/<area>.json`, one file per area, the same areas as the web tables. An entry:

```json
{ "name": "games", "path": ["/matches", "/games"] }
```

| Field | |
|---|---|
| `name` | the mock's name where there is one; the shot is compared with `after/<name>.jpg` |
| `path` | the route, opened as `podpal://<path>`. A list is tried in order and the first one the app has a screen for is used, so an entry can carry today's path and the one it is moving to |
| `steps` | what to do once the screen is up, in order |
| `landscape` | `true` when the screen should come out wide (the tracker) |
| `mock` | another mock's name to compare with, or `null` for a screen that has no mock |
| `as` | `"player"` (default, the dev login) or `"nobody"` (signed out, data cleared) |
| `via` | what to open first (default `/`, the app's own start). `null` opens `path` as the first screen |
| `settle` | milliseconds to wait in place of "until the screen stops changing", for a screen that never does (a blinking cursor, a running clock) |
| `pending` | `true` for a screen the app does not have yet: skipped unless named with `--only` or `--pending` is given |
| `api` | faked API answers for this entry, as the web tables' `mock`: `{ "**/api/v1/pods/": { "json": [] }, "**/api/v1/auth/me": "hold" }`. Needs an APK built with `build.sh --mock`; without one the entry is skipped with a line saying so. The app is cleared and signed in under the faked answers, so what it keeps for offline is the faked data too |
| `full` | `true` for a long page: after the shot the page is dragged up half a screen at a time and each screenful saved as `<name>-2`, `<name>-3`, … until it stops moving |
| `still` | `true` to shoot with Android's "Remove animations" on: home stands on its first strip card with its numbers counted |

Steps:

| | |
|---|---|
| `{ "tap": "Decks" }` | a control or text with exactly those words (its text or its accessibility label) |
| `{ "tap": ["Relationships", "Rivals"] }` | whichever of them is on screen |
| `{ "tap": { "text": "Life down", "nth": 2 }, "times": 7 }` | the third match, seven times; `every` (ms, default 200) spaces the taps; `"exact": false` matches words it contains; a negative `nth` counts from the last match (`-1` is the control drawn last, as a dialog's is) |
| `{ "tap": { "x": 0.25, "y": 0.75 } }` | a point, as fractions of the screen as it is turned |
| `{ "hold": { "x": 0.6, "y": 0.75 }, "ms": 800 }` | press and hold |
| `{ "type": "Yuri", "into": "Commander" }` | type into the focused field, or tap `into` first: a field is found by its placeholder or its accessibility label; one that has only a label above it needs a point (`"into": { "x": 0.5, "y": 0.295 }`), because the label's words are not the field |
| `{ "wait": 2000 }`, `{ "wait": "Save Match" }`, `{ "wait": ["38", "42"] }` | let time pass, or until all of those words are on screen (the entry fails if they never are) |
| `{ "scroll": 400 }`, `{ "scroll": "bottom" }`, `{ "scroll": "Top Decks" }` | by about that many dp (a drag carries on a little), to an end, or until the words are on screen |
| `{ "swipe": { "from": { "x": 0.85, "y": 0.3 }, "to": { "x": 0.15, "y": 0.3 } } }` | a drag |
| `{ "back": true }` | the back key |

Placeholders are the web tools': `{me}`, `{pod}`, `{player:Jess}`, `{deck:Ninja Tax}`,
`{event:Fall Brawl}`, `{match:1}`.

#### Adding or re-pointing a route

1. Edit the entry's `path` in the area's file (or add an entry). While a route is moving, list both
   paths; drop the old one when it is gone.
2. `node tools/v2-check/android/shots.mjs --slot <n> --only <name> --theme night && node tools/v2-check/android/compare.mjs --slot <n> --only <name>`
3. Read `out/slot-<n>/android/compare/<area>/<name>.night.jpg`.

A link the app has no screen for shows expo-router's "Unmatched Route" page; the entry then fails with
"the app has no screen at …" rather than saving that page. If the app gets a not-found page of its own,
add its words to `NO_ROUTE` at the top of `shots.mjs`. The dev login button is found by its words too
(`SIGN_IN`, same place); if it cannot be pressed the run stops there.

What the tables hold today (159 entries; 35 with faked answers):

- Every mocked screen, and every state the browser-preview tables (`routes-native/`) cover, under the
  same names, so a screen's web, preview and Android pictures line up. The three `*-placeholder` entries
  of the preview's `shell.json` are left out: those screens are real now and are `deck`, `recap`, `welcome`.
- The tracker past its first screen: `go-first`, `live-game` (a fixed run of taps ending on 38, 42, 33,
  29), `live-game-menu`, `live-game-damage` (commander damage), `select-winner` and `winner` (a seated
  4-player game ended from the menu, not saved).
- The who-took-them-out card: `live-game-out-oneway-6` (a corner seat), `live-game-out-oneway-6-middle`
  and `live-game-out-across-6` (the far middle seat, under the centre button). Six players are seated
  first, because a seat that was skipped is nobody's and gives the card no names: one seat is then taken
  to 0 life, so the card has its six answers and its revive button. A seat that is out keeps its
  `Life down` in the tree, so `nth` is the seat's own number less one whatever has happened to the others.
- A picker covers the seats but the seats stay in the tree, so a name that is on both is the picker's
  when it is the first match. Wait for the picker's title (`{ "wait": "Theo's deck" }`) before a deck is
  tapped, and give no deck step to a player with one deck: the app picks it by itself.
- The go-first screen never holds still, so its seat is tapped by position; the live game does hold
  still and its buttons are found by their labels. A name that is on the table and in a dialog at once
  (`Jess` under Select Winner) is tapped with `"nth": -1`.
- Old addresses (`/matches`, `/dynamics`, `/profile`, `/decks`, `/track`) are the `old-*` entries in
  `shell.json`: they show where each redirect lands.
- Not in the tables: an event pod's match (`event-match/[eventId]/[podIndex]`), which needs an event in
  play and changes the seed when it is saved; the share sheet, the keyboard, offline, hardware back,
  the launcher and the launch itself. Those are driven by hand: see below.

#### By hand

An APK built with `--mock` talks to the proxy, so nothing loads until it runs:
`node tools/v2-check/android/mock-proxy.mjs --slot <n>` (leave it running, stop it before `shots.mjs`).
`device.mjs` has the pieces (`openLink`, `appears`, `tap`, `nodes`, `screencap`). What is worth knowing:

- The on-screen keyboard: `settings put secure show_ime_with_hard_keyboard 1`, then open the screen again.
  In landscape Android gives a field its own full-screen editor; that is the system's, not the app's.
- `input text` and `input keyevent` are a hardware keyboard to Android. After them the app draws its
  keyboard focus ring on whatever takes the focus next; a finger never causes that.
- Airplane mode: `cmd connectivity airplane-mode enable|disable`. A queued game goes up by itself about
  ten seconds after the network is back.
- A player without a pod: `PUT` the `api` of the `welcome` entry to `http://127.0.0.1:<6900 + n>/__mock`
  with `{me}` filled in, start the app again, and `DELETE` it afterwards.
- The launch: take screencaps in a loop on the device while `am start` runs (`screencap` from the host
  is too slow to catch the splash handing over).
- A game saved by hand changes the standings: seed again (`stack.sh down`, `up`) before the next run.

### Known flakiness

- **Card art comes from Scryfall over the internet**, and so do the commander search results in
  `add-deck`. A picture is taken once the screen has been still for about a second and a half, so a
  slow image can be missing from it. Shoot that entry again.
- **A screen that never stops moving** is shot after 15 seconds with the warning "the screen was still
  changing". Give the entry `settle`.
- **Taps too close together are lost in the live game.** On this emulator its life buttons drop a tap
  that lands within about 100 ms of the one before, so repeated taps are 200 ms apart. `live-game`
  ends with a `wait` for the four totals it expects and fails if they are not there.
- **Taps by position** are fractions of the screen and move if the layout does. **Taps by words** fail
  with "never appeared" when a control is renamed; give the step both names while it changes.
- **A failed entry signs in again** before the next one, which adds about 15 seconds.
- **The emulator has no GPU.** It draws in software (`-gpu swangle_indirect`; `V2_ANDROID_GPU` picks
  another), so animations are slow, a first launch after an install takes a few seconds longer, and
  `dumpsys gfxinfo` says little about a phone: Android's own Settings app misses 6 frames in 10 here.
- **The emulator dies now and then**, with nothing in its log, whatever is on the screen (with
  `swiftshader_indirect` it died every time a sheet opened over a game page). `shots.mjs` boots it again,
  puts the device back as the run had it and takes the entry once more; the run's last lines say how
  often that happened. If it will not come back the run stops and says where.
- **A run stopped from outside** (Ctrl-C, `kill`) leaves the device as the run had it: the clock on the
  seed's day, the status bar reading 9:41. The next run puts it right, or `emulator.sh down` and `up`.
- **The on-screen keyboard is switched off** for the pictures (`show_ime_with_hard_keyboard 0`): every
  run sets it so. See "By hand" for a screen with it.
- **`dumpsys gfxinfo` while scrolling** gave a median frame of 77 to 150 ms in the app (home 81, the
  leaderboard 77, its Decks tab 150, a deck's list 97, games 77) against 53 ms for Android's Settings on
  the same emulator. It ranks the screens; it says nothing about a phone.
- **Every text ends in a small space on Android** (the kit's `Text` adds it so a line keeps its last
  word). Words are matched trimmed, so entries need not know.
- Shots are not pixel-stable between runs the way the web ones are: the clock is not held, so anything
  timed (a game clock, an animation's last frame) can differ.
- The APK grows by a few MB after a re-bundle (140 MB fresh, 147 MB later): Gradle patches the old
  file in place. `--clean` gives the small one back.

### iOS

No iOS build can run on this machine. What can be checked here, in a throwaway copy with `npm ci`
(never in the worktree: prebuild writes `ios/` and rewrites two scripts in `package.json`):

| | Here, at `249272a` |
|---|---|
| `npx expo prebuild -p ios` | succeeds in 2 seconds: `ios/Podfile`, `ios/PodPal.xcodeproj`, `ios/PodPal/Info.plist` with the eight fonts in `UIAppFonts` and `UIUserInterfaceStyle` Automatic. It ends with "Skipped installing CocoaPods because operating system is not on macOS" |
| `npx expo export -p ios` | succeeds in 37 seconds: one Hermes bundle of 8.9 MB (4,744 modules) and 32 assets, the eight fonts among them |
| `npx expo export -p android` | succeeds in 41 seconds: one Hermes bundle of 9.1 MB (4,840 modules) and 36 assets |

Prebuild prints one notice: `orientation` is ignored because `ios.infoPlist.UISupportedInterfaceOrientations`
is set in `app.json`.
