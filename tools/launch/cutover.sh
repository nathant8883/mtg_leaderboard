#!/usr/bin/env bash
# Puts v2 live on podpal.app: backs up the prod database, fast-forwards main to
# design-v2-app in the prod checkout, rebuilds the backend and web containers,
# checks the versions they serve, then pushes main.
#
#   tools/launch/cutover.sh            # everything, push included
#   tools/launch/cutover.sh --no-push  # leave main unpushed (rollback stays a local reset)
#
# Undo with tools/launch/rollback.sh.
set -euo pipefail

PROD=${PROD:-$HOME/mtg_leaderboard}
BRANCH=${BRANCH:-design-v2-app}
BACKUPS=${BACKUPS:-/mnt/titan/backups/podpal}
MONGO=${MONGO:-mtg-mongodb}
PUSH=1
[[ "${1:-}" == "--no-push" ]] && PUSH=0

stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUPS"

echo "1/5 Backing up the prod database"
backup="$BACKUPS/mtg_leaderboard-$stamp.archive.gz"
docker exec "$MONGO" mongodump --quiet --archive --gzip --db mtg_leaderboard > "$backup"
echo "    $backup ($(du -h "$backup" | cut -f1))"

echo "2/5 Fast-forwarding main to $BRANCH"
before=$(git -C "$PROD" rev-parse main)
echo "$before $backup" > "$BACKUPS/last-cutover"
git -C "$PROD" checkout -q main
git -C "$PROD" merge -q --ff-only "$BRANCH"
echo "    main: ${before:0:7} -> $(git -C "$PROD" rev-parse --short main)"
# The old web app's folder only keeps ignored build files now
rm -rf "$PROD/frontend"

echo "3/5 Rebuilding the backend and web containers"
(cd "$PROD" && docker compose up -d --build backend frontend)

echo "4/5 Checking what they serve"
want_api=$(grep -oP 'api_version: str = "\K[^"]+' "$PROD/backend/app/config.py")
want_web=$(grep -oP "APP_VERSION = '\K[^']+" "$PROD/apps/web/src/version.ts")
for _ in $(seq 30); do
  api=$(curl -fs http://localhost:7777/openapi.json | grep -oP '"version":\s*"\K[^"]+' | head -1 || true)
  [[ "$api" == "$want_api" ]] && break
  sleep 2
done
web=$(curl -fs http://localhost:3000/sw.js | grep -o "\"$want_web\"" | head -1 || true)
echo "    API $api (want $want_api), web ${web:-none} (want \"$want_web\")"
[[ "$api" == "$want_api" && "$web" == "\"$want_web\"" ]]

if [[ $PUSH == 1 ]]; then
  echo "5/5 Pushing main"
  git -C "$PROD" push -q origin main
else
  echo "5/5 Not pushed (--no-push): git -C $PROD push origin main when happy"
fi
echo "Live. Backup: $backup"
