#!/usr/bin/env bash
# A debug APK of PodPal for the emulator, built in a copy of the worktree outside the repo.
#
#   build.sh --slot <n> [worktree] [--clean]             the API is that stack slot's backend
#   build.sh --slot <n> --mock [worktree]                 the API is mock-proxy.mjs in front of it, for entries with "api"
#   build.sh --api-url http://10.0.2.2:7851 [worktree]    or any origin, as the emulator sees it
#
# The worktree defaults to the one this script is in. What it does:
#   1. rsync the worktree (no node_modules, .git, backend, env files) to <build root>/<name>
#   2. npm ci there, when package-lock.json has changed
#   3. npx expo prebuild -p android there (from nothing), when the app config, package.json, the lockfile, google-services.json or assets have changed
#   4. ./gradlew :app:assembleDebug for x86_64, with the JS bundle built in (see embed-bundle.init.gradle)
# and prints the APK's path and how long it took. Nothing is written to the worktree.
#
# The APK is a standalone debug build: the bundle is inside it, expo-dev-client is left out, and
# EXPO_PUBLIC_API_URL and EXPO_PUBLIC_DEV_LOGIN=1 are fixed when the bundle is made.
#
#   --slot <n>       backend port from the slot stack.sh brought up, or 7900 + n
#   --mock           with --slot: talk to port 6900 + n, where shots.mjs runs mock-proxy.mjs in front of the backend
#   --api-url <url>  the API origin (10.0.2.2 is the host as the emulator sees it)
#   --name <name>    the build copy's folder (default: the worktree's folder name)
#   --clean          throw the copy's node_modules and android folder away first
#
# Environment: see common.sh. V2_STATE_DIR and V2_BACKEND_PORT are read the way stack.sh reads them.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage() { sed -n '2,24p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

WORKTREE="" SLOT="" API_URL="" NAME="" CLEAN=0 MOCK=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --slot) SLOT="${2:-}"; shift 2 ;;
    --slot=*) SLOT="${1#*=}"; shift ;;
    --api-url) API_URL="${2:-}"; shift 2 ;;
    --api-url=*) API_URL="${1#*=}"; shift ;;
    --name) NAME="${2:-}"; shift 2 ;;
    --name=*) NAME="${1#*=}"; shift ;;
    --clean) CLEAN=1; shift ;;
    --mock) MOCK=1; shift ;;
    -h|--help|help) usage 0 ;;
    -*) die "unknown option $1" ;;
    *) [[ -z "$WORKTREE" ]] || die "one worktree at a time"; WORKTREE="$1"; shift ;;
  esac
done

if [[ -z "$API_URL" ]]; then
  [[ "$SLOT" =~ ^-?[0-9]+$ ]] || die "give --slot <n> or --api-url <url>"
  state="${V2_STATE_DIR:-/tmp/podpal-v2-check}/slot-$SLOT/slot.env"
  port="$(sed -n 's/^backend_port=//p' "$state" 2>/dev/null | head -n 1)"
  API_URL="http://10.0.2.2:${port:-${V2_BACKEND_PORT:-$((7900 + SLOT))}}"
  [[ "$MOCK" == 0 ]] || API_URL="http://10.0.2.2:$((6900 + SLOT))"
elif [[ "$MOCK" == 1 ]]; then
  die "--mock goes with --slot (with --api-url, give the proxy's own address)"
fi
API_URL="${API_URL%/}"

WORKTREE="$(cd "${WORKTREE:-$REPO}" && pwd)" || die "no such worktree"
[[ -f "$WORKTREE/apps/mobile/app.json" ]] || die "$WORKTREE is not a PodPal checkout"
NAME="${NAME:-$(basename "$WORKTREE")}"
COPY="$BUILD_ROOT/$NAME"
STAMPS="$COPY/.v2-android"
MOBILE="$COPY/apps/mobile"
APK_OUT="$BUILD_ROOT/apk/$NAME-debug.apk"

