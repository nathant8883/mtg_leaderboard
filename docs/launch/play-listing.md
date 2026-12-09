# Play Store listing and forms (draft)

Paste-ready answers for Play Console. Check the ones marked **you decide**.

## Store listing

**App name** (30 max): PodPal: Commander Tracker

**Short description** (80 max):
Track your Commander pod's games, life totals, stats, decks and game nights.

**Full description** (4000 max):

PodPal keeps score for your Commander playgroup.

Play
• Life totals for 2 to 6 players, laid out for a phone in the middle of the table
• Commander damage, who went first and who took who out
• Record the game when it ends, or play without signing in

Your pod
• A leaderboard with Elo, seasons and badges
• Every game with its story: knockouts, scoops, borrowed decks and alt wins
• Stats on decks, colors, rivals and how going first plays out
• Game nights with RSVPs, posted to your Discord server if you like

Your decks
• Link a deck list and see its bracket
• A power score from the list and how the deck actually does at your table

PodPal is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
Card data and images are provided by Scryfall.

**Category:** Entertainment (**you decide**: Tools also fits)
**Contact email:** turner.home.labs@gmail.com
**Website:** https://podpal.app
**Privacy policy:** https://podpal.app/privacy

## Graphics (`docs/launch/play/`)

| Asset | File |
|---|---|
| App icon, 512×512 | `icon-512.png` |
| Feature graphic, 1024×500 | `feature-graphic.png` |
| Phone screenshots, 1080×1920 (the live game is 1920×1080) | `screenshots-night/` (night theme), `screenshots-day/` (day theme) |

Use one set: night is the app's default look. The screenshots use the demo pod, not real players. To shoot
them again: `tools/v2-check/stack.sh up 0 && tools/v2-check/stack.sh native 0`, then
`SHOTS_SCALE=3 node tools/v2-check/shots.mjs --slot 0 --native --routes tools/launch/store-routes --size 360x640 --reduced-motion --theme night --out <dir>`.

## App content

**Privacy policy:** https://podpal.app/privacy

**Ads:** No ads.

**App access:** Some features need sign-in. Instructions for reviewers: "Sign in with any Google account.
Then create a pod from the Pod tab to record games. The live game is available without signing in from
Play without signing in."

**Target audience:** 13 and over (13–15, 16–17, 18+). The privacy policy says PodPal isn't for under-13s.

**Content rating questionnaire** (IARC; category: reference, news, or educational is wrong, pick
"All other app types"):
- Violence: the app shows Magic card art, which can show fantasy combat. Answer yes to fantasy violence
  only if the questionnaire asks about images of it (**you decide**; expect a 7+ or Teen-style rating
  either way).
- Sexual content, profanity, drugs, gambling: no.
- Users can interact or exchange content: yes (pods share names, avatars, games and messages).
- Shares the user's location: no. Digital purchases: no.

**Data safety:**

| Question | Answer |
|---|---|
| Collects or shares user data | Yes, collects. Doesn't share (posting a game night to Discord is set up by the pod's admin, which Play counts as user-initiated) |
| Encrypted in transit | Yes |
| Users can ask for deletion | Yes: in the app (Me → Settings → Delete account) and on the web at https://podpal.app (Edit profile → Delete account). Deletion URL: https://podpal.app/privacy |

Data types collected (none shared, none sold, none for ads):

| Type | Required? | Purpose |
|---|---|---|
| Personal info → Name | Required to sign in | App functionality, account management |
| Personal info → Email address | Required to sign in | Account management |
| Personal info → User IDs (Google, Apple, Discord account IDs) | Required to sign in (Discord optional) | Account management, app functionality |
| Photos and videos → Photos (a custom avatar or pod picture) | Optional | App functionality |
| App activity → Other user-generated content (decks, games, game night answers, kill messages) | Required | App functionality |
| App info and performance → Diagnostics (server error and performance logs) | Required | App functionality |
| Device or other IDs (push notification token) | Optional | App functionality (notifications) |

Data is processed ephemerally: no. Collection can be avoided: yes for the optional rows above; the live
game works without an account.

**Account deletion:** in-app path above; web link https://podpal.app/privacy.

**News app / government / financial / health:** none.
