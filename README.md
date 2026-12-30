<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="">
</p>

<h1 align="center">edamame</h1>

<p align="center">
  A home for your peas: AI companions that live on your own machine<br>
  and that you text like friends.
</p>

![The app on a desktop: a list of peas on the left, a conversation with Mabel on the right](docs/screenshots/desktop-thread.png)

Each **pea** is one bot with a name, a personality and one never-ending text
thread. Peas remember what you tell them, text you first when a routine is due,
use a real Linux desktop to get things done, ask each other for help, and can
make new peas.

It is self-hosted, for one person: one process on a machine you own (a
Raspberry Pi will do), opened from your phone or laptop. The peas think
with an AI command-line tool you are already signed in to on that machine, so
they run on the subscription you have. No API key. Today that is the Claude CLI;
edamame is built so [others can be added](#other-clis).

> [!WARNING]
> **Keep edamame off the public internet.** It is made for your home network, or
> your own tailnet if you use Tailscale. One passcode is the only door, and
> behind it are your conversations, your saved logins and cards, and a browser
> that is signed in as you. [More about this](#keep-it-off-the-internet).

- [What peas can do](#what-peas-can-do)
- [Before you start](#before-you-start)
- [Install](#install)
- [Open it from your other devices](#open-it-from-your-other-devices)
- [First steps](#first-steps)
- [Settings](#settings)
- [Update, back up, remove](#update-back-up-remove)
- [Privacy and security](#privacy-and-security)
- [Troubleshooting](#troubleshooting)
- [How it works](#how-it-works)
- [Work on it](#work-on-it)

## What peas can do

<p align="center">
  <img src="docs/screenshots/phone-list.png" width="24%" alt="The list of peas on a phone">
  <img src="docs/screenshots/phone-thread.png" width="24%" alt="A thread on a phone">
  <img src="docs/screenshots/phone-sprout-meet.png" width="24%" alt="Meeting a new pea">
  <img src="docs/screenshots/phone-contact-card.png" width="24%" alt="A pea's contact card">
</p>

- **Chat without end.** There is no "new chat". A pea's thread goes on forever:
  older parts are summarised in the background, and it can search everything
  you ever said to each other.
- **Remember.** Peas save what matters, and you can read, edit, pin and delete
  every memory on their contact card.
- **Run routines.** "Text me the weather at 8", "check that shop every six
  hours, only tell me if it is under $150". Peas can stay silent when there is
  nothing worth saying.
- **Use a computer.** The peas share one small Linux desktop in a container,
  with a browser, a terminal and files. They look things up, run scripts and
  click through websites. You can watch, and take over the mouse and keyboard.
- **Go shopping.** Ask for wide trousers on sale, and get cards with pictures,
  prices and links to swipe through instead of a wall of text.
- **Sign in without seeing your password.** At a sign-in form the pea asks, you
  fill in a private card in the thread, and the server types it into the page.
- **Fill in your address.** Save your name, address, email and phone once, and
  peas fill them into order forms without asking each time or seeing them.
- **Ask first.** Before something that cannot be undone, peas are told to ask,
  and you get an Allow and a Deny button. They can pay with a card you saved,
  and never see its number.
- **Work together.** Peas ask each other things and sprout new peas.
- **Know tricks.** Text `/ketchup` to be caught up, `/grill-me` to get a vague
  plan clear, `/pick-one` for a decision.
  [All the skills](apps/server/skills).
- **Keep count.** Tokens and estimated cost, per pea, model and day.

![Watching Mabel use the browser next to the conversation](docs/screenshots/desktop-screen-watch.png)

## Before you start

You need:

|                                                         |                                                                                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A Linux machine that stays on**                       | With systemd, on x86-64 or ARM64. edamame is developed on a Raspberry Pi with 8 GB of memory. The peas' desktop may use up to 2 GB, and its image takes about 1.5 GB of disk. |
| **[Bun](https://bun.sh)**                               | Tested with 1.5.                                                                                                                                                              |
| **[The Claude CLI](https://code.claude.com/docs)**      | Signed in with your Claude subscription. The only CLI supported so far.                                                                                                       |
| **[Podman](https://podman.io)**, rootless, with `passt` | Runs the peas' desktop. Tested with Podman 5.7. Without it you can still chat.                                                                                                |
| **git, curl and rsync**                                 |                                                                                                                                                                               |

**About your subscription.** edamame runs the CLI on your machine with your own
login, and never stores that login. Everything the peas do counts against your
plan's limits, also routines that run while you sleep. The Usage screen shows how
much. Your provider's terms apply to your account;
[Anthropic's](https://code.claude.com/docs/en/legal-and-compliance) point apps
built on its Agent SDK, as edamame is, to API billing. Do not run edamame for
other people on your login.

edamame is an independent project, not made or endorsed by Anthropic or any other
provider.

## Install

Do this as your normal user, not as root.

**1. Install the tools.** On Debian, Ubuntu or Raspberry Pi OS:

```bash
sudo apt install git curl rsync podman passt uidmap
curl -fsSL https://bun.sh/install | bash
curl -fsSL https://claude.ai/install.sh | bash
```

On Fedora: `sudo dnf install git curl rsync podman passt`, and the same two
`curl` lines.

**2. Sign in to Claude.** Open a new terminal, so the new commands are found.

```bash
claude auth login
```

**3. Get edamame and start it.**

```bash
git clone <the address of this repository> edamame
cd edamame
bash deploy/deploy.sh
```

This builds the web app and runs edamame as a background service of your user.
At the end it prints where it is and your **passcode**. If it says that edamame
will stop when you log out, run the `loginctl` command it shows.

The first start also builds the peas' desktop in the background. That takes a
few minutes, longer on a Pi. You can chat meanwhile.

## Open it from your other devices

Out of the box edamame only answers on the machine itself, at
`http://127.0.0.1:7327`. Pick one way to reach it from elsewhere.

### On your home network: the quick way

```bash
bash deploy/deploy.sh --lan
```

Then open the `network` address it prints, such as `http://192.168.1.50:7327`,
on any device at home. If the machine has a firewall, let the port in, for
example `sudo ufw allow from 192.168.0.0/16 to any port 7327 proto tcp`.

This is plain HTTP: **anyone who can listen in on your network can read what you
send**, your passcode and any password you type for a pea included. Fine to try
it out on a network you trust, but use HTTPS when you mean to keep it. Without
HTTPS the app also cannot open offline.

`--lan` is remembered. `bash deploy/deploy.sh --local` undoes it.

### With Tailscale: HTTPS, also away from home

[Tailscale](https://tailscale.com) gives your own devices a private network. With
it installed and connected on the machine, and
[HTTPS turned on](https://tailscale.com/kb/1153/enabling-https), `deploy.sh`
publishes edamame to your tailnet by itself and prints the `https://` address.
It is not on the public internet. `SKIP_TAILSCALE=1` in front of the command
leaves Tailscale alone.

### Behind your own HTTPS proxy

Leave edamame on `127.0.0.1` and point your proxy at port 7327. The proxy has to
pass WebSockets through, not buffer responses, and set `X-Forwarded-Proto` and
`X-Forwarded-Host`. With [Caddy](https://caddyserver.com), that is all standard:

```
edamame.home.example {
  tls internal
  reverse_proxy 127.0.0.1:7327
}
```

`tls internal` uses Caddy's own certificates, which your devices have to trust
first.

### Keep it off the internet

edamame runs on your machine and only answers there, until you open it to your
network, your tailnet or a proxy. If Tailscale is connected on the machine,
`deploy.sh` does the tailnet part by itself.

Do not go further than that: no port forwarding on your router, no public
address, no public tunnel, and no Tailscale Funnel, which unlike the rest of
Tailscale is open to everyone.

The passcode it makes up is hard to guess, and wrong tries are slowed down. But
it is the only check. There are no accounts and no second factor, anybody who
gets hold of it has everything, and strangers trying passcodes can keep you from
signing in. Nobody has tested edamame against attackers from the internet. For
use away from home, a private network such as Tailscale is the way.

### On your phone

Open the address, then **Share → Add to Home Screen** on an iPhone, or
**Install app** in the menu on Android. It then opens like any other app.

## First steps

1. Enter the passcode, and tell the peas what to call you.
2. Your first pea is already there. Say hi.
3. Tap a pea's name for its **contact card**: personality, purpose, model,
   routines, memories and usage.
4. Tap the pencil to **sprout** another one. Give it a job, or let it surprise
   you.
5. Check your timezone in **Settings**. Routines go by it.

While a pea is using the screen, a small green screen icon shows at the top of
its thread. Tap it to watch, and **Take over** to use the mouse and keyboard
yourself.

![Kofi asks for a library card in a private form in the thread](docs/screenshots/desktop-login-card.png)

## Settings

Your name, timezone and the default model are in the app. The rest goes in
`~/.local/share/edamame/edamame.env`, one `NAME=value` per line. All are
optional.

| Name                           | Default                 |                                                                                            |
| ------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------ |
| `HOST`                         | `127.0.0.1`             | `0.0.0.0` listens on the network; set by `--lan` and `--local`                             |
| `PORT`                         | `7327`                  |                                                                                            |
| `EDAMAME_PASSCODE`             | generated               | changing it signs every device out                                                         |
| `EDAMAME_AUTH`                 | `on`                    | `off` lets in everyone who can reach the port                                              |
| `EDAMAME_CLAUDE_BIN`           | `claude` on the PATH    | full path of the Claude CLI                                                                |
| `EDAMAME_DEFAULT_MODEL`        | `claude-opus-5-6`       | model of new peas, until you change it in the app                                          |
| `EDAMAME_MAX_PEAS`             | `12`                    |                                                                                            |
| `EDAMAME_MAX_CONCURRENT_TURNS` | `2`                     | how many peas work at the same time                                                        |
| `EDAMAME_PEA_ANSWER_SECONDS`   | `600`                   | how long a pea waits for another one's answer                                              |
| `EDAMAME_ROTATE_AT_TOKENS`     | `100000`                | how full a conversation gets before it is summarised; lower uses less                      |
| `EDAMAME_COMPUTER_MEMORY`      | `2g`                    | memory for the peas' desktop; [recreate it](#start-the-desktop-afresh) after changing this |
| `EDAMAME_CONTAINER_RUNTIME`    | `podman`, else `docker` | only Podman is tested                                                                      |

Then:

```bash
systemctl --user restart edamame
```

After changing `HOST` or `PORT`, run `bash deploy/deploy.sh` instead, so
Tailscale follows.

## Update, back up, remove

**Update.** Your data stays. A pea that is busy at that moment is cut off, so
pick a quiet one.

```bash
git pull
bash deploy/deploy.sh
```

An app that is open shows "Update ready"; tap it when it suits you.

**Look at it.**

```bash
systemctl --user status edamame         # is it running?
journalctl --user -u edamame -f         # what is it doing?
cat ~/.local/share/edamame/data/passcode
```

**Back up.** Everything is in the `data` folder: conversations, memories, files
and the key to your saved logins. The peas' own files and the browser's sign-ins
are in Podman volumes. The backup is as private as the original, so keep it
somewhere safe.

```bash
systemctl --user stop edamame
tar -C ~/.local/share/edamame -czf edamame-data.tgz data
for v in edamame-peas edamame-shared edamame-desktop; do
  podman volume export "$v" -o "$v.tar"
done
systemctl --user start edamame
```

**Remove it, with everything the peas know:**

```bash
systemctl --user disable --now edamame
rm ~/.config/systemd/user/edamame.service
systemctl --user daemon-reload
tailscale serve --https=9450 off        # if you used Tailscale
podman rm -f edamame-computer
podman volume rm edamame-peas edamame-shared edamame-desktop
podman rmi localhost/edamame-computer
rm -rf ~/.local/share/edamame
```

The Claude CLI keeps its own session files of the peas, in the folders under
`~/.claude/projects/` with `edamame-data-peas` in their name.

## Privacy and security

**What stays with you.** Conversations, memories, files, logins and usage are on
your machine. There is no edamame server, account or telemetry.

**What goes to Anthropic.** What a pea needs to think: your messages and
pictures, its memories, and the results of what it does. That includes the pages
it reads and pictures of the screen. If a pea looks at your inbox, that goes
along.

**What the peas cannot reach.** The desktop is a rootless container without
access to the host's files. A firewall keeps it off the host and your home
network. Peas have no tools that act on the host itself.

**Logins and cards.** What you type into a login or card form is typed into the
page by the server. It is not told to the pea or sent to Anthropic, and is
covered in the pictures the pea gets. What you save is encrypted in the
database, with a key in the same `data` folder: that protects a stray copy of the
database, not a stolen disk or backup.

**Your details.** The name, address, email and phone you save under Settings,
Keychain are encrypted the same way and typed in by the server. Peas only learn
what you call them, the city, region and country. They can fill them in on any
site without asking, and the thread tells you where they did.

**What this does not stop.** Peas read the web, and a web page can try to trick
them. A pea has the run of the desktop its browser is on, so one that has been
talked into it could get at that browser's passwords and sessions. Give it
accounts you could stand to lose: not your main email, and not your bank.

"Ask first" is an instruction to the pea, not a lock. Saved cards do have a lock:
the server only fills one in on a site you allowed, unless you turn asking off
for that card. It is about the site, not the amount, and does not cover a shop
that already has your card on file.

[The details, and their limits](docs/SPEC.md#logins).

## Troubleshooting

| What you see                                             | What to do                                                                                                                                                                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The server did not come up**                           | The log below it says why. `journalctl --user -u edamame -n 50` shows it again.                                                                                                                                                   |
| **"The Claude CLI is not signed in"**                    | `claude auth login` on the machine, as the user that runs edamame.                                                                                                                                                                |
| **"Could not run the Claude CLI"**                       | The service looks in `~/.local/bin`, `~/.bun/bin` and the system folders. Elsewhere: set `EDAMAME_CLAUDE_BIN`.                                                                                                                    |
| **It stops when you log out, or is gone after a reboot** | `sudo loginctl enable-linger $USER`                                                                                                                                                                                               |
| **Other devices cannot connect**                         | Did you deploy with `--lan`? Is the port open in the machine's firewall? Some routers keep Wi-Fi guests apart.                                                                                                                    |
| **Peas have no computer**                                | **Settings → Behind the scenes** says what is wrong. Test Podman with `podman run --rm docker.io/library/debian:trixie-slim true`.                                                                                                |
| **... and it mentions `pasta`**                          | Install `passt`.                                                                                                                                                                                                                  |
| **... and it mentions cgroups, memory or cpu**           | `podman info --format '{{.Host.CgroupControllers}}'` must list `cpu`, `memory` and `pids`. On Raspberry Pi OS, `memory` may be off: add `cgroup_enable=memory` to the end of the line in `/boot/firmware/cmdline.txt` and reboot. |
| **... and it mentions `subuid`**                         | `sudo usermod --add-subuids 100000-165535 --add-subgids 100000-165535 $USER`, then `podman system migrate`.                                                                                                                       |

### Start the desktop afresh

The peas' files and sign-ins stay. Programs they installed go.

```bash
podman rm -f edamame-computer && podman rmi localhost/edamame-computer
systemctl --user restart edamame
```

## How it works

```
 your phone or laptop
        │  web app, live over server-sent events
        ▼
 edamame, one Bun process ───────────► SQLite, files      (the data folder)
        │                    │
        │ one run per turn   │ podman exec
        ▼                    ▼
   Claude CLI           the peas' desktop: XFCE, Chromium, a shell
        │                    │
        ▼                    ▼
    Anthropic            the internet, not your home network
```

Every message you send starts a _turn_: one run of the Claude CLI with that
pea's personality, memories and tools. The CLI's model calls go through a small
proxy inside edamame that counts tokens. When a conversation gets long, the
server has it summarised and carries on with a fresh context, so the thread never
ends for you.

| Folder                                     |                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| [`apps/server`](apps/server/README.md)     | the peas, their memory, routines, usage and desktop. Bun, Hono, Drizzle on SQLite |
| [`apps/server/skills`](apps/server/skills) | what peas know how to do well, one Markdown file each                             |
| [`apps/web`](apps/web/README.md)           | the app. React, Vite, Tailwind, shadcn/ui                                         |
| [`packages/shared`](packages/shared/src)   | the contract between the two                                                      |
| [`computer`](computer)                     | the image of the desktop, and its firewall                                        |
| [`deploy`](deploy)                         | the install script and the systemd unit                                           |
| [`docs/SPEC.md`](docs/SPEC.md)             | how it all works, and why                                                         |

### Other CLIs

The part that runs the peas does not know Claude: it talks to a CLI through one
small interface, and each CLI is an adapter in a folder of its own. A pea's model
decides which CLI it runs on, so peas on different ones can live side by side.

Only the Claude adapter exists so far. [Adding a CLI](docs/SPEC.md#adding-a-cli)
says what another one has to do. The rule that matters most: a pea must never get
the CLI's own access to your files and shell.

## Work on it

```bash
bun install
VITE_MOCK=1 bun run dev:web   # the web app alone, with made-up peas: http://localhost:7328
bun run dev:server            # the server, on port 7327
bun run dev:web               # the web app on port 7328, talking to that server
bun run check                 # types, lint, format and tests, everywhere
```

The first one is the quickest way to look around: it needs no Claude account and
no Podman.

Do not run `dev:server` on a machine where edamame is already deployed. Both
would manage the same desktop container.

Before sending a change, run `bun run check`. Leave real names, addresses and
screenshots of real conversations out of it: the demo peas are there for that.

## License

[MIT](LICENSE). Some skills are adapted from other people's work, also under MIT:
see [apps/server/skills/LICENSES.md](apps/server/skills/LICENSES.md).

Created in [T3 Code](https://t3.codes).
