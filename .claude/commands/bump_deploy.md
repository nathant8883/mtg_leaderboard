# Bump Version and Deploy

Raise the web and API patch versions and release, on the homeserver (this box is production):

```bash
tools/launch/release.sh --bump
```

It bumps `APP_VERSION` in `apps/web/src/version.ts` and `api_version` in `backend/app/config.py`
(e.g. 3.0.1 -> 3.0.2) as a commit on main, then backs up the database, rebuilds, checks the
served versions and pushes. The service worker's cache name follows `APP_VERSION` at build time;
never edit `sw.js`.
