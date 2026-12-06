# PodPal v2 ("Command Zone", Graphite) in the apps

**Date:** 2026-12-06
**Status:** Approved design, in build
**Branch:** `design-v2-app` (from `mobile-phase1`, with `main` merged in for decklists, deck stats and bracket)
**Design source:** branch `design/v2-system`, `docs/design/v2/` (`index.html` is the spec; `tokens.v2.ts`, `tokens.css`, `kit.css`, `icons.js`, `screens/*.html`, `after/*`)
**Inventory:** `docs/plans/2026-12-06-design-v2-app-inventory/{web,mobile,data,expo}.md` (screen-by-screen tables, file ownership, API fields, Expo SDK 58 facts)

## Goal

Build the approved v2 design system into the PWA (`apps/web`), Android and iOS (`apps/mobile`), on one shared token package. Every feature that works today keeps working: offline cache and sync, Quick Play, events, the tracker, Pod Dynamics, deck and pod management.

## Settled (not reopened here)

PodPal, one word, knot logo. Graphite with one orange accent; 1st mythic, 2nd rare, 3rd uncommon; mana colours for identity; no gradients except scrims over art; night and day. Eczar for names, titles and big numbers; Archivo for the rest, condensed for figures. Initials in a ring when there is no photo. Home header: logo, pod name (switches pods), season bar, avatar. Home stats strip glides one card at a time with count-up. Every number carries a word or a panel title. Bottom bar: Pod, Stats, raised orange d20 disc, Events, Me. Loading: the knot blooms, wordmark, orange bar. Game page: "How it went" from recorded facts only. Profile: badge shelf and badge sheet; bracket on tiles of decks with a list. New game: 2–6 players, 20/30/40/Other, Facing, live preview, Same table, Skip seats, Choose seats. The live game stays exactly as it is, plus Facing. Deck stats skip maybe boards and side boards.

## Decisions made while planning

| Topic | Decision | Why |
|---|---|---|
| Base branch | `main` merged into `design-v2-app` | `mobile-phase1` was 20 commits behind and had no decklist, deck stats or bracket, which the deck screens need |
| Tokens migration | `packages/tokens` becomes `tokens.v2.ts`. The v1 names stay exported as `legacy*` only until every screen has moved, then they are deleted | 84 native files import the old names; areas migrate in parallel |
| Live game | Its v1 colours, sizes and font are frozen in a tracker-local file before the tokens change. Web live-game CSS is fenced and untouched. Checked by pixel diff against `cdd719e` | "Stays exactly as it is" |
| Theme | Night and day. Preference is System, Night or Day, kept on the device (web local storage, native key-value store). Default System | No server field needed |
| Facing | `across`, `outward`, `oneway` on `MatchState`. One seat-geometry function in `packages/core` drives both the preview and the live game on both platforms. Across is today's layout, slot for slot | The preview always shows the table you will get |
| Same table | Last setup (players, decks, seats, life, facing) saved on the device when a game is saved; falls back to the pod's most recent match from the API | No backend change |
| Pulse strip | All seven cards from `GET /leaderboard/stats`. Pod balance bars from wins per player on `/leaderboard/players` | No backend change |
| Leaderboard sparklines | One `elo-history` request per listed player, cached | No backend change |
| Bracket on tiles | `/decks/{id}/decklist/bracket` for decks with `has_deck_stats`, cached | No backend change |
| Decklist types | Hand-written types in `packages/core`, shared by web and native | Decklist routes declare no response models |
| Badge sheet | Season and deck badges from `award.stats`; event badges from the event's standings | Already fetched or one cached request |
| Invite code | **Backend change.** `Pod.invite_code` (KTR-492 form). Pod admins read it (`GET /pods/{id}/invite-code`, the same rule as sending invites today); anyone signed in joins with it (`POST /pods/join`). Non-admin members see no code row or Invite tile. Tests in `backend/tests/test_invite_codes.py` | Welcome and pod mocks are built around a code; the API only invited by email or player |
| 2 players | Native setup offers 2 (web and backend already allow it) | Settled list says 2–6 |
| Sign-in | v2 look on the providers each platform has today (Google on web; Apple and dev login on native) | Native Google sign-in needs OAuth credentials |
| Navigation | Five destinations on both platforms. Leaderboard, seasons, games, player and pod pages hang off Pod. Record a game, admin, sign out, theme, unsynced games and legal links live in Me → settings | The header menu and Track tab go away |
| Screens without a mock | Take the kit and tokens with today's layout: seat assignment, event create, event live view and cinematics, admin, edit match, legal, not found, pod edit and invites, profile edit, pending decks, sync queue, Insights tab, deck History tab, version gate | |

## Screen map

Areas: (a) Home and pod, (b) Stats and deck page, (c) Me, (d) Games and events, (e) Play. Full "today vs mock" tables are in the inventory.

