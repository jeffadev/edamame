#!/bin/bash
# Run by the one-shot LaunchAgent "edamame.update", which the server makes when
# somebody presses Update (features/updates/installer.ts). A job of its own,
# because launchd stops everything in edamame's job when the update restarts it.
#
# run-update.sh <launchd target> <plist> <log> <file for the exit code>
set -uo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# In a function, so bash has read all of it before the update removes old releases.
main() {
  local target="$1" plist="$2" log="$3" result="$4" status=0
  umask 077
  exec >>"$log" 2>&1
  echo "--- $(date '+%Y-%m-%d %H:%M:%S') updating"
  bash "$DEPLOY_DIR/edamame" update </dev/null || status=$?
  echo "--- $(date '+%Y-%m-%d %H:%M:%S') ended with $status"
  rm -f "$plist"
  # In one step, so the server never reads half of it.
  echo "$status" >"$result.new"
  mv -f "$result.new" "$result"
  # Last, because it ends this script too: launchd forgets the job.
  launchctl bootout "$target"
}

main "$@"
exit
