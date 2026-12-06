# Web (apps/web) vs v2 mocks

Paths are relative to `/home/nturner/mtg_leaderboard-v2/apps/web/src/` (`c/` = `components/`, `p/` = `pages/`); `packages/…` and `backend/…` are from `/home/nturner/mtg_leaderboard-v2/`. Mocks: `/home/nturner/mtg_leaderboard-design/docs/design/v2/screens/<name>.html`.

## 1. Routes (`main.tsx:62-108`) and surfaces

| Route | Component |
|---|---|
| `/login`; `/privacy`, `/terms` | `p/Login.tsx`; `p/Legal.tsx` (no shell) |
| `/match-tracker` | `p/MatchTracker.tsx` (no shell, guest ok) |
| `/event/:eventId/match/:podIndex` | `p/EventMatchTracker.tsx` (no shell) |
| `/event/:eventId/live` | `p/EventLiveView.tsx` (no shell, public) |
| `/` | `p/Dashboard.tsx` |
| `/matches`, `/matches/:matchId` | `p/MatchHistory.tsx`, `c/MatchDetail.tsx` |
| `/leaderboard`, `/seasons`, `/pod-dynamics` | `c/Leaderboard.tsx`, `p/Seasons.tsx`, `p/PodDynamics.tsx` |
| `/events`, `/event/create`, `/event/:eventId` | `p/EventsList.tsx`, `p/EventCreate.tsx`, `p/EventDashboard.tsx` |
| `/players/:playerId` | `c/PlayerDetail.tsx` (own profile and others) |
| `/admin`; `*` | `c/AdminPanel.tsx`; `p/NotFound.tsx` |

No route exists for a pod page, deck page or add deck.

| Surface | File | Opened at |
|---|---|---|
| Pod drawer (switch, invites `:135`, create, manage) | `c/PodDrawer.tsx` | `c/MainLayout.tsx:280` |
| Pod management; create pod | `c/PodManagementModal.tsx`; `c/CreatePodModal.tsx` | `MainLayout:425`; `:415` |
| Pod invites modal | `c/PodInvitesModal.tsx` | mounted `MainLayout:420`, never opened |
| Match form | `c/MatchForm.tsx` | `MainLayout:337` (desktop), `c/ProfileDropdown.tsx:56`, admin |
| Sync queue | `c/SyncQueue.tsx` | `MainLayout:362`, `c/RecentMatches.tsx:388` |
| Install, update prompts | `c/InstallPrompt.tsx`, `c/UpdatePrompt.tsx` | `MainLayout:232-233` |
| Season recap | `c/SeasonRecapModal.tsx` | `c/SeasonRecapPrompt.tsx`, `p/Seasons.tsx:242` |
| Profile edit; deck form; deck page | `c/ProfileEditModal.tsx`; `c/DeckForm.tsx`, `c/ArtSelectorModal.tsx`; `c/DecklistModal.tsx`, `c/DeckStatsPanels.tsx` | `c/PlayerDetail.tsx:772`, `:743`, `:761` |
| Badge drawers | `c/SeasonBadges.tsx:60`, `c/EventBadges.tsx:108` | `PlayerDetail:440` |
| Tracker overlays | resume modal `p/MatchTracker.tsx:419`, `ExitConfirmModal`, `LandscapePrompt`, `smash-select/*`, `c/QuickDeckForm.tsx` | tracker |

## 2. Mock by mock

