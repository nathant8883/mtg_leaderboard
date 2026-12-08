#!/usr/bin/env bash
# Puts podpal.app back on the app it ran before tools/launch/cutover.sh: resets
# main in the prod checkout to the commit recorded at cutover and rebuilds.
#
#   tools/launch/rollback.sh               # code only; the data v2 wrote stays
#   tools/launch/rollback.sh --restore-db  # also restore the database from the cutover backup
#
# v2 changes no existing data, so the code-only rollback is normally enough;
# --restore-db drops every game, deck and player change made since the cutover.
# If main was already pushed, origin/main still has v2 afterwards: push with
# --force-with-lease when you want GitHub back too.
set -euo pipefail

PROD=${PROD:-$HOME/mtg_leaderboard}
BACKUPS=${BACKUPS:-/mnt/titan/backups/podpal}
MONGO=${MONGO:-mtg-mongodb}
read -r before backup < "$BACKUPS/last-cutover"

echo "1/3 Resetting main to ${before:0:7}"
git -C "$PROD" checkout -q main
git -C "$PROD" reset -q --hard "$before"

if [[ "${1:-}" == "--restore-db" ]]; then
  echo "2/3 Restoring the database from $backup"
  docker exec -i "$MONGO" mongorestore --quiet --archive --gzip --drop --nsInclude 'mtg_leaderboard.*' < "$backup"
else
  echo "2/3 Database left as it is"
fi

echo "3/3 Rebuilding the backend and web containers"
(cd "$PROD" && docker compose up -d --build backend frontend)
curl -fs http://localhost:7777/openapi.json | grep -oP '"version":\s*"\K[^"]+' | head -1 | sed 's/^/    API /'
echo "Rolled back to ${before:0:7}"
