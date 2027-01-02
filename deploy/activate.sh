#!/usr/bin/env bash
# Makes the release this file is in the one that runs. deploy.sh and install.sh
# call it once a release folder is complete; both pass their options on.
#
#   --check   only look whether this machine has everything; changes nothing
#   --lan     listen on the local network too, over plain HTTP
#   --local   go back to this machine only
#
# --lan and --local are remembered (as HOST in edamame.env).
# SKIP_TAILSCALE=1 leaves Tailscale alone.
#
# When the new release does not come up, the one that ran before is put back.
set -euo pipefail

# Without links: `current` is about to point somewhere else.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
KEEP_RELEASES=3
# shellcheck source=deploy/lib/common.sh
source "$ROOT/deploy/lib/common.sh"
# shellcheck source=deploy/lib/service.sh
source "$ROOT/deploy/lib/service.sh"
# shellcheck source=deploy/lib/podman-machine.sh
source "$ROOT/deploy/lib/podman-machine.sh"
# shellcheck source=deploy/lib/checks.sh
source "$ROOT/deploy/lib/checks.sh"

set_host() {
  local others=""
  touch "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  others="$(grep -v '^HOST=' "$ENV_FILE" || true)"
  { [ -z "$others" ] || printf '%s\n' "$others"; echo "HOST=$1"; } >"$ENV_FILE"
}

keep_after_logout() {
  local user_name
  user_name="$(id -un)"
  # Without lingering, user services stop at logout and do not start at boot.
  if [ "$(loginctl show-user "$user_name" -p Linger --value 2>/dev/null)" != yes ] &&
    ! loginctl enable-linger "$user_name" 2>/dev/null; then
    warn "edamame will stop when you log out. To keep it running, also after a reboot:"
    warn "  sudo loginctl enable-linger $user_name"
  fi
}

wait_for_server() {
  local script_path
  for _ in $(seq 1 60); do
    if curl -fsS --max-time 5 -o /dev/null "$1/api/auth/state" 2>/dev/null; then
      # The page is only up if its scripts load too, not just index.html.
      script_path="$(curl -fsS --max-time 10 "$1/" |
        grep -o 'src="/assets/[^"]*\.js"' | head -n 1 | sed 's/^src="//; s/"$//' || true)"
      if [ -z "$script_path" ] || ! curl -fsS --max-time 30 -o /dev/null "$1$script_path"; then
        fail "The web app's scripts are not being served (${script_path:-none found})."
      fi
      return
    fi
    sleep 1
  done
  echo "The server did not come up. Recent log:" >&2
  recent_log 40 >&2
  exit 1
}

# Set as the EXIT trap while the new release is being started, so it also runs
# when a step fails or somebody stops the script.
roll_back() {
  local status=$?
  trap - EXIT
  # Every step is tried, whatever became of the one before.
  set +e
  [ "$status" != 0 ] || status=1
  say "That did not work. Going back to the release that ran before"
  ln -sfn "$previous" "$APP_DIR/current"
  # In subshells: a step that gives up must not end this.
  (install_service "$previous/deploy") || (start_service)
  if (wait_for_server "$(local_url)"); then
    warn "edamame was not updated. The release from before runs again."
    # Trying again makes a new folder, so this one would only take up space.
    case "$ROOT" in "$APP_DIR"/releases/*) rm -rf -- "${ROOT:?}" ;; esac
  else
    warn "edamame is not running. 'edamame logs' may say why. To try again:"
    warn "  edamame restart"
  fi
  exit "$status"
}

publish_to_tailnet() {
  say "Publishing to the tailnet on port $TAILNET_HTTPS_PORT"
  # No terminal for either: tailscale waits for a browser when HTTPS is off.
  if ! run_for 30 tailscale serve --bg --https="$TAILNET_HTTPS_PORT" \
    "$1" >/dev/null 2>&1 &&
    ! run_for 30 sudo -n tailscale serve --bg --https="$TAILNET_HTTPS_PORT" \
      "$1" >/dev/null 2>&1; then
    warn "Tailscale did not accept that. edamame runs, but is not on the tailnet."
    warn "Try it by hand: sudo tailscale serve --bg --https=$TAILNET_HTTPS_PORT $1"
  fi
}

remove_old_releases() {
  # shellcheck disable=SC2012 # release names have no odd characters
  ls -1dt "$APP_DIR"/releases/*/ | tail -n +$((KEEP_RELEASES + 1)) |
    while read -r old; do
      [ "$old" -ef "$APP_DIR/current" ] || rm -rf -- "${old:?}"
    done
}

activate() {
  local new_host="" check_only=0 argument url command_name
  for argument in "$@"; do
    case "$argument" in
      --lan) new_host="0.0.0.0" ;;
      --local) new_host="127.0.0.1" ;;
      --check) check_only=1 ;;
      *) fail "Unknown option: $argument" ;;
    esac
  done

  if [ "$check_only" = 1 ]; then
    run_preflight
    [ "$PROBLEMS" = 0 ] ||
      fail "Nothing was changed. Fix what says \"stop\", then run this again."
    return
  fi

  mkdir -p "$APP_DIR/data"
  [ -z "$new_host" ] || set_host "$new_host"
  url="$(local_url)"

  if on_mac && uses_podman && [ -z "$(machine_name)" ]; then
    say "Making a Podman machine, the small Linux the peas' desktop runs in"
    create_machine ||
      warn "That did not work. edamame runs, but peas have no computer yet."
  fi

  # Not local, for the trap.
  previous="$(readlink "$APP_DIR/current" 2>/dev/null || true)"
  if [ "$previous" != "$ROOT" ] && [ -d "$previous/deploy" ]; then
    trap roll_back EXIT
  fi

  say "Installing and restarting the service"
  ln -sfn "$ROOT" "$APP_DIR/current"
  install_service "$ROOT/deploy"
  on_mac || keep_after_logout

  say "Waiting for the server"
  wait_for_server "$url"
  trap - EXIT

  if [ "${SKIP_TAILSCALE:-0}" != 1 ] && tailscale_connected; then
    publish_to_tailnet "$url"
  fi

  mkdir -p "$(dirname "$COMMAND_LINK")"
  # Not over something else of that name.
  if [ ! -e "$COMMAND_LINK" ] && [ ! -L "$COMMAND_LINK" ]; then
    ln -s "$COMMAND_TARGET" "$COMMAND_LINK"
  fi

  remove_old_releases

  say "edamame is up"
  print_addresses
  case ":$OWN_PATH:" in
    *":$HOME/.local/bin:"*) command_name="edamame" ;;
    *) command_name="$COMMAND_LINK" ;;
  esac
  echo
  echo "  To look after it: $command_name help"
  if on_mac && uses_podman; then
    echo "  Whether it survives a restart of this Mac: $command_name doctor"
  fi
}

activate "$@"
