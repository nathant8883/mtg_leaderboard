# Game nights + Discord

**Date:** 2026-12-08
**Status:** Built and tested on `v2/game-nights`, merged into `design-v2-app`. Not tried against real Discord or on a phone yet. Picks up after v2 goes live (see "Where we stopped").
**Plan it was built from:** `~/.claude/plans/based-off-the-v2-luminous-lake-of-063d499f-94f6-434e-8838-5ecdd9003569.md`

## Why

Pods plan their nights in Discord with the sesh bot (`/create` → a card with time, length, place and RSVPs). Pod Pal knew nothing about those nights: the games were loose matches and nobody got a recap. A **game night** is a pod's scheduled evening of games, separate from tournaments (`Event`).

Decisions (Nathan, 2026-12-08):
- Pod Pal's own bot posts a sesh-style card with **Going / Maybe / Can't** buttons and keeps it current. It replaces sesh.
- Called **Game night**; it lives in the Events tab beside tournaments.
- Created from the app **or** with `/podpal night` in Discord.
- Notifications: phone push (Expo), web push (PWA), a Discord reminder, a Discord wrap-up. No DMs.
- **Multi-tenant:** every Discord setting belongs to a pod (server, channel, timezone), set by that pod's admin. Only the bot application's own credentials are global, like the Google client ID. One Discord server can hold several pods.

## What it does

- **Create:** Events → New → Game night (title, date, start, length, where, notes, host), or `/podpal night` in Discord (a form: title, when such as "Tuesday 6pm", length, where, notes). In a pod's own channel the form is that pod's; elsewhere in a server several pods share, the bot asks "Which pod?".
- **RSVP:** in the app or with the card's buttons; both edit the same card. Someone who answers in Discord without a linked Pod Pal account gets a private "Link Pod Pal" button; linking claims their earlier answers.
- **Reminder:** 2 hours before: push to going + maybe, and a channel message pinging them. Pod members get a push when a night is created.
- **Games count automatically:** a game belongs to the pod's night it *started* in (`Match.started_at`, sent by the tracker). Re-timing a night re-sorts its games; cancelling releases them; "End night" closes the window early.
- **Wrap-up:** 1 hour after the end (or at once with End night): games and table time, MVP, most knockouts, fastest win, longest game, went-first wins, scoops, alt wins, each player's line with Elo change, and turnout (no-shows, walk-ins). Shown in the app, pushed to who played, posted to Discord. A game saved late edits the posted wrap-up.
- **Connect a pod:** pod manage → Discord → Connect (adds the bot to a server) → pick the channel. The admin's device timezone becomes the pod's (for reading times typed in Discord).
- Discord parts hide themselves when the server has no Discord app configured; the Notifications switch hides when there is no web push key. Game nights work without either.

## Where things are

**Backend** (`backend/app`)
- `models/game_night.py` — `GameNight` (RSVPs embedded; status derived: upcoming / live / over / wrapped / cancelled). `models/push.py` — `PushTarget`.
- `Pod`: `discord_guild_id`, `discord_guild_name`, `discord_channel_id`, `discord_channel_name`, `timezone`. `Player`: `discord_id`, `discord_username`. `Match`: `started_at`, `game_night_id`.
- `routers/game_nights.py` (`/game-nights`), `routers/discord.py` (`/discord`: pod connect, channels, account link, `POST /discord/interactions`), `routers/push.py` (`/push`).
- `services/game_nights/`: `linking.py` (which games belong to which night), `wrapup.py` (pure stats), `effects.py` (card, reminder, wrap-up, pushes; never raises into a request), `scheduler.py` (one-minute loop, started in `main.py`).
- `services/discord/`: `client.py` (REST, no-op when unconfigured), `cards.py` (what the bot posts), `verify.py` (Ed25519 request check), `parse.py` (reading "Tuesday 6pm" / "3h 30m"). `services/notify.py` (Expo + web push; drops dead devices).
- Tests: `tests/test_game_nights.py`, `tests/test_discord.py`, helpers in `tests/night_helpers.py`.

