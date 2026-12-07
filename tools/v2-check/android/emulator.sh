#!/usr/bin/env bash
# The podpal-v2 emulator: a headless Pixel 5 (Android 15, Google APIs, x86_64) kept apart from every other one.
#
#   emulator.sh up       create the AVD if it is missing, boot it with no window, wait until Android is up
#   emulator.sh down     stop this emulator, and only this one
#   emulator.sh status   the AVD and whether it is running
#
# The AVD is "podpal-v2" in its own ANDROID_AVD_HOME, on console port 5580 (serial emulator-5580).
# Every adb call here names that serial; nothing lists, starts, stops or talks to another emulator.
# Each boot is a cold boot: no snapshot is loaded or saved.
#
# Environment: see common.sh.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

RUN="$AVD_HOME/run"
PID_FILE="$RUN/emulator-$EMULATOR_PORT.pid"
LOG_FILE="$RUN/emulator-$EMULATOR_PORT.log"

usage() { sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

# --- the process: only the one recorded here, and only while it is still the same process ---

started_at() { ps -o lstart= -p "$1" 2>/dev/null | xargs; }

is_ours() {
  local pid stamp
  [[ -f "$PID_FILE" ]] || return 1
  read -r pid stamp < "$PID_FILE" || return 1
  [[ -n "$pid" && "$(started_at "$pid" | tr ' ' '_')" == "$stamp" ]]
}

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

device_prop() { adb_device shell getprop "$1" 2>/dev/null | tr -d '\r'; }

# --- the AVD ---

create_avd() {
  local image_dir="$ANDROID_HOME/system-images/android-35/google_apis/x86_64" config
  [[ -d "$image_dir" ]] || die "system image missing: sdkmanager '$SYSTEM_IMAGE'"
  echo "creating AVD $AVD_NAME in $AVD_HOME"
  echo no | avdmanager create avd -n "$AVD_NAME" -k "$SYSTEM_IMAGE" -d "$DEVICE_PROFILE" > "$RUN/avdmanager.log" 2>&1 \
    || { tail -n 20 "$RUN/avdmanager.log" >&2; die "avdmanager could not create $AVD_NAME"; }
  config="$AVD_HOME/$AVD_NAME.avd/config.ini"
  # A hardware keyboard keeps the on-screen one out of the pictures; the rest sizes it for a machine with no GPU
  sed -i -E '/^(hw\.keyboard|hw\.ramSize|hw\.cpu\.ncore|hw\.gpu\.enabled|hw\.gpu\.mode|hw\.audioInput|hw\.audioOutput|hw\.camera\.back|hw\.camera\.front|disk\.dataPartition\.size|fastboot\.forceColdBoot|showDeviceFrame)[ =]/d' "$config"
  cat >> "$config" <<EOF
hw.keyboard=yes
hw.ramSize=3072
hw.cpu.ncore=4
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.audioInput=no
hw.audioOutput=no
hw.camera.back=none
hw.camera.front=none
disk.dataPartition.size=6G
fastboot.forceColdBoot=yes
showDeviceFrame=no
EOF
}

# --- commands ---

cmd_up() {
  load_toolchain
  mkdir -p "$RUN"
  (( EMULATOR_PORT % 2 == 0 && EMULATOR_PORT >= 5580 && EMULATOR_PORT <= 5588 )) \
    || die "V2_ANDROID_PORT must be an even port from 5580 to 5588"
  local began=$SECONDS pid

  if is_ours; then
    echo "$AVD_NAME is already running"
  else
    for port in "$EMULATOR_PORT" "$((EMULATOR_PORT + 1))"; do
      port_open "$port" && die "port $port is in use by something this script did not start"
    done
    [[ -f "$AVD_HOME/$AVD_NAME.ini" ]] || create_avd
    rm -f "$PID_FILE.new"
    # Its own runtime and temp folders. Emulators of one user otherwise find each other's netsimd (the
    # process their Wi-Fi goes through) by $XDG_RUNTIME_DIR/netsim.ini and share it: this one would
    # then hang at boot on another system's netsimd, or lend its own to that system's emulator.
    mkdir -p "$RUN/runtime" "$RUN/tmp"
    chmod 700 "$RUN/runtime"
    # exec all the way down, in its own session: nothing of this script stays behind
    (
      export XDG_RUNTIME_DIR="$RUN/runtime" ANDROID_TMP="$RUN/tmp" TMPDIR="$RUN/tmp"
      export LD_LIBRARY_PATH="$ANDROID_HOME/emulator/lib64:$ANDROID_HOME/emulator/lib64/qt/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
      exec setsid bash -c 'echo $$ > "$0"; exec "$@"' "$PID_FILE.new" \
        "$ANDROID_HOME/emulator/emulator" -avd "$AVD_NAME" -port "$EMULATOR_PORT" \
        -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -gpu "${V2_ANDROID_GPU:-swangle_indirect}" \
        > "$LOG_FILE" 2>&1 < /dev/null
    ) &
    for _ in $(seq 50); do [[ -s "$PID_FILE.new" ]] && break; sleep 0.1; done
    pid="$(cat "$PID_FILE.new")"
    echo "$pid $(started_at "$pid" | tr ' ' '_')" > "$PID_FILE"
    rm -f "$PID_FILE.new"
    echo "booting $AVD_NAME as $SERIAL (pid $pid)"
  fi

  # Android is up when it says so, the boot animation has gone and the package manager answers.
  # The wait ends when it is up or the emulator has exited; meanwhile it says it is still waiting.
  local said=$SECONDS
  until [[ "$(device_prop sys.boot_completed)" == 1 && "$(device_prop init.svc.bootanim)" == stopped ]] \
      && adb_device shell pm path android > /dev/null 2>&1; do
    is_ours || { tail -n 30 "$LOG_FILE" >&2; die "the emulator exited while booting (log: $LOG_FILE)"; }
    if (( SECONDS - said >= 30 )); then
      echo "  still booting after $(elapsed $((SECONDS - began))) (log: $LOG_FILE)"
      said=$SECONDS
    fi
    sleep 1
  done
  echo "$SERIAL is up after $(elapsed $((SECONDS - began))): $(adb_device shell wm size | tr -d '\r' | sed 's/.*: //'), $(adb_device shell wm density | tr -d '\r' | sed 's/.*: //') dpi, Android $(device_prop ro.build.version.release)"
}

cmd_down() {
  load_toolchain
  local pid
  if ! is_ours; then
    rm -f "$PID_FILE"
    echo "$AVD_NAME is not running"
    return 0
  fi
  read -r pid _ < "$PID_FILE"
  adb_device emu kill > /dev/null 2>&1 || true
  for _ in $(seq 150); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
  if kill -0 "$pid" 2>/dev/null; then
    kill -TERM "$pid" 2>/dev/null || true
    for _ in $(seq 100); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    kill -KILL "$pid" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
  echo "stopped $AVD_NAME (pid $pid)"
}

cmd_status() {
  load_toolchain
  if [[ -f "$AVD_HOME/$AVD_NAME.ini" ]]; then
    echo "avd       $AVD_NAME  $AVD_HOME/$AVD_NAME.avd  ($(du -sh "$AVD_HOME/$AVD_NAME.avd" 2>/dev/null | cut -f1))"
  else
    echo "avd       $AVD_NAME  not created yet ($AVD_HOME)"
  fi
  if is_ours; then
    read -r pid _ < "$PID_FILE"
    if [[ "$(device_prop sys.boot_completed)" == 1 ]]; then
      echo "emulator  up    $SERIAL  pid $pid  $(adb_device shell wm size | tr -d '\r' | sed 's/.*: //')  $(adb_device shell wm density | tr -d '\r' | sed 's/.*: //') dpi"
    else
      echo "emulator  booting  $SERIAL  pid $pid"
    fi
  else
    echo "emulator  down"
  fi
  echo "log       $LOG_FILE"
}

case "${1:-}" in
  up) cmd_up ;;
  down) cmd_down ;;
  status) cmd_status ;;
  -h|--help|help) usage 0 ;;
  *) usage 1 ;;
esac
