Paths are under `/home/nturner/mtg_leaderboard-v2/apps/mobile/src`: `A/`=`app/`, `F/`=`features/`, `C/`=`components/`, `L/`=`lib/`. Branch `design-v2-app` is still v1 throughout (`packages/tokens/src/index.ts` has the old names). Tests, lint and typecheck were not run (read-only).

## 1. Routes today

Root `A/_layout.tsx:41-52` is a Stack: signed-in groups `(tabs) (stats) (dynamics) (manage) (events)`, signed-out `login`. `tracker` is undeclared, so it is outside both guards (Quick Play from `A/login.tsx:60`). The four group layouts are identical header Stacks.

| Route file | Renders |
|---|---|
| `A/(tabs)/_layout.tsx:15-42` | `NativeTabs`: Home, Leaderboard, Track, Pods (invite badge), Me (pending-deck badge) |
| `A/(tabs)/{index,leaderboard,pods,me}.tsx` | Dashboard; Players/Decks lists; pod list and switch; identity plus account actions. All inline |
| `A/(tabs)/track.tsx` | Resume / New Game / Quick Play (:99-105), unsynced queue (:107-132) |
| `A/tracker/index.tsx` | `F/tracker/TrackerSession.tsx`: landscape lock (:34), steps setup, assignment, game, winner (:140-176) |
| `A/login.tsx` | Apple button, Dev Login, Quick Play |
| `A/(stats)/{matches/index,matches/[matchId],players/[playerId],seasons}.tsx` | Match history, match detail, player detail, Hall of Fame. Inline |
| `A/(dynamics)/dynamics.tsx` | `F/dynamics/DynamicsScreen.tsx`, five tabs |
| `A/(manage)/{decks/index,decks/new,decks/[deckId],profile,invites}.tsx` | My Decks, new and edit deck (`F/manage/decks/DeckForm.tsx`), edit profile, invites |
| `A/(manage)/pod/{new,[podId]/index,[podId]/edit,[podId]/invite}.tsx` | Create pod, pod detail with `MemberSheet` (:158), edit, invite |
| `A/(events)/events/{index,new,[eventId]/index}.tsx` | `F/events/EventsList.tsx`, `create/EventCreate.tsx`, `dashboard/EventDashboard.tsx` |
| `A/(events)/events/[eventId]/match/[podIndex].tsx` | `F/events/match/EventMatchSession.tsx`, full screen |

## 2. Mocks against native

