# play: what the web stage built

The web engineer's report for this area. The native stage makes the same decisions (data, wording, order, states) with the native kit.

## Summary

The web Play area is built on v2/play: 15 commits on top of the Facing work, tree clean, slot 15 stopped. The live game is pixel-identical to cdd719e in Across for 2 to 6 players (0 differing pixels on all 10 shots). Nothing was run on a real phone or in Safari, and the native parts of the brief (Android adaptive icons, native splash, routes-native) are not in this web stage.

What I found: the worktree held only the earlier Facing stage, finished and committed. Nothing of this stage had been started.

What is there now:
- New game is the mock: Close, title, Players 2 to 6, Life 20/30/40 and Other (a typed number, 1 to 200 as before), Facing with the mock's three glyphs, and a table preview laid out by seatGeometry that redraws with the mock's staggered fade and scale (nothing under reduced motion). Choose seats goes to seat assignment; Skip seats is today's Quick Play path, which saves nothing.
- Same table: saving a game keeps its table on the device (one per pod). The chip shows those players' faces and goes straight to seat assignment with players, decks, seats, life and facing filled in, checked against the pod as it is now. With nothing kept it uses the pod's most recent game; with neither there is no chip.
- Seat assignment, the player, deck and borrow pickers, guest name, quick deck form, exit and resume sheets and the rotate screen are on the kit and tokens with their old layout, turned to the chosen facing. Helper lines are gone.
- Winner is the mock: art under a scrim with crown, length, name and deck; the other places numbered as the saved match numbers them; Save and rematch, Save, Discard. Event games keep the alternative win switch and have no rematch.
- Loading blooms the knot from loadingKnotTimeline. index.html carries the same still frame and the knot inline, so the first paint of a build shows it before any script, in night and day; the React screen takes over on the same pixels.
- Sign-in is the mock's art wall, knot, wordmark, Continue with Google and Play without signing in, with Privacy and Terms underneath. Legal pages, not found, the install prompt and the unsynced games sheet are on the kit.
- PWA: icons are the knot on graphite at their declared sizes, there is one manifest, and one visit to sign-in is enough for the app to load offline.

One bug caught by checking the build rather than the dev server: the launch element was first marked `hidden`, which Tailwind's base styles pin to display:none, so it never showed. Fixed in 2c9d67b and re-verified.

## Screens

