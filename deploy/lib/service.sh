# shellcheck shell=bash
# The background service: a systemd user unit on Linux, a LaunchAgent on a Mac.
# An agent and not a daemon, because the Keychain (where the Claude CLI has its
# login) and Podman's machine belong to the logged-in user.

UNIT_NAME="edamame.service"
UNIT_DIR="$HOME/.config/systemd/user"
AGENT="edamame"
MACHINE_AGENT="edamame.podman-machine"
AGENT_DIR="$HOME/Library/LaunchAgents"
AGENT_DOMAIN="gui/$(id -u)"

agent_loaded() { launchctl print "$AGENT_DOMAIN/$1" >/dev/null 2>&1; }

# Asks it to stop, and waits until it has: bootout can return before that.
unload_agent() {
  local tries=0
  agent_loaded "$1" || return 0
  launchctl bootout "$AGENT_DOMAIN/$1" 2>/dev/null || true
  while agent_loaded "$1"; do
    tries=$((tries + 1))
    [ "$tries" -le 40 ] || fail "launchd does not let go of $1."
    sleep 1
  done
}

load_agent() {
  local tries=0
  agent_loaded "$1" && return 0
  # One that was disabled in the past would be refused.
  launchctl enable "$AGENT_DOMAIN/$1" 2>/dev/null || true
  # Right after a bootout, launchd may need another moment.
  until launchctl bootstrap "$AGENT_DOMAIN" "$AGENT_DIR/$1.plist" 2>/dev/null ||
    agent_loaded "$1"; do
    tries=$((tries + 1))
    [ "$tries" -lt 20 ] || fail "launchd did not accept $AGENT_DIR/$1.plist."
    sleep 1
  done
}

# write_agent <label> <deploy folder>
write_agent() {
  local plist="$AGENT_DIR/$1.plist"
  mkdir -p "$AGENT_DIR"
  sed "s|@HOME@|$HOME|g" "$2/launchd/$1.plist" >"$plist.new" ||
    fail "Could not write $plist."
  # launchd refuses one that others may write to.
  chmod 644 "$plist.new"
  mv -f "$plist.new" "$plist"
}

# install_service <deploy folder>: installs what is in there, and starts it afresh.
install_service() {
  if on_mac; then
    if uses_podman; then
      write_agent "$MACHINE_AGENT" "$1"
      unload_agent "$MACHINE_AGENT"
      load_agent "$MACHINE_AGENT"
    fi
    write_agent "$AGENT" "$1"
    unload_agent "$AGENT"
    load_agent "$AGENT"
  else
    mkdir -p "$UNIT_DIR"
    install -m 0644 "$1/$UNIT_NAME" "$UNIT_DIR/$UNIT_NAME"
    systemctl --user daemon-reload
    systemctl --user enable "$UNIT_NAME" >/dev/null
    systemctl --user restart "$UNIT_NAME"
  fi
}

service_installed() {
  if on_mac; then
    [ -f "$AGENT_DIR/$AGENT.plist" ]
  else
    [ -f "$UNIT_DIR/$UNIT_NAME" ]
  fi
}

service_running() {
  if on_mac; then
    launchctl print "$AGENT_DOMAIN/$AGENT" 2>/dev/null |
      grep 'state = running' >/dev/null
  else
    systemctl --user is-active --quiet "$UNIT_NAME"
  fi
}

start_service() {
  if on_mac; then load_agent "$AGENT"; else systemctl --user start "$UNIT_NAME"; fi
}

stop_service() {
  if on_mac; then unload_agent "$AGENT"; else systemctl --user stop "$UNIT_NAME"; fi
}

remove_service() {
  if on_mac; then
    unload_agent "$AGENT"
    unload_agent "$MACHINE_AGENT"
    rm -f "${AGENT_DIR:?}/${AGENT:?}.plist" "${AGENT_DIR:?}/${MACHINE_AGENT:?}.plist"
  elif service_installed; then
    systemctl --user disable --now "$UNIT_NAME" 2>/dev/null || true
    rm -f "${UNIT_DIR:?}/${UNIT_NAME:?}"
    systemctl --user daemon-reload
  fi
}

recent_log() {
  if on_mac; then
    tail -n "$1" "$LOG_DIR/edamame.log"
  else
    journalctl --user -u "$UNIT_NAME" -n "$1" --no-pager
  fi
}

follow_log() {
  if on_mac; then
    tail -n 100 -F "$LOG_DIR/edamame.log"
  else
    journalctl --user -u "$UNIT_NAME" -n 100 -f
  fi
}
