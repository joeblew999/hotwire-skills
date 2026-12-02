#!/usr/bin/env bash
# Builds the Android app, and runs it in the emulator ($ANDROID_AVD) against HOTWIRE_URL (the dev server by
# default, which the emulator reaches at 10.0.2.2). With --test, runs the Maestro flows (native/flows) on it
# instead, against the production build.
source "$(dirname "$0")/lib.sh"
TEST="${1:-}"

if [[ -n "${HOTWIRE_URL:-}" ]]; then
  URL="$HOTWIRE_URL"
elif [[ "$TEST" == "--test" ]]; then
  start_test_server
  URL="https://10.0.2.2:$TEST_PORT"
else
  ensure_dev_server
  URL="https://10.0.2.2:5173"
fi

# The emulator: the one running, or $ANDROID_AVD started now.
if ! adb devices | awk '/^emulator-/{f=1} END{exit !f}'; then
  echo "Starting the emulator $ANDROID_AVD"
  # EMULATOR_FLAGS: extra flags, such as CI's "-no-window -gpu swiftshader_indirect -no-audio".
  # shellcheck disable=SC2086
  nohup emulator -avd "$ANDROID_AVD" -no-snapshot-save -no-boot-anim ${EMULATOR_FLAGS:-} >/dev/null 2>&1 &
fi
adb wait-for-device
until [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]; do sleep 1; done
SERIAL="$(adb devices | awk '/^emulator-/ && !found { print $1; found = 1 }')"

cd "$NATIVE_DIR/android"
# Debug builds trust the dev server's certificate: mkcert's CA, as a raw resource network_security_config names.
mkdir -p app/src/debug/res/raw
cp "$DEV_CA" app/src/debug/res/raw/dev_ca.pem
STAMP="$NATIVE_DIR/.android-installed-$SERIAL"
PRINT="$(fingerprint app/src app/build.gradle.kts build.gradle.kts settings.gradle.kts ../../public/configurations/android_v1.json)"
if [[ "$(cat "$STAMP" 2>/dev/null)" == "$PRINT" ]] && adb -s "$SERIAL" shell pm path "$APP_ID" >/dev/null 2>&1; then
  echo "The Android app is up to date on the emulator"
else
  ./gradlew --quiet installDebug -Photwire.url="$URL"
  echo "$PRINT" >"$STAMP"
fi

if [[ "$TEST" == "--test" ]]; then
  # Each flow launches the app itself, from a clean state.
  run_flows "$SERIAL"
else
  adb -s "$SERIAL" shell am force-stop "$APP_ID"
  adb -s "$SERIAL" shell am start -n "$APP_ID/.MainActivity" >/dev/null
  echo "The Android app is running in the emulator, against $URL"
fi
