# Web shell: what the screen teams build inside

Phase 2.1, branch `v2/web-kit`. Read `apps/web/src/ui/README.md` for the kit itself. Paths below are under `apps/web/src/` unless they start with `tools/` or `docs/`.

## The shell

`components/MainLayout.tsx` wraps every signed-in page.

- **No header.** The brand header and the profile menu are gone. A page starts at the very top of the screen and draws its own title: begin it with a `TopBar` or an `ArtHero` from the kit. Home's header (logo, pod name, season line, avatar) is the home team's, inside `pages/Dashboard.tsx`.
- **One column.** The app is 560px wide at most (`--pp-column`), centred, at any screen width. The page has the 20px gutter each side (it was 12) and room for the bar below. Build phone-first with no breakpoints: the old screens' `md:` and `lg:` variants still fire on a wide window and squeeze desktop tables into the column.
- **Tab bar.** The kit `TabBar`, fixed under the column: Pod, Stats, the disc, Events, Me. A page never draws its own. Which tab a path lights and which paths have no bar is `shellPlace()` in `routes.ts`.
- **The disc** does what Play did: resumes the event game in `localStorage mtg_active_event_match`, otherwise opens the tracker. Signed in with no pod it is disabled, as before.
- **Counts.** Pending pod invites on Pod, pending deck reviews on Me.
- **Guests** get Pod, Stats, the disc and Me. Events keeps its place empty, as it was hidden before. Their Me is `/me/settings`, which replaces the guest profile menu.
- **Welcome.** Home for a signed-in player with no pod has no bar. The shell works this out from the pod context (signed in, pods loaded, no current pod), the same test `Dashboard` uses.
- **Banners** sit above the page, kit `Banner`: "You're offline", "N games unsynced" with Sync now (metered connections), "Offline mode" with Sign in (guests), all three on home only as before; "Update available" on every page. `components/UpdatePrompt.tsx` is no longer mounted.
- **Toasts.** `Toasts` from the kit is mounted in `main.tsx`: every toast has the kit look. Use `showToast('Game saved', { actionLabel: 'Undo', onAction })`. Old `toast(…, { position: 'top-center' })` calls still come out at the top; drop the position when you touch one.
- **Still mounted by the shell:** `InstallPrompt` (the pop-up card, unchanged), `SeasonRecapPrompt`, `MatchForm`, `SyncQueue`.
- **From a page:** `useShell()` in `components/MainLayout.context.ts` gives `{ recordGame, openUnsynced, unsynced }`. The window events `openMatchForm`, `openSyncQueue` and `refreshMatches` work as before.
- A page reached by a link starts scrolled to the top; back keeps the browser's place.

## Routes

`routes.ts` is the only place a path is written. Link with `routes.x()`; `main.tsx` mounts `paths.x`.

```tsx
import { routes, tabFrom, STATS_TABS } from '../routes';

navigate(routes.player(id));
<DeckTile to={routes.deck(deck.id)} />
<Row to={routes.stats('combat')} />
const tab = tabFrom(useLocation().search, STATS_TABS);   // 'trends' when the address names none
```

