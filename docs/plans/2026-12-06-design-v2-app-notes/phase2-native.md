# Phase 2 on native: lead notes for the screen teams

Read `native-shell.md` (route tree, ownership, linking, headers and the tab bar), `native-preview.md` (running the mobile app in a browser to look at your screens) and `apps/mobile/src/ui/README.md` (the kit) first. This file is the lead's decisions on what the native kit, shell, preview and Android engineers raised.

## For every native screen team

- **Look at your screens in the browser preview** (`tools/v2-check/stack.sh native <slot>`, `shots.mjs --native`, route tables under `tools/v2-check/routes-native/`). It is the real app with the seeded pod and the dev login. What a browser cannot show (safe areas, the keyboard under a sheet, gestures, haptics, pull to refresh, share sheet) is checked on the Android emulator by the lead afterwards: write those spots down in your report.
- **Route types.** `npm run typecheck` now regenerates the typed routes first. After adding or moving a route file, run it before trusting an error about an href.
- **Same decisions as the web.** Your area's web stage is done before you start; its report is in your brief. Same data, wording, order and states, with the native kit.
- **Old shared components** (`components/ui.tsx`, `components/display/*`, `features/manage/parts.tsx`) are now thin layers over the kit and still compile for old screens. A rebuilt screen imports from `@/ui` directly and none of the old ones; `useManageStyles()` is the themed form of `manageStyles`.
- **Day theme.** Old screens' own white text is unreadable on day panels until rebuilt. That is why every screen you own must be moved, not only the ones with mocks.
- **Elevation and scrims** come from the kit's helpers (boxShadow and backgroundImage strings from the tokens), not `theme.elevation`.
- **Bold small labels** use Archivo SemiBold (the heaviest regular-width cut shipped). Do not add font files.
- **Toasts**: `showToast` from `@/ui`; `<Toasts />` is already mounted in the root layout.
- **Never run `expo prebuild` in a worktree.** It writes `android/` and `ios/` and rewrites package.json scripts.

## Home and pod team

- Link the header's pod name to the Pods sheet or `/pods`, and send a signed-in player with no pod to `/welcome` (a placeholder is there: Start a pod, invites, Quick game). Settings has temporary Pods and Invites rows that the lead removes once your header is in.

## Stats team

- The Stats tab's header title still reads "Pod Dynamics"; it is set in your route file. The deck page placeholder (`deck/[deckId]`) shows name, commander, art and an Edit button for the owner: replace it.

## Me team

- Today's Me still has its own Export, Sign out, Delete, Privacy, Terms and version beside Settings. Settings is their home now; Me follows the profile mock. `recap/[season]` is a placeholder.

## Games and events team

- `PlayerAvatar` no longer treats a letter as a picture, which hides the event screens' broken faces; pass the player's real picture fields.

## Play team

- `components/shell/PlayEntry.tsx` (what the disc does: straight to the tracker, or a sheet with Resume, New game and Quick Play when a game is saved, or Quick Play with no pod) is yours from here. Keep every one of those paths.
- `SeatBackground.web.tsx` is a browser-only twin of the live game's `SeatBackground.tsx`, used by the preview. If `SeatBackground.tsx` changes for Facing, mirror the change there.
- The native live game drops taps that come less than about 100 ms apart (measured on the emulator at the pre-v2 commit, in `HoldButton.tsx`). The live game is frozen: leave it; it is on the lead's list for Nathan.
- The splash-to-app transition, the app icon and the Android adaptive icon are yours; the Android icon files are still Expo's template placeholders.

## Native kit: what its engineer noted

Read /home/nturner/mtg_leaderboard-v2-native-kit/apps/mobile/src/ui/README.md: one entry per component with props and a two-line example. Import everything from '@/ui'.

Components
- Base: Text (variant = any token text style, color = a colour token name), Screen, Icon.
- Controls: Button, IconButton, Chip, PlaceChip, Segmented, Tabs, TextField, Input, Field.
- Lists: Group, Row, Rank, Elo, EloDelta, Section, SectionHead.
- Decks: DeckTile, AddDeckTile, CardFace, DeckGrid, DeckRail.
- People and figures: Avatar, AvatarStack, Figures, IconFigures, Podium.
- Badges and story: AwardCoin, Award, BadgeShelf, Story, StoryItem, GameStory.
- Overlays and shell: Sheet, TabBar, RouterTabBar, Toast, Toasts, showToast, dismissToast.
- Pulse: PulseStrip, PulseCard.
- Small pieces: Gem, IdentityBar, ManaPips, ManaSymbol, Art, ArtThumb, ArtHero, TopBar, SeasonLine, EmptyState, WinLossBar, HeadToHead, HeadToHeadBar, Sparkline.
- Helpers: avatarSrc, manaColorNames, badgeCoinProps, storyItemProps, rarityColor, tabBarHeight, useArt.

