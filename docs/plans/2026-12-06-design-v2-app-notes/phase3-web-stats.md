# stats: what the web stage built

The web engineer's report for this area. The native stage makes the same decisions (data, wording, order, states) with the native kit.

## Summary

The web Stats tab and the deck page are built and match their mocks; I added no commits because the nine already on the branch held up when I checked them.

I read the final state of every owned file as one piece of work, paying most attention to the four commits stamped 02:11 to 02:19. I found nothing half-written or pulling in two directions: Combat and the deck's games both page through one shared helper, the request hook lives in one place, and the list sheet and deck page agree on how a failed change is reported. I then restarted slot 12 with a fresh seed, took every shot again in night and day, read the side-by-sides, and ran the browser walk myself.

- **Stats** (`/stats`, tab in the address): Trends, Decks, Combat, Rivals and Insights with the season chip, each from the data the tab loads today.
- **Deck page** (`/decks/:id`, no tab bar): art hero with back, share and (owner) edit; figures; List, Stats, Bracket, History. A deck with no list shows hero, figures and games, and the owner gets "Link a list". A hidden list leaves Stats and Bracket without card names.
- **Core**: bracket names, the "B3" tag and the rest of the shared logic are in `packages/core/src/areas/stats.ts` with tests; `DeckStatsPanels.tsx` is deleted.

The tree is clean and slot 12 is stopped.

## Screens

- **Stats: Trends (stats):** Matches the mock in night; day is the same layout on day tokens. Differences are the seed's numbers only (Elo 1010 not 998, different table-size and finish percentages).
- **Stats: Decks (stats-decks):** Matches the mock. Differs in two ways: a D row and an unranked row (a dash) appear because the seed has decks in them, where the mock stops at C; the colour percentages are the seed's.
- **Stats: Combat (stats-combat):** Matches the mock, including every count and every "Mostly" name.
- **Stats: Rivals (stats-rivals):** Matches the mock. Added beyond it: tapping a matrix cell opens a sheet with that pair's head-to-head and games together. The head-to-head list shows every player you have sat with, not two.
- **Stats: Insights and play calendar (no mock):** Kit and tokens with today's content: insight rows, winner variety with its four figures, the year calendar, days played, games a session, last game, best day, busiest month.
- **Deck page: Stats tab (deck):** Matches the mock. Differs: the owner sees Share and Edit together (the mock shows one or the other per screen); the curve legend has a "Multicolour" entry because the seed deck has multicolour cards.
- **Deck page: List tab (deck-list):** Differs. The mock is one flat grid; the app opens grouped by type with headings and counts, which is today's default, so the commander sits alone on the first row. With Group set to None it matches the mock (shot as deck-ungrouped). The owner also gets a more button for the list controls.
- **Deck page: Bracket tab (deck-bracket):** Matches the mock: 1 to 5 scale, the source's bracket, each reason with its cards as a grid. The seed adds a Combos reason.
- **Deck page: History tab (no mock):** Kit and tokens with today's content: versions newest first, each opening to what was added and removed.
- **Deck page: no list, hidden list, someone else's deck:** No mock. No list: hero, figures, games, and for the owner "No list linked" with Link a list. Hidden from the viewer: Stats and Bracket only, reasons as counts without cards. Hidden list states were shot with a faked API answer, not a real second account.
- **Deck page: owner's list sheet (controls, change link, unlink):** No mock. Shown or Hidden, Refresh, Change link, Unlink. Unlink keeps today's confirmation with its line "Its history goes too."
- **Stats: guest, no pod, empty pod, failed load:** No mock. Guest: "Stats need an account" with Sign in. No pod: "No pod yet" with a button home. Empty pod: "No games yet" with New game. Failed: "Couldn't load" with Try again.
- **Deck page: unknown deck id:** Shows the Play team's NotFound page, which is still in the old look (purple button, an emoji that draws as an empty box). Not mine to change.

## Notes for whoever builds on this

