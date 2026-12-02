#!/usr/bin/env bash
# Builds the iOS app, and runs it in the simulator against HOTWIRE_URL (the dev server by default).
# With --test, runs the Maestro flows (native/flows) on it instead, against the production build.
source "$(dirname "$0")/lib.sh"
TEST="${1:-}"

if [[ -n "${HOTWIRE_URL:-}" ]]; then
  URL="$HOTWIRE_URL"
elif [[ "$TEST" == "--test" ]]; then
  start_test_server
  URL="http://localhost:$TEST_PORT"
else
  ensure_dev_server
  URL="$DEV_URL"
fi

# A simulator: IOS_SIMULATOR (a name or UDID), else the first available iPhone. (awk reads all its input:
# `grep -m1` would end the pipe early, and pipefail fail on simctl's SIGPIPE.)
UDID="$(xcrun simctl list devices available | awk -v want="${IOS_SIMULATOR:-iPhone}" \
  'index($0, want) && !found && match($0, /[0-9A-F-]{36}/) { print substr($0, RSTART, RLENGTH); found = 1 }')"
if [[ -z "$UDID" ]]; then
  echo "No iOS simulator matches ${IOS_SIMULATOR:-iPhone}: see xcrun simctl list devices available" >&2
  exit 1
fi
xcrun simctl boot "$UDID" 2>/dev/null || true
# The Simulator window, to watch, where this Xcode has one; the tests need only the booted device.
open -b com.apple.iphonesimulator 2>/dev/null || true

cd "$NATIVE_DIR/ios"
xcodegen generate --quiet
xcodebuild -project HotwireExample.xcodeproj -scheme App -configuration Debug \
  -destination "id=$UDID" \
  -derivedDataPath build -quiet HOTWIRE_URL="$URL" build
xcrun simctl install "$UDID" build/Build/Products/Debug-iphonesimulator/HotwireExample.app

if [[ "$TEST" == "--test" ]]; then
  # Each flow launches the app itself, from a clean state.
  run_flows "$UDID"
else
  xcrun simctl launch "$UDID" "$APP_ID" >/dev/null
  echo "The iOS app is running in the simulator, against $URL"
fi