| Path | Builder | Renders | Tab | Bar | Team |
|---|---|---|---|---|---|
| `/` | `home()` | `pages/Dashboard` | Pod | yes (not on welcome) | home |
| `/pod` | `pod()` | `pages/PodPage` (placeholder) | Pod | yes | home |
| `/leaderboard`, `?tab=decks` | `leaderboard(tab?)` | `components/Leaderboard` | Pod | yes | me |
| `/players/:playerId` | `player(id)` | `components/PlayerDetail`; your own id goes to `/me` | Pod | yes | me |
| `/matches` | `matches()` | `pages/MatchHistory` | Pod | yes | games |
| `/matches/:matchId` | `match(id)` | `components/MatchDetail` | Pod | no | games |
| `/seasons` | `seasons()` | `pages/Seasons` | Pod | yes | me |
| `/seasons/:season/recap` | `seasonRecap(n)` | `pages/SeasonRecap` (placeholder) | Pod | no | me |
| `/stats`, `?tab=decks\|combat\|rivals\|insights` | `stats(tab?)` | `pages/PodDynamics` | Stats | yes | stats |
| `/decks/:deckId`, `?tab=stats\|power\|history` | `deck(id, tab?)` | `pages/DeckPage` | none | no | stats |
| `/stats/power`, `?deck=` | `power(deckId?)` | `pages/PowerRankings` | Stats | yes | stats |
| `/events` | `events()` | `pages/EventsList` | Events | yes | games |
| `/event/create` | `eventCreate()` | `pages/EventCreate` | Events | yes | games |
| `/event/:eventId` | `event(id)` | `pages/EventDashboard` | Events | yes | games |
| `/event/:eventId/live` | `eventLive(id)` | `pages/EventLiveView`, no shell, public | | | games |
| `/event/:eventId/match/:podIndex` | `eventMatch(id, i)` | `pages/EventMatchTracker`, no shell | | | play |
| `/events/nights/new` | `nightCreate()` | `pages/NightEdit` | Events | yes | nights |
| `/events/nights/:nightId` | `night(id)` | `pages/NightPage` | Events | yes | nights |
| `/events/nights/:nightId/edit` | `nightEdit(id)` | `pages/NightEdit` | Events | yes | nights |
| `/link/discord` | (from the Discord bot) | `pages/LinkDiscord` | | yes | nights |
| `/me` | `me()` | `pages/MePage` (placeholder) | Me | yes | me |
| `/me/settings` | `settings()` | `pages/Settings` | Me | yes | lead |
| `/match-tracker`, `?mode=quick` | `matchTracker()`, `quickPlay()` | `pages/MatchTracker`, no shell | | | play |
| `/login` | `login()` | `pages/Login`, no shell | | | play |
| `/privacy`, `/terms` | `privacy()`, `terms()` | `pages/Legal`, no shell | | | play |
| `/admin` | `admin()` | `components/AdminPanel` | Me | yes | me |
| `/kit` | | `pages/KitGallery`, dev builds only | | | lead |
| `/pod-dynamics` | | goes to `/stats`, keeping the query | | | |
| anything else | | `pages/NotFound` | none | yes | play |

Guests are sent home from `/pod`, `/decks/:deckId`, `/seasons/:season/recap`, `/admin`, `/event/create`, `/event/:eventId`, the game night pages and `/link/discord`, and from `/me` to `/me/settings`.

**Tabs in the address.** The first tab is the bare path; any other is `?tab=`. `LEADERBOARD_TABS`, `STATS_TABS` (`trends, decks, combat, rivals, insights`: Relationships is Rivals) and `DECK_TABS` (`list, stats, power, history`, from `@podpal/core`) are in `routes.ts`. Today's `Leaderboard`, `PodDynamics` and decklist modal still keep their tab in state: reading `?tab=` with `tabFrom` is each team's to wire.

**A new route** needs a line in `paths`, `routes` and `SHELL` in `routes.ts` and a `<Route>` in `main.tsx`: ask the lead.

## Placeholders

Each shows today's equivalent at the new address so nothing is lost. Its team replaces the file's contents.

