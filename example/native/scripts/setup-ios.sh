#!/usr/bin/env bash
# Xcode, its first-launch setup, and an iOS simulator.
source "$(dirname "$0")/lib.sh"

if ! xcodebuild -version >/dev/null 2>&1; then
  echo "Install Xcode from the App Store (https://apps.apple.com/app/xcode/id497799835), open it once, then run this again." >&2
  exit 1
fi
xcodebuild -runFirstLaunch
if ! xcrun simctl list runtimes | awk '/^iOS/{f=1} END{exit !f}'; then
  echo "Downloading the iOS simulator"
  xcodebuild -downloadPlatform iOS
fi
xcodebuild -version | sed -n 1p
xcrun simctl list runtimes | awk "/^iOS/"
