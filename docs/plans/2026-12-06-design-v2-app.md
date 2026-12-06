# PodPal v2 in the apps: plan

**Goal:** Build the v2 design system into the PWA, Android and iOS on branch `design-v2-app`.

**Design doc:** `docs/plans/2026-12-06-design-v2-app-design.md`
**Inventory:** `docs/plans/2026-12-06-design-v2-app-inventory/`
**Design source:** `~/mtg_leaderboard-design/docs/design/v2/`

Each task runs in its own worktree on a branch `v2/<name>` cut from `design-v2-app`. The lead merges back, one branch at a time, and runs the checks after each merge.

## Rules for every task

- UI copy: titles, labels, button words. No helper lines.
- No new guards or limits.
- No backend changes outside the invite-code task. Never read `backend/.env`.
- No push, deploy, OTA update or store submission.
- The live game looks and behaves exactly as it does at `cdd719e`.
- Shared files are the lead's. Ask instead of editing.

## Phase 1: Foundation

| Task | Branch | Scope |
|---|---|---|
| 1.1 Foundation | `v2/foundation` | `packages/tokens` (v2 tokens, icons, generated `tokens.css`, `legacy*` exports); web CSS variables, Tailwind theme, theme switch, fonts, `Icon`; native `useTheme`, fonts, `Icon`, live-game fence; PodPal rename |
| 1.2 Core helpers | `v2/core` | `packages/core`: seat geometry for Facing, pulse timeline, count-up, initials, place-to-rarity, game story, badge shelf, decklist types; tests |
| 1.3 Check harness | `v2/harness` | `backend/scripts/seed_v2_demo.py`, `tools/v2-check/` (local stack, Playwright shots, side-by-side sheets, pixel diff) |
| 1.4 Invite code | `v2/invite-code` | `Pod.invite_code`, read and join endpoints, tests |

Merge 1.1 first, then 1.2–1.4. Regenerate `packages/api-client`.

## Phase 2: Components and shell

| Task | Branch | Scope |
|---|---|---|
| 2.1 Web kit and shell | `v2/web-kit` | `apps/web/src/ui/`, kit gallery, `MainLayout` with the v2 bar, routes, settings page, shared components restyled |
| 2.2 Native kit and shell | `v2/native-kit` | `apps/mobile/src/ui/`, kit gallery, custom tab bar, route tree, settings screen, `components/*` restyled |

## Phase 3: Screens (web and native in each)

| Task | Branch | Scope |
|---|---|---|
| 3a Home and pod | `v2/home` | header, pulse strip, podium, last game, games, decks, events strip, pod page, welcome, pod switch, invites |
| 3b Stats | `v2/stats` | trends, decks, combat, rivals, insights; deck page with List, Stats, Bracket, History |
| 3c Me | `v2/me` | profile, badges, badge sheet, decks, add deck, player page, season recap, seasons, leaderboard, admin |
| 3d Games and events | `v2/games` | games list, game page with story, events list, event page, event create, live view, cinematics |
| 3e Play | `v2/play` | new game with Facing and preview, Same table, seat assignment, Facing in the live game, winner, loading and splash, sign-in |

Merge order: e, a, c, b, d. After each: `npm run typecheck`, `npm test`, `pytest`, `npm run build:web`, `npx expo lint`, `npx expo-doctor`.

## Phase 4: Check against the mocks

- Web: every route at 390×844, landscape for new game, tracker and winner, night and day, beside `after/*.jpg`. Fix differences.
- Live game: pixel diff against `cdd719e`.
- Android: debug build on a local emulator (toolchain at `/mnt/hdisk1/toolchains`, a second AVD beside `nexus-phone`).
- iOS: `expo prebuild -p ios` in a throwaway copy and `expo export -p ios`. An EAS development build needs an Expo sign-in.
- PWA: install, offline load, launch screen.

## Phase 5: Clean up and report

Delete `legacy*` token exports, lucide and tabler where unused, dead CSS. Final run of every check. Report with side-by-sides.