| Mock | Native today | Mock drops | Mock adds |
|---|---|---|---|
| home | `A/(tabs)/index.tsx:39-126`, `F/stats/{SeasonBanner,StatsCards}.tsx` | Season selector, 👑 Hall of Fame button (`SeasonBanner.tsx:37`), Elo Leader card, Dynamics row, tier badges | Header (knot, pod name, season bar, avatar), gliding strip, podium, Last game, Games, deck rail, Events strip |
| home-day | same | | Day theme: none (`app.json:9`, static `colors`) |
| welcome | missing; `EmptyState` at `A/(tabs)/index.tsx:28-35` | | Knot, Start a pod, Invite code, Quick game |
| pod | `A/(manage)/pod/[podId]/index.tsx:69-155` | Description, Switch, role chips, Leave/Delete | Round image, two figures, avatar grid with Invite, code and Share |
| leaderboard | `A/(tabs)/leaderboard.tsx`, `F/stats/LeaderboardCards.tsx:32` | Card per player, tier badge, season chips, four micro stats | One list, sparkline and bar per row, unranked avatars |
| leaderboard-decks | `LeaderboardCards.tsx:106` | Tier badge, pills | Rows: art, owner, win rate, record |
| player | `A/(stats)/players/[playerId].tsx` | Season selector, 8-tile grid (:105-131), badges, deck stat cards | Art hero, three figures, "You vs X" bar, deck tile rail |
| match | `A/(stats)/matches/[matchId].tsx` | Info card (:71-79), per-player cards with chips | Art hero, standings with Elo, "How it went" story |
| games | `A/(stats)/matches/index.tsx`, `F/stats/MatchCard.tsx` | Full card per game | Count, filter chips, week groups, compact rows |
| seasons | `A/(stats)/seasons.tsx` | Emoji podium (:174), ⚡ Peak Elo (:147), top decks, season list | Season bar, live top 3, champion art card, Recap |
| recap | missing | | Placing, three figures, top deck, Share |
| profile | `A/(tabs)/me.tsx` | Email, two rows, account buttons, links, version (:75-93) | Season chip, four figures, badge shelf, Decks/Games/Rivals, deck grid, Add deck |
| profile-badge | `F/stats/Badges.tsx:114-170` | Emoji titles | Coin, Record, Win rate, Elo at the end, standings link |
| profile-decks | `A/(manage)/decks/index.tsx` | Separate screen, list rows, `PendingDecks` | Two-column tiles with bracket chips |
| profile-day | same | | Day theme |
| add-deck | `A/(manage)/decks/new.tsx`, `DeckForm.tsx:60-115` | Full-screen form, Name field, art selector | Sheet, commander rows with art, decklist link field |
| deck | missing; `A/(manage)/decks/[deckId].tsx` is the edit form | | Art hero, four figures, four tabs, mana curve, type counts |
| deck-list | missing | | Card image grid, sort/group, Moxfield link |
| deck-bracket | missing | | 1-5 scale, Game Changers, Extra turns |
| stats | `F/dynamics/{DynamicsScreen,TrendsTab}.tsx` | Icon pill tabs named Relationships and Decks & Meta (`DynamicsScreen.tsx:26-31`), Form/Consistency/Going First, Turn Order | Text tabs, three pod figures, Elo line, table-size bars, finish split |
| stats-decks | `F/dynamics/DecksTab.tsx` | Commander Performance, Color Analysis | Deck tiers S to C, colours played |
| stats-combat | `F/dynamics/CombatTab.tsx` | Three tiles, emoji archetypes (:19-25), Scoops, Hunting Grounds | Knockout list, "Mostly X" |
| stats-rivals | `F/dynamics/{RelationshipsTab,MatchupMatrix}.tsx` | Best Partner, Nemesis | Win-rate matrix, head-to-head bars |
| events-list | `F/events/EventsList.tsx` | Live/Upcoming/Past sections, status chips | Art mosaic cards, date block, avatar stack |
| event | `F/events/dashboard/EventDashboard.tsx` | Info rows, player list, Draft Decks; organiser buttons (:259-287) are not drawn and must stay | Round segments, pod art tiles, top 3 |
| setup | `F/tracker/setup/SetupStep.tsx` | Life stepper (:65), Zap icon (:107); counts are 3-6 (`F/tracker/layout.ts:33`) | 2-6, Other, Facing, table preview, Same table, Skip seats, Choose seats |
| winner | `F/tracker/winner/WinnerStep.tsx` | Trophy (:47), stats, Play Again; Alt Win (:88) is event-only and stays | Full-bleed art, placings, Save and rematch |
| loading | none: static splash (`app.json:48`), `null` while auth loads (`A/_layout.tsx:38`) | | Knot bloom, wordmark, bar |
| login | `A/login.tsx` | Apple button (:48), Dev Login, tagline (:43), legal links | Art wall, wordmark, Continue with Google |

- **Deck page: none on native.** No tabs, no decklist link; no reference to `decklists*`, bracket or Moxfield. `DeckCard` is a non-pressable `View` (`players/[playerId].tsx:145-147`). The client already has `decklistsGetDecklist/GetStats/GetBracket/ListVersions` and `has_decklist` (`packages/api-client/src/generated/types.gen.ts:2860`).
- **Season recap: none.** The client has `seasonsGetSeasonRecap`, `seasonsGetPendingRecap`, `seasonsMarkRecapSeen`.
- **Welcome: none.**
- **No backing today:** an invite code (absent from the client types) and native Google sign-in (`L/auth/AuthProvider.tsx:94` is Apple only).

## 3. Native screens with no mock

`A/(tabs)/track.tsx` (Resume, unsynced queue) · `A/(tabs)/pods.tsx` · `A/(manage)/{invites,profile}.tsx` · `A/(manage)/pod/{new,[podId]/edit,[podId]/invite}.tsx` and `MemberSheet` · edit deck, `PendingDecks`, `ArtSelector` · `F/tracker/assign/*` · `F/tracker/game/*` · `F/events/{create,match,cinematics}/*`, `dashboard/DraftDecks.tsx` · `F/dynamics/{InsightsTab,PlayCalendar}.tsx` · `C/VersionGate.tsx:41-48` · account actions `A/(tabs)/me.tsx:81-93`.