**Shared:** `packages/core/src/areas/nights.ts` (+ `test/nights.test.ts`); `buildMatchRequest` sends `started_at`; `packages/api-client` regenerated.

**Web:** `pages/NightEdit.tsx`, `NightPage.tsx`, `LinkDiscord.tsx`; `components/nights/*` (card, home card, wrap-up, pod Discord row, notifications row, push); `src/sw.ts` (the service worker moved to injectManifest to handle `push` and `notificationclick`, same caching as before).

**Mobile:** `features/nights/*`, routes under `app/(tabs)/events/nights/` and `app/link/discord.tsx`, `app/+native-intent.tsx` (Discord connect return). `expo-notifications` added (native: needs a new build, see below).

## Configuration

All in `backend/.env`. Nothing Discord or push is set in production yet.

| Setting | What | Where it comes from |
|---|---|---|
| `DISCORD_APPLICATION_ID` | `1579915339439939776` | Developer Portal → General Information |
| `DISCORD_PUBLIC_KEY` | `3bf02dc3551dd1c68dc90969ef7297d542a925675569aa541f2a7ebe20cc60d5` | same page |
| `DISCORD_BOT_TOKEN` | secret | Bot → Reset Token |
| `DISCORD_CLIENT_SECRET` | secret | OAuth2 → Reset Secret |
| `DISCORD_REDIRECT_URI` | `https://podpal.app/api/discord/connect/callback` in production (default is localhost) | must match a redirect in the portal |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | web push key pair | generate once per environment; a local dev pair is in `~/mtg_leaderboard-v2-nights/backend/.env` |
| `VAPID_SUBJECT` | default `https://podpal.app` | |

Developer Portal (app "PodPal"):
- **OAuth2 → Redirects:** `http://localhost:7777/api/discord/connect/callback` and `https://podpal.app/api/discord/connect/callback`.
- **Bot:** Public Bot on (other pods add it too). No privileged intents.
- **General Information → Interactions Endpoint URL:** `https://podpal.app/api/discord/interactions` once deployed. Discord checks the address when it is saved, so leave it empty until something serving this code answers there; otherwise the page shows "interactions endpoint url could not be verified" and refuses to save.
- The `/podpal night` command registers itself when the backend starts with the bot token set.

Phone push: Android needs a Firebase project with FCM credentials uploaded to EAS for `podpal`; iOS needs an APNs key through EAS. `expo-notifications` is a native module, so it ships in a new build, never as an OTA update to a build without it.

## Where we stopped (2026-12-08)

Done: the app is created in the Developer Portal (ID and public key above, description and tags filled in). The local dev `.env` in the `v2/game-nights` worktree has the ID, public key and a VAPID pair, on the test Mongo (`127.0.0.1:27099`, database `podpal_nights_dev`).

Next, in order:
1. Clear the Interactions Endpoint URL in the portal and save the rest.
2. OAuth2: copy the client secret, add both redirects. Bot: reset and copy the token. Put both secrets in `backend/.env` (never in chat or git).
3. Test end to end before deploying: run the backend locally behind a temporary public tunnel (cloudflared quick tunnel; not installed yet, needs Nathan's OK), paste `<tunnel>/api/discord/interactions` into the portal, connect a test pod, run `/podpal night`, RSVP both ways, save a game in the window, End night, check the wrap-up in Discord.
4. With v2 live: set the production `.env` values above, set the endpoint to `https://podpal.app/api/discord/interactions`, connect the real pod.
5. Android push: Firebase/FCM in EAS, then a build with `expo-notifications`.

## Choices made while building

- Any pod member can create, edit, cancel and end a night (like tournaments). Connecting Discord is for pod admins.
- Cancel night asks first (like cancelling a tournament); End night, Disconnect and Unlink don't.
- Reminder 2 hours before; wrap-up 1 hour after the set end. Both are constants in `services/game_nights/effects.py`.
- A night created less than 2 hours before it starts skips the separate reminder (the new-night push stands in).
- Games saved before clients sent `started_at` are placed by save time minus duration.
- The web sign-in now returns to the page that sent you to sign in (all signed-in pages).
- Native date and time pickers are built from the kit, so Android and iOS match.
