#!/usr/bin/env bash
# Everything running, side by side, to leave open all day: the dev server, the web app in a window of its own, the
# Android emulator and the iOS simulator (Device Hub) with the apps. A change to a page shows in all three by itself
# (vite.config.ts, hotwireRefresh); only Swift or Kotlin needs `mise run ios` or `mise run android` again.
source "$(dirname "$0")/lib.sh"

ensure_dev_server
"$NATIVE_DIR/scripts/android.sh"
"$NATIVE_DIR/scripts/ios.sh"

# The web app, as a window of its own rather than a tab.
open -na "Google Chrome" --args --app="$DEV_URL" --new-window
sleep 2
"$NATIVE_DIR/scripts/tile.sh" || true
echo "Workspace running: web $DEV_URL, the Android emulator, and the iOS simulator in Device Hub."