## 4. Shared UI today

| File | What | Importing files |
|---|---|---|
| `C/ui.tsx` | `Screen`, `AppText`, `Card`, `Button`, `Loading`, `EmptyState` | 30 |
| `C/display/Section.tsx` | Titled card, `ErrorState` | 24 |
| `C/display/PlayerAvatar.tsx` | Photo, else letter on purple gradient | 20 |
| `C/display/ColorPips.tsx` | Lettered circles, not mana symbols | 12 |
| `C/display/{CommanderArt,Sheet,TextField}.tsx` | Framed art (🎴 fallback :49); modal sheet; input | 9 each |
| `C/display/{SegmentedControl,SeasonSelector,LiveChip}.tsx` | Segments; season pill and sheet; Live tag | 5, 4, 3 |
| `C/display/{ListRow,RankBadge,SeasonBadgeChips,TierBadge,EloChange}.tsx` | Chevron row; medal disc; emoji chips; emoji tier; ▲▼ pill | 2, 2, 2, 2, 1 |
| `C/charts/{BarList,ColumnChart,LineChart,theme}` | Bars; victory-native columns; Skia line; colours and font | 2, 1, 1, 3 |
| `C/VersionGate.tsx` | Update gate | 1 |

Colours are a static import; there is no theme hook.

| Directory | Files | Import tokens | `colors.x` uses | Hex literals | lucide files |
|---|---|---|---|---|---|
| `A/` | 32 | 22 | 107 | 10 | 8 |
| `C/` | 20 | 16 | 71 | 2 | 4 |
| `F/dynamics` | 11 | 10 | 106 | 15 | 9 |
| `F/events` | 25 | 14 | 144 | 0 | 10 |
| `F/manage` | 17 | 5 | 32 | 0 | 2 |
| `F/stats` | 10 | 6 | 55 | 24 | 3 |
| `F/tracker` | 21 | 11 | 107 | 10 | 8 |
| `L/` | 5 | 0 | 0 | 0 | 0 |

- 84 of 141 files import tokens; about 620 `colors.x` uses (`text` 143, `textMuted` 108, `primary` 106); 61 hex literals in 16 files; 80 `rgba()`; `gradients` in 7 files.
- Icons: lucide in 44 files. `expo-symbols`, `@expo/ui`, `expo-glass-effect` are installed, never imported.
- Emoji as icons: `C/display/CommanderArt.tsx:49`, `TierBadge.tsx:27,44`, `SeasonBadgeChips.tsx:24`, `EloChange.tsx:15`, `F/stats/SeasonBanner.tsx:37`, `F/stats/Badges.tsx:16-18,85,119,155`, `F/dynamics/CombatTab.tsx:19-25`, `A/(stats)/seasons.tsx:147,174,205`; sources `packages/core/src/utils/tiers.ts:12-16`, `seasonBadges.ts:11-26`.
- Fonts: none. No `fontFamily`, no `expo-font` call; charts use `matchFont` (`C/charts/theme.ts:28`).

## 5. The live game

Files: `F/tracker/game/{ActiveGame,SeatCard,HoldButton}.tsx`, `F/tracker/components/{primitives,CenterButton,TableGrid,SeatBackground}.tsx`, `F/tracker/{layout,haptics}.ts`.

- Tokens read: `colors.text/textBody/textMuted/textFaint/primary/success/surface/border/background`, `spacing.xs/sm/md/lg/xl`, `radii.md/lg/pill`, `fontSizes.xs/sm/md/lg/xl`.
- Not from tokens: `trackerColors` (`primitives.tsx:12-23`), `#000` table, 19 `rgba()`, seat gradients from `packages/core/src/utils/seatColors.ts:4-11`, system font.
- To keep it identical, freeze those v1 values in a tracker-local constant before the tokens change.
- `primitives.tsx` is also imported by setup, winner, assignment, `F/events/match/EventMatchSession.tsx:35` and `F/events/cinematics/parts.tsx:29`, so v2 setup and winner need their own components.

