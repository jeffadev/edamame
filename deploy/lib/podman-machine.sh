# shellcheck shell=bash
# On a Mac, Podman runs containers in a small Linux VM: the Podman machine.

# The desktop may use 2 GB of it, and building its image needs some room.
MACHINE_MEMORY_MB=4096

# The one `podman` talks to: a star marks it. Empty when there is none.
machine_name() {
  local names
  names="$(podman machine list --noheading --format '{{.Name}}' 2>/dev/null || true)"
  { printf '%s\n' "$names" | grep '\*' || printf '%s\n' "$names"; } |
    head -n 1 | tr -d '* '
}

machine_field() {
  podman machine inspect --format "{{.$2}}" "$1" 2>/dev/null || true
}

# Without the folders of the Mac that Podman shares with its machine by default:
# the peas' desktop does not use them, so nothing in there needs to see them.
create_machine() {
  podman machine init --memory "$MACHINE_MEMORY_MB" --volume ""
}
