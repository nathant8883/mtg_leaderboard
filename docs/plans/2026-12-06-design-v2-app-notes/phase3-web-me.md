# me: what the web stage built

The web engineer's report for this area. The native stage makes the same decisions (data, wording, order, states) with the native kit.

## Summary

The Me area is built on the web in v2 and every check passes on the final commit; one thing does not work, and it is a backend bug that is there today: removing a profile photo is ignored by the server.

The worktree was empty when I started (no commits, no uncommitted work), so everything here is mine.

What is built:
- Profile at /me: season chip, settings, face, name and pod, four figures, the badge shelf with "All N" and a sheet per badge, then Decks, Games and Rivals with the tab in the address.
- Decks: two-column tiles with win rate, record, identity bar and the bracket chip (one cached request per listed deck, no chip until known), the Add deck tile, pending decks to keep or delete, and an "Edit decks" row.
- Add and edit deck: one sheet, opened by the address (/me?deck=new, /me?deck=<id>). Commander search, name started from the commander, Moxfield or ManaBox link, art, the list's Shown/Hidden, Refresh and Unlink, status, and delete.
- A player's page: best deck's art, face with rarity ring, figures, "You vs", decks as a rail, badges.
- Leaderboard: Players and Decks with the tab in the address, rarity ranks, record bar, sparkline (one cached elo-history request per ranked player), Elo and last change, and the unranked as a strip of faces with their games so far.
- Seasons and the recap: current season line and top three, past seasons as champion art cards, the full-screen recap with Share, and the prompt after a season ends, which still marks it seen.
- Profile editing and the whole admin panel (lists, forms, confirmations) on the kit.
- Shared logic in packages/core/src/areas/me.ts with 44 tests.

Two bugs of today's app are fixed along the way: a deck with games in another season was offered for deletion and then refused, and a win rate was rounded twice (9 of 34 showed 27%).

## Screens

- **profile (night):** Matches the mock. Differences are the seed's own numbers and badges (Elo 1010, four badges, B4/B3 the other way round).
- **profile-day:** Matches the day mock.
- **profile-decks:** Matches the mock, plus one row under the grid, "Edit decks", which the mock does not have (it is how editing, disabling and deleting stay reachable from the profile).
- **profile-badge:** Matches the mock: coin, title, context line, Record, Win rate, Elo at the end, standings row. The seed's badge is Champion of the Founder's Season, so the words differ.
- **add-deck:** Matches the mock before a commander is chosen (search, result rows with art and pips, link field). Differs after: a row for the chosen commander with an Art button, a Name field and an Add deck button appear, as the brief asks.
- **player:** Matches the mock. The hero is the best deck by win rate (Counters Matter), where the mock happened to draw another of Jess's decks; badges follow the rail.
- **leaderboard:** Matches the mock. Sparklines draw every game of the season, so they are more jagged than the mock's ten points; the seed has one unranked player.
- **leaderboard-decks:** Matches the mock. Decks that have not played enough to rank follow the ranked ones without a place chip.
- **seasons:** Matches the mock.
- **recap:** Matches the mock. It stays dark in the day theme too, because the placing sits on the art. In a browser without a home indicator the words sit 20px lower than the mock.
- **Profile: Games and Rivals tabs:** No mock. Built: game rows (deck art, deck, who won, date, Elo change) with All games; one head-to-head bar per rival, linking to that player.
- **Profile: All badges, event badge sheet, pending decks, Edit decks list, edit deck sheet:** No mock. Built on the kit; shot in night and day.
- **Edit profile:** No mock. A kit sheet with today's fields and limits. Removing a photo does not work: the server ignores it, as it does today.
- **Season recap prompt:** No mock. Draws the same full-screen recap over the app; closing it marks it seen (checked with a faked pending recap: one call).
- **Admin (players, decks, games, pods, their forms):** No mock. Kit and tokens: text tabs, lists as rows, forms and confirmations as sheets, same actions. Add game and Add pod still open the games and home teams' old forms.
- **Day theme on screens without a day mock:** Shot for every entry; same layout, day colours, nothing unreadable in the ones I looked at (leaderboard, player, seasons, recap, deck sheet, admin games).

