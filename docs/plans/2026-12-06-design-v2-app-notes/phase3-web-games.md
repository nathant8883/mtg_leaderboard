# games: what the web stage built

The web engineer's report for this area. The native stage makes the same decisions (data, wording, order, states) with the native kit.

## Summary

The web stage of games and events is built and checked on v2/games; the tree is clean and slot 14 is stopped. Typecheck, tests and the web build pass, and the four mocked screens match their mocks in night and day apart from the sample data.

The worktree already held ten commits covering the whole stage. I read all of them against the brief, with most care on the three stamped 02:13 to 02:20 (load failures and Try again, no story section for a winner-only game, the games list loading once per pod). They are consistent with each other and with the earlier seven; I found no half-written edits and no file changed in two directions. I restarted and reseeded slot 14 and took every screenshot again myself.

What I changed (one commit):
- A pod's live mark sits on a dark disc so it shows over any commander art.
- A cancelled event no longer marks the pod that was mid-game as live.
- The live view's header keeps its date and player count whole when a phone wraps them.
- Two new route-table entries: a game with places but no recorded knockouts (the new story step), and a game with only its winner (no story section).

What is on the branch:
- **Games:** the count, All / Mine / table-size chips, week groups, compact rows, and games waiting to sync on top with their state.
- **A game:** art hero with crown, three figures, placings with Elo and change, "How it went", and Edit and Delete in the more menu for superusers.
- **Record and edit a game:** one kit sheet; an edit sends only what changed.
- **Events list and event page:** cards with mosaic, date block, faces, live mark and champion line; rounds as segments with the crown, pods as art tiles, standings. Start event, start match, next round, finish, cancel, delete and share are all there, for both event types and all four states.
- **Event create, live view, cinematics:** tokens, the two faces and the icon set, with today's layout. Faces are the kit avatar, so no letter is used as an image source.

## Screens

- **Games (/matches):** Matches the mock in night; day follows the tokens. Differences are the sample data's own (Dec 4 2026 is a Friday, and the app lists all 48 games so more weeks show).
- **A game (/matches/:id):** Matches the mock in night; day follows the tokens. Differences are the seeded Elo numbers and the weekday. Also shot: more menu, delete confirmation, edit sheet, not found, place-only game, winner-only game.
- **Record a game / Edit a game (sheet, no mock):** Kit and tokens with today's behaviour (2 to 6 players, a deck each, a winner, a date). Shot empty and part-filled, night and day.
- **Events (/events):** Matches the mock's card. Differs in the picture because the seeded Winter Cup has 4 players and has not started: one row of four tiles, four faces, no live mark. The mock's two-row mosaic, +3 and live mark are shown by the events-list-states entry (mocked 8-player running event, cancelled event, draft).
- **An event (/event/:id):** Differs from the mock in two ways. The standings carry a "Standings" head with the word Points (or Record for a draft), because the mock's bare numbers break the every-number-has-a-word rule. The organiser also gets a more button beside share, for cancel and delete. The seeded event has one pod, drawn as a single line of four tiles; the mock's two-pod grid is shown by the event-active entries. Setup, active, round done, final standings (podium), cancelled, draft, not-the-organiser and both menu sheets were all shot.
- **Event create (/event/create, no mock):** Kit and tokens with today's layout and rules. Tournament and draft forms shot in night and day.
- **Live view (/event/:id/live, no mock):** Tokens, Eczar and Archivo, icon set, today's layout. Shot at 1920x1080 (splash, round 1, live pod, round 2, final, draft) in night and day, and on a phone. Type sizes are today's or larger (smallest text is 12px, was 10px), but at 1080p it is still small from across a room: see requests_for_lead.
- **Live view cinematics (opening, reseed, closing):** All three play through without page errors at 1920x1080 in night; stills taken at each phase. Not shot in day, and not run under reduced motion (the reduced-motion paths were read, not watched).
- **Home's Games section (RecentMatches, rendered by the home team's Dashboard):** Built to home-full.html's rows (art, crown, winner, deck, date, table size). Checked in the walk in night only; the home team's shots cover it otherwise.

## Notes for whoever builds on this

**Where things live**
- Shared logic is in `packages/core/src/areas/games.ts`, tested in `packages/core/test/games.test.ts`: `parseDay`, `groupGamesByWeek`, `gameFilterChips`, `filterGames`, `gamePlacings`, `gameDateFigure`, `gameStory`, `formatGameLength`, `buildMatchEdit`, and the event helpers (`eventCardArt`, `mosaicRows`, `eventSegments`, `eventDefaultSegment`, `eventNextStep`, `eventStandings`, `eventPodSeats`, `eventPlayerPhoto`, `eventChampion`). The native stage should use these as they are.
- The story rule is in `packages/core/src/match/story.ts`: a new step kind `out` (name and place, no detail line). The kit's `storyItemProps` already draws it greyed.
- Web pieces: `components/GameRows.tsx` (`GameRow` for the list, `GameSummaryRow` for home, `WaitingGameRow`), and under `components/events/`: `EventCard.tsx` (has a `compact` prop for a home strip), `EventPods.tsx`, `EventArt.tsx`, `share.ts`, `useBack.ts`, `ranks.ts`. All styles are in `styles/games.css` with the `games-` prefix.

