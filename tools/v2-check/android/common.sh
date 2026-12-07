# Shared by build.sh and emulator.sh: where things live, the toolchain, and adb aimed at one emulator.
#
# Environment:
#   V2_ANDROID_TOOLCHAIN   file that sets JAVA_HOME, ANDROID_HOME and GRADLE_USER_HOME (default /mnt/hdisk1/toolchains/env.sh)
#   V2_ANDROID_AVD_HOME    where the AVD lives (default /mnt/hdisk1/toolchains/podpal-avd)
#   V2_ANDROID_BUILD_ROOT  build copies, APKs and logs (default /mnt/hdisk1/tmp/podpal-android)
#   V2_ANDROID_PORT        the emulator's console port, even, 5580-5588 (default 5580); adb uses the next one up

ANDROID_TOOLS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$ANDROID_TOOLS/../../.." && pwd)"

TOOLCHAIN_ENV="${V2_ANDROID_TOOLCHAIN:-/mnt/hdisk1/toolchains/env.sh}"
AVD_HOME="${V2_ANDROID_AVD_HOME:-/mnt/hdisk1/toolchains/podpal-avd}"
BUILD_ROOT="${V2_ANDROID_BUILD_ROOT:-/mnt/hdisk1/tmp/podpal-android}"
EMULATOR_PORT="${V2_ANDROID_PORT:-5580}"

AVD_NAME="podpal-v2"
SYSTEM_IMAGE="system-images;android-35;google_apis;x86_64"
DEVICE_PROFILE="pixel_5"
SERIAL="emulator-$EMULATOR_PORT"
APP_ID="app.podpal"
# The port the debug APK looks for Metro on. Nothing listens there, so the app runs the bundle built into it.
DEV_SERVER_PORT=8859

die() { echo "${0##*/}: $*" >&2; exit 1; }

load_toolchain() {
  [[ -f "$TOOLCHAIN_ENV" ]] || die "no toolchain at $TOOLCHAIN_ENV (set V2_ANDROID_TOOLCHAIN)"
  # shellcheck disable=SC1090
  source "$TOOLCHAIN_ENV"
  [[ -x "$ANDROID_HOME/platform-tools/adb" ]] || die "no adb under ANDROID_HOME=$ANDROID_HOME"
  export ANDROID_AVD_HOME="$AVD_HOME"
  export PATH="$ANDROID_HOME/emulator:$PATH"
}

# Every adb call goes through here, so it can only ever reach this emulator.
adb_device() { "$ANDROID_HOME/platform-tools/adb" -s "$SERIAL" "$@"; }

elapsed() {  # <seconds>
  printf '%dm%02ds' "$(($1 / 60))" "$(($1 % 60))"
}
