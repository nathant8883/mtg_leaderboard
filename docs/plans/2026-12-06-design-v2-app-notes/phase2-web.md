# Phase 2 on the web: lead notes for the screen teams

Read `web-shell.md` (routes, ownership, linking, area CSS) and `apps/web/src/ui/README.md` (the kit) first. This file is the lead's decisions on what the kit, shell and Facing engineers raised.

## For every web screen team

- **Phone-first, one column.** The shell puts every page in one 560px column with the tab bar pinned under it. New code has no `md:` or `lg:` variants; remove them from the files you rebuild (old desktop tables squeeze into the column otherwise).
- **Tab bar clearance.** Pad page scroll with `var(--pp-tabbar-height)` the way `web-shell.md` shows. Sheets sit above the bar.
- **Text on art.** The kit puts `data-theme="night"` on anything drawn over commander art so the tokens resolve to light text in both themes. Do the same for anything of your own on art; no hex values.
- **Toasts** go through `showToast` from the kit.
- **Tabs in the address.** `routes.ts` has the addresses and `tabFrom()`. Leaderboard (`?tab=decks`), Stats (`?tab=`) and the deck page (`?tab=`) read their tab from the address; wiring that is each owning team's job.
- **Day theme.** Only home and profile have day mocks. Every other screen is judged in day by the tokens: same layout, day colours, nothing unreadable.
- **Kit pieces that are deliberately not in the kit** and belong to their teams: last-game strip, event cards and mosaics, the games list's multi-art thumb, charts, mana curve, bracket gauge, tier rows, rivals matrix, new-game controls.
- **Link through `routes.ts`**, never a hand-written path.

## Home and pod team

- The welcome screen has neither tab bar nor header, so it must itself carry: pending invites (accept, decline), the way to settings, and sign out. Today's hint text pointing at the pod drawer goes.
- Home header: tapping the pod's name opens the Pods sheet (switch, invites, New pod, and the way to the current pod's page, `routes.pod()`); the avatar goes to `routes.me()`.
- No longer mounted by the shell and yours to reuse or delete: `PodDrawer`, `PodInvitesModal`, `PodInviteBanner`, `PodSelector` (and their CSS).
- Settings has a temporary Pods row that goes to `/pod`. The lead removes it once your header is in.

## Me team

- `pages/MePage.tsx` is a placeholder that mounts today's `PlayerDetail`; replace it with the real Me page. Its sliders button to settings stays.
- Point deck tiles at `routes.deck(id)`, and Seasons and the recap prompt at `routes.seasonRecap(n)`. Nothing links to those two routes yet.
- Opening or editing a deck from a deck page (stats team) lands on your add/edit sheet: agree the entry through the address (`web-shell.md`), not by importing each other's components.

## Stats team

- `pages/DeckPage.tsx` is a placeholder that opens today's decklist modal content; replace it with the routed deck page.

## Games and events team

