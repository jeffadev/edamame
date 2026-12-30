# shellcheck shell=bash
# shellcheck disable=SC2034 # the scripts that source this use them
# Shared by the scripts in deploy/. They have to run on the bash 3.2 and the BSD
# tools of a Mac as well as on Linux: no GNU-only options, no empty arrays.

PLATFORM="$(uname -s)"
# deploy/edamame.service and the templates in deploy/launchd name this folder too.
APP_DIR="$HOME/.local/share/edamame"
ENV_FILE="$APP_DIR/edamame.env"
LOG_DIR="$APP_DIR/logs"
COMMAND_LINK="$HOME/.local/bin/edamame"
COMMAND_TARGET="$APP_DIR/current/deploy/edamame"
TAILNET_HTTPS_PORT="${TAILNET_HTTPS_PORT:-9450}"
CONTAINER="edamame-computer"
IMAGE="localhost/edamame-computer"
VOLUMES="edamame-peas edamame-shared edamame-desktop"

on_mac() { [ "$PLATFORM" = Darwin ]; }

# What the service will find. On Linux: the PATH in deploy/edamame.service. On a
# Mac also Homebrew, and Podman's own installer.
if on_mac; then
  SERVICE_PATH="$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:/opt/podman/bin:/usr/bin:/bin:/usr/sbin:/sbin"
else
  SERVICE_PATH="$HOME/.local/bin:$HOME/.bun/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
fi

# What the service will find comes first, then whatever this shell has.
OWN_PATH="$PATH"
export PATH="$SERVICE_PATH:$PATH"

say() { printf '\n\033[32m🫛 %s\033[0m\n' "$*"; }
warn() { printf '\033[33m   %s\033[0m\n' "$*" >&2; }
fail() {
  printf '\033[31m%s\033[0m\n' "$*" >&2
  exit 1
}

# Whether the service will find it.
has() (
  PATH="$SERVICE_PATH"
  command -v "$1" >/dev/null
)

# The last value of a variable in edamame.env, or the default.
setting() {
  local value=""
  if [ -f "$ENV_FILE" ]; then
    value="$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d "\"'")"
  fi
  printf '%s' "${value:-$2}"
}

server_port() { setting PORT 7327; }

local_url() {
  local host
  host="$(setting HOST 127.0.0.1)"
  case "$host" in
    0.0.0.0 | "::") host="127.0.0.1" ;;
    *:*) host="[$host]" ;;
  esac
  printf 'http://%s:%s' "$host" "$(server_port)"
}

uses_podman() {
  [ "$(setting EDAMAME_CONTAINER_RUNTIME podman)" = podman ] && has podman
}

# Runs a command without a terminal, and stops it after so many seconds.
run_for() {
  local tenths=$(($1 * 10)) status=0 pid
  shift
  "$@" </dev/null &
  pid=$!
  while [ "$tenths" -gt 0 ] && kill -0 "$pid" 2>/dev/null; do
    sleep 0.1
    tenths=$((tenths - 1))
  done
  [ "$tenths" -gt 0 ] || kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || status=$?
  return "$status"
}

# The Mac apps carry the command inside them, and not always on the PATH.
if ! command -v tailscale >/dev/null &&
  [ -x /Applications/Tailscale.app/Contents/MacOS/Tailscale ]; then
  tailscale() {
    TAILSCALE_BE_CLI=1 /Applications/Tailscale.app/Contents/MacOS/Tailscale "$@"
  }
fi

tailscale_connected() {
  command -v tailscale >/dev/null && run_for 10 tailscale status >/dev/null 2>&1
}

# Whether the tailnet port leads to this server.
on_tailnet() {
  tailscale_connected &&
    run_for 10 tailscale serve status 2>/dev/null |
    grep -A 3 ":$TAILNET_HTTPS_PORT " | grep ":$(server_port)\$" >/dev/null
}

tailnet_url() {
  local name
  on_tailnet || return 0
  name="$(run_for 10 tailscale status --self --peers=false --json 2>/dev/null |
    sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -n 1 || true)"
  [ -z "$name" ] || printf 'https://%s:%s' "$name" "$TAILNET_HTTPS_PORT"
}

# The address this machine uses on its network. Sends nothing.
network_address() {
  local interface
  if on_mac; then
    interface="$(route -n get default 2>/dev/null | sed -n 's/.*interface: *//p')"
    [ -z "$interface" ] || ipconfig getifaddr "$interface" 2>/dev/null || true
  else
    ip -4 route get 1.1.1.1 2>/dev/null |
      sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1 || true
  fi
}

# Where edamame is, and how to get in. Not the passcode itself: this is often read
# by somebody's AI agent, and so by its provider.
print_addresses() {
  local tailnet address=""
  tailnet="$(tailnet_url)"
  echo "  here:     $(local_url)"
  case "$(setting HOST 127.0.0.1)" in
    0.0.0.0 | "::")
      address="$(network_address)"
      echo "  network:  http://${address:-<this machine>}:$(server_port)"
      ;;
  esac
  [ -z "$tailnet" ] || echo "  tailnet:  $tailnet"
  if [ "$(setting EDAMAME_AUTH on)" = off ]; then
    echo "  passcode: none, EDAMAME_AUTH is off"
  elif [ -n "$(setting EDAMAME_PASSCODE "")" ]; then
    echo "  passcode: the one in $ENV_FILE"
  elif [ -f "$APP_DIR/data/passcode" ]; then
    echo "  passcode: to see it, run  ~/.local/bin/edamame passcode"
  fi
  echo
  if [ -n "$tailnet" ]; then
    echo "  On your phone, with Tailscale on it: $tailnet"
  elif [ -n "$address" ]; then
    echo "  On your phone, on the same network: http://$address:$(server_port)"
    echo "  That is plain HTTP, which anyone on the network can read. Tailscale"
    echo "  gives you HTTPS: see docs/INSTALL.md."
  else
    echo "  For your phone: set up Tailscale, then install again. See docs/INSTALL.md."
  fi
}
