# Install edamame

This guide is written for an AI agent that installs edamame for somebody, "the
user" below. It works just as well if you follow it by hand.

## Rules for agents

- Work on the computer that will run edamame, as the user's normal account, not
  as root. It has to be a computer that stays on. If you are on a different one,
  ask the user which to use.
- Ask before you run anything with `sudo`. If you cannot use `sudo`, give the user
  the command to run.
- Signing in to Claude, Codex or Tailscale is for the user. Start the command and
  pass on the link it prints.
- Do not run `edamame passcode`. The passcode opens everything the user will tell
  edamame, so let the user run that command.
- Never put edamame on the public internet: no port forwarding, no public tunnel,
  no Tailscale Funnel.

## 1. Check the computer

edamame runs on:

- Linux with systemd, on x86-64 or ARM64
- macOS on Apple Silicon. This is new and was written without a Mac to try it on.

It needs about 5 GB of free disk. The peas' desktop may use 2 GB of memory.

This looks at everything edamame needs and installs nothing:

```bash
curl -fsSL https://github.com/jeffadev/edamame/releases/latest/download/install.sh | bash -s -- --check
```

A line with `stop` has to be fixed first. A line with `note` costs a feature, and
says which. The next two steps fix most of them.

## 2. Install what is missing

**Podman** runs the peas' desktop. Without it, peas can only chat.