Rules a screen team needs
- Every pressable takes PressTarget: onPress, onLongPress, href (an expo-router route, pushed), disabled. With none of them it renders as plain content.
- style goes on the root and wins. Do not add elevation, shadow* or fontWeight in a screen.
- A Text inside a Text keeps the outer style and colour unless you set them.
- A Button in a column fills the width unless its parent aligns its children; block forces full width anywhere.
- Rows under a Podium want minHeight={50}.
- Avatar src takes one address or a list; avatarSrc(custom_avatar, picture) returns the list, tried in order before the initial.

Shell
- Tab bar: <Tabs tabBar={(props) => <RouterTabBar {...props} routes={{ pod, stats, events, me }} onPlay={...} />}> with Tabs from expo-router/js-tabs. routes maps each tab to its route name. Counts come from each screen's tabBarBadge unless you pass counts. useBottomTabBarHeight() works. The bar overlaps the screen above it by 24 so the disc can rise; Screen leaves 32 at the end of its scroll for that.
- Toasts: showToast does nothing until <Toasts /> is mounted once in the root layout.
- Sheet: <Sheet open onClose title>. Today's components/display/Sheet takes visible and puts a gap between children: a wrapper maps visible to open and passes contentStyle={{ gap }}. A sheet rendered only while open still slides in.
- Art hero pages: <Screen edges={['left','right']}> with <ArtHero> first; it handles the status bar itself.

Gallery and preview
- Gallery: /kit, with /kit?t=1500 to hold the pulse strip. It shows when __DEV__ or EXPO_PUBLIC_DEV_LOGIN=1; the route is apps/mobile/src/app/kit.tsx and the page is apps/mobile/src/ui/gallery/KitGallery.tsx. It needs no backend and works signed out.
- To look at it: cd apps/mobile && EXPO_PUBLIC_API_URL=http://127.0.0.1:<port> EXPO_PUBLIC_DEV_LOGIN=1 npx expo export -p web --output-dir <dir>, then node tools/v2-check/serve-static.mjs <dir> <port> and open /kit in Chrome.
- A sheet demo inside a page uses <Sheet inline open>; a TabBar demo takes safeAreaBottom.
- Scratch tools (not in the repo), all under /tmp/claude-1000/s/794681297115/scratchpad/native-kit/kit/: build.sh, full.mjs, shoot.mjs, pair.mjs, interact.mjs, tabs.mjs, parse-check.js, the checks/ logs, and final/ with the night and day shots and side-by-sides.

### Differences from the mocks and the brief