load_toolchain
trap 'echo "build.sh: stopped at line $LINENO" >&2' ERR
STARTED=$SECONDS
phase_started=$SECONDS
phase() {  # <what just finished>
  printf '  %-9s %s\n' "$1" "$(elapsed $((SECONDS - phase_started)))"
  phase_started=$SECONDS
}
failed() {  # <what> <log>
  echo "--- $2" >&2
  grep -n -E 'FAILED|What went wrong|^e: |error:|Error:|ERR!' "$2" | head -n 20 >&2 || true
  echo "--- last lines" >&2
  tail -n 40 "$2" >&2
  die "$1 failed after $(elapsed $((SECONDS - STARTED))) (log: $2)"
}
digest() { sha256sum | cut -d' ' -f1; }

echo "building $WORKTREE"
echo "  copy      $COPY"
echo "  api       $API_URL"

if [[ "$CLEAN" == 1 ]]; then
  rm -rf "$COPY/node_modules" "$MOBILE/android" "$MOBILE/.expo" "$STAMPS"
fi
mkdir -p "$STAMPS" "$BUILD_ROOT/apk" "$BUILD_ROOT/tmp"
# Node's temp folder, which is where Metro keeps its transform cache: beside the builds, not on the root disk
export TMPDIR="$BUILD_ROOT/tmp"

# --- 1. the worktree as it stands, without what is built, secret or not part of the app ---
rsync -a --delete \
  --exclude='.git' --exclude='node_modules' --exclude='.expo' --exclude='.env' --exclude='.env.*' \
  --exclude='/backend' --exclude='/docs' --exclude='/tools' --exclude='/.v2-android' \
  --exclude='/.claude' --exclude='/.serena' --exclude='/.mcp.json' --exclude='/.github' \
  --exclude='/apps/*/dist' --exclude='/apps/mobile/android' --exclude='/apps/mobile/ios' \
  --exclude='/apps/mobile/package.json' --exclude='*.tsbuildinfo' \
  "$WORKTREE/" "$COPY/"

# The app's package.json with the development client left out of the native build: a debug build that
# links expo-dev-client opens its launcher and waits for Metro. Written only when it changes.
node - "$WORKTREE/apps/mobile/package.json" "$MOBILE/package.json" <<'EOF'
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const [from, to] = process.argv.slice(2);
const pkg = JSON.parse(readFileSync(from, 'utf8'));
// Prebuild in the copy rewrites these two scripts; start from the same text so nothing flips back and forth
pkg.scripts = { ...pkg.scripts, android: 'expo run:android', ios: 'expo run:ios' };
pkg.expo = {
  ...pkg.expo,
  autolinking: {
    ...pkg.expo?.autolinking,
    android: {
      ...pkg.expo?.autolinking?.android,
      exclude: [
        ...(pkg.expo?.autolinking?.android?.exclude ?? pkg.expo?.autolinking?.exclude ?? []),
        'expo-dev-client', 'expo-dev-launcher', 'expo-dev-menu', 'expo-dev-menu-interface',
      ],
    },
  },
};
const text = `${JSON.stringify(pkg, null, 2)}\n`;
if (!existsSync(to) || readFileSync(to, 'utf8') !== text) writeFileSync(to, text);
EOF
phase sync

# --- 2. dependencies ---
lock="$(digest < "$COPY/package-lock.json")"
if [[ ! -d "$COPY/node_modules" || "$(cat "$STAMPS/lock" 2>/dev/null)" != "$lock" ]]; then
  rm -f "$STAMPS/lock" "$STAMPS/prebuild"
  ( cd "$COPY" && npm ci --no-audit --no-fund ) > "$STAMPS/npm-ci.log" 2>&1 || failed "npm ci" "$STAMPS/npm-ci.log"
  echo "$lock" > "$STAMPS/lock"
  phase "npm ci"
fi