| Mock | Web today | Today, not in mock | In mock, not today |
|---|---|---|---|
| home | `p/Dashboard.tsx:202-266`, `c/StatsCards.tsx`, `c/SeasonBanner.tsx`, `c/TopPlayers.tsx`, `c/TopDecks.tsx`, `c/RecentMatches.tsx`; header `MainLayout:273-376` | Elo Leader card (`StatsCards:336`), tier badges, Hall of Fame button, active-event banner (`Dashboard:207-244`), offline banners (`MainLayout:236-271`) | Pod-name header with season bar; podium, ranks 4-5; Last game; game rows; deck tiles; Events strip; one-card pulse with count-up (today a CSS marquee, `index.css:464-520`) |
| home-day | same | | Day theme: none exists (dark hard-coded, `index.css:24-32`) |
| welcome | `c/NoPodPlaceholder.tsx:21-66` | Heading, three feature cards, invite hint | Invite-code field (no API), Quick game |
| pod | `c/PodDrawer.tsx`, `c/PodManagementModal.tsx:288-641` | Description, email/player-search invite, promote/demote/remove/leave | Page: member grid, player and game counts, invite code + Share (`backend/app/routers/pods.py` invites by email or player only) |
| leaderboard | `c/Leaderboard.tsx:74-100`, `c/PlayerLeaderboard.tsx`, `c/leaderboard/PlayerLeaderboardCard.tsx` | Tier badges, stat micro-grid, desktop table | Elo delta per row, unranked avatar strip |
| leaderboard-decks | `c/DeckLeaderboard.tsx`, `c/leaderboard/DeckLeaderboardCard.tsx` | Tiers, rank badges, 9-column table | Deck tiles: owner, win rate, record |
| player | `c/PlayerDetail.tsx` | Stat list `:384-425`, Kingmaker panel `:447-505`, archetype `:359-365`, badges | Art banner, "You vs X" bar (`podDynamicsApi.getMatchups`), deck tile row |
| match | `c/MatchDetail.tsx:153-250` | Icon tiles, Winner/Participant cards, kill chips | Art hero, Elo with delta, "How it went" (fields exist, `packages/core/src/types/match.ts:25-51`), more menu |
| games | `p/MatchHistory.tsx:124-145`, `c/RecentMatches.tsx` | Back button, placement cards per match | Count, filter chips, week groups, compact rows |
| seasons | `p/Seasons.tsx:72-245` | Past-season podium, Top Decks, peak Elo | Progress bar, champion art card |
| recap | `c/SeasonRecapModal.tsx:96-215` | Record and win-rate tiles, badges earned, Champion row | Full-bleed art, Share |
| profile | `PlayerDetail:319-740`, `c/ProfileEditModal.tsx` | Sidebar, Losses, Active decks, favourite colour and identity, Player Dynamics, deck menu `:578-597`, `c/PendingDeckReview.tsx` | Four figures, pod name, sliders button, Decks/Games/Rivals segments |
| profile-badge | `c/SeasonBadges.tsx:31-135`, `c/EventBadges.tsx:31-180` | Two separate drawers, emoji medals | One shelf with "All N", coin, standings link in the sheet |
| profile-decks | `PlayerDetail:520-738` | Games and Wins columns, `c/SeasonBadgeChips.tsx`, disabled styling | Card-ratio tile, identity bar, bracket chip (today only from per-deck `decklistApi.bracket`), Add deck tile |
| profile-day | same | | Day theme |
| add-deck | `c/DeckForm.tsx:122-320`, `c/CommanderAutocomplete.tsx`, `c/ArtSelectorModal.tsx` | Deck name input `:165`, Change Art, disabled toggle, admin player select | Sheet; decklist link in the same step (today `DecklistModal:377-407`) |
| deck | `c/DecklistModal.tsx:336-553`, `c/DeckStatsPanels.tsx:103-175` | Mana cost and production pies, Total, Nonland | Routed page, art hero, Games/Win rate/Record/Bracket figures |
| deck-list | `DecklistModal:470-503` | Text list, Group/Sort selects, source line, Shown/Hidden/Refresh/Unlink `:408-437` | Card image grid, Share |
| deck-bracket | `DeckStatsPanels:187-240` | Three badge boxes, name accordions | 1-5 bar, card grids per reason |
| stats | `p/PodDynamics.tsx:71-167`, `c/pod-dynamics/TrendsTab.tsx` | Balance tile and modal `:171`, four personal tiles (`TrendsTab:93-139`), first-player panel, form modal | Text tabs; Relationships renamed Rivals |
| stats-decks | `c/pod-dynamics/DecksTab.tsx`, `CommanderTierList.tsx`, `ColorPerformance.tsx` | Tier detail rows, colour win rates | Art-only tier rows, colours-played bar |
| stats-combat | `c/pod-dynamics/CombatTab.tsx:79-233`, `KillLeaderboard.tsx`, `ScoopShame.tsx`, `HuntingAsymmetry.tsx` | Summary tiles, archetypes and modal, scoops, hunting pairs | "Mostly <name>" per player |
| stats-rivals | `c/pod-dynamics/RelationshipsTab.tsx`, `MatchupMatrix.tsx`, `GamesTogetherStats.tsx` | Games-together stats | Head-to-head bars |
| events-list | `p/EventsList.tsx:85-170` | Trophy title, type and status chips | Art collage, date block, avatar stack, champion line |
| event | `p/EventDashboard.tsx` (Setup `:108`, Active `:274`, Completed `:780`, Cancelled `:1072`) | Setup card, Start Match and admin actions `:598-697`, previous rounds | Round segments, art pod tiles, Share |
| setup | `c/match-tracker/GameSetup.tsx:33-140` | Life stepper, gradient title | Other life, Facing (`packages/core/src/types/game.ts:1` has only `'table'`), table preview, Same table |
| winner | `c/match-tracker/WinnerScreen.tsx:28-122` | Trophy card, Duration and Players tiles, alt-win toggle `:75-93` (events) | Art hero, placings list; "Save and rematch" is today's Play Again (`p/MatchTracker.tsx:295`) |
| loading | `c/LoadingScreen.tsx:5-30` | Spinner ring, tagline | Knot bloom, wordmark, bar |
| login | `p/Login.tsx:84-176`, `p/Login.css` | Subtitle `:103`, Dev Login `:130`, Continue Offline `:147`, Privacy/Terms `:175` | Art wall |