- **New game (setup):** Matches the mock in night at 844x390; day by the tokens. Differs only in: the Same table faces (the seed's latest game has 3 players, the mock draws 4) and no radial backdrop behind the sheet (tokens only). Fits 667x375 and 568x320 with everything on screen at 4 Across, 6 Outward and 5 One way.
- **Same table:** No separate mock. Works from the device copy and from the pod's most recent game; hidden with neither (guest, empty pod, Quick Play from sign-in). Checked online, offline, with a guest at the table, with Other life and Outward.
- **Seat assignment:** No mock: kit and tokens, today's layout, laid out from seatGeometry at all three facings. Differs from today in one way: the radial menu that held only Back is now a Back button beside the centre disc, always there, so a table that arrives full can be left.
- **Player, deck and borrow pickers, guest name, quick deck form:** No mock: kit and tokens, today's layout and turning (upside down for the far side, on end for a short side). Subtitles, the quick deck review notice and the search hint are cut. New: a spinner while players load and 'No players' with the Guest button when there are none.
- **Exit sheet, resume sheet, rotate screen:** No mock: kit Sheet for exit and resume, title-only rotate screen. The resume sheet cannot be reached in normal use (today's code resumes silently); I saw it only by forcing storage.
- **Live game:** Unchanged. Across 2 to 6 players: 0 differing pixels against cdd719e on table and menu shots. Outward and One way: 0 differing pixels against this branch before my stage.
- **Winner:** Matches the mock in night; day by the tokens (art fades into the light page, words on art stay light). The scrim is the scrim-art token, a little deeper than the mock's.
- **Winner in an event:** No mock: same screen with the Alternative win switch, Save and Discard. Driven end to end for a tournament game and a draft game; complete-match was sent with is_alt_win true.
- **Loading:** Matches the mock at its still frame in night; day by the tokens. No radial backdrop; the glow is a blurred accent disc, not a gradient. Bloom order and timing checked frame by frame against the timeline.
- **Launch screen (index.html):** Built. In the production build the first paint, with the app's script blocked, is pixel-identical to the React loading screen's still frame in night and day (0 of 1,316,640 pixels differ). On the dev server it stays hidden until styles arrive.
- **Sign-in:** Matches the mock in the production build. On a development build the Dev login button sits between the two, which pushes the wordmark up 64px. Privacy and Terms are added under the buttons. Day by the tokens.
- **Legal pages, not found:** No mock: kit TopBar and tokens for legal; a title and a Home button for not found. Looked at in night and day.
- **Install prompt, unsynced games:** No mock: kit card and kit Sheet. Install seen in both variants (the iOS one by spoofing the user agent in Chrome). Unsynced games seen with one queued game and empty; the Remove confirm is still there.
- **Event tracker loading and error states:** Loading is the loading screen. The error state (a title and two buttons) was typechecked but not seen in a browser.
- **PWA icons and manifest:** Built: 192 and 512 (any), maskable 192 and 512, apple touch icon, all the knot on graphite at their declared sizes. One manifest.
- **Native: app icon, Android adaptive icon, splash, routes-native:** Not built: this stage is the web app and apps/mobile is outside the files I own here.

## Notes for whoever builds on this

Where things live
- Shared logic: packages/core/src/areas/play.ts, tests in packages/core/test/play.test.ts. Exports PLAYER_COUNTS, LIFE_PRESETS, MIN/MAX_STARTING_LIFE, isLifePreset, parseStartingLife, previewTable, previewSeatFrame, PREVIEW_REDRAW_MS, emptySeat, tableSlots, lastTableKey, restoreLastTable, tableFaces, formatGameLength, winnerPlacings, loadingKnotAfterLaunch. The native stage can use all of them as they are.
- Styles: everything is in apps/web/src/styles/play.css with a play- prefix. Login.css, LandscapePrompt.css and ExitConfirmModal.css are deleted. index.css keeps only the live game, plus one new class inside the fence, .live-game-backdrop, which is the v1 wrapper the tracker pages put round the game step.
- New files: match-tracker/TablePreview.tsx, match-tracker/useReducedMotion.ts, match-tracker/smash-select/deckGrid.ts, pages/login-art/ (12 pictures and a README), apps/web/tools/make-icons.mjs and knot.png.
- Deleted as unused: GameConfig, DeckWheelSelector, LifeInputModal, UpdatePrompt.

Same table
- Written by pages/MatchTracker.tsx when a game is queued, under lastTableKey(pod id), or the bare key when no pod is known. Read back with the bare key as a fallback.
- restoreLastTable checks every seat against the pod's players and decks as loaded now. A seat comes back with today's names and art only if its player is in the pod and its deck exists and is enabled; otherwise the seat is open. Guests come back as kept. A table from a match gets its commander names and borrowed-from here.
- Only the regular tracker writes it; event games do not.

Loading and launch
- The launch element in index.html and components/LoadingScreen.tsx share the .play-loading styles, which draw the still frame. LoadingScreen moves the parts from loadingKnotAfterLaunch(0), which is that frame. play.css hides #launch as soon as #root has any child.
- The knot is a 384px WebP inlined in index.html as --play-knot; every knot I draw uses it through the .play-knot class.
- `node apps/web/tools/make-icons.mjs` (from the repo root; needs Chrome) regenerates the five icons and rewrites that line. Graphite is read from packages/tokens/tokens.css.

PWA
- public/manifest.json is the one manifest; the plugin has manifest: false. Display stays fullscreen, which is what the first-linked manifest already said.
- The precache now includes manifest.json and the sign-in pictures (about 290 KB).
- pages/Login.tsx registers the service worker, so a visit that never reaches the shell still works offline.

Seat assignment
- seatTile() in match-tracker/seatLayout.ts places and turns a seat at any facing; seatScreen() now returns play-turn-host and play-turn-sideways. The live game's seatTable and seatPanel are unchanged.
- smash-select/index.ts still exports getSeatColor, because the fenced ActiveGame imports it from there.

Check harness
- tools/v2-check/routes/play.json has 21 entries: the four mocks plus 17 without one (setup variants, seats, pickers, guest, quick deck, borrow, resume, exit, rotate). The loading entry uses "at": 3400 so the shot lands on the still frame.
- live-game.mjs works unchanged: the chips are buttons named 2 to 6, 20/30/40, Across/Outward/One way, and Quick Play from sign-in has one button named Start.
- My flows wrote games and two check events into slot 15's throwaway database; the next `stack.sh up 15` drops it.
- Scratch drivers are in /tmp/claude-1000/s/794681297115/scratchpad/play/v2/ (walk, flow, misc, event, pwa, bloom, shellbits, install).

## Differences from the brief or mocks

- Commit messages end with the Co-Authored-By line followed by a Claude-Session line, because this session's attribution setting asks for both.
- The mocks' radial backdrops on New game and Loading, and the felt's drop shadow, are left out: tokens only, no gradient that is not a scrim. The loading glow is a blurred disc of the accent colour instead of a radial gradient.
- Token values stand in where the mock used its own: chip radius 14 (mock 12), felt on bg-sunken (mock #0e0f11), winner scrim from scrim-art (mock's is slightly lighter).
- The preview for 3 and 5 players facing across or one way is the game's real grid with one corner open, not the mock's 1+2 and 2+3, because that is what seatGeometry and the game give.
- The sign-in's second button reads 'Play without signing in', the mock's words; the brief calls it Quick game.
- Sign-in also carries what today's page has and the mock does not: Dev login on development builds, Continue offline in place of Google when offline, and Privacy and Terms under the buttons.
- The Same table chip has no accent ring on your own face, matching the mock render (its CSS cancels the ring).
- Quick Play from sign-in shows one Start button rather than Skip seats and Choose seats: a guest there has nobody to seat, as today.
- Seat assignment: the centre menu that held only Back is replaced by a Back button beside the disc, shown always. Today a full table had no way back, and Same table arrives full.
- Picker wording: titles are 'Seat 2', 'Nathan's deck', 'Borrow from', 'Jess's decks'; a taken player is tagged 'Seat 2' rather than P2 in the seat colour. Headers are plain surface, not the live game's seat colours.
- A guest reads 'Guest' once on the seat and in the places list, instead of 'Guest Deck' plus a tag.
- Motion in the pickers is cut to one slide-in on the motion tokens; per-tile entrances, the avatar glow and the shimmer are gone.
- Copy cut as exposition: the quick deck 'will need to be reviewed' notice and search hint, 'Unsaved progress will be lost', the resume sentence, the install card's three sales lines, and the rotate message.
- Renamed for the v2 voice: toasts are 'Game saved', 'Game saved offline', 'This game is already saved' and similar; the sync queue says Sync, Sync all, Edit game, Sign in again; the event winner's button is Save, not Save & Complete.
- Sync queue statuses are words (Waiting, Syncing, Failed) rather than icons, and Borrow uses the users icon, because the icon set has no warning, refresh or swap icon.
- Loading starts from the still frame and then runs the loop (fade, bloom), instead of blooming from nothing on mount. That is what makes the handover from the first paint exact; on a fast load you mostly see the still frame.
- The launch screen is styled by the stylesheet, not inline, so index.html holds no colours for it. In a build the stylesheet blocks rendering, so the first paint has it. play.css uses !important twice to turn on an element whose own markup says display:none.
- I changed one line of index.html outside the launch block: the apple-touch-icon link now points at /icons/apple-touch-icon.png.
- Places past three on the winner screen use tighter rows so five players fit at 390px tall; six players scroll.
- When the pod has no players the picker shows 'No players' with a Guest button, which today's empty grid did not.

## Built locally because the kit lacked it

- A switch control. Local version: .play-switch in apps/web/src/styles/play.css, used by WinnerScreen for Alternative win.
- useReducedMotion exported from the kit (it is in ui/internal). Local copy: apps/web/src/components/match-tracker/useReducedMotion.ts, used by TablePreview and LoadingScreen.
- A knot component. Local version: the .play-knot class drawing the --play-knot picture from index.html; used on sign-in, the seat hub and the install card.
- Row without side padding and with a full-width hairline, for rows straight on the canvas. Workaround in WinnerScreen: className 'px-0 before:left-0', the second only from the second row on because it creates a ::before on the first.
- Two buttons side by side at the foot of a sheet. Local version: .play-sheet-actions, used by the exit, resume, guest, quick deck and unsynced sheets.
- A larger spinner. Workaround: my own class beside pp-spinner sets width and height (.play-picker__wait, .play-queue__wait).
- A deck tile that fills its cell instead of keeping the card ratio. Local version: .play-deck and smash-select/DeckTile.tsx.
- Icons missing from the set: swap or borrow, refresh or sync, trash, warning, download, rotate phone. I used words, or users for Borrow.
- The three Facing glyphs live as SVG paths in match-tracker/GameSetup.tsx (FACING_GLYPHS); native will need the same three.
- Button's icon size is fixed at 18; the sign-in mock draws the Google mark at 20.
- A centred dialog card that can be turned to face a seat. Local version: .play-dialog with .play-turn-host and .play-turn-sideways.

## Not done

- Native parts of the brief: Android adaptive icon (foreground, background, monochrome), app icon, native splash, the splash-to-app transition, tools/v2-check/routes-native/play.json.
- Nothing was run on a real phone or in Safari. In particular the on-screen keyboard over the Other field, the install prompt, orientation lock and the PWA launch sequence were not seen on a device.
- The app was not installed as a PWA; installability rests on the manifest check and the service worker registering.
- iOS launch images (apple-touch-startup-image) were not made.
- The event tracker's error state was not seen in a browser.
- No route-table entry for the event winner: it needs a live event game. It was checked with a scratch script instead.
- Backend tests and the repo-wide lint were not run (no backend change; lint was run on my files only).
- The favicon still points at the old mark, because that line of index.html is not mine.
