#!/usr/bin/env bash
# A local PodPal stack for looking at the app beside the v2 mocks.
#
#   stack.sh up <slot> [worktree]   seed the slot's database, start that worktree's backend and web app
#   stack.sh native <slot> [dev]    the worktree's mobile app in a browser: exported and served as files,
#                                   or with "dev" from Expo's dev server (Fast Refresh)
#   stack.sh down <slot>            stop what this script started for the slot
#   stack.sh status                 every slot and what is running in it
#
# A slot is a number. It fixes the ports and the database:
#   backend     7900 + slot
#   web         5900 + slot
#   native web  6900 + slot
#   database    podpal_v2_demo_<slot> on mongodb://127.0.0.1:27099
#
# Environment:
#   SEED_TODAY        YYYY-MM-DD. Seeds as of that day and makes the backend treat it as today.
#   ACCESS_TOKEN_MINUTES  How long a sign-in lasts before it must be renewed (the backend default is 60).
#   V2_STATE_DIR      where pids, logs and generated config live (default /tmp/podpal-v2-check)
#   V2_BACKEND_PORT, V2_WEB_PORT, V2_NATIVE_PORT, V2_DATABASE, V2_MONGODB_URL   override the slot's defaults
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
STATE_ROOT="${V2_STATE_DIR:-/tmp/podpal-v2-check}"
SERVICES=(backend web native)

die() { echo "stack: $*" >&2; exit 1; }

