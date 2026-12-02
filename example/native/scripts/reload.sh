#!/usr/bin/env bash
# Opens both apps again, without building: what a path configuration change needs (the apps read it at launch).
source "$(dirname "$0")/lib.sh"
UDID="$(xcrun simctl list devices booted | awk 'match($0, /[0-9A-F-]{36}/) && !found { print substr($0, RSTART, RLENGTH); found = 1 }')"
if [[ -n "$UDID" ]]; then
  xcrun simctl terminate "$UDID" "$APP_ID" 2>/dev/null || true
  xcrun simctl launch "$UDID" "$APP_ID" >/dev/null && echo "iOS app relaunched"
fi
SERIAL="$(adb devices 2>/dev/null | awk '/^emulator-/ && !found { print $1; found = 1 }')"
if [[ -n "$SERIAL" ]]; then
  adb -s "$SERIAL" shell am force-stop "$APP_ID"
  adb -s "$SERIAL" shell am start -n "$APP_ID/.MainActivity" >/dev/null && echo "Android app relaunched"
fi
