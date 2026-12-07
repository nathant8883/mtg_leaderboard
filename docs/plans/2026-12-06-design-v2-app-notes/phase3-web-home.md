# home: what the web stage built

The web engineer's report for this area. The native stage makes the same decisions (data, wording, order, states) with the native kit.

## Summary

The home and pod area was already built on the web by the earlier engineers; I checked all of it against the brief and the mocks and found it consistent, so my only change is one small cleanup commit (5671f1b, an unused CSS class).

I read the nine earlier commits as one piece of work, most carefully the ones from the overlap window (5f7c978, 44f7b02, 9fbd85f). Nothing in them contradicts another or is half-written. The two things I looked at hardest both hold:
- **Dropping the `podSwitched` listener (44f7b02):** safe, because the pod context only changes the current pod after the server has switched, and home reloads on that change.
- **Removing the length limits from the rename form (9fbd85f):** correct, because today's rename form has none; New pod keeps its 50 and 200 as today.

I restarted and reseeded slot 11 (pinned to 6 December 2026) and took every screenshot again myself. Home, home in day, welcome and pod match the mocks apart from the sample data's own numbers and the items listed under deviations. I then reran the earlier engineers' four walk scripts (/tmp/claude-1000/s/794681297115/scratchpad/home/walk-a.mjs to walk-d.mjs) against fresh seeds: 150 of 150 checks passed. They cover a signed-in player, a guest, no pod, an empty pod, offline, unsynced games, reduced motion, a wide window and the keyboard.

The slot is stopped and the tree is clean. Nothing was pushed or merged.

## Screens

- **Home (night):** Matches the mock, with one addition: a Leaderboard row under the podium rows, which the mock does not have. Other differences are the seed's numbers (Elo values, dates, 4 event players instead of 8).
- **Home (day):** Matches home-day.jpg, with the same Leaderboard row.
- **Home stats strip:** Matches the mock: seven cards, glide and count-up from the kit. Shot at four moments (home-pulse, -3, -5, -6). Climbing reads "last 30 games" where the mock says "last 30 days".
- **Home states without a mock (loading, empty, failed, nobody placed, live event, last event, guest, unsynced games, offline):** No mock; built from the kit and looked at in night and day. A live event leads the page under the strip; unsynced games lead the Games rows and open the sync list.
- **Pods sheet (pod switcher):** Matches the components.html sheet: pods with the current one checked, New pod, and an Invites section with Join and decline. Pressing the current pod opens its page.
- **Welcome (night and day):** Matches the mock, with one addition: a settings button top right, as the lead's notes require. Pending invites show as rows above Start a pod; an unknown code shows the field's error state with "No pod has this code".
- **Pod page (night and day):** Matches the mock. Members who are not admins see no Invite tile and no code row, and get a more button in place of the pencil.
- **Pod management, member sheet, confirm sheets, Invite sheet, New pod sheet:** No mock; kit sheets with today's behaviour. Rename, picture, description, promote, demote, remove, invite by player or email, leave and delete are all reachable and passed the walk.
- **No pod on other tabs (NoPodPlaceholder):** No mock; a kit empty state with the title "No pod yet" and a Start a pod button.

## Notes for whoever builds on this

**Where things live**
- `apps/web/src/pages/Dashboard.tsx` composes home from `apps/web/src/components/home/`: `HomeHeader`, `HomePulse`, `HomeStandings`, `LastGame`, `HomeGames`, `HomeDecks`, `HomeEvent`, `PodsSheet` (which also exports `PodInviteRows`), `Welcome`, `useHomeData`, `useEnterPod`, `apiDetail`.
- Pod screens: `apps/web/src/pages/PodPage.tsx`, `components/PodManagementModal.tsx`, `components/CreatePodModal.tsx`, `components/PlayerAutocomplete.tsx`, and `components/pod/` (`ConfirmSheet`, `PodInviteSheet`, `PodPictureField`, `holdFocus`).
- Styles are `apps/web/src/styles/home.css`, all classes `home-…`.
- Shared logic is `packages/core/src/areas/home.ts`, tested in `packages/core/test/home.test.ts`. It holds `buildHomePulse`, `homeStandings`, `homeBalanceBars`, `homeLastGame`, `homeGameRow`, `homeTopDecks`, `pickHomeEvent`, `homeEventArt`, `homeSeasonLine`, `formatInviteCode`, `inviteShareText`, `podMemberRole`, `canManagePodMember` and the date helpers. The native stage should reuse these.

**Data**
- `useHomeData(playerId, podId, season)` makes five requests together: stats, player leaderboard, deck leaderboard, `matches/recent` (4: the last game plus three rows) and the pod's events.
- It keeps the last answer per pod and season in memory, reloads on `refreshMatches`, and reloads when the pod or season changes. It does not listen to `podSwitched`.
- A part that fails keeps its last answer; only when all five fail is it "failed".
- The balance bars are wins per player from the leaderboard.
- The pod page's games count is `getStats('all')`.

**Entering a pod**
- `useEnterPod()` is the way into a pod that was just created or joined: it refreshes the list, then switches once the list holds the pod.
- `CreatePodModal` calls `podApi.create` and then `enterPod`, not the context's `createPod`, which switches before its list has the new pod.