**Where things live**
- Stats page: `apps/web/src/pages/PodDynamics.tsx`; tabs in `apps/web/src/components/pod-dynamics/` (`TrendsTab`, `EloChart`, `DecksTab`, `CombatTab`, `RivalsTab`, `InsightsTab`, `PlayCalendar`).
- Shared by both pages, in the same folder: `useLoad.ts` (request with retry), `shared.tsx` (Loading, LoadFailed, NoGames), `games.ts` (`podGamesSince`, pages through the pod's games).
- Deck page: `apps/web/src/pages/DeckPage.tsx`; parts in `apps/web/src/components/deck/` (`DeckCards`, `CardGrid`, `DeckCurve`, `DeckBracket`, `DeckHistory`, `DeckGames`, `DeckListSheet`, `addresses.ts`, `dates.ts`).
- Styles: `apps/web/src/styles/stats.css`, every class prefixed `stats-`, no animations.
- Core: `packages/core/src/areas/stats.ts`, tests in `packages/core/test/stats.test.ts`.
- Routes: `tools/v2-check/routes/stats.json` has 31 entries, the 7 mocks plus states. None use `steps` to reach a tab any more.

**Core exports the other teams need**
- Bracket: `BRACKET_NAMES`, `bracketName`, `bracketTag` ("B3"), `bracketLabel`, `bracketScale`, `bracketReasonRows`, `bracketSources`.
- Cards: `cardImageUrl`, `cardPageUrl`, `listedCards` (drops maybe and side boards, keeps companions), `cardFinder`.
- Deck page: `manaCurve`, `cardTypeCounts`, `versionSummary`, `deckFigures`, `deckGames`.
- Stats tabs: the `stats*` functions, one or more per tab.

**Data mapping**
- "Mostly <name>" on Combat is counted on the client from the pod's games within the season's dates; the API has no such field.
- Tier rows get art and deck ids by joining the tier answer to the deck leaderboard by deck name.
- The deck page's Games, Win rate and Record come from the owner's player detail for the chosen season; the games list uses the same season.
- The matrix gives a pairing a rate only after 4 games together (`STATS_MATRIX_MIN_GAMES`); players with no rate at all are left out.

**Agreements with other areas**
- Edit on the deck page goes to `/me?deck=<id>`. The Me worktree already reads that parameter (`DECK_PARAM` in its `components/me/addresses.ts`).
- The deck page fires a `decklistChanged` window event after link, refresh, hide, show or unlink. Nothing listens yet.
- `components/DecklistModal.tsx` is now a stub that navigates to the deck page, kept because `PlayerDetail` still imports it. Delete it once the Me rebuild is merged.

**State on the device**
- Group and Sort are kept in localStorage under `podpal_decklist_view`.

**Scratch**
- Walk script, contact-sheet script and sheets are under `/tmp/claude-1000/s/794681297115/scratchpad/stats/`. Shots and side-by-sides are in `tools/v2-check/out/slot-12/` (ignored by git).

This branch was cut at 07124c7 and is behind design-v2-app's later native commits; it was not rebased.

## Differences from the brief or mocks

- Deck figures are Games, Win rate, Record, Bracket, as deck.html shows. The brief's text says Games, Wins, Record, Bracket; I kept the mock.
- The List tab opens grouped by type with headings, today's default, where the mock shows one flat grid. Setting Group to None gives the mock's look. Changing the default would change today's behaviour on both platforms, so I left it for the lead.
- The Decks tab shows a D row and an unranked row when decks fall there; the mock stops at C. Leaving them out would hide decks.
- Share is on every deck page and the owner also has Edit, so the owner sees two buttons where each mock screen shows one.
- Rivals: a matrix cell opens a sheet with that pair's wins and games together. This is not in the mock; it keeps the games-together figure today's screen had.
- The Unlink confirmation keeps today's sentence "Its history goes too.", which is the one explanatory line on these screens.
- The curve legend writes "Multicolour" as a word because there is no mana symbol for it.
- Guests see "Stats need an account" with Sign in rather than the tabs; the pod stats need a signed-in player.
- No commits of mine: the existing nine held up, so there was nothing to fix. Their messages end with the Co-Authored-By line only.

## Power

The deck page's Power tab replaces Bracket, and `/stats/power` (`pages/PowerRankings.tsx`, opened from the Power row on Stats › Decks and from the rank on a Power tab) holds the pod's rankings. Built to `docs/design/v2/screens/power.html` on web and native. Departures from those mocks:

- The deck page's top figures are Win rate, Record, Bracket and Power, with Games first for a deck without a list. On the Power tab they are hidden: Against the Meta has its own Record, Expected wins and Edge, and the Power mocks show none.
- Nathan's wording over the mocks: the score is labelled "Composite Power", and the List and Results meters are "Deck list" and "Track record" under an "Against the Meta" head, whose right side says Overperforming, Underperforming or On par. Edge is the win rate above what an average deck would win at the same tables.
- A deck with no list has one tab, so the tab bar is hidden; its games list stays under the Power panel.
- `power-new` stops after Bracket. A new deck with a list still shows Construction and Salt; Against is left out while it is empty.
- No Banned row, and no curve in the list score.
- The rank and its "of N decks" open the rankings; each Against row opens that deck's Power tab.
- Old `?tab=bracket` addresses land on Power.

## Built locally because the kit lacked it

- DeckTile writes its bracket chip as `B${bracket}` itself (apps/web/src/ui/DeckTile.tsx line 73). It should call bracketTag from @podpal/core so tiles and the deck page cannot drift. No workaround needed on my side.
- HeadToHead takes one `word` for both sides, so a player with one win reads "1 wins". A singular form per side would fix it. Not worked around.
- Built locally in the kit's style, in apps/web/src/styles/stats.css and my components, as the lead's notes say these belong to the team: tier rows, colours-played bar, horizontal bars, finish split, Elo chart, rivals matrix, mana curve, bracket gauge and ticks, card grid tags (quantity and Game Changer), play calendar.

## Not done

- Native: tools/v2-check/routes-native/stats.json and the mobile screens are not part of this web stage and were not touched.
- A hidden list was not seen through a real second account; those two states were shot with a faked API answer.
- Linking a list end to end against Moxfield was not run; the link answer was faked in the walk.
- Nothing was run on a real phone or in Safari; everything was Chrome at 390x844, plus 320px and wide widths in the walk.
- The deck-by-colour and deck-stats-full shots were taken but I did not read them.