| File | Team | Shows today | Becomes |
|---|---|---|---|
| `pages/PodPage.tsx` | home | What the pod drawer did, as kit rows: switch pod, accept or decline invites, New pod (`CreatePodModal`), Manage pod (`PodManagementModal`) | The pod page: members, counts, invite code (`podApi.getInviteCode`, `podApi.joinWithCode`) |
| `pages/MePage.tsx` | me | Today's `PlayerDetail` for the signed-in player, under a bar with the sliders button to settings | The profile |
| `pages/SeasonRecap.tsx` | me | `SeasonRecapModal` for `:season` (0 is the Founder's Season); close goes back | The full-bleed recap |
| `pages/DeckPage.tsx` | stats | `DecklistModal` for `:deckId`; close goes back, or to the owner's page when opened cold | The deck page with List, Stats, Bracket, History |

`MePage` mounts `PlayerDetail` in a `<Routes location="/me/<your id>">` of its own, because `PlayerDetail` reads whose page it is from the address. Inside it `useLocation()` returns that made-up address. The trick goes when the profile is rebuilt.

Nothing links to `/decks/:deckId` or `/seasons/:season/recap` yet: `PlayerDetail` still opens `DecklistModal` itself, and `Seasons` and `SeasonRecapPrompt` still open the modal. Point them at `routes.deck(id)` and `routes.seasonRecap(n)` when you rebuild them.

## Where the header and profile menu went

| It was | It is |
|---|---|
| Header: pod avatar and name, opening the pod drawer (switch, invites, create, manage) | `/pod`. Reached from Settings → Pods until home's header links to it; then the Settings row can go |
| Header: invite dot on the pod avatar | Count on the Pod tab |
| Header (desktop): Dynamics, Launchpad, Events | Stats, Pod and Events tabs |
| Header (desktop): Match Tracker | The disc |
| Header (desktop): Record Match; menu: Record Match | Settings → Record a game |
| Header (desktop): Seasons; menu: Hall of Fame | `/seasons`, from home's season banner |
| Header (desktop): Sync Queue with its count | Settings → Unsynced games, with the count; the pending cards on home still open it |
| Menu: Leaderboard | `/leaderboard`, from home's Top Players and Top Decks |
| Menu: Admin (superusers) | Settings → Admin |
| Menu: My Profile | Me tab |
| Menu: Logout | Settings → Sign out |
| Menu: Login with Google (guests) | "Offline mode" banner → Sign in; guest Settings → Sign in |
| Menu: pending decks badge on the avatar | Count on the Me tab |
| Menu: name, email | Me |
| Menu: version | Settings → Version |
| Bottom bar: Stats, Home, Play, Events, Profile | Stats, Pod, the disc, Events, Me |
| Update prompt (bottom bar) | "Update available" banner |
| Offline, metered and guest banners | The same three, as kit banners |
| Install prompt | Unchanged, and Settings → Install app when the browser can install |

Settings also has Theme (System, Night, Day), Edit profile (`ProfileEditModal`), Privacy and Terms.

## Shared components

Same props as before; the screens that import them compile unchanged. New screens use the kit directly.

| Component | Now |
|---|---|
| `PlayerAvatar`, `PodAvatar` | Kit `Avatar`: the photo, or the initial in a ring. `small` 40, `medium` 48, `large` 80. A pod with no picture shows its initial, not the logo |
| `ColorPips` | Kit `ManaPips` (the SVG symbols from `@podpal/tokens`) in the old centred block. `sm` 13, `md` 15, `lg` 18 |
| `TierBadge` | A kit `Chip` with the rarity gem and the letter. `compact` is the gem in a square, `icon-only` the gem alone |
| `SeasonBadgeChips` | Small chips: the placing's gem (a bolt for peak Elo) and "S1" or "F" |
| `SeasonSelector` | A chip ("S1", "All") that opens the seasons in a `Sheet`. `alignRight` does nothing now |
| `CommanderAutocomplete` | Kit `Input` with a search icon; matches as rows of art, name and pips. New optional `inline` lists them in the flow, as the add-deck sheet has it |
| `PageTransition` | A short fade and rise on the motion tokens when the path changes; nothing under reduced motion |
| `RequireAuth` | Unchanged |

The mana-font stylesheet stays in `index.html`: `StatsCards` (home), `DecklistModal` (stats), `pages/Login` and `match-tracker/PlayerAssignment` (play) and `pages/EventLiveView` (games) still use its `ms` classes. Whoever moves the last of them deletes the `<link>`.

## Where shared things live

| Thing | Where |
|---|---|
| Kit components, `Icon`, `showToast` | `ui/` (import from `../ui`), styles in `styles/kit.css` |
| Routes | `routes.ts` |
| Shell, `useShell()` | `components/MainLayout.tsx`, `components/MainLayout.context.ts` |
| Theme | `theme/` (`useTheme()`), tokens in `@podpal/tokens` |
| Area styles | `styles/{home,stats,me,games,play}.css` |
| API calls, offline queue | `services/` |
| Session, pods, season, pending decks | `contexts/` |
| Pure helpers (story, badges, pulse timeline, seat geometry) | `@podpal/core` |

## Area CSS

Each area has its own sheet, imported from `index.css` after the kit: `styles/home.css`, `stats.css`, `me.css`, `games.css`, `play.css`. Never edit `index.css` or `kit.css`.

```css
/* styles/home.css */
@layer components {
  .home-last-game { border-radius: var(--radius-md); background: var(--color-bg-surface); box-shadow: var(--elevation-1); }
}
```

- Keep everything inside the `@layer components` block, so a Tailwind utility on the element still wins.
- Prefix every class with the area's name (`home-`, `stats-`, `me-`, `games-`, `play-`).
- Token variables for every value. Do not write rules against `pp-` classes: pass `className` to the kit component.
- Reach for a sheet only when utilities and the kit do not cover it (a mosaic, a chart, a seat preview).

## Who owns what now

Starting from the table in the inventory (`docs/plans/2026-12-06-design-v2-app-inventory/web.md`), with this phase's changes.

| Area | Files |
|---|---|
| (a) Home, pod | `pages/Dashboard.tsx`, **`pages/PodPage.tsx`**, **`styles/home.css`**; `components/`: `StatsCards.tsx`, `SeasonBanner.tsx`, `TopPlayers.tsx`, `TopDecks.tsx`, `NoPodPlaceholder.{tsx,css}`, `PodManagementModal.{tsx,css}`, `CreatePodModal.{tsx,css}`, `PlayerAutocomplete.{tsx,css}`; no longer mounted, to reuse or delete: `PodDrawer.{tsx,css}`, `PodInvitesModal.{tsx,css}`, `PodInviteBanner.{tsx,css}`, `PodSelector.{tsx,css}`; `tools/v2-check/routes/home.json` |
| (b) Stats | `pages/PodDynamics.tsx`, **`pages/DeckPage.tsx`**, **`styles/stats.css`**; `components/pod-dynamics/*`, `components/DecklistModal.tsx`, `components/DeckStatsPanels.tsx`; `tools/v2-check/routes/stats.json` |
| (c) Me | `pages/Seasons.tsx`, **`pages/MePage.tsx`**, **`pages/SeasonRecap.tsx`**, **`styles/me.css`**; `components/`: `PlayerDetail.tsx`, `ProfileEditModal.tsx`, `SeasonBadges.tsx`, `EventBadges.tsx`, `PendingDeckReview.tsx`, `DeckForm.tsx`, `ArtSelectorModal.tsx`, `SeasonRecapModal.tsx`, `SeasonRecapPrompt.tsx`, `Leaderboard.tsx`, `PlayerLeaderboard.tsx`, `DeckLeaderboard.tsx`, `leaderboard/*`, `AdminPanel.tsx`, `PlayerList.tsx`, `PlayerForm.tsx`, `DeckList.tsx`, `MatchList.tsx`, `PodsList.tsx`, `EditMatchForm.tsx`; `tools/v2-check/routes/me.json` |
| (d) Games, events | `pages/MatchHistory.tsx`, `pages/EventsList.tsx`, `pages/EventCreate.tsx`, `pages/EventDashboard.tsx`, `pages/EventLiveView.tsx`, **`styles/games.css`**; `components/MatchDetail.tsx`, `components/RecentMatches.tsx`, `components/MatchForm.tsx`, `components/events/*`; `tools/v2-check/routes/games.json` |
| (e) Play | `pages/MatchTracker.tsx`, `pages/EventMatchTracker.tsx`, `pages/Login.tsx`, `pages/Login.css`, `pages/Legal.tsx`, `pages/NotFound.tsx`, **`styles/play.css`**; `components/match-tracker/**` (`ActiveGame.tsx` fenced), `components/QuickDeckForm.tsx`, `components/LandscapePrompt.{tsx,css}`, `components/LoadingScreen.tsx`, `components/InstallPrompt.tsx`, `components/SyncQueue.tsx`; no longer mounted, to delete: `components/UpdatePrompt.tsx`; `tools/v2-check/routes/play.json` |
| Shared (lead only) | `main.tsx`, **`routes.ts`**, `index.css`, `styles/kit.css`, `ui/**`, **`pages/Settings.tsx`**, `pages/KitGallery.tsx`, `components/`: `MainLayout.tsx`, **`MainLayout.context.ts`**, `PageTransition.tsx`, `RequireAuth.tsx`, `PlayerAvatar.tsx`, `PodAvatar.tsx`, `ColorPips.tsx`, `TierBadge.tsx`, `SeasonSelector.tsx`, `SeasonBadgeChips.tsx`, `CommanderAutocomplete.tsx`; `contexts/`, `hooks/`, `services/`, `theme/`, `utils/`, `types/`, `App.css` (dead), `../index.html`, `../vite.config.ts`, `../public/manifest.json`; `tools/v2-check/routes/shell.json` |

Deleted: `components/ProfileDropdown.{tsx,css}`.

Cross-area imports that remain: `RecentMatches` (games) is rendered by `Dashboard` (home); `MatchForm` and `SyncQueue` are mounted by the shell; `ProfileEditModal` (me) is opened by Settings; `CreatePodModal` and `PodManagementModal` (home) by `PodPage`; `DecklistModal` (stats) by `PlayerDetail` (me) and `DeckPage`; `SeasonRecapModal` (me) by `SeasonRecap`.

## For particular teams

- **Home.** The header: pod name to `routes.pod()` (or a sheet of your own), avatar to `routes.me()`. Welcome has no bar and no header, so it must carry what a signed-in player without a pod needs: pending invites (today's `NoPodPlaceholder` still points at the drawer that is gone; `/pod` lists them), the invite code, Quick game, and a way to sign out (`routes.settings()`).
- **Me.** The sliders button on the profile goes to `routes.settings()`. `SeasonSelector` is already the chip of the mock.
- **Stats.** `routes.deck(id, tab)` and `tabFrom(search, DECK_TABS)`.
- **Play.** `LoadingScreen` shows while the session is checked (`RequireAuth`). The tracker and sign-in are outside the shell.

## Cold loads

Opening `/leaderboard`, `/players/:id` or `/match-tracker` directly while signed in used to bounce to `/`. `PodContext` said "not loading, no pod" for the render between the session check finishing and its own effect starting the pod fetch, and those three pages redirect from an effect in exactly that render. `usePod().loading` now stays true until the signed-in player's pods are in. The pages' own redirects are untouched.

## Check harness

`tools/v2-check/routes/*.json` point at the real routes. No entry uses `via`, `pending` or `today` any more.

- `shell.json` is new: screens without a mock (settings, guest home and settings, the season sheet, invites and tab counts, admin, event create, the live view, legal, not found, the two redirects, the commander search). `compare.mjs` pairs them with "no mock".
- `pod` is `/pod`; `profile*` and `add-deck` are `/me`; `recap` is `/seasons/0/recap`; `stats*` are `/stats?tab=…`; `deck*` are `/decks/{deck:Extra Turns, Sorry}?tab=…`.
- The stats and deck entries, `leaderboard-decks` and `add-deck` still press today's buttons after loading, because today's screens ignore `?tab=`. Delete those `steps` when your screen reads the address.