## 3. Web screens with no mock

Seat assignment (`c/match-tracker/PlayerAssignment.tsx`, `smash-select/*`, `c/QuickDeckForm.tsx`); live game (`ActiveGame.tsx`); `p/EventCreate.tsx`; `p/EventLiveView.tsx` with `c/events/Cinematic*`; `p/EventMatchTracker.tsx`; `c/AdminPanel.tsx` with its lists and forms; `c/MatchForm.tsx`, `c/EditMatchForm.tsx`; `p/Legal.tsx`; `p/NotFound.tsx`; pod switcher and invites (`PodDrawer`); `c/ProfileEditModal.tsx`; `c/PendingDeckReview.tsx`; `c/SyncQueue.tsx`; Stats Insights tab; deck History tab; `ExitConfirmModal`, `LandscapePrompt`, resume modal.

Unused today: `App.css` (imported nowhere), `c/PodInviteBanner.*`, `c/PodSelector.*`, `c/events/TVShuffleAnimation.tsx`, `c/match-tracker/{DeckWheelSelector,GameConfig,LifeInputModal}.tsx`.

## 4. Navigation shell

| | Today (`c/MainLayout.tsx`) | v2 |
|---|---|---|
| Header | `:273-376`, every MainLayout route: pod avatar, "Pod Pal", pod name (opens drawer); desktop buttons `:307-359`; `ProfileDropdown` | Home only: logo, pod name, season bar, avatar. It moves into `p/Dashboard.tsx`; other pages carry their own title |
| Bottom bar | `:450-529`, `max-md` only: Stats, Home, Play, Events, Profile (last two hidden for guests) | Pod, Stats, disc, Events, Me. Pod is lit on leaderboard, player, games, seasons, pod. No bar on match, deck, recap, add-deck, welcome, setup, winner, login, loading |
| Play | Gradient tab calling `handlePlayClick` `:120-132` (resumes `mtg_active_event_match`, else `/match-tracker`); disabled with a toast when signed in without a pod `:477-493` | Raised orange disc, d20 |

