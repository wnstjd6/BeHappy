#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

api_pid=
metro_pid=
cleanup() {
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi
  if [[ -n "$metro_pid" ]]; then kill "$metro_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export EXPO_PUBLIC_API_URL=http://127.0.0.1:4318
api_ready() {
  [[ "$(curl --noproxy '*' -fsS --max-time 1 "$EXPO_PUBLIC_API_URL/health" 2>/dev/null)" == "behappy-api" ]]
}
running_build() {
  curl --noproxy '*' -fsS -D - -o /dev/null --max-time 2 "$EXPO_PUBLIC_API_URL/health" |
    tr -d '\r' | awk 'tolower($1) == "x-behappy-build:" {print $2}'
}
local_api_owner() {
  local listener
  listener=$(lsof -nP -a -u "$(id -u)" -iTCP:4318 -sTCP:LISTEN -t) || return 1
  [[ "$listener" =~ ^[0-9]+$ ]] || return 1
  lsof -nP -a -p "$listener" -iTCP:4318 -sTCP:LISTEN -Fn | grep -Fxq 'n127.0.0.1:4318' || return 1
  lsof -a -p "$listener" -d cwd -Fn | grep -Fxq "n$(pwd -P)" || return 1
  lsof -t -a -p "$listener" "$(pwd -P)/.data/twocut.sqlite" >/dev/null || return 1
  printf '%s\n' "$listener"
}
api_mode=1
old_api=
if ! api_ready && lsof -nP -iTCP:4318 -sTCP:LISTEN >/dev/null; then
  echo "4318 포트에서 BeHappy API를 확인할 수 없습니다. 실행 중인 프로세스를 확인해 주세요." >&2
  exit 1
fi
npm --prefix server run build --silent
expected_build=$(node --input-type=module -e 'import {buildId} from "./server/dist/build-id.mjs"; console.log(buildId)')
if api_ready && [[ "$(running_build)" != "$expected_build" ]]; then
  old_api=$(local_api_owner) || { echo "이전 API가 실행 중이에요. 해당 서버 터미널에서 재시작해 주세요." >&2; exit 1; }
  if curl --noproxy '*' -fsSi --max-time 2 "$EXPO_PUBLIC_API_URL/health" | tr -d '\r' | grep -iqx 'X-BeHappy-Mode: public'; then
    api_mode=0
  fi
fi
if [[ -n "$old_api" ]] || ! api_ready; then
  if [[ -n "$old_api" ]]; then
    if [[ "$(local_api_owner)" != "$old_api" ]] || ! api_ready || [[ "$(running_build)" == "$expected_build" ]]; then
      echo "실행 중인 API가 바뀌었어요. BeHappy 실행을 다시 눌러 주세요." >&2; exit 1
    fi
    echo "지금 빌드한 BeHappy API로 다시 시작합니다."
    kill -TERM "$old_api"
    for ((i=0; i<40; i++)); do
      lsof -nP -a -p "$old_api" -iTCP:4318 -sTCP:LISTEN -t >/dev/null || break
      sleep 0.25
    done
  fi
  BEHAPPY_DEV="$api_mode" HOST=127.0.0.1 PORT=4318 node server/dist/main.js &
  api_pid=$!
  for ((i=0; i<40; i++)); do
    if api_ready || ! kill -0 "$api_pid" 2>/dev/null; then break; fi
    sleep 0.25
  done
  if ! api_ready || [[ "$(running_build)" != "$expected_build" ]]; then
    echo "새 BeHappy API(4318) 연결을 확인할 수 없어요." >&2; exit 1
  fi
fi

device_id=$(xcrun simctl list devices available --json | node -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => {
    const runtimes = Object.entries(JSON.parse(input).devices)
      .filter(([runtime]) => runtime.includes(".iOS-"))
      .sort(([a], [b]) => b.localeCompare(a, undefined, { numeric: true }));
    const devices = runtimes.flatMap(([, entries]) => entries)
      .filter(device => device.name === "iPhone 18 Pro" && device.isAvailable);
    const chosen = devices.find(device => device.state === "Booted") || devices[0];
    if (!chosen) {
      console.error("사용 가능한 iPhone 18 Pro 시뮬레이터를 찾지 못했습니다.");
      process.exit(1);
    }
    process.stdout.write(chosen.udid);
  });')
# -b also boots a shut-down device and waits until the boot finishes.
xcrun simctl bootstatus "$device_id" -b
developer_dir=$(xcode-select -p)
device_hub="$(dirname "$developer_dir")/Applications/DeviceHub.app"
open -a "$device_hub" --args -CurrentDeviceUDID "$device_id"

if ! node scripts/metro.mjs --check; then
  node scripts/metro.mjs &
  metro_pid=$!
  for ((i=0; i<120; i++)); do
    if node scripts/metro.mjs --check; then break; fi
    if ! kill -0 "$metro_pid" 2>/dev/null; then break; fi
    sleep 0.5
  done
  node scripts/metro.mjs --check || { echo "BeHappy Metro(8431)에 연결할 수 없습니다." >&2; exit 1; }
fi

expected_version=$(node -p 'require("./app.json").expo.version')
installed=$(xcrun simctl get_app_container "$device_id" com.behappy.couple app 2>/dev/null || true)
has_privacy_module() {
  local binary
  for binary in "$installed/BeHappy.debug.dylib" "$installed/BeHappy"; do
    if [[ -f "$binary" ]] && LC_ALL=C grep -aq 'BeHappyPrivacyModule' "$binary"; then return 0; fi
  done
  return 1
}
if [[ -z "$installed" ]] ||
   ! has_privacy_module ||
   [[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$installed/Info.plist" 2>/dev/null || true)" != "$expected_version" ]] ||
   [[ "$(/usr/libexec/PlistBuddy -c 'Print :BeHappyBuildConfiguration' "$installed/Info.plist" 2>/dev/null || true)" != Debug ]] ||
   [[ "$(/usr/libexec/PlistBuddy -c 'Print :RCTMetroPort' "$installed/Info.plist" 2>/dev/null || true)" != 8431 ]]; then
  if [[ -d ios ]] && ! grep -q 'BeHappyPrivacy' ios/Podfile.lock 2>/dev/null; then
    pod install --project-directory=ios
  fi
  ./node_modules/.bin/expo run:ios --device "$device_id" --port 8431
fi
xcrun simctl openurl "$device_id" 'behappy:///'
if [[ -n "$metro_pid" ]]; then
  wait "$metro_pid"
elif [[ -n "$api_pid" ]]; then
  wait "$api_pid"
fi
