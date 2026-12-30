# shellcheck shell=bash
# What has to be in place, each with the way to fix it. Nothing in here changes
# anything. Installing stops at a problem; a warning costs a feature.

# What this copy of edamame is updated with. A release brings its own Bun.
if [ -f "$ROOT/VERSION" ]; then
  NEEDED_TOOLS="curl"
else
  NEEDED_TOOLS="bun git curl rsync"
fi
PROBLEMS=0
NOTES=0

good() { printf '  \033[32mok\033[0m    %s\n' "$1"; }

# caution|problem <what is wrong> [line of the fix]...
caution() {
  NOTES=$((NOTES + 1))
  report '\033[33mnote\033[0m ' "$@"
}
problem() {
  PROBLEMS=$((PROBLEMS + 1))
  report '\033[31mstop\033[0m ' "$@"
}
report() {
  local line
  printf '  %b %s\n' "$1" "$2"
  shift 2
  for line in "$@"; do printf '          %s\n' "$line"; done
}

check_tools() {
  local tool missing="" fix
  for tool in $NEEDED_TOOLS; do
    has "$tool" || missing="$missing $tool"
  done
  if [ -z "$missing" ]; then
    good "tools: $NEEDED_TOOLS"
    return
  fi
  fix="They have to be in ~/.local/bin, ~/.bun/bin or a system folder."
  # git only names the release: an unpacked archive deploys without it.
  if [ "$missing" = " git" ]; then
    caution "git was not found. 'edamame update' needs it."
  else
    problem "Install these first:$missing" "$fix"
  fi
}

check_service_manager() {
  if on_mac; then
    if launchctl print "$AGENT_DOMAIN" >/dev/null 2>&1; then
      good "launchd, for the logged-in user"
    else
      problem "Nobody is logged in on this Mac's own screen as $(id -un)." \
        "edamame runs in that session. Log in there (or over Screen Sharing), then try again."
    fi
  elif ! has systemctl; then
    problem "systemd was not found. edamame runs as a systemd user service."
  elif systemctl --user show-environment >/dev/null 2>&1; then
    good "systemd, for this user"
  else
    problem "systemd does not answer for this user." \
      "Log in as $(id -un) itself (over SSH is fine), not with su or sudo." \
      "If that does not help: sudo loginctl enable-linger $(id -un)"
  fi
}

# Runs a CLI the way the server does: without this shell's variables.
as_server() {
  run_for 30 env -i HOME="$HOME" USER="$(id -un)" PATH="$SERVICE_PATH" "$@"
}

claude_signed_in() {
  as_server "$1" auth status 2>/dev/null |
    grep '"loggedIn": *true' >/dev/null
}

# Only a ChatGPT login, and only one in a file: the server does not use an API
# key, and does not look in a keyring.
codex_signed_in() {
  [ -f "$HOME/.codex/auth.json" ] || return 1
  as_server "$1" login status 2>&1 | grep -i 'using ChatGPT' >/dev/null
}

check_clis() {
  local claude codex found="" ready="" fix=""
  claude="$(setting EDAMAME_CLAUDE_BIN claude)"
  codex="$(setting EDAMAME_CODEX_BIN codex)"
  if has "$claude"; then
    found=1
    if claude_signed_in "$claude"; then ready="Claude"; else fix="claude auth login"; fi
  fi
  if has "$codex"; then
    found=1
    if codex_signed_in "$codex"; then
      ready="${ready:+$ready and }Codex"
    else
      fix="${fix:+$fix    or    }codex login"
    fi
  fi
  if [ -n "$ready" ]; then
    good "an AI command-line tool, signed in: $ready"
  elif [ -n "$found" ]; then
    caution "No AI command-line tool is signed in. Peas cannot talk until one is." "$fix"
  else
    caution "Neither the Claude CLI nor the Codex CLI was found. Peas cannot talk without one." \
      "docs/INSTALL.md says how to install one. Elsewhere than in the usual folders:" \
      "set EDAMAME_CLAUDE_BIN or EDAMAME_CODEX_BIN in $ENV_FILE"
  fi
}

check_podman() {
  if [ "$(setting EDAMAME_CONTAINER_RUNTIME podman)" != podman ]; then
    caution "The peas' desktop is set to run on something other than Podman. Nobody has tested that."
  elif ! has podman; then
    caution "Podman was not found. Chatting works, but peas have no computer." \
      "Install it, then: edamame restart"
  elif on_mac; then
    check_podman_machine
  else
    check_podman_linux
  fi
}