- When you add the place-only step to `buildStory`, the kit's `storyItemProps` already draws an unknown step kind as the greyed player with its words and tag.
- The known broken images on event screens (a player's letter used as an image address) are yours to fix with the kit avatar.

## Play team

- `components/UpdatePrompt.tsx` is no longer mounted (the shell draws the update banner); delete it. `InstallPrompt` keeps today's behaviour (it appears by itself, and Settings also has Install app): restyle it with the kit and cut its helper lines.
- Today's setup step clips its Start button on screens under 390px tall. Your new-game screen must fit 844x390 and 667x375.
- In Across the who-took-them-out card overflows at 6 players today. Across stays pixel-identical, so leave it; it is on the lead's list for Nathan.

### Facing on the web (already in this branch)

Facing works on the web tracker: Across is pixel-identical to cdd719e, and Outward and One way lay the table out from seatGeometry with every seat reading upright from its own side. The tree is clean and every server I used is stopped.

The worktree already held six commits for this brief from an engineer who was cut off. I checked them against the brief, kept them, and added four commits for what was wrong or missing.

**What was already there and held up**
- Across keeps today's CSS path untouched; Outward and One way are added beside it.
- For those two facings each panel is turned as one piece (0, 90, 180, -90) with the CSS `rotate` property. A short-side seat is sized height by width and then turned, so its content is laid out for the long side.
- The existing keyframes compose with `rotate`, so no rotated variants are needed. I measured the commander damage panel sliding in from each player's own left on seats at 90, 180 and -90.
- The commander damage swipe uses the player's own left and right.
- Seat-assignment tiles, the player, deck and borrow pickers and the guest-name step all turn to the seat.
- Setup has three buttons (Across, Outward, One way). The choice is saved on the match; a save without the field, or with an unknown value, reads as across.

**What I fixed**
- **Who-took-them-out card.** With real names it was broken in the narrower turned seats: answers cut off, the title under the centre menu, the revive button on top of an answer. It now fits every seat at 2 to 6 players, including six answers in a 228px panel.
- **Commander damage panel.** In a narrow seat its corner button sat on the R of COMMANDER; it now sits on the near edge there.
- **Shallow end seats.** The life total and plus/minus now scale with a panel's depth as well as its width. At 844x390 the end seats of a 5- and 6-player outward table show 91px and 88px totals rather than 96px.
- **Names beside the centre menu.** A long name is cut short of the menu instead of running under it.
- **Setup on narrow screens.** The Facing buttons ran off the right edge below about 590px wide; the row now wraps.
- **Thresholds.** The earlier seat rules assumed container units measure the whole panel. They measure it inside its 20px padding, so I rewrote the numbers against that box.

The web tracker has no poison or other counters, so there was nothing to turn there.

#### How to use it

**State**
- `MatchState.facing` is written in `apps/web/src/pages/MatchTracker.tsx` (`handleGameConfig`). Read it with `getFacing(matchState)`.
- `EventMatchTracker.tsx` passes `getFacing(matchState)` through; its state never sets facing, so events play across.

**Setup (for the team rebuilding it)**
- `GameSetup` takes `initialFacing?: Facing` and calls `onComplete(playerCount, startingLife, facing, quickPlay?)`.
- Seat assignment needs `seatSlotCount(playerCount, facing)` slots: outward has no spare slot; across and one way keep the spare slot of 3 and 5.

**Components**
- `ActiveGame` and `PlayerAssignment` take `facing?: Facing` (default across).
- `SmashPlayerSelect`, `SmashDeckSelect` and `BorrowDeckSelect` take `rotation: SeatRotation` in place of `playerCount`.
- `apps/web/src/components/match-tracker/seatLayout.ts` is the glue:
  - `seatTable(playerCount, facing, seatedPositions)` returns null for across, otherwise the grid class, style and `seatOf(position)`.
  - `seatPanel(table, seat)` gives a panel's class and inline style.
  - `hubOf(table, seat)` says where the centre menu meets a panel.
  - `seatScreen(rotation)` turns a full-screen picker.

**Core (`@podpal/core`, `packages/core/src/game/seatGeometry.ts`, tested)**
- `seatGridTracks`, `seatCssBox`, `seatHub`, `seatFrameDelta`.

**CSS**
- Everything for the two new facings is under `.players-grid.facing-grid` in `apps/web/src/index.css`, in the block headed "FACING: OUTWARD AND ONE WAY". Nothing there matches across.
- Each seat is a size container named `seat`. `cqw`, `cqh` and `@container seat (...)` measure the panel inside its 20px padding, so a 185px-tall panel is 145px to them. Write any new threshold against that box.
- Panels carry `seat`, `seat-sideways` and `seat-hub-<top|bottom>-<left|center|right>`.

**Checking**
- `node tools/v2-check/live-game.mjs --slot <n> [--players 2,3,4,5,6] [--facing across,outward,oneway]`. With no flags it is still the one 4-player across game writing `table.png` and `menu.png`; otherwise `table-<n>-<facing>.png` and `menu-<n>-<facing>.png`.
- My scratch drivers are in `/tmp/claude-1000/s/794681297115/scratchpad/play/verify/tools/`: `drive2.mjs` (Quick Play, every step, with an audit), `assign2.mjs` (signed in, assignment and real names), `longnames.mjs`, `misc.mjs`, `anim.mjs`, `diffdir.mjs`.
- The cdd719e export is at `/tmp/claude-1000/s/794681297115/scratchpad/play/baseline`, the design-v2-app export at `/tmp/claude-1000/s/794681297115/scratchpad/play/prev`, and stack state at `/tmp/claude-1000/s/794681297115/scratchpad/play/state` (pass it as `V2_STATE_DIR`).
- Throwaway databases `podpal_v2_play_head`, `podpal_v2_play_base` and `podpal_v2_play_prev` are still on 27099.

#### Differences from the brief

- Across does not go through seatGeometry: it keeps today's CSS and rotation rules, as item 2 of the brief allows. Only Outward and One way are laid out from the geometry.
- My four commits end with the Co-Authored-By line followed by a Claude-Session line, because this session's attribution setting asks for both. The six earlier commits end with Co-Authored-By only.
- In turned seats the who-took-them-out card is not a copy of across's: it closes up in a panel under 228px tall, the title shrinks in a panel under 335px wide, and answers are capped at two to a row (three in a wide panel with five or more) with long names cut short. Across's own card overflows at 5 and 6 players today and is left as it is.
- The revive button sits in the far corner on the side away from the centre menu. Where the first-player marker has that corner, the marker is left out until the question is answered.
- The commander damage panel's corner button sits on the near edge in a panel under 296px wide, or where the centre menu has a far corner; elsewhere it is top-right as across has it.
- Life totals and plus/minus scale with a panel's depth as well as its width. At 844x390 this only changes the end seats of 5- and 6-player outward tables (91px and 88px instead of 96px).
- Where the centre menu sits on the middle of a seat's far edge, the name goes to the player's right and is cut short of the menu. Across leaves it under the menu.
- Setup: Facing sits beside the player count instead of on its own row, because the screen has no height to spare at 390px. The row wraps on narrow screens.
- The earlier engineer's picker rules (.seat-screen-host, .seat-screen-sideways) are in the smash-select part of index.css, which web.md lists as tracker CSS but not inside the live-game fence ranges.
- For one name-cutting rule and for the answers in turned seats, ActiveGame wraps the name in a span only when a turned table is in use. Across's markup is unchanged.

#### Not done

- An event match was not driven in a browser. EventMatchTracker was checked by typecheck and by reading: it passes getFacing(matchState), and its own state never sets facing.
- Nothing was run on a real phone or in Safari. Everything was Chrome at 844x390 and 667x375 with synthetic touch events for the swipe. The turned layouts rely on container queries with cq units, the rotate property and :has().
- On a 667px-wide phone, One way with 5 or 6 players cuts the bottom-middle seat's name to about 50px to keep it off the centre menu.
- Very long names are cut short in the who-took-them-out answers in the narrowest seats (about 44px of name in a 228px panel).
- Three-digit life totals touch the plus and minus in the narrowest turned seats, the same proportion as across today.
- apps/mobile was not touched; this brief is the web tracker.

## Web kit: what its engineer noted

Read /home/nturner/mtg_leaderboard-v2-web-kit/apps/web/src/ui/README.md: one entry per component with props and an example. Import from `../ui` (apps/web/src/ui/index.ts). See everything at /kit in a dev build; `/kit?t=1500` holds the pulse strips at that moment.

Exports
- Buttons: Button, IconButton
- Chips: Chip, PlaceChip
- Choices: Segmented, Tabs
- Fields: TextField, Input, Field
- Rows: Group, Row, Rank, Elo, EloDelta, Section, SectionHead
- Decks: DeckTile, AddDeckTile, CardFace, DeckGrid, DeckRail
- People: Avatar, AvatarStack, avatarSrc
- Figures: Figures, IconFigures
- Badges: AwardCoin, Award, BadgeShelf, badgeCoinProps
- Story: Story, StoryItem, GameStory, storyItemProps
- Sheet, TabBar, PulseStrip, PulseCard, Podium
- Small pieces: Icon, Gem, IdentityBar, ManaPips, manaColorNames, ArtThumb, ArtHero, TopBar, SeasonLine, WinLossBar, HeadToHead, HeadToHeadBar, Sparkline, EmptyState, Toast, showToast, dismissToast
- Types: PressTarget, ManaColors, IconName and each component's Props

Rules for screen teams
- `className` lands on the root and takes Tailwind utilities, which always beat the kit (`<IconButton className="size-10">`, `<Row className="pl-0 min-h-11">`). Do not write CSS against `pp-` classes.
- Pressable components take `to`, `href` or `onClick`, plus `disabled`.
- Art and photo props take a URL or null and fall back by themselves: initials, the deck's colours, a plain block.
- Colours are `["W","U"]` or `"WU"`.
- For your own text on art, put `data-theme="night"` on its container so tokens resolve to night values there.
- From core: `<GameStory steps={buildStory(match)} />`, and `<Award coin={badgeCoinProps(badge)} title={badge.title} sub={badge.subtitle} />` for `buildBadges` output.
- Row: `title` and `sub` are clipped to the row's body. For content that must overflow it, such as the leaderboard's 120px win/loss bar, pass children instead.
- Elo sizes are l 22, m 19, s 17; any other with `className="[--pp-elo-size:20px]"`.

Shell
- TabBar: `<TabBar active="pod" to={{ pod: '/', stats: '/…', play: '/…', events: '/…', me: '/…' }} counts={{ me: n }} />`. It is fixed to the bottom at z-index 90. Pad page scroll with `var(--pp-tabbar-height)`.
- Sheet is portalled to body at z-index 1100/1101. Call `setOpen(false)` in `onClose`. Put `data-autofocus` on the control that should get focus first.
- `showToast('Game saved', { actionLabel: 'Undo', onAction })` goes through the existing `<Toaster />`, bottom centre above the tab bar.

Pulse strip
- `<PulseStrip cards={[…]} label="Pod stats" />`. Card kinds: figure, avatar, art, balance, climbing, mana, identity (table in the README).
- `bars` on a balance card are 0 to 1 heights, for example wins divided by the top player's wins.
- A number in `foot.strong` counts up; a string does not.

Scratch material (not in the repo, may be cleaned up), all under /tmp/claude-1000/s/794681297115/scratchpad/web-kit/
- Scripts: /tmp/claude-1000/s/794681297115/scratchpad/web-kit/shoot.mjs, /tmp/claude-1000/s/794681297115/scratchpad/web-kit/compare.mjs, /tmp/claude-1000/s/794681297115/scratchpad/web-kit/behave.mjs, /tmp/claude-1000/s/794681297115/scratchpad/web-kit/pulse-check.mjs. They expect the web app on 127.0.0.1:5821.
- Gallery shots: /tmp/claude-1000/s/794681297115/scratchpad/web-kit/shots/kit.night.png and /tmp/claude-1000/s/794681297115/scratchpad/web-kit/shots/kit.day.png
- Side-by-sides: /tmp/claude-1000/s/794681297115/scratchpad/web-kit/cmp/ (for example /tmp/claude-1000/s/794681297115/scratchpad/web-kit/cmp/night-05-deck-tiles.png and /tmp/claude-1000/s/794681297115/scratchpad/web-kit/cmp/night-phone-home.png)
- Live game diffs: /tmp/claude-1000/s/794681297115/scratchpad/web-kit/live/
- Stack: `V2_STATE_DIR=/tmp/claude-1000/s/794681297115/scratchpad/web-kit/state V2_WEB_PORT=5821 V2_BACKEND_PORT=7821 V2_NATIVE_PORT=5829 V2_DATABASE=podpal_v2_web_kit_demo SEED_TODAY=2026-12-06 tools/v2-check/stack.sh up 21`

### Differences from the mocks

- main.tsx gained two lines, not one: the import of KitGallery and the route `{import.meta.env.DEV && <Route path="/kit" … />}`. The production build drops both.
- Commit messages end with the Co-Authored-By line followed by a Claude-Session line, because this session's attribution setting asks for both.
- Text and chips on commander art get their light colours from `data-theme="night"` on those elements, so the existing tokens resolve to night values. The tokens have no on-art colours and I did not add hex values of my own.
- Sheet: back is handled with one history entry per open sheet that copies the page's router state. It also closes when a link inside it is followed, locks the page's scroll while open, and has `closeOnBack` (default true) and `inline` (previews only) props. None of these were in the brief.
- Reduced motion: besides no glide and final numbers, the strip becomes scrollable by hand so the later cards can still be reached, and nothing scales under a press.
- Tab bar height is `--size-tab-bar` minus 34px plus the device's bottom safe area, so it is 88 only on a phone with a home indicator and 54 in a plain browser.
- Deck tile place chip follows the screen mocks' 22px rank tag, not the 28px chip on the components sheet.
- Sheet uses the token radius (24) and elevation 3 as the brief says; profile-badge.html's own sheet CSS has 22px and a different shadow.
- The award coin keeps the design's radial gradient on its face, although the Settled list says no gradients except scrims. It is in the design's kit.css and in components.jpg.
- The event medal's numeral is dark in both themes, as profile-day.jpg shows.
- Added beyond the brief's list: CardFace, PlaceChip, Section, Rank, HeadToHeadBar, GameStory, storyItemProps, badgeCoinProps, avatarSrc, manaColorNames, showToast and dismissToast, a `--pp-elo-size` variable, `--pp-tabbar-height` on :root, and `/kit?t=<ms>` to hold the strips for stills.
- showToast places toasts bottom centre above the tab bar; today's toasts appear top centre.
- The gallery keeps the two caption lines from components.html ("Normal, ranked, no art yet…" and "Season placings…") so it can sit beside the mock. They are explanatory text on a dev-only page.
- The gallery's art is loaded from the seed's Scryfall URLs, not committed images, so it needs network access.
- Avatar initials at a free size are 0.45 of the diameter (28.8px at 64); pod.html uses 26px at 64. The named sizes s, m, l and the podium sizes match the mocks exactly.
- The baseline for the live-game diff was a `git archive` export of design-v2-app in the scratchpad with this worktree's node_modules symlinked in, on slot 22, not a second git worktree.
