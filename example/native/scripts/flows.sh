#!/usr/bin/env bash
# The fast loop: the Maestro flows on the app already installed and running against a server you keep running
# (`mise run dev` in one terminal, `mise run ios` or `mise run android` once). No build, no server start.
#   native/scripts/flows.sh ios                  every flow
#   native/scripts/flows.sh android send-message one flow (native/flows/send-message.yaml)
source "$(dirname "$0")/lib.sh"
PLATFORM="${1:?ios or android}"
FLOWS="$NATIVE_DIR/flows${2:+/$2.yaml}"

case "$PLATFORM" in
  ios) DEVICE="$(xcrun simctl list devices booted | awk 'match($0, /[0-9A-F-]{36}/) && !found { print substr($0, RSTART, RLENGTH); found = 1 }')" ;;
  android) DEVICE="$(adb devices | awk '/^emulator-/ && !found { print $1; found = 1 }')" ;;
  *) echo "ios or android" >&2; exit 1 ;;
esac
if [[ -z "$DEVICE" ]]; then
  echo "No $PLATFORM device is running: run \`mise run $PLATFORM\` first." >&2
  exit 1
fi
# FLOWS_WATCH=1 (mise run flows:watch:ios): run again whenever a flow file is saved.
maestro test ${FLOWS_WATCH:+--continuous} -e APP_ID="$APP_ID" --device "$DEVICE" --test-output-dir "$NATIVE_DIR/.maestro" "$FLOWS"
