# Launch checklist: PodPal v2

Everything that can be ready ahead of time is ready on `design-v2-app`. What is left is listed here in the
order to do it. Nothing below has been done to prod or the stores yet.

Two releases, in this order:

1. **Web cutover**: podpal.app moves from today's app to v2. The Android app needs this first: its
   production build talks to podpal.app, which only has v2's API after the cutover.
2. **Android release**: the Play Store app, through closed testing first.

## Already done

- v2 has everything on `main` (2.4.5 merged in). The web app is 3.0.0, the API 3.3.0.
- Staging runs it on a copy of prod data. No data migration is needed: v2 only adds fields and collections.
- People stay signed in across the cutover: v2 reads the same saved sign-in and still accepts today's tokens.
  Games recorded offline in today's app and not yet synced carry over (same offline database).
- The old `/api/...` addresses still answer, so a copy of today's app still open in a browser keeps working
  until it reloads.
- Prod's images build from v2 with prod's compose file, and the server starts in production mode
  (dev login refused). Checked under a throwaway project name; prod was not touched.
- `tools/launch/cutover.sh` and `tools/launch/rollback.sh` are written. The backup, restore, fast-forward
  and reset steps were rehearsed on staging and on a throwaway clone.
- The app has Continue with Google (shown once the client ID is set), checked on the emulator: Google's
  sign-in sheet opens, and cancelling it returns to the login.
- Deleting an account now also removes its push devices and turns its game night answers into
  "Former player". The privacy policy covers notifications, Discord, game nights and the card data sources.
- Play Store assets and drafts: `docs/launch/play/` and `docs/launch/play-listing.md`.

## 1. Web cutover

### Before (you)

Add to prod's `backend/.env` in `~/mtg_leaderboard` (all optional: game nights work without them, nothing
posts to Discord and no notifications go out):

| Setting | Value |
|---|---|
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `cd ~/mtg_leaderboard-v2/backend && uv run python ../tools/launch/vapid-keys.py`, then paste the two lines in |
| `DISCORD_APPLICATION_ID` | `1579915339439939776` |
| `DISCORD_PUBLIC_KEY` | Developer Portal → General Information |
| `DISCORD_BOT_TOKEN` | Developer Portal → Bot → Reset Token |
| `DISCORD_CLIENT_SECRET` | Developer Portal → OAuth2 → Reset Secret |
| `DISCORD_REDIRECT_URI` | `https://podpal.app/api/discord/connect/callback` |

In the Discord Developer Portal, add `https://podpal.app/api/discord/connect/callback` under OAuth2 → Redirects.

### Cut over

```bash
~/mtg_leaderboard-v2/tools/launch/cutover.sh            # backup, fast-forward main, rebuild, check, push
~/mtg_leaderboard-v2/tools/launch/cutover.sh --no-push  # the same without the push
```

The backup lands in `/mnt/titan/backups/podpal/`.

### After

- Discord Developer Portal → General Information → Interactions Endpoint URL:
  `https://podpal.app/api/discord/interactions`. Discord checks the address when you save it, so this only
  works once v2 is live.
- Open podpal.app on your phone and check it updates to 3.0.0 (Settings → Version).

### If it goes wrong

```bash
~/mtg_leaderboard-v2/tools/launch/rollback.sh               # back to today's app; data v2 wrote stays
~/mtg_leaderboard-v2/tools/launch/rollback.sh --restore-db  # also restore the database from the backup
```

`--restore-db` drops every change made since the cutover. If main was already pushed, push the rollback
with `--force-with-lease` when you want GitHub back too.

## 2. Android release

### You

1. **Firebase** (Android push): done. Project `podpal-75e59` (number 633748003886); its
   `google-services.json` is committed in `apps/mobile`. Checked on the emulator: Firebase starts and the
   device registers an Expo push token. Still to do (you): Project settings → Service accounts → Generate
   new private key, and upload that file on expo.dev → podpal → Credentials → Android → `app.podpal` →
   FCM V1 service account key. It's a secret: don't send it to me.
2. **Google sign-in**: the web client ID (`951717692773-dnib…`, the one podpal.app signs in with, in Cloud project 951717692773) is in
   `apps/mobile/eas.json`. That project is not the Firebase one, so the Android client goes in it by hand:
   Cloud Console → project 951717692773 → APIs & Services → Credentials → Create credentials → OAuth client
   ID → Android, package `app.podpal`, SHA-1 `6E:35:CF:18:BC:DC:83:13:FF:88:0F:36:A1:99:46:C0:7D:F8:AF:4A`
   (the EAS signing key; read from the signed APK). Later, a second Android client with the SHA-1 of Play's
   app signing key (Play Console → App integrity). The OAuth consent screen must be published.
3. **Play Console**: sign up ($25), create the app "PodPal" (app, free, no ads), and fill in the forms from
   `docs/launch/play-listing.md`. A personal account needs a closed test with 12 testers for 14 days before
   production; an organization account (D-U-N-S number) doesn't.
4. ~~**Support email**~~: done. The privacy policy, terms and the Play listing give `turner.home.labs@gmail.com`.

### Me, once those arrive

1. A preview build against staging: Google sign-in and a test notification on your phone.
2. After the web cutover, the production build (`eas build --platform android --profile production`), an
   `.aab` for you to upload to the internal or closed testing track. The first upload has to go through Play
   Console by hand.

### iPhone (later)

An iOS OAuth client (send me its client ID; `GOOGLE_IOS_URL_SCHEME` is that ID reversed), an APNs key through
EAS for push, and an App Store Connect listing. The same screenshots and text work with small changes.

## After launch

- **CI** (`.github/workflows/ci.yml`) runs on every push to main and every pull request: backend tests,
  the API contract snapshot, core, token and phone tests, typecheck, web and phone lint, the generated
  client and the web build.
- **Server and website**: `tools/launch/release.sh` (or `--bump` to raise the patch versions first). It
  backs up the database, rebuilds, checks the served versions and pushes. `/deploy` and `/bump_deploy`
  run it. Undo with `tools/launch/rollback.sh`.
- **Phone apps, code-only fixes**: `eas update --channel production --message "…"` from `apps/mobile`.
  Phones pick it up on their next launch or two. Only builds with the same app version
  (`apps/mobile/app.json` `version`) take it.
- **Phone apps, native changes** (a new native package, app.json plugins, permissions): raise
  `version` in `apps/mobile/app.json`, make a store build and submit it.