- Commit messages end with the Co-Authored-By line followed by a Claude-Session line, because this session's attribution setting asks for both. The Co-Authored-By line is therefore second to last.
- Elevation is drawn with boxShadow from the tokens' CSS shadow values (webElevation), not theme.elevation. theme.elevation is iOS shadow props plus Android's elevation, which do not look alike; boxShadow draws the same on both and in the preview. On Android 8 and below outset shadows are simply absent, and on Android 9 and below inset ones are.
- Greyed art (StoryItem out, Art muted) is a grey veil over the picture, not greyscale: React Native's grayscale filter is not drawn on iOS, and the brief wants both platforms to look the same.
- No backdrop blur on the deck tile's list chip: React Native has none and expo-blur is not installed.
- Text the design sets in Archivo 700 or 800 at normal width uses Archivo-SemiBold, the heaviest regular-width cut in the app. Condensed bold figures use ArchivoCondensed-Bold as designed.
- The pulse strip computes each frame on the JS thread from core's pulseTimeline and writes it to Reanimated shared values (rail shift, bar scale); figures re-render only when their number changes. It is not a UI-thread worklet because the core timeline is not one, and the brief says to drive it from that timeline.
- The sheet uses React Native's KeyboardAvoidingView (padding) for the keyboard. Reanimated's useAnimatedKeyboard is deprecated in 4.7 and react-native-keyboard-controller is not installed.
- Sheet's prop is open (as in the web kit), not visible as in today's components/display/Sheet; it has no X button and its title is a string.
- The tab bar pulls itself 24 up over the screen above it (negative margin) so the whole disc is inside the bar's own box for touches, rather than relying on touches outside a parent's bounds.
- 'Dev builds only' for /kit means __DEV__ or EXPO_PUBLIC_DEV_LOGIN=1, because the browser preview is a production bundle built with that flag. The gallery's code still ships in every bundle; only the route is closed.
- apps/mobile/src/app/kit.tsx reads useAuth and DEV_LOGIN_ENABLED from src/lib (imports only) to decide where a closed /kit sends someone.
- The gallery's page lives in apps/mobile/src/ui/gallery/KitGallery.tsx with kit.tsx as a thin route, since AGENTS.md keeps non-route code out of src/app.
- Beyond the brief's list: RouterTabBar (the js-tabs adapter), Art, CardFace, PlaceChip, Rank, Field, Input, Toasts with showToast and dismissToast, tabBarHeight, the fromCore helpers, and the props added for specific mocks (Avatar cutout, Button iconSize, Figure lead, SeasonLine without a name).
- avatarSrc returns a list of addresses to try in order, where the web kit's returns one string, so a broken custom avatar falls back to the Google photo as today's PlayerAvatar does.
- A toast leaves by itself after 4 seconds by default (duration), as the web kit's does.
- The gallery differs from components.html where a 390-wide phone forces it: two-column rows are stacked, deck tiles are two to a row, there is no forced-day tab bar (the whole page switches), and it adds sections for the pieces that sheet does not show.
- While testing I created apps/mobile/src/app/kit-tabs/ (a scratch tabs layout) and deleted it; it was never committed.
- My first check of the closed /kit route ran the stock export, which points at https://podpal.app, without blocking outside requests. It may have sent one unauthenticated GET for app config to production before the page hung.

### Not checked

