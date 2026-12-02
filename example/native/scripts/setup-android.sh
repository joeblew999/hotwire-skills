#!/usr/bin/env bash
# The Android SDK packages the app builds with, an emulator image, and the emulator ($ANDROID_AVD).
# sdkmanager and avdmanager come from mise (android-sdk); the SDK lives in $ANDROID_HOME.
source "$(dirname "$0")/lib.sh"

ABI="$([[ "$(uname -m)" == "arm64" ]] && echo arm64-v8a || echo x86_64)"
IMAGE="system-images;android-35;google_apis;$ABI"

# Accepts the Android SDK licenses (https://developer.android.com/studio/terms) for the packages below.
{ yes || true; } | sdkmanager --licenses >/dev/null
sdkmanager --install platform-tools emulator "platforms;android-35" "build-tools;35.0.0" "$IMAGE"

if ! avdmanager list avd -c | grep -qx "$ANDROID_AVD"; then
  echo no | avdmanager create avd -n "$ANDROID_AVD" -k "$IMAGE" -d pixel_8
fi
avdmanager list avd -c