# --- 3. the native project ---
prebuild_inputs() {
  local path
  echo "$lock"
  cd "$MOBILE"
  for path in app.json app.config.js app.config.ts package.json google-services.json assets plugins; do
    if [[ -e "$path" ]]; then find "$path" -type f; fi
  done | LC_ALL=C sort | xargs -d '\n' sha256sum
}
prebuild="$( (prebuild_inputs) | digest)"
if [[ ! -x "$MOBILE/android/gradlew" || "$(cat "$STAMPS/prebuild" 2>/dev/null)" != "$prebuild" ]]; then
  rm -f "$STAMPS/prebuild" "$STAMPS/bundle"
  # Always from nothing: the old android folder goes first, whatever this CLI's default about cleaning is
  rm -rf "$MOBILE/android"
  ( cd "$MOBILE" && CI=1 EXPO_NO_TELEMETRY=1 EXPO_NO_GIT_STATUS=1 EXPO_NO_DOTENV=1 \
      npx --no-install expo prebuild -p android --no-install ) > "$STAMPS/prebuild.log" 2>&1 \
    || failed "expo prebuild" "$STAMPS/prebuild.log"
  echo "$prebuild" > "$STAMPS/prebuild"
  phase prebuild
fi

# --- 4. the APK ---
# Gradle re-makes the bundle only when a file under apps/mobile changes. It does not know about the
# workspace packages (packages/*) or the environment, so when any of those differ the old bundle goes first.
bundle_inputs() {
  echo "$lock $API_URL"
  cd "$COPY"
  find apps/mobile packages -type f \
    -not -path '*/node_modules/*' -not -path 'apps/mobile/android/*' -not -path 'apps/mobile/ios/*' \
    -not -path '*/.expo/*' -not -path '*/dist/*' -printf '%p %s %T@\n' | LC_ALL=C sort
}
bundle="$( (bundle_inputs) | digest)"
if [[ "$(cat "$STAMPS/bundle" 2>/dev/null)" != "$bundle" ]]; then
  rm -rf "$MOBILE/android/app/build/generated/assets/react" "$MOBILE/android/app/build/generated/res/react"
  rm -f "$STAMPS/bundle"
fi
( cd "$MOBILE/android" && env EXPO_PUBLIC_API_URL="$API_URL" EXPO_PUBLIC_DEV_LOGIN=1 \
    EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1 CI=1 \
    ./gradlew --no-daemon --console=plain :app:assembleDebug \
      -PreactNativeArchitectures=x86_64 -PreactNativeDevServerPort="$DEV_SERVER_PORT" \
      --init-script "$ANDROID_TOOLS/embed-bundle.init.gradle" ) > "$STAMPS/gradle.log" 2>&1 \
  || failed "gradle assembleDebug" "$STAMPS/gradle.log"
echo "$bundle" > "$STAMPS/bundle"
phase gradle

built="$MOBILE/android/app/build/outputs/apk/debug/app-debug.apk"
[[ -f "$built" ]] || die "gradle finished but there is no $built"
# grep -c reads to the end: with -q it would leave early and pipefail would call that a failure
unzip -p "$built" assets/index.android.bundle 2>/dev/null | grep -a -c -F "$API_URL" > /dev/null \
  || die "the APK's bundle does not mention $API_URL (see $STAMPS/gradle.log)"
fonts="$(unzip -Z1 "$built" 2>/dev/null | grep -c '^assets/fonts/.*\.ttf$' || true)"
cp "$built" "$APK_OUT"
commit="$(git -C "$WORKTREE" rev-parse --short HEAD 2>/dev/null || echo unknown)"
[[ -z "$(git -C "$WORKTREE" status --porcelain 2>/dev/null)" ]] || commit+="+changes"
took=$((SECONDS - STARTED))
cat > "$APK_OUT.json" <<EOF
{
  "apk": "$APK_OUT",
  "worktree": "$WORKTREE",
  "commit": "$commit",
  "api_url": "$API_URL",
  "built_at": "$(date -Iseconds)",
  "seconds": $took
}
EOF

echo "APK  $APK_OUT  ($(($(stat -c %s "$APK_OUT") / 1000000)) MB, $commit, $fonts font files)"
echo "took $(elapsed "$took")"
