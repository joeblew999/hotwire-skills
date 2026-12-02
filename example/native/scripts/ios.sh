#!/usr/bin/env bash
# Builds the iOS app, and runs it in the simulator against HOTWIRE_URL (the dev server by default).
# With --test, runs the Maestro flows (native/flows) on it afterwards.
source "$(dirname "$0")/lib.sh"
TEST="${1:-}"

if [[ -z "${HOTWIRE_URL:-}" ]]; then
  ensure_dev_server "$([[ "$TEST" == "--test" ]] && echo stop_after)"
fi
URL="${HOTWIRE_URL:-$DEV_URL}"

# A simulator: IOS_SIMULATOR (a name or UDID) or the first available iPhone.
DEVICE="${IOS_SIMULATOR:-$(xcrun simctl list devices available | grep -m1 -E '^ +iPhone' | grep -oE '[0-9A-F-]{36}')}"
xcrun simctl boot "$DEVICE" 2>/dev/null || true
# The Simulator window, to watch, where this Xcode has one; the tests need only the booted device.
open -b com.apple.iphonesimulator 2>/dev/null || true

cd "$NATIVE_DIR/ios"
xcodegen generate --quiet
xcodebuild -project HotwireExample.xcodeproj -scheme App -configuration Debug \
  -destination "id=$(xcrun simctl list devices | grep -m1 "$DEVICE" | grep -oE '[0-9A-F-]{36}')" \
  -derivedDataPath build -quiet HOTWIRE_URL="$URL" build
xcrun simctl install "$DEVICE" build/Build/Products/Debug-iphonesimulator/HotwireExample.app
xcrun simctl launch "$DEVICE" "$APP_ID" >/dev/null
echo "The iOS app is running in the simulator, against $URL"

if [[ "$TEST" == "--test" ]]; then
  maestro test -e APP_ID="$APP_ID" --device "$(xcrun simctl list devices | grep -m1 "$DEVICE" | grep -oE '[0-9A-F-]{36}')" "$NATIVE_DIR/flows"
fi