**Deleted**
- `StatsCards`, `SeasonBanner`, `TopPlayers`, `TopDecks`, `PodDrawer`, `PodInvitesModal`, `PodInviteBanner`, `PodSelector`, and the CSS files of the pod modals.
- Home no longer uses the mana-font `ms` classes.

**Checking**
- `tools/v2-check/routes/home.json` has 23 entries: the mocks plus states (pods sheet, invites, new pod, empty, failed, loading, live event, last event, nobody placed, welcome invite, welcome code error, pod as a member, manage, member sheet, invite sheet).
- The walk scripts are in /tmp/claude-1000/s/794681297115/scratchpad/home/ (`lib.mjs`, `walk-a.mjs` to `walk-d.mjs`, `small.mjs`). They expect slot 11; b, c and d change data, so reseed after each.
- The walk shots from this run are in /tmp/claude-1000/s/794681297115/scratchpad/home/walk/.

**Branch state**
- `v2/home` was cut at 07124c7 and `design-v2-app` has moved on since with the native kit and route tables. The branch has no `tools/v2-check/routes-native/` and no `apps/mobile/src/ui/`; they arrive when the lead merges.
- Commits 5d88dc6 through 9fbd85f are the earlier engineers'; 5671f1b is mine.

## Differences from the brief or mocks

- Podium: the last Elo change is drawn for first place only, as the mock shows it, though the brief says the top three. The kit's second and third plinths have fixed heights for a name and a figure and lose their steps with a third line.
- Podium: a "Leaderboard" row with a chevron sits under the rows for the rest. The mock has no such row, but the brief asks for the way to the full leaderboard. When nobody is placed yet the row stands alone.
- Climbing card reads "<name>, last 30 games"; the mock says "last 30 days". The API's window is the last 30 matches (data.md section 1).
- Events: when a pod's events are all finished, home shows the last one with its champion, not nothing. A pod with no events (or only cancelled ones) shows nothing, as briefed.
- A live event moves to just under the stats strip, where today's active-event banner was. It shows for any live event in the pod, not only one you are in, as today's banner did.
- Welcome has a settings button top right that the mock lacks, plus pending invites as rows above Start a pod. The lead's notes require both because the screen has no header or tab bar.
- Pod page: members who are not admins get a more button in place of the pencil, opening a sheet with Leave pod only. The member list they could see in today's modal is the page's grid.
- Leave pod and Delete pod ask in a confirm sheet. Leave replaces today's window.confirm. Delete is new to this screen (today's modal had no delete; the brief lists it) and is shown to the creator only. Non-creator admins now see Leave, which today's modal hid from them; the backend decides whether it is allowed.
- The unknown-code error shows the words "No pod has this code" under the field as well as the error outline.
- The knot in the header and on welcome is /logo.png; the kit has no knot component.

## Built locally because the kit lacked it

- Podium: plinths that can hold a change line on second and third without levelling out. Workaround: `components/home/HomeStandings.tsx` passes `delta` for first place only.
- A knot or brand component. Workaround: `<img src="/logo.png">` in `components/home/HomeHeader.tsx` and `components/home/Welcome.tsx`.
- A textarea in the look of Input. Workaround: `.home-textarea` in `styles/home.css`, used by `CreatePodModal` and `PodManagementModal`.
- A confirm sheet. Workaround: `components/pod/ConfirmSheet.tsx`.
- Sheet stops hearing Escape and Tab when the pressed control inside it is disabled or removed, because focus falls to the page. Workaround: `components/pod/holdFocus.ts`, called around every async action in the pod sheets.
- Sheets stacked on a sheet each add a history entry. Workaround: the inner sheets in `PodManagementModal` pass `closeOnBack={false}` and the outer one closes them all.
- Last-game strip, event card with mosaic, and the games row's trailing day and player count are built locally in `styles/home.css` (`home-last`, `home-event`, `home-game`), as the lead's notes say they should be; listed in case the native stage wants them shared.
- Member grid tile (64px face, name, crown) and the invite-code row with Share are local: `home-pod__member` and `home-pod__code` in `styles/home.css`.
- A sticky page header that sits under the shell's banners. Workaround: `HomeHeader` measures the banner element before `<main>` and sets `--home-head-top`.

## Not done

- Native: nothing in `apps/mobile` and no `tools/v2-check/routes-native/home.json`. This stage is the web app, and the branch predates the native kit.
- Not run on a real phone or in Safari; everything was Chrome at 390x844, plus 320, 360, 844x390 and a wide window in the walk scripts.
- The platform share sheet was not exercised: headless Chrome has no `navigator.share`, so only the copy fallback was checked (it copies the code and shows "Invite copied").
- Offline was checked with the browser set offline in a dev build, which has no service worker: home keeps what it had loaded, the Pods sheet opens, and switching reports "Couldn't switch pods", the same as today. The installed PWA's cached-API path was not exercised.
- The season recap prompt and the metered-connection sync banner are the shell's; I did not drive them.
- Backend tests were not run; there are no backend changes.
