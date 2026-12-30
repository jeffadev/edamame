#!/usr/bin/env bash
# Build edamame from this clone and (re)start it on this machine as a background
# service of your user: a systemd user service on Linux, a LaunchAgent on a Mac.
# Run it again to update: data is never touched.
#
# Only for working on edamame. deploy/install.sh installs a release without building.
#
#   bash deploy/deploy.sh            build, release, restart; also publishes to
#                                    the tailnet when Tailscale is connected
#   bash deploy/deploy.sh --lan      the same, and listen on the local network
#   bash deploy/deploy.sh --local    the same, and go back to this machine only
#   bash deploy/deploy.sh --check    only look whether everything is in place
#   SKIP_TAILSCALE=1 bash deploy/…   leave Tailscale alone
#
# --lan and --local are remembered (as HOST in edamame.env).
#
# Layout under ~/.local/share/edamame:
#   releases/<id>/   one copy of the app per deploy (the last 3 are kept)
#   current          symlink to the live release
#   data/            database, uploads, pea folders, passcode (never touched)
#   edamame.env      optional settings for the service, one VAR=value per line
#   logs/            what the service prints, on a Mac (Linux has the journal)
#
# ~/.local/bin/edamame is a link to deploy/edamame, which looks after it.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=deploy/lib/common.sh
source "$REPO_DIR/deploy/lib/common.sh"

for argument in "$@"; do
  case "$argument" in
    -h | --help)
      # The comment at the top of this file.
      awk 'NR > 1 { if (!/^#/) exit; sub(/^# ?/, ""); print }' "${BASH_SOURCE[0]}"
      exit 0
      ;;
  esac
done

[ "$(id -u)" != 0 ] ||
  fail "Run this as your normal user, not as root: edamame is a user service."

say "Checking this machine"
bash "$REPO_DIR/deploy/activate.sh" --check "$@"
case " $* " in *" --check "*) exit 0 ;; esac

cd "$REPO_DIR"
say "Installing dependencies"
bun install --frozen-lockfile

say "Building the web app"
bun run --cwd apps/web build

revision="$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  revision="$revision-dirty"
fi
release_id="$(date -u +%Y%m%dT%H%M%SZ)-$revision"
release_dir="$APP_DIR/releases/$release_id"

say "Creating release $release_id"
mkdir -p "$release_dir" "$APP_DIR/data"
# Leading slashes anchor these to the repo root: a bare 'assets' would also
# drop apps/web/dist/assets, which is the web app's own scripts.
rsync -a --delete \
  --exclude '/.git' --exclude 'node_modules' --exclude '/data' \
  --exclude '/apps/web/screenshots' --exclude '/docs/screenshots' \
  --exclude '/assets' --exclude '/dist' \
  "$REPO_DIR/" "$release_dir/"
(cd "$release_dir" && bun install --frozen-lockfile --production)
# For `edamame update`.
echo "$REPO_DIR" >"$release_dir/.deployed-from"
# For the app, which says when a newer release is out: v1.2.3-4-gabc1234.
git describe --tags --always 2>/dev/null >"$release_dir/.deployed-version" || true

exec bash "$release_dir/deploy/activate.sh" "$@"