- Nothing was run on an Android or iOS device or emulator. Keyboard avoidance in the sheet, the drag gesture, safe areas, shadows, pull to refresh, the Android selection handle and font metrics on Android are unverified there.
- VoiceOver and TalkBack were not exercised. Roles, labels and states are set on every component; only the sheet's focus trap and aria-modal were checked, in the browser.
- No unit tests for the kit (vitest's include is outside my files).
- The signed-in branch of the closed /kit route (redirect to /) was not exercised: no backend was running.
- RouterTabBar is not wired into the app's real tabs and Toasts is not mounted in the root layout; both are the shell's files.
- Press feedback (scale 0.98 over the tap duration, primary pressed colour) was checked through the held 'pressed' state and by reading the code, not captured mid-animation.
- The shell's Screen and components/* still use the old look; no existing screen was moved to the kit.

## Native shell: what its engineer noted

Read /home/nturner/mtg_leaderboard-v2-native-kit/docs/plans/2026-12-06-design-v2-app-notes/native-shell.md: route table, linking, the header, placeholders, where Track went, ownership after the moves.

After merging, in every worktree that has the branch:
- `cd apps/mobile && npx expo customize tsconfig.json`. This regenerates `.expo/types/router.d.ts` (git-ignored). Without it tsc checks links against the old addresses and fails on the new ones.
- After any change to `apps/mobile/app.json`, export once with `--clear`. Metro caches the app config it embeds, so `stack.sh native` otherwise ships the old one (the redirects did not work until I did this).

Routes (files under apps/mobile/src/app)
- Tabs: `(tabs)/(pod)/…` is `/`, `/pods`, `/pod/…`, `/invites`, `/leaderboard`, `/players/[playerId]`, `/seasons`, `/games`; `(tabs)/stats` is `/stats`; `(tabs)/events/…`; `(tabs)/me/…` is `/me`, `/me/settings`, `/me/profile`, `/me/decks`, `/me/decks/new`.
- Above the tabs, no bar: `/games/[matchId]`, `/deck/[deckId]`, `/deck/[deckId]/edit`, `/recap/[season]`, `/welcome`, `/event-match/[eventId]/[podIndex]`, `/tracker`, `/login`, `/kit`.
- A new file under a tab's folder keeps the bar; beside `(tabs)` it has none. Either way it gets the header and back arrow without touching a layout.
- Redirects from old addresses are in app.json under the expo-router plugin.

Header
- Layouts use `<PageStack home="/me">` from `@/ui` in place of `Stack`.
- Screens set it as before: `<Stack.Screen options={{ title, headerRight }} />`. Switch it off with `headerShown: false` and draw a `TopBar` or `ArtHero` with its own `onBack`.
- The kit `Screen` drops its top inset by itself under a header.
- The tab bar cannot be hidden per screen: a page without it lives above the tabs.

Shell pieces
- `components/shell/PlayEntry.tsx`: `usePlayEntry(): { onPlay, sheet }`, used by `(tabs)/_layout.tsx`. The Play team replaces the inside and keeps that shape.
- `components/shell/SettingsScreen.tsx`, `components/shell/UnsyncedGames.tsx` (`useUnsyncedGames()`, `UnsyncedGamesSheet`).
- `Toasts` is mounted in the root layout, so `showToast` works everywhere.

Kit changes (all in apps/mobile/src/ui, documented in its README)
- New: `PageStack`, `StackHeader`, `useUnderHeader`, `useRefreshTint`.
- `TopBar` takes `size` (`l` or `m`), `Button` takes `loading`, `Chip` takes `labelStyle`.
- `RouterTabBar` honours `tabBarHideOnKeyboard`.
- `Input` no longer shows the browser's own focus outline in the preview.

Shared components
- `useChartColors()` replaces the static `chartColors`; `useChartFont()` can return null until Skia has read the font.
- `manageStyles` is static, so its `name`, `sub` and `divider` are night colours in both themes. `useManageStyles()` in the same file is themed.
- `AppText` turns a `fontWeight` in `style` into the matching Archivo cut.

Scratch (not in the repo), under /tmp/claude-1000/s/794681297115/scratchpad/native-kit/shell/
- `routes-native-new/`: the harness tables with the new paths, plus a `shell.json` for settings, placeholders, tab presses, the disc and the old addresses.
- `tools/drive.mjs` (drives the preview with a real clock and prints where each step lands), `tools/sheet.mjs` (contact sheets).
- `final/shots` and `final/sheets`: the last walk. `before/shots`: the baseline from the start of the stage. `checks/`: logs.

### Differences from the brief

- Commit messages end with the Co-Authored-By line followed by a Claude-Session line, because this session's attribution setting asks for both.
- The disc does not always go straight to the tracker. With a game saved it opens a sheet (Resume, New game, Quick Play) so the Track tab's three choices and its discard question are all kept. With no pod it starts Quick Play, which replaces Track's 'Join or create a pod to record games' line.
- Pods is reached from Settings (a Pods row, plus Invites when there are any), as the web shell does it. I did not put a header or button on the home screen, which is the home team's. A player with no pod therefore has to go through Me, Settings, Pods until home links to /pods or /welcome.
- /track redirects to /, since the tab has no single successor.
- Day mode: shared panels follow the theme but old screens' own text does not, so some of it is unreadable in day until rebuilt. The lead notes call this mix expected; it is more visible now than before.
- Each root guard has a redirectTo (/login when signed out, / when signed in). These are the existing guards with their target named, not new ones.
- The tab bar hides while the keyboard is up (tabBarHideOnKeyboard). Not in the brief; a custom bar would otherwise ride above the keyboard on Android forms. Unverified on a device.
- Removed four exports nobody imported: ELO_UP, ELO_DOWN, identityGradient, and the static chartColors (now the hook useChartColors).
- PlayerAvatar no longer draws the avatar letter (the initial comes from the name, as on web) and only tries a value as a picture if it looks like an address. Some event lists pass the letter where a picture goes.
- The old Sheet wrapper has no X button and does not scroll its content (old sheets bring their own lists). EloChange has no arrow or pill. CommanderArt has no gradient frame: the deck's colours are a bar along the bottom, in the same room.
- The version gate's Update button opens the store. Google Play takes the application id. The App Store number is not in the repo, so on iOS the app asks Apple's lookup for the listing by bundle id when the button is pressed, and opens the App Store itself if there is no answer. That is a new outbound request, made only on that press.
- Settings carries more than the brief lists: Export data and Delete account (the account actions from Me), Pods and Invites.
- pods and leaderboard were tabs and write their own title, so their header is an arrow with an empty title. The Stats tab's title still reads 'Pod Dynamics'; that is set in the stats team's route file.
- I edited navigation paths in files outside my list, as task 2 asks: (pod)/index.tsx, (pod)/games/index.tsx, me/index.tsx, me/decks/index.tsx, DynamicsLink.tsx, EventsHomeEntry.tsx, EventDashboard.tsx. Paths only.
- Placeholders do slightly more than a plain title: the deck page shows name, commander, art and colours with an Edit button for its owner; welcome has Start a pod, invites when there are any, and Quick game.
- tools/v2-check/routes-native/*.json are not mine, so I left them and ran the walk from a scratch copy with the new paths. The committed tables still work through the redirects.
- The ownership table in native-shell.md gives components/shell/PlayEntry.tsx to the Play team. That is my proposal, not a decision.
- The commit 968e0d0 subject says 'anchored links'; I took that out again in c42ec5e because it made back from a player page opened off a game lead to Pod home rather than the game.

## Android harness (the lead runs this; for information)

Everything is in /home/nturner/mtg_leaderboard-v2-android/tools/v2-check/android/. The "Android on the emulator" section of /home/nturner/mtg_leaderboard-v2-android/tools/v2-check/README.md has the full reference.

The run:
  tools/v2-check/stack.sh up 1
  tools/v2-check/android/emulator.sh up
  tools/v2-check/android/build.sh --slot 1 [worktree]
  node tools/v2-check/android/shots.mjs --slot 1 [--area me] [--only home,profile] [--theme night] [--pending] [--apk file] [--out dir]
  node tools/v2-check/android/compare.mjs --slot 1
  tools/v2-check/android/emulator.sh down ; tools/v2-check/stack.sh down 1

Things that will trip you up:
- Start the emulator only through emulator.sh. Started any other way it shares netsimd with nexus-phone.
- Do not start Metro on port 8859. The debug APK looks for Metro there before using its own bundle.
- shots.mjs installs /mnt/hdisk1/tmp/podpal-android/apk/<folder name of the worktree it is run from>-debug.apk. After building another worktree, pass --apk.
- build.sh reads the slot's backend port from V2_STATE_DIR the way stack.sh does. `--api-url http://10.0.2.2:<port>` skips that.
- The android tools import REPO, list, outRoot, parseArgs, slotSettings, usage, DESIGN_DIR, SCALE, filePage, imageSize and launch from tools/v2-check/lib.mjs.

Times: cold build 4 to 5 min; nothing changed about 20s; JS, a workspace package or the API origin about 1 to 1.5 min; app.json or an asset about 2.5 min. Emulator boot 20 to 35s. Full table about 26 min; most entries 11 to 15s, the tracker's 1 to 2.5 min.

Route tables are tools/v2-check/android/routes/{home,games,me,play,stats}.json.
- `path` may be a list. The first one the app has a screen for is used, so entries already carry both today's path and the planned one (/matches and /games, /dynamics and /stats, /decks and /me/decks, /profile and /me/profile, /decks/<id> and /deck/<id>/edit).
- A tap target may be a list of alternative words, for example ["Relationships", "Rivals"].
- `pending: true` entries (welcome, deck, deck-list, deck-bracket, settings) are skipped unless named with --only or --pending is given.
- The dev login button and the not-found page are found by their words: SIGN_IN and NO_ROUTE at the top of shots.mjs.
- Words cannot be read on a screen that keeps moving (the live game's open menu has a running clock; the seats screen's start button pulses). Those steps tap by position.
- A failed entry leaves <name>.<theme>.failed.png beside the shots.

On disk:
- AVD: /mnt/hdisk1/toolchains/podpal-avd/podpal-v2.avd (2.5 GB), with its pid, log, runtime and temp folders in /mnt/hdisk1/toolchains/podpal-avd/run/
- Build copy: /mnt/hdisk1/tmp/podpal-android/mtg_leaderboard-v2-android/ (5.7 GB), logs in its .v2-android/
- APKs: /mnt/hdisk1/tmp/podpal-android/apk/mtg_leaderboard-v2-android-debug.apk (commit 04fa978, API http://10.0.2.2:7851) and /mnt/hdisk1/tmp/podpal-android/apk/fontprobe-debug.apk
- Gradle home: /mnt/hdisk1/toolchains/gradle

Proof from this run (scratch, may be cleaned up):
- Shots: /tmp/claude-1000/s/794681297115/scratchpad/android/out/android/shots/
- Side-by-sides and sheets: /tmp/claude-1000/s/794681297115/scratchpad/android/out/android/compare/
- Font probe: /tmp/claude-1000/s/794681297115/scratchpad/android/out/android/proof/font-probe.png
- Logs: /tmp/claude-1000/s/794681297115/scratchpad/android/shots-full3.log, /tmp/claude-1000/s/794681297115/scratchpad/android/build-clean3.log, /tmp/claude-1000/s/794681297115/scratchpad/android/build-fontprobe-warm.log, /tmp/claude-1000/s/794681297115/scratchpad/android/ios-check.log

To see the fonts again: install fontprobe-debug.apk on emulator-5580 and open podpal://font-probe.
