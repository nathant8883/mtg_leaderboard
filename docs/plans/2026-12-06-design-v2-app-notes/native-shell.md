# Native shell: what the screen teams build inside

Phase 2.2, branch `v2/native-kit`. Read `apps/mobile/src/ui/README.md` for the kit itself and `native-preview.md` for looking at the app in a browser. Paths below are under `apps/mobile/src/` unless they start with `apps/`, `tools/` or `docs/`.

Everything here was checked in the browser preview only. Nothing was run on an Android or iOS device: see "Not checked on a device" at the end.

## First, after you pull this

```bash
cd apps/mobile && npx expo customize tsconfig.json
```

This regenerates the typed routes (`.expo/types/router.d.ts`, not in git). Without it `tsc` still checks links against the old addresses and fails on every new one.

## The shell

- **Tab bar.** `app/(tabs)/_layout.tsx` is a JS tab navigator (`expo-router/js-tabs`) that draws the kit `TabBar` through `RouterTabBar`: Pod, Stats, the raised disc, Events, Me. It is the same component on Android and iOS. A screen never draws its own.
- **Each tab has its own stack** (`(pod)`, `stats`, `events`, `me`), so a page pushed inside a tab keeps the bar and the tab stays lit. Pressing the lit tab again goes back to the tab's first page.
- **Above the tabs**, with no bar: a game, a deck and its edit form, a season recap, welcome, the tracker, an event table's match. They are files beside `(tabs)` and belong to the root stack in `app/_layout.tsx`.
- **The disc is not a tab.** It starts a game: `components/shell/PlayEntry.tsx`. See "Where the Track tab went".
- **Counts.** Pending pod invites on Pod, pending decks on Me (`usePendingCounts`).
- **Keyboard.** The bar steps aside while the keyboard is up (`tabBarHideOnKeyboard`).
- **Header.** Every stack is a `PageStack` from the kit: one header for the whole app, with the back arrow from the icon set, the title in Eczar and the screen's `headerRight`. A stack's first page shows the title large with no arrow; any other page shows it beside the arrow. See "The header".
- **Toasts.** `Toasts` is mounted in the root layout: `showToast('Game saved', { actionLabel: 'Undo', onAction })` from anywhere.
- **Signed out.** Any address but `/login`, `/tracker` and `/kit` sends a signed-out visitor to `/login`; `/login` sends a signed-in player to `/`.
- **Room for the bar.** The bar sits under the screen, not over it, except that the disc stands 24 above the bar's top edge. The kit `Screen`, `StatsScroll` and `FormScroll` end their scroll with 32 of room for that. A list of your own needs the same (`contentContainerStyle={{ paddingBottom: space[8] }}`).

## Routes

A page's address is its file's path under `app/` without the `(group)` folders.