**Decisions and data mapping**
- Dates from the API are read as local calendar days with `parseDay`, never `new Date("2026-12-04")`.
- Weeks run Monday to Sunday.
- The games list asks the API 100 at a time until a short page, so it shows every game (it used to stop at 50).
- Edit and delete of a game are for superusers only, as in the admin panel today. Delete still asks first.
- An edit sends only what changed. A date-only edit no longer wipes recorded places and knockouts; a deck change resends them; a change of players or winner drops them.
- Cancel event and Delete event are in the more menu for the organiser and still ask first.
- Share sends the live-view link through `navigator.share`, falling back to copying it.
- An event card's art is the organiser's picture if there is one, else the champion's deck once finished, else a mosaic of up to 8 decks. Before anyone has played, each player's first enabled deck stands in.
- A finished event opens on the crown segment with a podium.
- A draft shows Record ("1–0") instead of Points, and "Match" instead of "Pod".

**Route table**
`tools/v2-check/routes/games.json` has 37 entries. The event-state entries carry whole mocked event answers (which is why the file is about 5,000 lines); the earlier engineer generated them with a scratch script, `/tmp/claude-1000/s/794681297115/scratchpad/games/make_routes.py`. `{player:…}`, `{deck:…}` and `{art:…}` placeholders work inside mocks, but an entry with `"as": "guest"` cannot use placeholders.

**Branch base**
v2/games was cut from 07124c7; design-v2-app has since moved on (native kit, `routes-native/`). `tools/v2-check/routes-native/` does not exist on this branch, so there is no native route table yet.

**Scratch material** (not in the repo), under `/tmp/claude-1000/s/794681297115/scratchpad/games/`: `walk.mjs`, `tv.mjs`, `sheet.mjs`, `greps2.sh`; my outputs are in `mine/` (`walk.log`, `walk/`, `tv/`, `final-shots.log`, contact sheets). The harness output is in `tools/v2-check/out/slot-14/` (git-ignored).

## Differences from the brief or mocks

- Games list rows follow games.html (table art thumb, winner, deck, day, length), not the brief's wording (crown, date, players). The crown, date and player count are on home's Games rows, as home-full.html has them.
- The event page's standings have a "Standings" head with the word Points or Record. The mock shows bare numbers, which breaks the rule that every number carries a word.
- The event page has a more button beside share for the organiser (Cancel event, Delete event). The mock shows only share.
- A round with a single pod draws it full width as one line of tiles, not half width as the mock's grid would leave it.
- Events: the plus button shows only when there are events; with none, the empty state's button creates one.
- A game recorded with only its winner has no "How it went" section, since the page's head already says who won.
- Load failures say so and offer Try again ("Games didn't load", "Game didn't load", "Events didn't load"), separate from "not found". Today's screens showed not-found or nothing when offline.
- Looping and cinematic animation durations in games.css are written out (0.5s, 2s, 3s and so on); the motion tokens have no values for loops. Transitions use the tokens.
- The live view keeps md: and xl: breakpoints because it is outside the shell's column and must lay out for both a TV and a phone.
- The ten earlier commits carry mixed trailers (some have a Claude-Session line after Co-Authored-By). My commit ends with Co-Authored-By followed by Claude-Session, as this session's attribution setting requires, so Co-Authored-By is not its last line. I amended my own unpushed commit's message once to add it.

## Built locally because the kit lacked it

- A native select in the kit's input box: built locally as `.games-select` in styles/games.css, used by MatchForm's deck pickers.
- A confirming sheet face (danger button over a secondary one): built locally as `.games-confirm`, used by the game and event menus.
- A plain loading block (centred `pp-spinner`): built locally as `.games-loading`, used on every screen of this area.
- A live mark (green dot with halo, and a version that sits on art): built locally as `.games-live-dot` and `.games-pod__live`.
- The icon set has no bin and no stop icon: Delete uses `close` and Cancel event uses `pause` in the menus.
- Set symbols from Scryfall are black glyphs: inverted in night with a local rule, `.games-set-icon`.
- The check harness cannot fill `{match:…}` or other placeholders for a guest or signed-out entry ("placeholders need a signed-in session"), so a guest's view of a game cannot be a route entry. I checked it with a scratch script instead.

## Not done

- Native (apps/mobile) screens and `tools/v2-check/routes-native/games.json`: this stage is the web app, and that folder is not on this branch.
- The cinematics were not shot in day and not run under reduced motion.
- The walk was not re-run after my last commit (a CSS ring, a status condition on the pod's live mark, and header wrapping). The affected screens were re-shot and read instead.
- An event match was not played through the tracker in a browser. The walk starts a match from the event page and lands on the tracker, then completes the pod through the API the way the tracker does.
- Nothing was run in Safari or on a real phone or TV; everything was Chrome through the harness.
- The platform share sheet itself was not exercised (headless Chrome has none); only the copy fallback was.