Rotation is by row only: `layout.ts:11-19` (`seatsPerRow`, `isTopRow`), `:27-31` `slotRows`; `TableGrid.tsx:19-30` draws two rows; `ActiveGame.tsx:365` passes `rotated={isTopRow(…)}`; `SeatCard.tsx:83` applies one 180° transform (`primitives.tsx:25`); overlays and pickers follow (`ActiveGame.tsx:444`, `AssignmentStep.tsx:129,170,184,204`, `assign/pickerParts.tsx:32`). No facing mode exists.

## 6. Tests, lint, typecheck

- Scripts (`apps/mobile/package.json`): `vitest run`, `tsc --noEmit`, `expo lint`.
- `vitest.config.ts`: node environment, pure TypeScript only. 10 files, about 117 cases: `matchState` (layout rows, rotation, match flow), `dynamicsShape`, `eventsLogic`, `eventsCompletion`, `eventsQueueHttp`, `queueHttp`, `sqliteQueueStorage`, `digestHasher`, `manageValidation`, `manageImageEncoding`. No component or screen tests.
- `.github/workflows/ci.yml:42-43` runs the all-workspace typecheck; mobile vitest and lint are not in CI.

## 7. Startup

1. `A/_layout.tsx:15` holds the splash; `:17` starts queue auto-sync.
2. `:56-73` nests gesture root, persisted query client, dark theme, `VersionGate`, `AuthProvider`, `RootNavigator`.
3. `C/VersionGate.tsx:30-39`: app-config query and 426 listener; when blocked it hides the splash and shows "Update required" with a helper line (:45).
4. `L/auth/AuthProvider.tsx:67-92`: tokens, cached profile, `authGetMe`; offline keeps the cached profile.
5. `RootNavigator` returns `null` while loading (`:38`), then hides the splash (`:34-36`). The splash is the static image in `app.json:48`.

## File ownership (141 files, each once)

- **(a) Home and pod, 14:** `A/(tabs)/{index,pods}.tsx` · `A/(manage)/invites.tsx` · `A/(manage)/pod/new.tsx` · `A/(manage)/pod/[podId]/{index,edit,invite}.tsx` · `F/stats/{SeasonBanner,StatsCards}.tsx` · `F/events/EventsHomeEntry.tsx` · `F/dynamics/DynamicsLink.tsx` · `F/manage/podSwitch.ts` · `F/manage/pods/{InviteList.tsx,podMutations.ts}`
- **(b) Stats, 11:** `A/(dynamics)/dynamics.tsx` · `F/dynamics/{DynamicsScreen,TrendsTab,DecksTab,CombatTab,RelationshipsTab,InsightsTab,MatchupMatrix,PlayCalendar,parts}.tsx` · `F/dynamics/shape.ts`
- **(c) Me, 17:** `A/(tabs)/{me,leaderboard}.tsx` · `A/(manage)/profile.tsx` · `A/(manage)/decks/{index,new,[deckId]}.tsx` · `A/(stats)/players/[playerId].tsx` · `A/(stats)/seasons.tsx` · `F/stats/{Badges,LeaderboardCards}.tsx` · `F/manage/exportAccount.ts` · `F/manage/decks/{DeckForm,CommanderSearch,ArtSelector,PendingDecks}.tsx` · `F/manage/decks/{deckLogic,deckMutations}.ts`
- **(d) Games and events, 31:** `A/(stats)/matches/{index,[matchId]}.tsx` · `A/(events)/events/{index,new}.tsx` · `A/(events)/events/[eventId]/index.tsx` · `A/(events)/events/[eventId]/match/[podIndex].tsx` · `F/stats/MatchCard.tsx` · `F/events/{EventsList,parts}.tsx` · `F/events/{eventLogic,cinematicLogic,queries,shareLiveView}.ts` · `F/events/cinematics/{CinematicStage,Cinematics,parts}.tsx` · `F/events/cinematics/useEventCinematic.ts` · `F/events/completion/{completionStore,pendingCompletion}.ts` · `F/events/create/{EventCreate,SetPicker}.tsx` · `F/events/dashboard/{EventDashboard,PodCard,StandingsTable,RoundHistory,DraftDecks}.tsx` · `F/events/match/EventMatchSession.tsx` · `F/events/match/{liveState,savedEventMatch,savedEventMatchStore,useLiveGamePush}.ts`
- **(e) Play, 23:** `A/{_layout,login}.tsx` · `A/tracker/{_layout,index}.tsx` · `A/(tabs)/track.tsx` · `F/tracker/TrackerSession.tsx` · `F/tracker/{layout,matchState,savedMatch,haptics}.ts` · `F/tracker/setup/SetupStep.tsx` · `F/tracker/assign/{AssignmentStep,Pickers,pickerParts}.tsx` · `F/tracker/assign/podData.ts` · `F/tracker/game/{ActiveGame,SeatCard,HoldButton}.tsx` · `F/tracker/components/{primitives,TableGrid,SeatBackground,CenterButton}.tsx` · `F/tracker/winner/WinnerStep.tsx`
- **Shared, lead only, 45:** `C/{ui,VersionGate}.tsx` · `C/display/*` (14) · `C/charts/*` (4) · `L/{api,config,offlineQueue}.ts` · `L/auth/{AuthProvider.tsx,session.ts}` · `A/(tabs)/_layout.tsx` · `A/{(stats),(dynamics),(manage),(events)}/_layout.tsx` · `F/manage/{apiError,confirm,queries,validation,pickImage,imageEncoding}.ts` · `F/manage/parts.tsx` · `F/stats/{season,format,usePullToRefresh,useMatchEnrichment}.ts` · `F/stats/StatsScroll.tsx` · `F/tracker/queue/{queueHttp,sqliteQueueStorage,digestHasher}.ts`