| Address | File under `app/` | Shows today | Tab | Bar | Header | Team |
|---|---|---|---|---|---|---|
| `/` | `(tabs)/(pod)/index.tsx` | Dashboard, or the no-pod line | Pod | yes | off | home |
| `/pods` | `(tabs)/(pod)/pods.tsx` | Pod list, switch, New Pod | Pod | yes | arrow only | home |
| `/pod/new` | `(tabs)/(pod)/pod/new.tsx` | Create pod | Pod | yes | yes | home |
| `/pod/[podId]` | `(tabs)/(pod)/pod/[podId]/index.tsx` | Pod page, members | Pod | yes | yes | home |
| `/pod/[podId]/edit` | `(tabs)/(pod)/pod/[podId]/edit.tsx` | Edit pod | Pod | yes | yes | home |
| `/pod/[podId]/invite` | `(tabs)/(pod)/pod/[podId]/invite.tsx` | Invite by player or email | Pod | yes | yes | home |
| `/invites` | `(tabs)/(pod)/invites.tsx` | Your pending invites | Pod | yes | yes | home |
| `/leaderboard`, `?tab=decks` | `(tabs)/(pod)/leaderboard.tsx` | Players and Decks | Pod | yes | arrow only | me |
| `/players/[playerId]` | `(tabs)/(pod)/players/[playerId].tsx` | Player page | Pod | yes | yes | me |
| `/seasons` | `(tabs)/(pod)/seasons.tsx` | Hall of Fame | Pod | yes | yes | me |
| `/games` | `(tabs)/(pod)/games/index.tsx` | Match history | Pod | yes | yes | games |
| `/stats` | `(tabs)/stats/index.tsx` | Pod Dynamics, five tabs | Stats | yes | yes | stats |
| `/events` | `(tabs)/events/index.tsx` | Events list | Events | yes | yes | games |
| `/events/new` | `(tabs)/events/new.tsx` | Create event | Events | yes | yes | games |
| `/events/[eventId]` | `(tabs)/events/[eventId]/index.tsx` | Event page | Events | yes | yes | games |
| `/me` | `(tabs)/me/index.tsx` | Today's Me | Me | yes | settings button only | me |
| `/me/settings` | `(tabs)/me/settings.tsx` | Settings (`components/shell/SettingsScreen.tsx`) | Me | yes | yes | lead |
| `/me/profile` | `(tabs)/me/profile.tsx` | Edit profile | Me | yes | yes | me |
| `/me/decks` | `(tabs)/me/decks/index.tsx` | My Decks | Me | yes | yes | me |
| `/me/decks/new` | `(tabs)/me/decks/new.tsx` | New deck | Me | yes | yes | me |
| `/games/[matchId]` | `games/[matchId].tsx` | Game page | none | no | yes | games |
| `/deck/[deckId]` | `deck/[deckId]/index.tsx` | Placeholder | none | no | yes | stats |
| `/deck/[deckId]/edit` | `deck/[deckId]/edit.tsx` | Edit deck | none | no | yes | me |
| `/recap/[season]` | `recap/[season].tsx` | Placeholder | none | no | yes | me |
| `/welcome` | `welcome.tsx` | Placeholder | none | no | off | home |
| `/event-match/[eventId]/[podIndex]` | `event-match/[eventId]/[podIndex].tsx` | An event table's match, full screen | none | no | off | games |
| `/tracker`, `?mode=new\|quick\|resume` | `tracker/index.tsx` | The tracker, full screen, open to everyone | none | no | off | play |
| `/login` | `login.tsx` | Sign in | none | no | off | play |
| `/kit` | `kit.tsx` | Kit gallery, development builds and the preview | none | no | off | lead |

"Arrow only" means the header is on with an empty title: `pods` and `leaderboard` were tabs and still write their own title, so the header is just their way back. Give them a `title` (or `headerShown: false` and a `TopBar`) when you rebuild them.

**Old addresses still work.** `apps/mobile/app.json` has redirect rules in the `expo-router` plugin, applied to links from outside the app and to navigation inside it:

| Old | Now |
|---|---|
| `/matches`, `/matches/[matchId]` | `/games`, `/games/[matchId]` |
| `/dynamics` | `/stats` |
| `/profile` | `/me/profile` |
| `/decks`, `/decks/new` | `/me/decks`, `/me/decks/new` |
| `/decks/[deckId]` | `/deck/[deckId]/edit` (it was the edit form) |
| `/events/[eventId]/match/[podIndex]` | `/event-match/[eventId]/[podIndex]` |
| `/track` | `/` |

`/leaderboard`, `/pods`, `/invites`, `/pod/…`, `/players/…`, `/seasons`, `/events…`, `/me`, `/tracker` and `/login` did not change.

## Linking

Typed routes are on, so a wrong address is a type error. Absolute paths only; a dynamic address is an object.

```tsx
import { router } from 'expo-router';

router.push('/games');
router.push({ pathname: '/games/[matchId]', params: { matchId: match.id } });
router.navigate({ pathname: '/leaderboard', params: { tab: 'decks' } });

// Kit components take the same thing as `href` and push it
<Row title="Edit profile" chevron href="/me/profile" />
<DeckTile name={deck.name} href={{ pathname: '/deck/[deckId]', params: { deckId: deck.id } }} />
<IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" />
```