check_podman_linux() {
  local controllers missing="" name before="$NOTES"
  if ! has pasta; then
    caution "Podman's network helper is missing, so peas have no computer." \
      "Install the package: passt"
  fi
  # One line: only this user itself is mapped, so there is no subuid range.
  if [ "$(podman unshare cat /proc/self/uid_map 2>/dev/null | wc -l)" -lt 2 ]; then
    caution "Podman cannot map users for $(id -un), so peas have no computer." \
      "Install the package uidmap (on Fedora: shadow-utils), then:" \
      "sudo usermod --add-subuids 100000-165535 --add-subgids 100000-165535 $(id -un)" \
      "podman system migrate"
  fi
  controllers=" $(podman info --format '{{.Host.CgroupControllers}}' 2>/dev/null |
    tr -d '[]' || true) "
  for name in cpu memory pids; do
    case "$controllers" in *" $name "*) ;; *) missing="$missing $name" ;; esac
  done
  if [ -n "$missing" ]; then
    caution "Podman cannot limit:$missing. Peas have no computer without that." \
      "On Raspberry Pi OS: add cgroup_enable=memory to the end of the line in" \
      "/boot/firmware/cmdline.txt and reboot. See docs/INSTALL.md."
  fi
  [ "$NOTES" != "$before" ] || good "Podman"
}

check_podman_machine() {
  local name memory
  name="$(machine_name)"
  if [ -z "$name" ]; then
    caution "There is no Podman machine yet. Installing edamame makes one."
    return
  fi
  if [ "$(machine_field "$name" Rootful)" = true ]; then
    caution "The Podman machine runs containers as root, so peas have no computer." \
      "podman machine stop $name" \
      "podman machine set --rootful=false $name"
  fi
  memory="$(machine_field "$name" Resources.Memory)"
  case "$memory" in
    "" | *[!0-9]*) ;;
    *)
      if [ "$memory" -lt 3072 ]; then
        caution "The Podman machine has $memory MB of memory. The peas' desktop alone may use 2048." \
          "podman machine stop $name" \
          "podman machine set --memory $MACHINE_MEMORY_MB $name"
      fi
      ;;
  esac
  if [ "$(machine_field "$name" State)" = running ]; then
    good "Podman, and its machine $name is running"
  else
    caution "The Podman machine is not running, so peas have no computer." \
      "It starts by itself when you log in. By hand:" \
      "podman machine start $name"
  fi
}

check_disk() {
  local free
  free="$(df -Pk "$HOME" | awk 'NR == 2 { print int($4 / 1048576) }')"
  if [ "${free:-9}" -lt 5 ]; then
    caution "Only $free GB of disk is free. The peas' desktop and its build need about 5."
  else
    good "$free GB of disk free"
  fi
}

check_port() {
  local status=0
  service_running && return
  curl -s -o /dev/null --max-time 3 "$(local_url)/" || status=$?
  # 7: nobody there.
  if [ "$status" = 7 ]; then
    good "port $(server_port) is free"
  else
    problem "Something else already uses port $(server_port)." \
      "Stop it, or set another PORT in $ENV_FILE"
  fi
}

check_server() {
  if ! service_installed; then
    caution "edamame is not installed yet."
  elif ! service_running; then
    problem "edamame is not running." "edamame start, and if that fails: edamame logs"
  elif curl -fsS -o /dev/null --max-time 5 "$(local_url)/api/auth/state" 2>/dev/null; then
    good "edamame answers at $(local_url)"
  else
    problem "edamame runs, but does not answer at $(local_url)." "edamame logs"
  fi
}

check_reboot() {
  local settings
  if on_mac; then
    if defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser 2>/dev/null |
      grep -Fx "$(id -un)" >/dev/null; then
      good "logs in by itself after a restart"
    else
      caution "After a restart, edamame waits until $(id -un) logs in on this Mac." \
        "To have it log in by itself: System Settings, Users & Groups, 'Automatically log in as'." \
        "That is not possible with FileVault on."
    fi
    settings="$(pmset -g 2>/dev/null || true)"
    if printf '%s\n' "$settings" | grep '^ *sleep  *0' >/dev/null; then
      good "stays awake"
    else
      caution "This Mac goes to sleep, and edamame with it." \
        "System Settings, Energy: 'Prevent automatic sleeping when the display is off'."
    fi
  elif [ "$(loginctl show-user "$(id -un)" -p Linger --value 2>/dev/null)" = yes ]; then
    good "keeps running when you log out, and starts after a reboot"
  else
    caution "edamame stops when you log out, and does not start after a reboot." \
      "sudo loginctl enable-linger $(id -un)"
  fi
}

check_https() {
  if on_tailnet; then
    good "HTTPS on your tailnet: $(tailnet_url)"
  elif tailscale_connected; then
    caution "Tailscale is connected, but does not publish edamame." \
      "sudo tailscale serve --bg --https=$TAILNET_HTTPS_PORT $(local_url)"
  else
    caution "There is no HTTPS address from Tailscale." \
      "Fine if you only use edamame on this machine, or have a proxy of your own."
  fi
}

# Before a deploy.
run_preflight() {
  check_tools
  check_service_manager
  check_clis
  check_podman
  check_disk
  check_port
}

run_doctor() {
  check_tools
  check_service_manager
  check_clis
  check_podman
  check_disk
  check_server
  check_reboot
  check_https
}
