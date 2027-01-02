#!/bin/bash
# Run by the LaunchAgent "edamame". The counterpart of deploy/edamame.service.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=deploy/lib/common.sh
source "$DEPLOY_DIR/lib/common.sh"
# shellcheck source=deploy/launchd/environment.sh
source "$DEPLOY_DIR/launchd/environment.sh"

log_to edamame

export NODE_ENV=production
# This machine only, unless edamame.env says otherwise (deploy.sh --lan).
export HOST=127.0.0.1
export PORT=7327
export EDAMAME_DATA_DIR="$APP_DIR/data"
export EDAMAME_WEB_DIST="$APP_DIR/current/apps/web/dist"
export_settings
# Tells the server what runs it, so that it can update itself.
export EDAMAME_LAUNCHD_AGENT=1

cd "$APP_DIR/current"
# A release has its own Bun.
export PATH="$APP_DIR/current/bin:$PATH"
exec bun apps/server/src/index.ts