After adding, moving or renaming a route file, run `npx expo customize tsconfig.json` again (or start the dev server) before `tsc`.

**Where back leads.**

- Inside a tab, back pops the tab's stack.
- From a page above the tabs (a game, a deck), back returns to the page it was opened from.
- A link from a page above the tabs into a tab (a game's player) opens the tab page over it, with the bar; back returns to the game.
- A link from one tab into another tab's page (home to an event) switches tabs. Back then goes to that tab's first page, not to where you came from: the address belongs to the other tab. This is how expo-router's tabs work.
- A page opened from outside the app (or by its address in the preview) has an arrow too: it leads to its tab's first page, or to `/` above the tabs.

**Adding a page.** Put the file where its address belongs: under a tab's folder to keep the bar, beside `(tabs)` to have none. It gets the header and the back arrow with no change to a layout. Only a page that needs options no screen can set from inside (no swipe back, a fade) needs a line in a layout: ask the lead.

## The header

A screen sets it from inside, as before:

```tsx
import { Stack } from 'expo-router';

<Stack.Screen options={{ title: 'Games' }} />
<Stack.Screen options={{ title: deck.name, headerRight: () => <IconButton icon="edit" label="Edit" href={…} /> }} />
```

**To switch it off** and draw your own top (a `TopBar`, an `ArtHero`):

```tsx
<Stack.Screen options={{ headerShown: false }} />
<Screen edges={['left', 'right']}>
  <ArtHero art={art} onBack={router.back} title={name} />
```

- The kit `Screen` keeps clear of the top safe area by itself when there is no header and leaves it to the header when there is one. Under an `ArtHero` pass `edges={['left', 'right']}` so the art runs under the status bar.
- `headerRight` buttons are kit `IconButton`s (the default `raised` look beside a title, `plain` on a bare bar).
- With the header off there is no arrow: give your `TopBar` or `ArtHero` an `onBack`. `router.back()` is enough for a page reached from inside the app; a page that can be opened from outside needs `router.canGoBack() ? router.back() : router.replace('/…')`.

**To hide the tab bar** a page has to live above the tabs: there is no per-screen switch. That is why the game and deck pages are beside `(tabs)`.

## Placeholders

Each is a working page at the new address. Its team replaces the file's contents.

| File | Team | Shows today | Becomes |
|---|---|---|---|
| `app/deck/[deckId]/index.tsx` | stats | The deck's name, commander, art and colours; for its owner an Edit button to `/deck/[deckId]/edit` | The deck page with List, Stats, Bracket, History |
| `app/recap/[season].tsx` | me | A page titled Recap with the season's name. `season` is the number, 0 for the Founder's Season | The full-bleed recap; `seasonsGetSeasonRecapOptions` has the data |
| `app/welcome.tsx` | home | PodPal, Start a pod (`/pod/new`), a button to pending invites when there are any, Quick game | The welcome mock: knot, Start a pod, invite code, Quick game |
| `app/(tabs)/me/settings.tsx` | lead | The finished settings screen | Stays |

Nothing links to `/deck/[deckId]`, `/recap/[season]` or `/welcome` yet. Deck tiles, the Seasons page and the home screen's no-pod state are their teams' to point there. Home (`(tabs)/(pod)/index.tsx`) still shows its own no-pod line; a `<Redirect href="/welcome" />` there is the home team's call.

## Where the Track tab went

| It was | It is |
|---|---|
| Track tab | Gone. `/track` leads to `/` |
| New Game | The disc. With nothing saved it opens `/tracker?mode=new` at once |
| Resume | The disc. With a game saved it opens a sheet: Resume, New game, Quick Play |
| "Discard saved game?" before a new game replaces a saved one | The same question, from New game and Quick Play in that sheet |
| Quick Play | In the disc's sheet when a game is saved; otherwise the lightning button on the new-game screen, as before. A player with no pod gets Quick Play straight from the disc. Still on the sign-in screen |
| "Join or create a pod to record games" | Gone: with no pod the disc starts Quick Play |
| Unsynced games, Retry, Remove | Me, Settings, Unsynced games: the count on the row, the list in a sheet |
| Pods tab | `/pods`, under Pod. Reached from Settings, Pods until home's header links to it; then the Settings row can go. Settings also shows Invites when there are any |
| Leaderboard tab | `/leaderboard`, from home's Top Players and Top Decks |
| Invite count on the Pods tab | On the Pod tab |

`PlayEntry.tsx` exports `usePlayEntry(): { onPlay, sheet }`; the tabs layout puts `onPlay` on the disc and mounts `sheet`. The Play team replaces what is inside and keeps that shape.

## Settings

`/me/settings`, reached from the sliders button in Me's header: Theme (System, Night, Day), Edit profile, Pods, Invites (when there are any), Unsynced games, Export data, Privacy, Terms, Version, Sign out, Delete account. Today's Me screen still has its own Export, Sign Out, Delete, Privacy, Terms and version until the Me team rebuilds it; they can go from there then.

## Shared components

Same exports and props as before, so the screens that import them compile unchanged. Each is now a thin layer over the kit and follows night and day. New screens use the kit directly.

| Component | Now |
|---|---|
| `components/ui.tsx` `Screen` | Kit `Screen` with the old padding and gap between children. No top inset under a header |
| `AppText` | Kit `Text`: `title` is `displayL`, `heading` `displayS`, `body` `body`, `muted` `bodyS` in the secondary colour, `label` `label` (no capitals). A `fontWeight` passed in `style` becomes the Archivo cut of that weight |
| `Card` | A surface panel, radius 14, no border of its own |
| `Button` | Kit `Button`; `loading` is the kit's |
| `Loading`, `EmptyState` | A themed spinner; a quiet centred line |
| `PlayerAvatar` | Kit `Avatar`: the photo, else the initial in a ring. The `avatar` letter is no longer drawn. Only a real address is tried as a picture |
| `ColorPips` | Kit `ManaPips`: the mana symbols |
| `CommanderArt` | Kit `Art` with the deck's colours as a bar along the bottom, in the room the old framed picture took. No gradient frame; a deck icon when there is no art |
| `TierBadge` | A chip with the rarity gem and the letter; `compact` is the gem in a square |
| `SeasonBadgeChips` | Small chips: the placing's gem (a bolt for peak Elo) and "S1" or "F" |
| `EloChange` | Kit `EloDelta`: "+14", "−7" in the gain and loss colours. No arrow, no pill |
| `RankBadge` | A disc in mythic, rare or uncommon for 1 to 3 |
| `Sheet` | Kit `Sheet` (`visible` maps to `open`). No X: it closes on a tap outside, a drag down and back |
| `TextField` | Kit `TextField`, or `Input` when there is no label |
| `SegmentedControl` | Kit `Segmented` |
| `SeasonSelector` | A chip ("S1", "All") that opens the seasons in a sheet |
| `ListRow`, `CountBadge` | Kit `Row`; an accent count |
| `Section`, `ErrorState` | Kit `SectionHead` over a panel; a line and a small Retry |
| `LiveChip` | A small accent chip |
| `components/charts/*` | Colours from `useChartColors()` (line in the text colour, emphasis in the accent), labels in Archivo through Skia's `useFont` |
| `features/manage/parts.tsx` | `FormScroll` themed; `HeaderIconButton` a kit `IconButton` (plus, pencil and share come from the icon set); `PillButton` a small kit `Button`; `Chip` a kit `Chip` |
| `features/stats/StatsScroll.tsx` | Themed scroll |
| `components/VersionGate.tsx` | "Update required" and an Update button to the store |

Three things to know:

- **`manageStyles` cannot follow the theme** (it is a StyleSheet). Its `name`, `sub` and `divider` are the night colours whatever the theme is, so they vanish on a day panel. `useManageStyles()` in the same file gives the themed ones; better, use the kit's `Row`.
- **Day mode on a screen that has not moved** is a mix: themed panels and chips with that screen's own night-only colours on top. That is expected until the screen is rebuilt; do not patch it.
- **Chart legends.** `TrendsTab` draws its legend keys in the old purple and grey; the chart's columns are now the accent and `lineStrong`. Use `useChartColors().emphasis` and `.muted` when you touch it.

## Where shared things live

| Thing | Where |
|---|---|
| Kit components, `Icon`, `showToast`, `PageStack` | `ui/` (import from `@/ui`), `ui/README.md` |
| Theme, `makeStyles`, `useTheme()` | `theme/` (import from `@/theme`), tokens in `@podpal/tokens` |
| Layouts (root, tabs, each tab's stack) | `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/(tabs)/{(pod),stats,events,me}/_layout.tsx` |
| The disc's entry, settings, unsynced games | `components/shell/` |
| Old shared components | `components/ui.tsx`, `components/display/`, `components/charts/`, `features/manage/parts.tsx`, `features/stats/StatsScroll.tsx` |
| Session, API client, offline queue | `lib/` |
| Season selection, pull to refresh, match enrichment | `features/stats/{season,usePullToRefresh,useMatchEnrichment}.ts` |
| Pending counts, endpoint invalidation | `features/manage/queries.ts` |
| Pure helpers (story, badges, pulse timeline, seat geometry) | `@podpal/core` |
| Redirects from old addresses | `apps/mobile/app.json`, the `expo-router` plugin |

## Who owns what now

Starting from the list in `docs/plans/2026-12-06-design-v2-app-inventory/mobile.md`, with this phase's moves. New files are in bold.

| Area | Files |
|---|---|
| (a) Home, pod | `app/(tabs)/(pod)/{index,pods,invites}.tsx`, `app/(tabs)/(pod)/pod/new.tsx`, `app/(tabs)/(pod)/pod/[podId]/{index,edit,invite}.tsx`, **`app/welcome.tsx`**; `features/stats/{SeasonBanner,StatsCards}.tsx`, `features/events/EventsHomeEntry.tsx`, `features/dynamics/DynamicsLink.tsx`, `features/manage/podSwitch.ts`, `features/manage/pods/{InviteList.tsx,podMutations.ts}`; `tools/v2-check/routes-native/home.json` |
| (b) Stats | `app/(tabs)/stats/index.tsx`, **`app/deck/[deckId]/index.tsx`**; `features/dynamics/{DynamicsScreen,TrendsTab,DecksTab,CombatTab,RelationshipsTab,InsightsTab,MatchupMatrix,PlayCalendar,parts}.tsx`, `features/dynamics/shape.ts`; `tools/v2-check/routes-native/stats.json` |
| (c) Me | `app/(tabs)/me/{index,profile}.tsx`, `app/(tabs)/me/decks/{index,new}.tsx`, `app/deck/[deckId]/edit.tsx`, `app/(tabs)/(pod)/leaderboard.tsx`, `app/(tabs)/(pod)/players/[playerId].tsx`, `app/(tabs)/(pod)/seasons.tsx`, **`app/recap/[season].tsx`**; `features/stats/{Badges,LeaderboardCards}.tsx`, `features/manage/exportAccount.ts`, `features/manage/decks/{DeckForm,CommanderSearch,ArtSelector,PendingDecks}.tsx`, `features/manage/decks/{deckLogic,deckMutations}.ts`; `tools/v2-check/routes-native/me.json` |
| (d) Games, events | `app/(tabs)/(pod)/games/index.tsx`, `app/games/[matchId].tsx`, `app/(tabs)/events/{index,new}.tsx`, `app/(tabs)/events/[eventId]/index.tsx`, `app/event-match/[eventId]/[podIndex].tsx`; `features/stats/MatchCard.tsx`, `features/events/**` as in the inventory; `tools/v2-check/routes-native/games.json` |
| (e) Play | `app/login.tsx`, `app/tracker/{_layout,index}.tsx`, **`components/shell/PlayEntry.tsx`**; `features/tracker/**` as in the inventory (the live game's files fenced); `tools/v2-check/routes-native/play.json` |
| Shared (lead only) | `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, **`app/(tabs)/{(pod),stats,events,me}/_layout.tsx`**, **`app/(tabs)/me/settings.tsx`**, `app/kit.tsx`; `ui/**`, `theme/**`; `components/{ui,VersionGate}.tsx`, `components/display/*`, `components/charts/*`, **`components/shell/{SettingsScreen,UnsyncedGames}.tsx`**; `lib/**`; `features/manage/{apiError,confirm,queries,validation,pickImage,imageEncoding}.ts`, `features/manage/parts.tsx`, `features/stats/{season,format,usePullToRefresh,useMatchEnrichment}.ts`, `features/stats/StatsScroll.tsx`, `features/tracker/queue/*`; `apps/mobile/app.json`, `apps/mobile/metro.config.js` |

Deleted: `app/(tabs)/track.tsx` and the four group layouts `app/{(stats),(dynamics),(manage),(events)}/_layout.tsx`. `app/_layout.tsx` goes to the Play team for the loading screen when the lead says so.

Cross-area imports that remain: home imports `LeaderboardCards` (me) and `MatchCard` (games); `EventMatchSession` (games) embeds the tracker's assignment, game and winner steps (play); Settings imports `shareAccountExport` (me); the disc's entry reads `features/tracker/savedMatch` (play).

## For particular teams

- **Home.** Home's header: the pod's name to `/pods` (or a sheet of your own), the avatar to `/me`. Home draws its own top (`headerShown: false` is already set for it in the Pod layout). A player with no pod needs a way to pods, invites and Quick game: `/welcome` has them. Stop importing `LeaderboardCards` and `MatchCard`.
- **Me.** The sliders button into settings is in the Me layout (`app/(tabs)/me/_layout.tsx`, the header's right side). When you draw your own top, switch the header off in the screen and put `<IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" />` in your `TopBar`; tell the lead so the layout's copy goes. Point deck tiles at `/deck/[deckId]` and the Seasons page at `/recap/[season]`.
- **Stats.** The Stats tab's title still reads "Pod Dynamics" (set in `app/(tabs)/stats/index.tsx`). The deck page is above the tabs: draw an `ArtHero` and switch the header off.
- **Games and events.** `/games` keeps the bar; `/games/[matchId]` does not. An event table's match is `/event-match/[eventId]/[podIndex]`.
- **Play.** The disc's entry is `components/shell/PlayEntry.tsx`. The tracker's own layout and the live game were not touched.

## Check harness

- **Route tables.** `tools/v2-check/routes-native/*.json` still name the old addresses. They keep working through the redirects, but should be moved: `games` to `/games`, `match` to `/games/{match:1}`, `stats*` to `/stats`, `profile-decks` to `/me/decks`, `add-deck` to `/me/decks/new`, `recap` to `/recap/0`. The tables are the lead's; a `shell.json` for settings, the disc's sheet and the placeholders would match the web's.
- **After a change to `app.json`** export once with `--clear` (`npx expo export -p web --clear …`). Metro keeps the app config it bundled, so a plain export, and `stack.sh native`, carry the old one.
- **A step that presses the disc** needs a `{ "wait": 1000 }` after it: the disc reads the saved game from the device's store before it moves, and the held clock shoots too early otherwise.
- **`native-preview.md`** still describes the system tab bar's stand-in (the pill bar across the top) and a Track tab. Both are gone: the preview now draws the real bar.

## Not checked on a device

The browser preview draws the same components, but these need an Android and an iOS device before they are trusted:

- The tab bar and the header against real safe areas, and the disc's touch area where it stands above the bar.
- Swipe back and the hardware back button across the tabs and the pages above them.
- The bar stepping aside for the keyboard.
- A link from outside the app (`podpal://games/…`) landing with the tabs under it.
- The Update button on the version gate (Play Store by application id; the App Store is looked up by bundle id because the listing's number is not in the app).
- Chart labels in Archivo on a device.
