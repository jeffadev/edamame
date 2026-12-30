#!/usr/bin/env bash
# Build edamame and (re)start it on this machine as a systemd user service.
# Run it again to update: data is never touched.
#
#   bash deploy/deploy.sh            build, release, restart; also publishes to
#                                    the tailnet when Tailscale is connected
#   bash deploy/deploy.sh --lan      the same, and listen on the local network
#   bash deploy/deploy.sh --local    the same, and go back to this machine only
#   SKIP_TAILSCALE=1 bash deploy/…   leave Tailscale alone
#
# --lan and --local are remembered (as HOST in edamame.env).
#
# Layout under ~/.local/share/edamame:
#   releases/<id>/   one copy of the app per deploy (the last 3 are kept)
#   current          symlink to the live release
#   data/            database, uploads, pea folders, passcode (never touched)
#   edamame.env      optional settings for the service, one VAR=value per line
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# deploy/edamame.service names this folder too.
APP_DIR="$HOME/.local/share/edamame"
ENV_FILE="$APP_DIR/edamame.env"
UNIT_NAME="edamame.service"
UNIT_DIR="$HOME/.config/systemd/user"
TAILNET_HTTPS_PORT="${TAILNET_HTTPS_PORT:-9450}"
KEEP_RELEASES=3

say() { printf '\n\033[32m🫛 %s\033[0m\n' "$*"; }
warn() { printf '\033[33m   %s\033[0m\n' "$*" >&2; }
fail() {
  printf '\033[31m%s\033[0m\n' "$*" >&2
  exit 1
}

# The last value of a variable in edamame.env, or the default.
setting() {
  local value=""
  if [ -f "$ENV_FILE" ]; then
    value="$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d "\"'")"
  fi
  printf '%s' "${value:-$2}"
}

set_host() {
  mkdir -p "$APP_DIR"
  touch "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  sed -i '/^HOST=/d' "$ENV_FILE"
  # The file may have been edited without a newline at the end.
  if [ -s "$ENV_FILE" ] && [ -n "$(tail -c 1 "$ENV_FILE")" ]; then
    echo >>"$ENV_FILE"
  fi
  echo "HOST=$1" >>"$ENV_FILE"
}

new_host=""
for argument in "$@"; do
  case "$argument" in
    --lan) new_host="0.0.0.0" ;;
    --local) new_host="127.0.0.1" ;;
    -h | --help)
      sed -n '2,/^set -/{/^#/s/^# \{0,1\}//p}' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *) fail "Unknown option: $argument (try --help)" ;;
  esac
done

[ "$(id -u)" != 0 ] ||
  fail "Run this as your normal user, not as root: edamame is a user service."

# What the service will find: the PATH in deploy/edamame.service.
SERVICE_PATH="$HOME/.local/bin:$HOME/.bun/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
has() (
  PATH="$SERVICE_PATH"
  command -v "$1" >/dev/null
)
missing=""
for tool in bun curl rsync systemctl; do
  has "$tool" || missing="$missing $tool"
done
[ -z "$missing" ] ||
  fail "Install these first, in ~/.local/bin, ~/.bun/bin or system-wide:$missing"
export PATH="$SERVICE_PATH:$PATH"
has claude || [ -n "$(setting EDAMAME_CLAUDE_BIN "")" ] ||
  warn "The Claude CLI was not found. Peas cannot talk until it is installed and signed in."
has podman ||
  warn "Podman was not found. Chatting works, but peas will have no computer."

[ -z "$new_host" ] || set_host "$new_host"
HOST="$(setting HOST 127.0.0.1)"
PORT="$(setting PORT 7327)"
case "$HOST" in
  0.0.0.0 | "::") local_url="http://127.0.0.1:$PORT" ;;
  *:*) local_url="http://[$HOST]:$PORT" ;;
  *) local_url="http://$HOST:$PORT" ;;
esac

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
  --exclude '/assets' \
  "$REPO_DIR/" "$release_dir/"
(cd "$release_dir" && bun install --frozen-lockfile --production)

ln -sfn "$release_dir" "$APP_DIR/current"

say "Installing and restarting $UNIT_NAME"
mkdir -p "$UNIT_DIR"
install -m 0644 "$REPO_DIR/deploy/$UNIT_NAME" "$UNIT_DIR/$UNIT_NAME"
systemctl --user daemon-reload
systemctl --user enable "$UNIT_NAME" >/dev/null
systemctl --user restart "$UNIT_NAME"

# Without lingering, user services stop at logout and do not start at boot.
user_name="$(id -un)"
if [ "$(loginctl show-user "$user_name" -p Linger --value 2>/dev/null)" != yes ] &&
  ! loginctl enable-linger "$user_name" 2>/dev/null; then
  warn "edamame will stop when you log out. To keep it running, also after a reboot:"
  warn "  sudo loginctl enable-linger $user_name"
fi

say "Waiting for the server"
healthy=0
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "$local_url/api/auth/state" 2>/dev/null; then
    healthy=1
    break
  fi
  sleep 1
done
if [ "$healthy" != 1 ]; then
  echo "The server did not come up. Recent log:" >&2
  journalctl --user -u "$UNIT_NAME" -n 40 --no-pager >&2
  exit 1
fi

# The page is only up if its scripts load too, not just index.html.
script_path="$(curl -fsS "$local_url/" |
  grep -o 'src="/assets/[^"]*\.js"' | head -1 | sed 's/^src="//; s/"$//')"
if [ -z "$script_path" ] ||
  ! curl -fsS -o /dev/null "$local_url$script_path"; then
  fail "The web app's scripts are not being served (${script_path:-none found})."
fi

tailnet_url=""
if [ "${SKIP_TAILSCALE:-0}" != 1 ] && command -v tailscale >/dev/null &&
  tailscale status >/dev/null 2>&1; then
  say "Publishing to the tailnet on port $TAILNET_HTTPS_PORT"
  serve=(tailscale serve --bg --https="$TAILNET_HTTPS_PORT" "$local_url")
  # No terminal for either: tailscale waits for a browser when HTTPS is off.
  if timeout 30 "${serve[@]}" >/dev/null 2>&1 </dev/null ||
    timeout 30 sudo -n "${serve[@]}" >/dev/null 2>&1 </dev/null; then
    name="$(tailscale status --self --peers=false --json 2>/dev/null |
      sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -1)"
    [ -z "$name" ] || tailnet_url="https://$name:$TAILNET_HTTPS_PORT"
  else
    warn "Tailscale did not accept that. edamame runs, but is not on the tailnet."
    warn "Try it by hand: sudo ${serve[*]}"
  fi
fi

say "Removing old releases"
ls -1dt "$APP_DIR"/releases/*/ | tail -n +$((KEEP_RELEASES + 1)) |
  while read -r old; do
    [ "$(readlink -f "$old")" = "$(readlink -f "$APP_DIR/current")" ] ||
      rm -rf -- "$old"
  done

say "edamame is up"
echo "  here:     $local_url"
case "$HOST" in
  0.0.0.0 | "::")
    # The address this machine uses on its network. Sends nothing.
    address="$(ip -4 route get 1.1.1.1 2>/dev/null |
      sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1)"
    echo "  network:  http://${address:-<this machine>}:$PORT"
    ;;
esac
[ -z "$tailnet_url" ] || echo "  tailnet:  $tailnet_url"
if [ -n "$(setting EDAMAME_PASSCODE "")" ]; then
  echo "  passcode: the one in $ENV_FILE"
elif [ -f "$APP_DIR/data/passcode" ]; then
  echo "  passcode: $(cat "$APP_DIR/data/passcode")"
fi