usage() { sed -n '2,19p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

slot_dir() { echo "$STATE_ROOT/slot-$1"; }

need_slot() {
  [[ "${1:-}" =~ ^-?[0-9]+$ ]] || die "slot must be a number"
}

# --- processes: only ever the ones recorded here, and only while they are still the same process ---

started_at() { ps -o lstart= -p "$1" 2>/dev/null | xargs; }

is_ours() {  # <dir> <service>: the recorded process is still running
  local file="$1/$2.pid" pid stamp
  [[ -f "$file" ]] || return 1
  read -r pid stamp < "$file" || return 1
  [[ -n "$pid" && "$(started_at "$pid" | tr ' ' '_')" == "$stamp" ]]
}

launch() {  # <dir> <service> <cwd> <command...>: start in its own process group and record it
  local dir="$1" service="$2" cwd="$3" pid
  shift 3
  # exec all the way down: nothing of this script stays behind holding the caller's terminal or pipe
  (
    cd "$cwd" || exit 1
    exec setsid bash -c 'echo $$ > "$0"; exec "$@"' "$dir/$service.pid.new" "$@" \
      > "$dir/$service.log" 2>&1 < /dev/null
  ) &
  for _ in $(seq 50); do [[ -s "$dir/$service.pid.new" ]] && break; sleep 0.1; done
  pid="$(cat "$dir/$service.pid.new")"
  echo "$pid $(started_at "$pid" | tr ' ' '_')" > "$dir/$service.pid"
  rm -f "$dir/$service.pid.new"
}

stop() {  # <dir> <service>
  local dir="$1" service="$2" pid
  if is_ours "$dir" "$service"; then
    read -r pid _ < "$dir/$service.pid"
    kill -TERM -- "-$pid" 2>/dev/null || true
    for _ in $(seq 50); do kill -0 -- "-$pid" 2>/dev/null || break; sleep 0.2; done
    kill -KILL -- "-$pid" 2>/dev/null || true
    echo "stopped $service (pid $pid)"
  fi
  rm -f "$dir/$service.pid"
}

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

wait_for() {  # <dir> <service> <url>
  local dir="$1" service="$2" url="$3"
  for _ in $(seq 240); do
    curl -fsS -o /dev/null "$url" 2>/dev/null && return 0
    is_ours "$dir" "$service" || break
    sleep 0.5
  done
  echo "--- $dir/$service.log" >&2
  tail -n 40 "$dir/$service.log" >&2 || true
  return 1
}

# --- slot settings ---

load_slot() {  # <slot>: ports and names, from the slot's saved settings when it is up
  SLOT="$1"
  DIR="$(slot_dir "$SLOT")"
  BACKEND_PORT="${V2_BACKEND_PORT:-$((7900 + SLOT))}"
  WEB_PORT="${V2_WEB_PORT:-$((5900 + SLOT))}"
  NATIVE_PORT="${V2_NATIVE_PORT:-$((6900 + SLOT))}"
  DATABASE="${V2_DATABASE:-podpal_v2_demo_$SLOT}"
  MONGODB="${V2_MONGODB_URL:-mongodb://127.0.0.1:27099}"
}

read_setting() { sed -n "s/^$2=//p" "$1/slot.env" 2>/dev/null | head -n 1; }

# --- commands ---

cmd_up() {
  need_slot "${1:-}"
  load_slot "$1"
  local worktree
  worktree="$(cd "${2:-$REPO}" && pwd)" || die "no such worktree: ${2:-}"
  [[ -d "$worktree/backend/app" && -d "$worktree/apps/web" ]] || die "$worktree is not a PodPal checkout"

  mkdir -p "$DIR"
  for service in "${SERVICES[@]}"; do stop "$DIR" "$service"; done
  for port in "$BACKEND_PORT" "$WEB_PORT"; do
    port_open "$port" && die "port $port is in use by something this script did not start"
  done

  local web_origins="\"http://127.0.0.1:$WEB_PORT\",\"http://localhost:$WEB_PORT\""
  local native_origins="\"http://127.0.0.1:$NATIVE_PORT\",\"http://localhost:$NATIVE_PORT\""
  cat > "$DIR/slot.env" <<EOF
slot=$SLOT
worktree=$worktree
backend_port=$BACKEND_PORT
web_port=$WEB_PORT
native_port=$NATIVE_PORT
database=$DATABASE
mongodb_url=$MONGODB
seed_today=${SEED_TODAY:-}
backend_url=http://127.0.0.1:$BACKEND_PORT
web_url=http://127.0.0.1:$WEB_PORT
native_url=http://127.0.0.1:$NATIVE_PORT
EOF

  # Seed: the worktree's own seed when it has one, otherwise this checkout's against its backend
  local seed="$worktree/backend/scripts/seed_v2_demo.py"
  [[ -f "$seed" ]] || seed="$REPO/backend/scripts/seed_v2_demo.py"
  echo "seeding $DATABASE"
  ( cd "$DIR" && MONGODB_URL="$MONGODB" DATABASE_NAME="$DATABASE" SEED_BACKEND_DIR="$worktree/backend" \
      uv run --quiet --project "$worktree/backend" python "$seed" > "$DIR/seed.log" 2>&1 ) \
    || { tail -n 30 "$DIR/seed.log" >&2; die "seed failed ($DIR/seed.log)"; }
  tail -n 1 "$DIR/seed.log"

  # Backend: started from the state directory, which has no .env, so nothing but this environment configures it
  local backend_env=(
    "MONGODB_URL=$MONGODB" "DATABASE_NAME=$DATABASE" "ENVIRONMENT=development"
    "JWT_SECRET_KEY=$(openssl rand -hex 32)" "LOGFIRE_TOKEN="
    "CORS_ORIGINS=[$web_origins,$native_origins]" "FRONTEND_URL=http://127.0.0.1:$WEB_PORT"
  )
  [[ -n "${SEED_TODAY:-}" ]] && backend_env+=("SEASON_TODAY_OVERRIDE=$SEED_TODAY")
  [[ -n "${ACCESS_TOKEN_MINUTES:-}" ]] && backend_env+=("ACCESS_TOKEN_MINUTES=$ACCESS_TOKEN_MINUTES")
  launch "$DIR" backend "$DIR" env "${backend_env[@]}" \
    uv run --quiet --project "$worktree/backend" uvicorn app.main:app \
    --app-dir "$worktree/backend" --host 127.0.0.1 --port "$BACKEND_PORT"
  wait_for "$DIR" backend "http://127.0.0.1:$BACKEND_PORT/" || { cmd_down "$SLOT" >/dev/null; die "backend did not start"; }

  # Web: the worktree's own vite config, with /api sent to this slot's backend
  cat > "$DIR/vite.stack.config.mjs" <<EOF
// Written by tools/v2-check/stack.sh. The worktree's vite config with /api proxied to the slot's backend.
import base from '$worktree/apps/web/vite.config.ts'

const target = 'http://127.0.0.1:$BACKEND_PORT'
const withProxy = (config) => ({
  ...config,
  server: { ...config.server, proxy: { ...config.server?.proxy, '/api': { target, changeOrigin: true } } },
})

export default typeof base === 'function' ? async (env) => withProxy(await base(env)) : withProxy(await base)
EOF
  launch "$DIR" web "$worktree/apps/web" env VITE_ENVIRONMENT=development \
    npx --no-install vite --config "$DIR/vite.stack.config.mjs" --host 127.0.0.1 --port "$WEB_PORT" --strictPort
  wait_for "$DIR" web "http://127.0.0.1:$WEB_PORT/" || { cmd_down "$SLOT" >/dev/null; die "web did not start"; }

  local who
  who="$(curl -fsS -X POST "http://127.0.0.1:$WEB_PORT/api/auth/dev/login" | sed -n 's/.*"name":"\([^"]*\)".*/\1/p')" \
    || { cmd_down "$SLOT" >/dev/null; die "dev login through the web app failed"; }
  echo "slot $SLOT is up ($worktree)"
  echo "  web      http://127.0.0.1:$WEB_PORT   dev login: $who"
  echo "  backend  http://127.0.0.1:$BACKEND_PORT"
  echo "  logs     $DIR"
}

cmd_native() {
  need_slot "${1:-}"
  load_slot "$1"
  local mode="${2:-export}"
  [[ "$mode" == export || "$mode" == dev ]] || die "native takes nothing or \"dev\" after the slot"
  [[ -f "$DIR/slot.env" ]] && is_ours "$DIR" backend || die "slot $SLOT is not up"
  local worktree backend_port url
  worktree="$(read_setting "$DIR" worktree)"
  backend_port="$(read_setting "$DIR" backend_port)"
  NATIVE_PORT="$(read_setting "$DIR" native_port)"  # the port the backend's CORS was opened for
  url="http://127.0.0.1:$NATIVE_PORT"
  [[ -f "$worktree/apps/mobile/metro.config.js" ]] || die "$worktree/apps/mobile has no metro.config.js: this commit's app does not run in a browser"

  stop "$DIR" native
  port_open "$NATIVE_PORT" && die "port $NATIVE_PORT is in use by something this script did not start"

  # The app reads both at build time (apps/mobile/src/lib/config.ts): the slot's backend, and the Dev Login button
  local app_env=("EXPO_PUBLIC_API_URL=http://127.0.0.1:$backend_port" "EXPO_PUBLIC_DEV_LOGIN=1" "EXPO_NO_TELEMETRY=1")

  if [[ "$mode" == dev ]]; then
    # BROWSER=none: nothing is opened on this machine. No CI=1: that would turn Fast Refresh off.
    launch "$DIR" native "$worktree/apps/mobile" env "${app_env[@]}" BROWSER=none \
      npx --no-install expo start --localhost --port "$NATIVE_PORT"
    wait_for "$DIR" native "$url/" || { stop "$DIR" native; die "expo start did not come up"; }
    # The page answers at once but its bundle is built on first request: ask for it now, so the first look is not a blank wait
    local bundle
    bundle="$(curl -fsS "$url/" | grep -o 'src="[^"]*\.bundle[^"]*"' | head -n 1 | sed 's/^src="//; s/"$//; s/&amp;/\&/g')"
    [[ -n "$bundle" ]] || { stop "$DIR" native; die "no bundle in the dev server's page ($DIR/native.log)"; }
    echo "bundling $worktree/apps/mobile for the browser"
    curl -fsS -o /dev/null "$url$bundle" \
      || { tail -n 40 "$DIR/native.log" >&2; stop "$DIR" native; die "the dev server could not build the bundle"; }
  else
    echo "exporting $worktree/apps/mobile for the browser"
    rm -rf "$DIR/native-dist"
    ( cd "$worktree/apps/mobile" && env "${app_env[@]}" CI=1 \
        npx --no-install expo export -p web --clear --output-dir "$DIR/native-dist" > "$DIR/native-export.log" 2>&1 ) \
      || { tail -n 40 "$DIR/native-export.log" >&2; die "expo export failed ($DIR/native-export.log)"; }
    # serve-static.mjs sends the cross-origin isolation headers the app's SQLite needs
    launch "$DIR" native "$DIR" node "$HERE/serve-static.mjs" "$DIR/native-dist" "$NATIVE_PORT"
    wait_for "$DIR" native "$url/" || { stop "$DIR" native; die "native web did not start"; }
  fi

  local headers
  headers="$(curl -fsS -D - -o /dev/null "$url/")"
  grep -qi '^cross-origin-embedder-policy:' <<<"$headers" \
    || { stop "$DIR" native; die "the page at $url is not cross-origin isolated, so the app would not start"; }
  echo "  native   $url   ($mode)"
}

cmd_down() {
  need_slot "${1:-}"
  local dir
  dir="$(slot_dir "$1")"
  [[ -d "$dir" ]] || { echo "slot $1 has nothing running"; return 0; }
  for service in "${SERVICES[@]}"; do stop "$dir" "$service"; done
  echo "slot $1 is down"
}

cmd_status() {
  local any=0 dir slot service line
  for dir in "$STATE_ROOT"/slot-*; do
    [[ -f "$dir/slot.env" ]] || continue
    any=1
    slot="$(read_setting "$dir" slot)"
    line="slot $slot  $(read_setting "$dir" worktree)  db $(read_setting "$dir" database)"
    [[ -n "$(read_setting "$dir" seed_today)" ]] && line+="  today $(read_setting "$dir" seed_today)"
    echo "$line"
    for service in "${SERVICES[@]}"; do
      if is_ours "$dir" "$service"; then
        echo "  $service  up    $(read_setting "$dir" "${service}_url")"
      elif [[ "$service" != native ]]; then
        echo "  $service  down"
      fi
    done
  done
  [[ "$any" == 1 ]] || echo "no slots"
}

case "${1:-}" in
  up) shift; cmd_up "$@" ;;
  native) shift; cmd_native "$@" ;;
  down) shift; cmd_down "$@" ;;
  status) cmd_status ;;
  -h|--help|help) usage 0 ;;
  *) usage 1 ;;
esac
