#!/usr/bin/env bash
# Installs edamame from its latest release, or updates to it. Nothing is built
# here, and data is never touched.
#
#   curl -fsSL https://github.com/jeffadev/edamame/releases/latest/download/install.sh | bash
#
# Options go after `bash -s --`:
#   --check      only look whether this machine has everything
#   --if-newer   stop when the latest release is already the one that runs
#   --lan        listen on the local network too, over plain HTTP
#   --local      go back to this machine only
#
# EDAMAME_VERSION=v1.2.3 picks a release. SKIP_TAILSCALE=1 leaves Tailscale alone.
#
# It downloads three things: the release from GitHub, and Bun and the
# dependencies from npm. Each is checked against a hash. Everything goes into
# ~/.local/share/edamame, see deploy/deploy.sh for what is where.
set -euo pipefail

REPO="${EDAMAME_REPO:-jeffadev/edamame}"
APP_DIR="$HOME/.local/share/edamame"

stop() {
  printf '\033[31m%s\033[0m\n' "$*" >&2
  exit 1
}

step() { printf '\n\033[32m🫛 %s\033[0m\n' "$*"; }

platform() {
  case "$(uname -s) $(uname -m)" in
    "Linux x86_64") echo linux-x64 ;;
    "Linux aarch64" | "Linux arm64") echo linux-arm64 ;;
    "Darwin arm64") echo darwin-arm64 ;;
    # A terminal under Rosetta says x86_64 on Apple Silicon.
    "Darwin x86_64")
      [ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" != 1 ] || echo darwin-arm64
      ;;
  esac
}

# hash_of <256|512> <file>
hash_of() {
  if command -v "sha$1sum" >/dev/null; then "sha$1sum" "$2"; else shasum -a "$1" "$2"; fi |
    cut -d ' ' -f 1
}

# Gives up when nothing comes in for a minute: nobody may be there to stop it.
download() {
  curl -fsSL --retry 3 --connect-timeout 30 --speed-limit 1 --speed-time 60 \
    -o "$2" "$1" || stop "Could not download $1"
}

# get_bun <platform> <release folder>
get_bun() {
  local version url hash
  read -r version url hash < <(sed -n "s/^$1 //p" "$2/BUN")
  mkdir "$2/bin"
  if [ "$("$APP_DIR/current/bin/bun" --version 2>/dev/null)" = "$version" ]; then
    # The same file under a second name, so it takes no space.
    ln "$APP_DIR/current/bin/bun" "$2/bin/bun"
    return
  fi
  download "$url" "$work/bun.tgz"
  [ "$(hash_of 512 "$work/bun.tgz")" = "$hash" ] || stop "The download of Bun is damaged."
  tar -xzf "$work/bun.tgz" -C "$work"
  mv "$work/package/bin/bun" "$2/bin/bun"
  chmod 755 "$2/bin/bun"
}

# In a function, so bash has read all of it before it runs any of it.
main() {
  local check_only=0 if_newer=0 on_platform base hash release argument
  local pass_on=""
  for argument in "$@"; do
    case "$argument" in
      --check) check_only=1 ;;
      --if-newer) if_newer=1 ;;
      --lan | --local) pass_on="$argument" ;;
      *) stop "Unknown option: $argument" ;;
    esac
  done
  [ "$(id -u)" != 0 ] ||
    stop "Run this as your normal user, not as root: edamame is a user service."
  on_platform="$(platform)"
  [ -n "$on_platform" ] ||
    stop "There is no release for $(uname -s) on $(uname -m). It needs Linux on x86-64 or ARM64, or a Mac with Apple Silicon."

  if [ -n "${EDAMAME_VERSION:-}" ]; then
    base="https://github.com/$REPO/releases/download/$EDAMAME_VERSION"
  else
    base="https://github.com/$REPO/releases/latest/download"
  fi
  base="${EDAMAME_DOWNLOAD_URL:-$base}"

  # Next to the releases: a move from there is one step. Not local, for the trap.
  mkdir -p "$APP_DIR/releases"
  work="$(mktemp -d "$APP_DIR/releases/.new-XXXXXX")"
  trap 'rm -rf -- "${work:?}"' EXIT

  step "Downloading edamame"
  download "$base/SHA256SUMS" "$work/SHA256SUMS"
  hash="$(sed -n 's/ .*edamame\.tar\.gz$//p' "$work/SHA256SUMS")"
  if [ "$if_newer" = 1 ] && [ -n "$hash" ] &&
    [ "$(cat "$APP_DIR/current/.archive-hash" 2>/dev/null)" = "$hash" ]; then
    echo "This is the latest release already: $(cat "$APP_DIR/current/VERSION")"
    return
  fi
  download "$base/edamame.tar.gz" "$work/edamame.tar.gz"
  [ "$(hash_of 256 "$work/edamame.tar.gz")" = "$hash" ] ||
    stop "The download of edamame is damaged. Nothing was changed."
  tar -xzf "$work/edamame.tar.gz" -C "$work"
  release="$work/edamame"
  echo "$hash" >"$release/.archive-hash"

  step "Checking this machine"
  bash "$release/deploy/activate.sh" --check
  [ "$check_only" = 0 ] || return 0

  step "Getting Bun and the dependencies"
  get_bun "$on_platform" "$release"
  (cd "$release" && ./bin/bun install --frozen-lockfile --production --filter @edamame/server)

  # Old releases are removed by date, and this one has the date it was packed.
  touch "$release"
  local folder
  folder="$APP_DIR/releases/$(date -u +%Y%m%dT%H%M%SZ)-$(cat "$release/VERSION")"
  mv "$release" "$folder"
  bash "$folder/deploy/activate.sh" ${pass_on:+"$pass_on"}
}

main "$@"
exit
