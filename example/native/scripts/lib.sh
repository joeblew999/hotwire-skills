# Shared by the native scripts. Paths are the example's, wherever the script is run from.
set -euo pipefail
NATIVE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXAMPLE_DIR="$(cd "$NATIVE_DIR/.." && pwd)"
DEV_URL="http://localhost:5173"

# The dev server the apps load from: the one already running, or one started now, in the background (its log is
# native/.dev-server.log). With `stop_after`, a server started here stops when the script ends.
ensure_dev_server() {
  if curl -sf -o /dev/null "$DEV_URL"; then
    return
  fi
  echo "Starting the dev server at $DEV_URL"
  (cd "$EXAMPLE_DIR" && nohup npx vp dev --port 5173 --strictPort >"$NATIVE_DIR/.dev-server.log" 2>&1 &)
  for _ in $(seq 1 120); do
    if curl -sf -o /dev/null "$DEV_URL"; then
      if [[ "${1:-}" == "stop_after" ]]; then
        trap 'pkill -f "vp dev --port 5173" || true' EXIT
      fi
      return
    fi
    sleep 0.5
  done
  echo "The dev server did not start; see $NATIVE_DIR/.dev-server.log" >&2
  exit 1
}
