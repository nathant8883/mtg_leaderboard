# v2-check

Tools for looking at the app beside the v2 mocks: a seeded local stack, screenshots of every mock's
screen in night and day, side-by-sides against the mock renders, a pixel diff, and a fixed live game
for proving the tracker hasn't changed.

Needs the throwaway MongoDB on `127.0.0.1:27099`, `uv`, Node, the worktree's dependencies installed
(`npm ci` at its root), and Chrome at `/usr/bin/google-chrome` (set `CHROME` for another). Mock renders come from `docs/design/v2/after/` in this repo if it is
there, otherwise `~/mtg_leaderboard-design/docs/design/v2/after/` (set `V2_DESIGN_DIR` for another).

## The usual run

```bash
tools/v2-check/stack.sh up 1                      # seed, backend, web app for slot 1 (this worktree)
node tools/v2-check/shots.mjs --slot 1            # every route, night and day
node tools/v2-check/compare.mjs --slot 1          # mock beside app, and a sheet per area
tools/v2-check/stack.sh down 1
```

Pictures land in `tools/v2-check/out/slot-1/` (ignored by git), or under `--out <dir>`:

| Path | What |
|---|---|
| `shots/<area>/<name>.<theme>.png` | the app, 780x1688 (390x844 at 2x), or 1688x780 for landscape entries |
| `shots/manifest.json` | what was shot, from which path, with any warnings |
| `compare/<area>/<name>.<theme>.jpg` | mock and app side by side, labelled |
| `compare/<area>.jpg` | every pair of the area on one sheet |

Narrow a run with `--area home,me`, `--only home,profile`, `--theme night`. A partial run keeps the
rest of the manifest, so `compare.mjs` still sees earlier shots.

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

`routes/<area>.json` (`home`, `stats`, `me`, `games`, `play`) is a list of entries, one per mock:

```json
{ "name": "leaderboard-decks", "path": "/leaderboard", "steps": [{ "click": "Decks" }] }
```

| Field | |
|---|---|
| `name` | the mock's file name without `.html`; the shot is compared with `after/<name>.jpg` |
| `path` | where the screen is. Placeholders below |
| `landscape` | `true` for 844x390 |
| `steps` | what to do after the page has loaded, in order |
| `via` | open this path first, then move to `path` inside the app, as a tap on a link would |
| `full` | `true` for the whole scroll, not just the first screen |
| `element` | a CSS selector: shoot only that element |
| `at` | milliseconds. Shoot that long after the page opens with every animation held at that moment, instead of settled |
| `as` | `"player"` (default, the dev login), `"guest"`, or `"nobody"` (signed out) |
| `storage` | localStorage to set before the app starts; objects are stored as JSON |
| `mock` | API answers to fake: `{ "**/api/pods/": { "json": [] } }`, or `"hold"` to leave a request unanswered |
| `pending` | `true` while `path` is a planned route that doesn't exist yet |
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

When you build a planned route, delete `pending` and `today` from its entry. A pending entry without
`today` is skipped unless you name it with `--only` or pass `--pending`.

Entries that use `via` do so because `/leaderboard`, `/players/:id` and `/match-tracker` send a signed-in
player back to `/` when opened cold today. Drop `via` once the route survives a reload.

### How a shot is taken

The page's clock (dates, timers, animation frames) is held still and moved forward by hand: 3
seconds to load, 0.6 after each step, with the network left to go quiet in between. CSS and Web
animations are ended where they can end. So the same app gives the same pixels twice, and
`pixeldiff.mjs` on two runs means something. `podpal.theme` is set to `night` or `day` in
localStorage and the browser's colour scheme is set to match.

Warnings in the output and the manifest: images that failed to load, page errors, a page that never
stopped loading.

This machine has no emoji font, so emoji in today's app draw as empty boxes.

## Pixel diff

```bash
node tools/v2-check/pixeldiff.mjs a.png b.png --out diff.png
```

Prints one JSON line (`different`, `total`, `percent`, sizes) and exits 1 when anything differs.
`--tolerance 2` forgives small per-channel differences.

## The live game check

```bash
tools/v2-check/stack.sh up 1                         # the commit under test
tools/v2-check/stack.sh up 2 ../podpal-at-cdd719e    # a worktree of the baseline, with its own npm ci
node tools/v2-check/live-game.mjs --slot 1
node tools/v2-check/live-game.mjs --slot 2
cd tools/v2-check/out
for shot in table menu; do
  node ../pixeldiff.mjs slot-1/live-game/$shot.png slot-2/live-game/$shot.png --out live-$shot-diff.png
done
```

`live-game.mjs` opens Quick Play as a guest at 844x390 with the clock held at a fixed moment,
starts a 4-player game at 40 life, taps seat 1 to go first, plays a fixed run of taps and one
press-and-hold, checks the totals are 38, 42, 33, 29, and shoots the table and then the open menu.

What it depends on in the app:

| Where | What |
|---|---|
| Session | localStorage `mtg_guest_mode = "true"`; path `/match-tracker?mode=quick` |
| Setup | buttons named `4` and `40` (pressed if they are there); then the first of `Start Game`, `Skip seats`, `Start`, `Play` it can see, pressed until four seats are on screen |
| Live game (frozen, so class names are safe) | `.players-grid .player-slot`, `.life-btn-left`, `.life-btn-right`, `.life-total`, `.floating-menu-btn` |

If setup grows a different way into a Quick Play game, add its button name to `START` in
`live-game.mjs`.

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
with the path its screen has in the mobile app today. Mocks with no native screen yet (`welcome`,
`recap`, `deck`, `deck-list`, `deck-bracket`, `loading`) are `pending` with a planned path. Three
entries have no mock and are there for the tracker: `quick-play`, `seats` and `live-game`.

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
