#!/bin/bash
# Run by the LaunchAgent "edamame.podman-machine", at login: nothing else starts
# the Podman machine after a reboot.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=deploy/lib/common.sh
source "$DEPLOY_DIR/lib/common.sh"
# shellcheck source=deploy/lib/podman-machine.sh
source "$DEPLOY_DIR/lib/podman-machine.sh"
# shellcheck source=deploy/launchd/environment.sh
source "$DEPLOY_DIR/launchd/environment.sh"

log_to podman-machine

name="$(machine_name)"
if [ -z "$name" ]; then
  echo "There is no Podman machine. Installing edamame makes one."
  exit 0
fi
# Podman Desktop may have been first.
if [ "$(machine_field "$name" State)" = running ]; then
  echo "$name is running already."
  exit 0
fi
podman machine start "$name" </dev/null
