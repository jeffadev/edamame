# shellcheck shell=bash
# What systemd does for the service on Linux: its environment, and a log.

export PATH="$SERVICE_PATH"
# launchd normally sets these. Podman finds its machine through TMPDIR, and the
# Claude CLI its login through USER.
USER="${USER:-$(id -un)}"
TMPDIR="${TMPDIR:-$(getconf DARWIN_USER_TEMP_DIR)}"
export USER TMPDIR

MAX_LOG_BYTES=5000000

# log_to <name>: everything printed from here on goes to that log.
log_to() {
  local file="$LOG_DIR/$1.log"
  # Everything edamame writes is private.
  umask 077
  mkdir -p "$LOG_DIR"
  if [ -f "$file" ] && [ "$(wc -c <"$file")" -gt "$MAX_LOG_BYTES" ]; then
    mv -f "$file" "$file.old"
  fi
  exec >>"$file" 2>&1
  echo "--- $(date '+%Y-%m-%d %H:%M:%S') starting"
}

# Exports the lines of edamame.env the way systemd reads them: NAME=value, maybe
# in quotes. Nothing in it is run or filled in.
export_settings() {
  local line name value
  [ -f "$ENV_FILE" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    name="${line%%=*}"
    value="${line#*=}"
    [ "$name" != "$line" ] || continue
    [[ "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    # Off with the spaces around it.
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"
    case "$value" in
      \"*\" | \'*\')
        [ "${#value}" -lt 2 ] || value="${value:1:$((${#value} - 2))}"
        ;;
    esac
    export "$name=$value"
  done <"$ENV_FILE"
}