| System                                  | Command                                |
| --------------------------------------- | -------------------------------------- |
| Debian, Ubuntu, Raspberry Pi OS         | `sudo apt install podman passt uidmap` |
| Fedora                                  | `sudo dnf install podman passt`        |
| macOS, with [Homebrew](https://brew.sh) | `brew install podman`                  |

**The Claude CLI or the Codex CLI** does the thinking. One is enough. If you are
Claude Code or Codex on this computer, yours will do. Otherwise, for Claude:

```bash
curl -fsSL https://claude.ai/install.sh | bash
claude auth login
```

For Codex, follow [its own guide](https://developers.openai.com/codex/cli), then run
`codex login`. Without a browser on that computer, use `codex login --device-auth`.
It has to be a login with ChatGPT, not an API key.

## 3. Set up Tailscale

Skip this step if the user only wants edamame on this one computer.

[Tailscale](https://tailscale.com) is a private network between the user's own
devices. It gives edamame an HTTPS address that only those devices can open.

1. If `tailscale status` does not work, install Tailscale. On Linux:

   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up
   ```

   On a Mac, install the
   [Standalone version](https://tailscale.com/kb/1065/macos-variants) and connect
   in the app.

2. On Linux, let the user's account publish without `sudo`:

   ```bash
   sudo tailscale set --operator=$USER
   ```

3. Ask the user to
   [turn on HTTPS certificates](https://tailscale.com/kb/1153/enabling-https) for
   their tailnet. That is a switch on Tailscale's website.
4. Ask the user to install Tailscale on their phone, with the same account.

## 4. Install edamame

```bash
curl -fsSL https://github.com/jeffadev/edamame/releases/latest/download/install.sh | bash
```

This runs edamame as a background service. When Tailscale is connected, it also
publishes edamame to the tailnet. Put `SKIP_TAILSCALE=1` in front of `bash` to
prevent that.

If it says that edamame will stop when the user logs out, run the `loginctl`
command it prints.

The first start builds the peas' desktop in the background. That takes a few
minutes. The user can chat meanwhile.

On a Mac, install from a terminal on the Mac itself or over Screen Sharing, while
the user is logged in. Then do [the Mac settings](#mac-settings).

## 5. Check it and hand over

```bash
~/.local/bin/edamame doctor
```

Fix what it reports. Then tell the user:

- the address: the `tailnet` one, or `http://127.0.0.1:7327` without Tailscale
- that `~/.local/bin/edamame passcode` shows the passcode
- how to put it [on their phone](#on-a-phone)

## On a phone

1. Turn on Tailscale and open the `tailnet` address.
2. On an iPhone, choose **Share → Add to Home Screen**. On Android, choose
   **Install app** in the browser's menu.
3. Open edamame from the new icon. It then opens like any other app.

## Mac settings

edamame runs while the user is logged in, because the Claude CLI keeps its login
in that user's Keychain. The screen may be locked. In **System Settings**:

- **Energy → Prevent automatic sleeping when the display is off**: on. A sleeping
  Mac does not answer and misses routines.
- **Energy → Start up automatically after a power failure**: on.
- **Users & Groups → Automatically log in as**: the user. This only works with
  FileVault off, and then anyone who takes the Mac can read its disk. With
  FileVault on, the user has to log in after every restart.
- **General → Login Items & Extensions**: leave edamame on.

If the Mac's firewall asks whether `bun` may accept incoming connections, that is
edamame.

Podman runs in a small Linux of its own on a Mac, the _Podman machine_. Installing
edamame makes one with 4 GB of memory if there is none. The peas' files and the
browser's sign-ins are in there: `podman machine rm` and `podman machine reset`
delete them.

## Updates

`edamame update` gets the newest release and restarts edamame. Data is never
touched; a pea that is busy is cut off.

The app says when there is one: a button appears at the bottom of the list of
peas, and the user can install the release from there. When edamame was built from
a clone, it shows the command to run instead.

If a new release does not come up, the one from before is put back. What an update
from the app printed is in `~/.local/share/edamame/data/update.log`. If edamame does
not come back, look there, then try `edamame status`, `edamame start` and
`edamame update`. Updating from the app on a Mac is new and was written without a
Mac to try it on.

To know, edamame asks GitHub for the latest release a few times a day. **Check for
updates** in the app's settings asks right away. The request carries nothing about
the install. `EDAMAME_UPDATE_CHECK=off` in the [settings](#settings) stops both,
and with them the button.

## Without Tailscale

**On the home network.** Add `-s -- --lan` after `bash` in the install command.
This is plain HTTP: anyone who can listen in on the network can read everything,
passwords included. The app also does not open offline.
The computer's firewall has to let port 7327 in. `-s -- --local` undoes it.

**Behind an HTTPS proxy.** Point it at `127.0.0.1:7327`. It has to pass WebSockets
through, not buffer responses, and set `X-Forwarded-Proto` and `X-Forwarded-Host`.
Caddy's `reverse_proxy` does all of that. Keep the proxy off the public internet.

## Settings

Put one `NAME=value` per line in `~/.local/share/edamame/edamame.env`, then run
`edamame restart`. [All the settings](../apps/server/README.md#environment).

- After changing `HOST` or `PORT`, run the install command again, so that
  Tailscale follows.
- After changing `EDAMAME_COMPUTER_MEMORY`, run `edamame fresh-desktop`.
- Problem reports are only sent after the user turns them on in the app.
  `EDAMAME_TELEMETRY=off` rules them out altogether. `EDAMAME_TELEMETRY_KEY` and
  `EDAMAME_TELEMETRY_HOST` send them to a PostHog project of your own.

## Troubleshooting

Start with `edamame doctor`, then `edamame logs`.

| What you see                                         | What to do                                                                                                                                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **"The Claude CLI is not signed in"**                | Run `claude auth login` as the user that runs edamame.                                                                                                                                                       |
| **"The Codex CLI is not signed in"**                 | Run `codex login` as that user. If it is signed in, the login may be in the system's keyring: set `cli_auth_credentials_store = "file"` in `~/.codex/config.toml` and sign in again.                         |
| **"Could not run the Claude CLI"**, or the Codex CLI | The service looks in `~/.local/bin`, `~/.bun/bin`, the system folders and, on a Mac, Homebrew's. For another place, set `EDAMAME_CLAUDE_BIN` or `EDAMAME_CODEX_BIN`.                                         |
| **It stops at logout, or is gone after a reboot**    | On Linux: `sudo loginctl enable-linger $USER`. On a Mac, see [the Mac settings](#mac-settings).                                                                                                              |
| **Peas have no computer**                            | **Settings → Behind the scenes** in the app says why. Test Podman with `podman run --rm docker.io/library/debian:trixie-slim true`.                                                                          |
| **... and it mentions `pasta`**                      | Install `passt`.                                                                                                                                                                                             |
| **... and it mentions cgroups, memory or cpu**       | `podman info --format '{{.Host.CgroupControllers}}'` must list `cpu`, `memory` and `pids`. On Raspberry Pi OS, add `cgroup_enable=memory` to the end of the line in `/boot/firmware/cmdline.txt` and reboot. |
| **... and it mentions `subuid`**                     | `sudo usermod --add-subuids 100000-165535 --add-subgids 100000-165535 $USER`, then `podman system migrate`.                                                                                                  |
| **... and it mentions the Podman machine**           | On a Mac: `podman machine start`. If that fails, `~/.local/share/edamame/logs/podman-machine.log` may say why.                                                                                               |
| **A pea stops halfway, or something else breaks**    | **Settings → Recent problems** in the app lists what went wrong, with details for a bug report.                                                                                                              |
| **The desktop is broken**                            | `edamame fresh-desktop` builds it again. The peas' files and sign-ins stay. Programs they installed go.                                                                                                      |