| Mock | Web today | Native today | Area |
|---|---|---|---|
| home, home-day, home-full, home-pulse | `pages/Dashboard`, `StatsCards`, `SeasonBanner`, `TopPlayers`, `TopDecks`, `RecentMatches` | `(tabs)/index`, `features/stats/{StatsCards,SeasonBanner}` | a |
| welcome | `NoPodPlaceholder` | none | a |
| pod | `PodDrawer`, `PodManagementModal` | `(manage)/pod/[podId]` | a |
| leaderboard, leaderboard-decks | `Leaderboard`, `PlayerLeaderboard`, `DeckLeaderboard` | `(tabs)/leaderboard`, `LeaderboardCards` | c |
| player | `PlayerDetail` | `(stats)/players/[playerId]` | c |
| profile, profile-day, profile-decks | `PlayerDetail` (own) | `(tabs)/me`, `(manage)/decks/index` | c |
| profile-badge | `SeasonBadges`, `EventBadges` | `features/stats/Badges` | c |
| add-deck | `DeckForm`, `CommanderAutocomplete` | `(manage)/decks/new`, `DeckForm` | c |
| seasons, recap | `pages/Seasons`, `SeasonRecapModal` | `(stats)/seasons`; recap missing | c |
| stats, stats-decks, stats-combat, stats-rivals | `pages/PodDynamics`, `pod-dynamics/*` | `features/dynamics/*` | b |
| deck, deck-list, deck-bracket | `DecklistModal`, `DeckStatsPanels` | none | b |
| games | `pages/MatchHistory`, `RecentMatches` | `(stats)/matches/index`, `MatchCard` | d |
| match | `MatchDetail` | `(stats)/matches/[matchId]` | d |
| events-list, event | `pages/EventsList`, `EventDashboard` | `features/events/{EventsList,dashboard/*}` | d |
| setup | `match-tracker/GameSetup` | `tracker/setup/SetupStep` | e |
| winner | `match-tracker/WinnerScreen` | `tracker/winner/WinnerStep` | e |
| loading | `LoadingScreen` | static splash only | e |
| login | `pages/Login` | `app/login` | e |

## Architecture

**Tokens (`packages/tokens`).** `src/index.ts` is `tokens.v2.ts`. `src/icons.ts` holds the icon set as structured SVG primitives so web and native draw from one source. `tokens.css` is generated from the TypeScript and checked by a test.

**Web.** `index.css` imports `tokens.css` and maps it into the Tailwind theme. `data-theme` on `<html>` switches night and day, set before first paint. Fonts are self-hosted woff2. The kit lives in `apps/web/src/ui/` with namespaced classes ported from `kit.css`. Legacy brand hexes and gradient utilities are removed area by area.

**Native.** `apps/mobile/src/theme/` gives `useTheme()` and `makeStyles()`. Fonts ship as static TTFs through expo-font. The kit lives in `apps/mobile/src/ui/`. The tab bar is a custom JS bar (`expo-router/js-tabs`) so the disc can rise out of it; each tab has its own stack.

**Shared logic (`packages/core`).** Seat geometry for Facing, pulse-strip timeline, count-up easing, initials, place-to-rarity, game story builder, badge shelf builder, decklist types. All pure and unit tested.

## Workstreams and order

1. **Foundation** (one agent, merged before anything else): tokens, CSS variables and Tailwind theme, native theme hook, fonts, icon components, live-game fence, the PodPal rename. Alongside it, on files nothing else touches: shared core helpers; the check harness (demo seed, local stack, Playwright shots, side-by-side sheets); the invite-code backend change.
2. **Components and shell** (two agents in parallel): the web kit and the native kit, each with its dev gallery, plus the five-destination shell, new route tree and settings screen.
3. **Screens** (five areas, up to four agents at a time), each on web and native: a, b, c, d, e as mapped above. Agents do not edit shared components; they ask the lead.
4. **Integrate** one area at a time: typecheck, tests, backend tests, web build, `expo lint`, `expo-doctor` after each merge.
5. **Check against the mocks**: Playwright shots of every web route at 390×844 (844×390 for new game, tracker, winner), night and day, beside `after/*.jpg`; Android on a local emulator; iOS by prebuild and bundle export (an EAS build needs a sign-in); PWA install, offline load, launch screen.
6. **Clean up**: delete `legacy*` token exports, unused icon libraries, dead CSS; report.

## File ownership

The per-area file lists for `apps/web/src` and `apps/mobile/src` are in the inventory (`web.md` "Proposed ownership", `mobile.md` "File ownership"). Shared files (kit, theme, shell, `main.tsx`, tab layouts, `services/`, `lib/`) belong to the lead between phases.

## Checks

- Unit: `npm test` (core, mobile, tokens), `pytest` in `backend/`.
- Static: `npm run typecheck`, `npx expo lint`, `npx expo-doctor`.
- Build: `npm run build:web`; `npx expo export` for Android and iOS; Android debug build on the emulator.
- Visual: side-by-side sheets against `after/*.jpg`; live game pixel diff against `cdd719e`.
