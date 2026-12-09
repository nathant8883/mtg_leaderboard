#!/usr/bin/env bash
# A routine release of the server and the website, after the cutover: backs up the prod
# database, brings the prod checkout's main up to what is being released, rebuilds the backend
# and web containers, checks the versions they serve, then pushes main.
#
#   tools/launch/release.sh                 # release main as it stands in the prod checkout
#   tools/launch/release.sh <branch>        # fast-forward main to <branch> first
#   tools/launch/release.sh --bump [...]    # also raise the web and API patch versions, as a commit on main
#   tools/launch/release.sh --no-push [...] # leave main unpushed
#
# Undo with tools/launch/rollback.sh (it reads the last-release line this writes).
# The phone apps are released apart: an update with `eas update --channel production`, or a store build.
set -euo pipefail

PROD=${PROD:-$HOME/mtg_leaderboard}
BACKUPS=${BACKUPS:-/mnt/titan/backups/podpal}
MONGO=${MONGO:-mtg-mongodb}
PUSH=1
BUMP=0
BRANCH=
for arg in "$@"; do
  case "$arg" in
    --no-push) PUSH=0 ;;
    --bump) BUMP=1 ;;
    -*) echo "unknown option $arg" >&2; exit 2 ;;
    *) BRANCH=$arg ;;
  esac
done

VERSION_TS="$PROD/apps/web/src/version.ts"
CONFIG_PY="$PROD/backend/app/config.py"
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUPS"

echo "1/6 Backing up the prod database"
backup="$BACKUPS/mtg_leaderboard-$stamp.archive.gz"
docker exec "$MONGO" mongodump --quiet --archive --gzip --db mtg_leaderboard > "$backup"
echo "    $backup ($(du -h "$backup" | cut -f1))"

echo "2/6 Bringing main up to date"
before=$(git -C "$PROD" rev-parse main)
# rollback.sh reads this: the commit to go back to, and the backup taken just now
echo "$before $backup" > "$BACKUPS/last-cutover"
git -C "$PROD" checkout -q main
if [[ -n "$BRANCH" ]]; then
  git -C "$PROD" merge -q --ff-only "$BRANCH"
fi
if [[ $BUMP == 1 ]]; then
  web=$(grep -oP "APP_VERSION = '\K[^']+" "$VERSION_TS")
  api=$(grep -oP 'api_version: str = "\K[^"]+' "$CONFIG_PY")
  next() { awk -F. -v OFS=. '{ $NF = $NF + 1; print }' <<< "$1"; }
  sed -i "s/APP_VERSION = '$web'/APP_VERSION = '$(next "$web")'/" "$VERSION_TS"
  sed -i "s/api_version: str = \"$api\"/api_version: str = \"$(next "$api")\"/" "$CONFIG_PY"
  git -C "$PROD" commit -q -m "Bump version to $(next "$web") (API $(next "$api"))" -- "$VERSION_TS" "$CONFIG_PY"
  echo "    web $web -> $(next "$web"), API $api -> $(next "$api")"
fi
echo "    main: ${before:0:7} -> $(git -C "$PROD" rev-parse --short main)"

echo "3/6 CI for this commit"
if command -v gh > /dev/null; then
  (cd "$PROD" && gh run list --commit "$(git rev-parse main)" --limit 1 --json conclusion,status,url \
     --jq '.[] | "    \(.status) \(.conclusion // "") \(.url)"' 2> /dev/null) || true
fi

echo "4/6 Rebuilding the backend and web containers"
(cd "$PROD" && docker compose up -d --build backend frontend)

echo "5/6 Checking what they serve"
want_api=$(grep -oP 'api_version: str = "\K[^"]+' "$CONFIG_PY")
want_web=$(grep -oP "APP_VERSION = '\K[^']+" "$VERSION_TS")
for _ in $(seq 30); do
  api=$(curl -fs http://localhost:7777/openapi.json | grep -oP '"version":\s*"\K[^"]+' | head -1 || true)
  [[ "$api" == "$want_api" ]] && break
  sleep 2
done
web=$(curl -fs http://localhost:3000/sw.js | grep -o "\"$want_web\"" | head -1 || true)
echo "    API $api (want $want_api), web ${web:-none} (want \"$want_web\")"
[[ "$api" == "$want_api" && "$web" == "\"$want_web\"" ]]

if [[ $PUSH == 1 ]]; then
  echo "6/6 Pushing main"
  git -C "$PROD" push -q origin main
else
  echo "6/6 Not pushed (--no-push): git -C $PROD push origin main when happy"
fi
echo "Released. Backup: $backup"