No v2 place yet for Record Match, Leaderboard, Seasons, Admin and Logout (`ProfileDropdown` is mobile's only route to them), the sync-queue entry, or the desktop nav.

## 5. Styling

| Fact | Detail |
|---|---|
| `index.css` (3995 lines) | `1-33` base. `35-2969` `@layer components`: tiers `45-98`, leaderboard cards `100-237`, gradient utilities `251-288`, animations `349-425`, dashboard stat cards `426-538`, header and safe areas `539-596`, toggles/buttons/tabs/badges `597-780`, admin tables `781-892`, tracker `893-2823`, page transitions `2824-2862`, tracker icon fixes `2863-2969`. Unlayered: smash-select `2971-3539`, quick deck form `3540-3623`, dice `3624-3838`, reduced motion `3839-3858`, mobile-landscape shell overrides `3859-3995` |
| Live-game fence | `c/match-tracker/ActiveGame.tsx`, `usePressAndHold.ts`, `index.css:893-2823`, `2863-2969`, `3624-3838`, `packages/core/src/utils/seatColors.ts`. `PlayerAssignment` shares `.players-grid`, `.player-slot`, `.floating-menu-btn`, `.radial-menu` |
| Other CSS | `App.css`, 847 lines, dead. 13 component files, 3213 lines |
| Tokens | No `@theme`; web never imports `@podpal/tokens`. 2040 arbitrary-hex utilities (56 colours) |
| Icons | lucide: 28 files, 56 icons (13 files in `c/pod-dynamics`, 3 in `c/match-tracker`, 12 elsewhere). tabler: 8 files, 27 icons (`p/Event*` ×4, `p/Dashboard.tsx`, `c/StatsCards.tsx`, `c/ArtSelectorModal.tsx`, `c/events/SetPicker.tsx`) |
| Fonts | `../index.html`: Chakra Petch and JetBrains Mono from Google Fonts (used only by `p/EventLiveView.tsx` and `c/events/Cinematic*`), mana-font from jsDelivr. Body is the system stack. Theme colour `#667eea` in `../index.html:10`, `../vite.config.ts:19`, `../public/manifest.json:8` |

Brand colours, tsx/css:

| Directory | `#667eea` | `#764ba2` | `#33D9B2` | gradient classes, `linear-gradient(` |
|---|---|---|---|---|
| `pages` | 90/1 | 11/1 | 5/0 | 29/3 |
| `components` top level | 121/32 | 12/13 | 13/0 | 84/20 |
| `c/match-tracker` | 25/0 | 8/0 | 0 | 22/0 |
| `c/pod-dynamics` | 48/0 | 4/0 | 40/0 | 3/0 |
| `c/events` | 25/1 | 1/0 | 0 | 7/1 |
| `c/leaderboard` | 0 | 0 | 2/0 | 3/0 |
| `index.css`; `App.css` | 26; 17 | 11; 3 | 5; 0 | 58; 7 |

Emoji as icons (lines; files under `c/` unless `p/`):
- Shell, pod: `MainLayout` 154, 268, 313-357, 487; `ProfileDropdown` 86-154; `PodDrawer` 97, 116; `PodInvitesModal` 54-108; `CreatePodModal` 104; `NoPodPlaceholder` 31-43
- Home, leaderboard: `TopDecks` 80, 133, 194; `TopPlayers` 85; `RecentMatches` 138, 530; `SeasonBanner` 43; `Leaderboard` 84, 90; `PlayerLeaderboard` 46; `DeckLeaderboard` 36, 131; `leaderboard/RankBadgeOverlay` 8-20; `leaderboard/DeckLeaderboardCard` 58
- Me: `PlayerDetail` 304, 359-365, 436-462, 538, 578-597, 670-689; `EventBadges` 8-20; `SeasonBadgeChips` 11; `ProfileEditModal` 192, 237; `DeckForm` 150, 261; `DecklistModal` 370; `PendingDeckReview` 28; `p/Seasons` 118, 217
- Stats: `pod-dynamics/CombatTab` 169-229; `KillLeaderboard` 5-11; `MatchupMatrix` 153
- Play: `match-tracker/WinnerScreen` 35-116; `GameSetup` 50; `smash-select/DeckTile` 39; `SmashDeckSelect` 113; `QuickDeckForm` 94-214; `p/MatchTracker` 125-260; `p/Login` 171; `ActiveGame` 949, 1006 (fenced)
- Events, admin: `p/EventLiveView` 766, 889; `p/EventMatchTracker` 390, 402; `events/CinematicClosing` 114, 222; `AdminPanel` 296-342; `MatchForm` 169, 181; `EditMatchForm` 191; `p/NotFound` 24

## 6. Tests and lint

- `apps/web` has no vitest, no `test` script and no test files. Root `npm test` runs only `packages/core` (vitest).
- ESLint 9 flat config (`apps/web/eslint.config.js`), run today: 71 errors, 35 warnings in 46 files. 45 are `no-explicit-any`, 31 `exhaustive-deps`; 14 come from `dev-dist/workbox-*.js`, which is not ignored.
- Typecheck (`tsc -b`) not run.

## Proposed ownership

| Area | Files |
|---|---|
| (a) Home, pod | `p/Dashboard.tsx`; `c/`: `StatsCards.tsx`, `SeasonBanner.tsx`, `TopPlayers.tsx`, `TopDecks.tsx`, `NoPodPlaceholder.{tsx,css}`, `PodDrawer.{tsx,css}`, `PodManagementModal.{tsx,css}`, `CreatePodModal.{tsx,css}`, `PodInvitesModal.{tsx,css}`, `PodInviteBanner.{tsx,css}`, `PodSelector.{tsx,css}`, `PlayerAutocomplete.{tsx,css}` |
| (b) Stats | `p/PodDynamics.tsx`; `c/pod-dynamics/*` (18); `c/DecklistModal.tsx`, `c/DeckStatsPanels.tsx` |
| (c) Me | `p/Seasons.tsx`; `c/`: `PlayerDetail.tsx`, `ProfileEditModal.tsx`, `SeasonBadges.tsx`, `EventBadges.tsx`, `PendingDeckReview.tsx`, `DeckForm.tsx`, `ArtSelectorModal.tsx`, `SeasonRecapModal.tsx`, `SeasonRecapPrompt.tsx`, `Leaderboard.tsx`, `PlayerLeaderboard.tsx`, `DeckLeaderboard.tsx`, `leaderboard/*` (5), `AdminPanel.tsx`, `PlayerList.tsx`, `PlayerForm.tsx`, `DeckList.tsx`, `MatchList.tsx`, `PodsList.tsx`, `EditMatchForm.tsx` |
| (d) Games, events | `p/MatchHistory.tsx`, `p/EventsList.tsx`, `p/EventCreate.tsx`, `p/EventDashboard.tsx`, `p/EventLiveView.tsx`; `c/MatchDetail.tsx`, `c/RecentMatches.tsx`, `c/MatchForm.tsx`, `c/events/*` (10) |
| (e) Play | `p/MatchTracker.tsx`, `p/EventMatchTracker.tsx`, `p/Login.tsx`, `p/Login.css`, `p/Legal.tsx`, `p/NotFound.tsx`; `c/match-tracker/**` (18; `ActiveGame.tsx` fenced); `c/QuickDeckForm.tsx`, `c/LandscapePrompt.{tsx,css}`, `c/LoadingScreen.tsx`, `c/InstallPrompt.tsx`, `c/UpdatePrompt.tsx`, `c/SyncQueue.tsx` |
| Shared (lead only) | `c/`: `MainLayout.tsx`, `ProfileDropdown.{tsx,css}`, `PageTransition.tsx`, `RequireAuth.tsx`, `PlayerAvatar.tsx`, `PodAvatar.tsx`, `ColorPips.tsx`, `TierBadge.tsx`, `SeasonSelector.tsx`, `SeasonBadgeChips.tsx`, `CommanderAutocomplete.tsx`. Also `main.tsx`, `index.css`, `App.css`, `contexts/`, `hooks/`, `services/`, `utils/`, `types/`, `../index.html`, `../vite.config.ts`, `../public/manifest.json` |

All 128 files under `components/` and `pages/` appear once. Cross-area imports to settle first:
- `c/RecentMatches.tsx` (d) is rendered by `p/Dashboard.tsx` (a) and carries the pending-sync cards.
- `c/MatchForm.tsx` (d) is mounted by `MainLayout` and `AdminPanel` (c).
- `c/DecklistModal.tsx` (b) and `c/DeckForm.tsx` (c) open from `PlayerDetail` (c); the deck page and add-deck sheet need routes in `main.tsx`.

Needs a decision: invite codes (welcome, pod) have no backend; the add-deck mock has no deck-name field; the profile tile's bracket chip needs a per-deck call or a new field.