The shared bucket goes beyond `components/*` and `lib/*`: it also holds the five navigation shells and 15 helpers that several areas import (`F/manage/parts.tsx` has 17 importers). Overlaps to settle first: home imports `LeaderboardCards` (c) and `MatchCard` (d) and should stop; `EventMatchSession` (d) embeds (e)'s assignment, game and winner steps; `A/_layout.tsx` goes to (e) for the splash once the lead has moved the routes.

## Proposed v2 route tree

`NativeTabs` cannot draw the raised disc, so the bar must be custom; `expo-router` 58.0.24 exports `./ui`, `./tabs` and `./js-tabs` (check the SDK 58 docs first). Each tab gets its own Stack so pushed pages keep the bar, as the mocks show. Deck, game, recap, tracker and event match sit above the tabs with no bar.

| New path | From | URL |
|---|---|---|
| `A/(tabs)/_layout.tsx` | rewritten: Pod, Stats, Play disc (pushes `/tracker`), Events, Me; keeps both badges | |
| `A/(tabs)/(pod)/index.tsx` | `A/(tabs)/index.tsx` | `/` |
| `A/(tabs)/(pod)/{pods,leaderboard}.tsx` | `A/(tabs)/…` | same |
| `A/(tabs)/(pod)/{pod/…,invites.tsx}` | `A/(manage)/…` | same |
| `A/(tabs)/(pod)/{players/[playerId],seasons}.tsx` | `A/(stats)/…` | same |
| `A/(tabs)/(pod)/games/index.tsx` | `A/(stats)/matches/index.tsx` | `/games` |
| `A/(tabs)/stats/index.tsx` | `A/(dynamics)/dynamics.tsx` | `/stats` |
| `A/(tabs)/events/{index,new,[eventId]/index}.tsx` | `A/(events)/events/…` | same |
| `A/(tabs)/me/index.tsx` | `A/(tabs)/me.tsx` | `/me` |
| `A/(tabs)/me/{profile,decks/index,decks/new}.tsx` | `A/(manage)/…` | `/me/…` |
| `A/(tabs)/me/settings.tsx` | new, from `me.tsx:75-93` | |
| `A/deck/[deckId]/index.tsx` | new deck page (b) | |
| `A/deck/[deckId]/edit.tsx` | `A/(manage)/decks/[deckId].tsx` | changed |
| `A/games/[matchId].tsx` | `A/(stats)/matches/[matchId].tsx` | changed |
| `A/event-match/[eventId]/[podIndex].tsx` | `A/(events)/events/[eventId]/match/[podIndex].tsx` | changed |
| `A/recap/[season].tsx`, `A/welcome.tsx` | new | |
| `A/tracker/*`, `A/login.tsx` | unchanged | |

`A/(tabs)/track.tsx` goes away: the disc opens New game, and Resume plus the unsynced queue need a new place. Of 33 navigation call sites, these renames touch 10.