## Notes for whoever builds on this

Paths are under /home/nturner/mtg_leaderboard-v2-me/apps/web/src unless they start with packages/ or tools/.

Addresses
- The profile's tab is ?tab=games|rivals. The deck sheet is ?deck=new (add) or ?deck=<deck id> (edit one of your own). Both are built by meAddress({ tab, deck }) in components/me/addresses.ts, which also exports ME_TABS, DECK_PARAM and NEW_DECK.
- A deck page's edit button should link to meAddress({ deck: id }). Closing the sheet goes back to where it was opened from; opened cold it lands on /me. A deck id that is not yours is dropped.
- Leaderboard reads ?tab=decks with tabFrom; the harness steps that pressed the old buttons are gone.

Where things live
- pages/MePage.tsx is the profile. components/PlayerDetail.tsx is now only other players' pages.
- components/me/: ProfileBadges (shelf, All N, badge sheet), ProfileGames, ProfileRivals, caches (useBrackets, useEloSeries, useEventStandings, forgetBracket), ConfirmSheet (useConfirm), Select, LoadFailed, addresses.
- components/DeckForm.tsx is the add and edit sheet. It makes the API calls itself now. Props: open, onClose, deck, gamesPlayed, hasList, players, showPlayerSelector, closeOnBack, onChanged, onDeleted. The admin panel uses it with showPlayerSelector and gets no list controls, as before.
- components/SeasonRecapModal.tsx is the full-screen recap, used by pages/SeasonRecap.tsx and SeasonRecapPrompt.
- ProfileEditModal keeps its props, so Settings compiles unchanged.
- Deleted: SeasonBadges.tsx, EventBadges.tsx, components/leaderboard/*.
- styles/me.css holds the area's classes (me-…).

Core (packages/core/src/areas/me.ts, tests in packages/core/test/me.test.ts)
- winRateOf, profileFigures, headToHead, rivals, playerStandings (ranked rows plus the unranked grouped by games played), deckStandings, eloSeries, bestDeck, suggestDeckName, playerGames, shortDate, seasonProgress, monthLabel, seasonChampion, recapShareText, badgeSheetFigures (adds an event's record from its standings), badgeDestination, createRequestCache, MIN_GAMES_TO_RANK.

Data
- Elo is the season's from player detail; outside a season it is current_elo from elo-history with season=all.
- Win rates on figures and tiles come from wins and games, not the API's rounded rate.
- Delete is offered from /decks/match-counts (all time), because a deck's games_played in player detail is the season's.
- Rivals and "You vs" come from /pod-dynamics/matchups; rival photos from /players/.
- Games come from /matches/ (the default 50) filtered to the player; the Elo change on a row is the match's own, which is all-time Elo.
- Signed in with no pod, /me, /leaderboard, /seasons and a player's page go home, as most did before. Seasons no longer draws the home team's NoPodPlaceholder.

Harness
- tools/v2-check/routes/me.json has the nine mocks plus 16 states without a mock (tabs, sheets, pending decks, all-time and guest leaderboard, admin tabs). No routes-native table: this stage is the web.
- My walk scripts are in /tmp/claude-1000/s/794681297115/scratchpad/me/ (walklib.mjs, walk1.mjs to walk4.mjs, sizes.mjs, spark.mjs, alltime.mjs, owned.sh). They expect slot 13 up. Wait a moment after opening a sheet before closing it in a script (see kit requests).

## Differences from the brief or mocks

- The profile has an "Edit decks" row under the deck grid that the mock does not show. It opens a list of your decks, and a deck opens its sheet. Without it, editing, disabling and deleting would depend on the stats team's deck page.
- The add-deck sheet shows a Name field and an Add deck button once a commander is chosen; the mock has neither. Status (Active or Disabled) is offered when editing and in the admin panel, not when adding your own deck.
- A player's page has no season chip and no back button, as in the mock. It follows the season chosen on the profile or leaderboard.
- Information the mocks drop is gone: tiers and season chips on leaderboards, rank, member since, archetype, favourite colours and the Player Dynamics panel on profiles, the 2nd and 3rd places, top decks and peak Elo of past seasons, and the recap's badges and champion row.
- A deck tile on the leaderboard opens the deck's page; it used to open its owner's page. For a guest it still opens the owner, because guests are sent home from deck pages.
- The recap keeps the dark look in the day theme, and keeps its confetti, now in token colours.
- The unranked strip groups players by games played, each group with its own dots. Faces sit 2px apart as the render shows; the mock's CSS reads as an overlap.
- A badge's standings row is left out when the badge was earned in another pod, and an event's row is left out for guests.
- Share sends one line of text through the device's share sheet, or copies it where there is none. It does not share a picture.
- A request that fails with nothing loaded shows "Couldn't load" and Try again, not an empty state. Today's screens showed the empty state.
- Pressing your own face on the profile opens Edit profile; Settings still has the row.
- Past-season card: the art is the champion's own placed deck, or the season's top deck when they have none placed.
- Admin lists are rows, not tables, and a pod shows its own picture or initial where it showed the app logo. alert() calls became toasts or inline errors.
- The Elo change on a game row carries the word Elo; leaderboard rows follow the mock and carry no word.
- Narrow leaderboard rows (under 300px, a 320px phone) drop the sparkline so the name fits.
- Commit messages end with the Co-Authored-By line followed by a Claude-Session line, because this session's attribution setting asks for both.
- Commit 4380e2b does not typecheck by itself: the admin panel still calls the old deck form until 3c3e52b, the next commit. Every other commit and the tip do.

## Built locally because the kit lacked it

- Confirm sheet (a question, Cancel and one action). Mine: components/me/ConfirmSheet.tsx, useConfirm().
- Select in the input box's look. Mine: components/me/Select.tsx and .me-select in styles/me.css.
- A failed-to-load state. Mine: components/me/LoadFailed.tsx, an EmptyState with Try again.
- Sheet: under StrictMode in a dev build, closing a sheet within a tick of opening it calls history.back() twice and can leave the app (the timer from StrictMode's effect cleanup and the real close both fire). Only scripts are fast enough to hit it; I worked around it by waiting in my walk scripts.
- Sheet: when a row in one sheet opens another by navigating, the first sheet's focus return lands after the second has taken focus, so Escape and the focus trap miss the new sheet. Workaround in pages/MePage.tsx: close the list explicitly and navigate with replace.
- CommanderAutocomplete: an autoFocus prop, and no search on mount when it is given a value. Workaround in components/DeckForm.tsx: focus by query, and remount it empty once a commander is chosen.
- DeckTile: a disabled state with its label. Workaround in pages/MePage.tsx: the tile in a wrapper with opacity and grayscale classes and a Chip placed over it.
- Row: a body that may wrap and room for two trailing actions. Workaround: children plus .me-admin-seats in components/MatchList.tsx.
- AvatarStack with faces that can be pressed. Workaround: .me-prov in components/PlayerLeaderboard.tsx.
- A section head with a progress track (SeasonLine's name is label-sized; the Seasons mock uses the section title's size). Workaround: .me-season-track in pages/Seasons.tsx.
- Date inputs do not follow the theme (dark picker icon on night). Workaround: .me-date sets color-scheme.

## Not done

- Native: nothing in apps/mobile and no tools/v2-check/routes-native/me.json. This stage is the web app.
- Nothing was run on a real phone or in Safari. Everything was Chrome at 390x844 and a few other sizes. The deck sheet with an on-screen keyboard and the device share sheet are untested; Share was tested through its clipboard fallback only.
- Offline with the production service worker was not exercised; the dev server has none, so offline was simulated by failing every API call.
- A successful Moxfield or ManaBox link from the sheet was not exercised (it needs the real sites). The refused link, Shown/Hidden and Unlink were; Refresh was not pressed.
- The art sheet marks the current art only when its address equals a printing's exactly; the seeded decks' addresses did not, so I never saw the mark drawn.
- The admin panel's client side has no superuser check of its own, as today; only a superuser sees the way in and the server enforces it.
- Add game and Add pod in admin were opened but not submitted; they are other teams' forms.
