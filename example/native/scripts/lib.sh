# Shared by the native scripts. Paths are the example's, wherever the script is run from.
set -euo pipefail
NATIVE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXAMPLE_DIR="$(cd "$NATIVE_DIR/.." && pwd)"
CERT_DIR="$EXAMPLE_DIR/.certs"

# The dev server's certificate (mkcert, from mise): made when missing. Without the CA in the Mac's keychain
# (`mise run setup:certs`), browsers warn but the apps and the tests still trust it.
ensure_certs() {
  if [[ ! -f "$CERT_DIR/dev.pem" ]]; then
    mkdir -p "$CERT_DIR"
    mkcert -cert-file "$CERT_DIR/dev.pem" -key-file "$CERT_DIR/dev-key.pem" localhost 127.0.0.1 ::1 10.0.2.2 >/dev/null 2>&1
  fi
  DEV_CA="$(mkcert -CAROOT)/rootCA.pem"
}
ensure_certs

DEV_URL="https://localhost:5173"

TEST_PORT=4173

# The dev server the apps load while you work: the one already running, or one started now, in the background
# (its log is native/.dev-server.log). It keeps running after the script.
ensure_dev_server() {
  if answers "$DEV_URL"; then
    return
  fi
  echo "Starting the dev server at $DEV_URL"
  (cd "$EXAMPLE_DIR" && nohup npx vp dev --port 5173 --strictPort >"$NATIVE_DIR/.dev-server.log" 2>&1 &)
  wait_for "$DEV_URL"
}

# The server the apps are tested against: the production build, served by `vp preview` on $TEST_PORT, which
# loads fast and never reloads a page by itself (as the dev server's module graph can). Stops when the script ends.
start_test_server() {
  echo "Building the app, and serving the build at https://localhost:$TEST_PORT"
  (cd "$EXAMPLE_DIR" && npx vp build >"$NATIVE_DIR/.test-server.log" 2>&1)
  (cd "$EXAMPLE_DIR" && nohup npx vp preview --port "$TEST_PORT" --strictPort >>"$NATIVE_DIR/.test-server.log" 2>&1 &)
  # vp preview serves from a child process: stop whatever listens on the port.
  trap 'kill $(lsof -ti "tcp:$TEST_PORT" -sTCP:LISTEN) 2>/dev/null || true' EXIT
  wait_for "https://localhost:$TEST_PORT"
}

# A server answers, its certificate checked against the local CA.
answers() {
  curl -sf -o /dev/null --cacert "$DEV_CA" "$1"
}

wait_for() {
  for _ in $(seq 1 120); do
    if answers "$1"; then
      return
    fi
    sleep 0.5
  done
  echo "$1 did not answer; see the logs in $NATIVE_DIR" >&2
  exit 1
}

# A fingerprint of what an app is built from (its files, and the address it is built with): a build is skipped
# while it matches the one stored after the last install.
fingerprint() {
  { find "$@" -type f -not -path '*/build/*' -not -path '*/.gradle/*' -not -name Info.plist -print0 | sort -z | xargs -0 shasum; echo "${URL:-}"; } | shasum | cut -d' ' -f1
}

# The Maestro flows on one device. Their screenshots and logs stay in native/.maestro (CI keeps them on failure).
run_flows() {
  maestro test -e APP_ID="$APP_ID" --device "$1" --test-output-dir "$NATIVE_DIR/.maestro" "$NATIVE_DIR/flows"
}
