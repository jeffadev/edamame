# edamame server

Bun + Hono + Drizzle on SQLite. Runs the peas (each turn is one run of the
signed-in Claude or Codex CLI), keeps their memory, routines and usage, looks after the
computer they share, and serves the built web app. One process, one port.

## Needs

- Bun, and a Claude or Codex CLI that is signed in for the same user
  (`claude auth login`, `codex login`).
- Rootless Podman, for the peas' computer. Without it chatting still works.

## Run

```bash
bun install                                  # once, from the repo root
bun run --cwd apps/web build                 # optional: the web app to serve
bun run --cwd apps/server start              # http://127.0.0.1:7327
```

The database is created and migrated on start. The passcode is printed the
first time and kept in `data/passcode`. The first start also builds the computer
image in the background, which takes a few minutes on a Pi.

`bun run dev` restarts on changes (and cuts off running turns when it does).

## Environment

Empty values count as unset. Relative paths start at the working directory.

| Var                            | Default                                      |                                                                                        |
| ------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| `PORT`                         | 7327                                         |                                                                                        |
| `HOST`                         | `127.0.0.1`                                  | `0.0.0.0` listens on the LAN too                                                       |
| `EDAMAME_DATA_DIR`             | `<repo>/data`                                | all state: db, uploads, pea folders, passcode, keys                                    |
| `EDAMAME_WEB_DIST`             | `<repo>/apps/web/dist`                       | the built web app                                                                      |
| `EDAMAME_PASSCODE`             | generated                                    | changing it signs every browser out                                                    |
| `EDAMAME_AUTH`                 | `on`                                         | `off` lets anyone in who can reach the port                                            |
| `EDAMAME_CLAUDE_BIN`           | `claude` on PATH, else `~/.local/bin/claude` |                                                                                        |
| `EDAMAME_CODEX_BIN`            | `codex` on PATH, else `~/.local/bin/codex`   |                                                                                        |
| `EDAMAME_DEFAULT_MODEL`        | `claude-opus-5-6`                            | for new peas, until changed in Settings; `gpt-6.2-sol` when only Codex is signed in    |
| `EDAMAME_MAX_PEAS`             | 12                                           |                                                                                        |
| `EDAMAME_MAX_CONCURRENT_TURNS` | 2                                            |                                                                                        |
| `EDAMAME_PEA_ANSWER_SECONDS`   | 600                                          | how long a pea waits for another one to answer                                         |
| `EDAMAME_ROTATE_AT_TOKENS`     | 100000                                       | context size that triggers a rollover                                                  |
| `EDAMAME_CONTAINER_RUNTIME`    | podman, else docker                          | only podman is tested                                                                  |
| `EDAMAME_COMPUTER_MEMORY`      | `2g`                                         | used when the container is created                                                     |
| `EDAMAME_TELEMETRY`            | `on`                                         | `off`: problem reports cannot be shared, whatever the setting in the app says          |
| `EDAMAME_TELEMETRY_KEY`        | the release's, now empty                     | key of the PostHog project that shared reports go to; without one there is no sharing  |
| `EDAMAME_TELEMETRY_HOST`       | `https://us.i.posthog.com`                   | where that project takes events                                                        |
| `EDAMAME_UPDATE_CHECK`         | `on`                                         | `off`: never asks GitHub whether there is a newer release, so the app never offers one |
| `EDAMAME_REPO`                 | `jeffadev/edamame`                           | the repository whose releases count, for a fork; `deploy/install.sh` reads it too      |

Two things live outside the data folder, because their tools own them: the
CLI's session files (`~/.claude/projects/`, a cache that can be lost safely;
composting a pea deletes its own) and Podman's image, container and volumes.

## Behind an HTTPS proxy

Made to sit behind `tailscale serve` or similar. A loopback address is never
trusted: the passcode is always needed, and the usage proxy also wants a
secret made at each start and refuses anything with forwarding headers. The
session cookie is `Secure` when `X-Forwarded-Proto` is `https`.

## The computer

The peas share one small Linux desktop: XFCE on a virtual 1280x800 display,
with a browser, a terminal, files and an editor. Image
`localhost/edamame-computer` from `computer/Containerfile`, container
`edamame-computer`, and three volumes: `edamame-peas` (their folders),
`edamame-shared`, and `edamame-desktop` (the desktop's home, with the browser's
profile and sign-ins). No host mounts, no published ports.

- Any number of peas can run commands at once. The screen is for one at a
  time: the first to use it keeps it until its turn ends.
- `/api/computer/screen` is the live view: a WebSocket that carries VNC, joined
  to the display by a `podman exec` per viewer. Viewers can also click and type.
  The display itself has no password, but only listens inside the container.
- Logins: a pea at a sign-in form asks, the user fills in a private form in the
  thread, and the server enters it on the screen. The values are
  not told to the peas and are covered in the pictures they get ("Limits" under
  Logins in `docs/SPEC.md` says what this does not stop).
  Kept ones are sealed in the database with `vault.key` from the data folder
  (without that file they cannot be read); others are forgotten after 30
  minutes or a restart.
- Payment cards are sealed with the same key. The server enters one only on a site
  the user allowed.
- Screenshots the peas take are kept as attachments until the pea is composted.
- A firewall loaded from outside at every start keeps it from this machine, the
  home network and the tailnet (`computer/firewall.nft`). If that fails, the
  computer is stopped again.

After changing `computer/` or the memory limit, recreate it. The volumes stay,
but packages the peas installed go:

```bash
podman rm -f edamame-computer && podman rmi localhost/edamame-computer
```

## Work on it

```bash
bun run check                                # types, lint, format, tests
bun run db:generate                          # after changing a table.ts
```

Tests use an in-memory database and a scripted model. `scripts/smoke.ts` drives
a running server with real model calls; see the top of the file.
