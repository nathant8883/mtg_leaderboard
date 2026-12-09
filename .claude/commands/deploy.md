---
description: Release the server and website on podpal.app (run on the homeserver)
---

This box is production. Release main as it stands in ~/mtg_leaderboard:

```bash
tools/launch/release.sh
```

It backs up the database, rebuilds the backend and web containers, checks the versions they
serve and pushes main. `tools/launch/release.sh <branch>` fast-forwards main to a branch first;
`--no-push` leaves main unpushed. Undo with `tools/launch/rollback.sh` (`--restore-db` also puts
the database back).
