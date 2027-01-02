<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="">
</p>

<h1 align="center">edamame</h1>

<p align="center">
  A home for your peas: AI companions that live on your own machine<br>
  and that you text like friends.
</p>

![The app on a desktop: a list of peas on the left, a conversation with Mabel on the right](docs/screenshots/desktop-thread.png)

Each **pea** is a bot with a name, a personality and one never-ending text thread.
It remembers what you tell it, texts you first when a routine is due, and uses a
Linux desktop to get things done.

edamame runs on a computer you own that stays on. A Raspberry Pi will do. The peas
think with the Claude CLI or the Codex CLI on that computer, so they use the
subscription you already have. You need no API key.

## Install

Paste this to your AI agent, on the computer that will run edamame:

```
Install edamame on this computer and set it up for me. Follow this guide:
https://raw.githubusercontent.com/jeffadev/edamame/main/docs/INSTALL.md
I want to open it on my phone through Tailscale.
```

Leave out the last line if you will only use edamame on that one computer.

To do it yourself, follow [the same guide](docs/INSTALL.md). With Podman and a
signed-in Claude or Codex CLI in place, it comes down to one command:

```bash
curl -fsSL https://github.com/jeffadev/edamame/releases/latest/download/install.sh | bash
```

edamame runs on Linux with systemd, on x86-64 or ARM64, and on Macs with Apple
Silicon. Mac support has not been tried on a real Mac yet. If something goes wrong
there, open an issue with what `edamame doctor` says.

> [!WARNING]
> **Keep edamame off the public internet.** One passcode protects your
> conversations, your saved logins and cards, and a browser that is signed in as
> you. Use [Tailscale](https://tailscale.com) to reach it from your other devices.
> Do not use port forwarding, a public tunnel or Tailscale Funnel.

## What peas can do

<p align="center">
  <img src="docs/screenshots/phone-list.png" width="24%" alt="The list of peas on a phone">
  <img src="docs/screenshots/phone-thread.png" width="24%" alt="A thread on a phone">
  <img src="docs/screenshots/phone-sprout-meet.png" width="24%" alt="Meeting a new pea">
  <img src="docs/screenshots/phone-contact-card.png" width="24%" alt="A pea's contact card">
</p>

- **Remember.** You can read, edit, pin and delete every memory on a pea's contact
  card.
- **Run routines.** "Text me the weather at 8", or "check that shop every six hours,
  only tell me if it is under $150".
- **Use a computer.** Peas share a desktop with a browser, a terminal and files. Each
  has its own browser window, so several can browse at once. You can watch, and take
  over the mouse and keyboard. To paste a line of text, select a box on the
  computer, tap **Paste from device**, paste into the masked field and check
  where the cursor is before tapping **Paste**.
- **Sign in and pay.** You type a password or card number into a private form, and
  the server enters it on the page. The pea is not told what you typed.
- **Shop.** Ask for wide trousers on sale and swipe through cards with pictures,
  prices and links.
- **Work together.** Peas ask each other things, make new peas and rename them.
- **Use skills.** Text `/ketchup` to be caught up or `/pick-one` for a decision.
  [All the skills](apps/server/skills).

![Watching Mabel use the browser next to the conversation](docs/screenshots/desktop-screen-watch.png)

## Look after it

```bash
edamame status
edamame passcode
edamame doctor               # check everything it needs
edamame logs
edamame update               # your data stays; a busy pea is cut off
edamame backup ~/my-backup   # as private as the original
edamame uninstall            # keeps your data; --purge deletes it too
```

If your terminal does not find `edamame`, use `~/.local/bin/edamame`.
[Settings](docs/INSTALL.md#settings) and
[troubleshooting](docs/INSTALL.md#troubleshooting) are in the guide.

## Privacy and security

- **Your data is on your machine.** There is no edamame account or server. When
  something breaks, that is written down on your machine and nowhere else, unless
  you turn on **Settings → Share error reports**. It is off by default. When on, a
  short report goes to [PostHog](https://posthog.com): what broke, where in the
  code, and the versions and model involved.
  [Exactly what is in it](docs/SPEC.md#problems).
- **It asks GitHub whether there is a newer release**, a few times a day, and says
  nothing about you when it does. `EDAMAME_UPDATE_CHECK=off` stops it.
- **The model's provider sees what a pea works with.** Anthropic or OpenAI gets your
  messages and pictures, the pea's memories, the pages it reads and pictures of its
  screen.
- **Peas cannot reach your files or your home network.** Their desktop is a rootless
  container behind a firewall.
- **Saved logins and cards are encrypted**, with a key in the same data folder. That
  does not protect a stolen disk or backup.
- **A web page can trick a pea.** A tricked pea could get at the passwords and
  sessions in its browser. Do not give peas your main email or your bank.
- **"Ask first" is an instruction, not a lock.** Peas are told to ask before
  something that cannot be undone. Saved cards do have a lock: the server only
  enters one on a site you allowed, unless you turn that off for the card.

[The details, and their limits](docs/SPEC.md#logins).

**Your subscription.** Everything peas do counts against your plan's limits,
routines included. The Usage screen shows how much. Your provider's terms apply:
[Anthropic's](https://code.claude.com/docs/en/legal-and-compliance) point apps built
on its Agent SDK, as edamame is, to API billing. Do not run edamame for other people
on your login.

## Work on it

[The spec](docs/SPEC.md) says how edamame works and why. The code is in
[`apps/server`](apps/server/README.md), [`apps/web`](apps/web/README.md) and
[`packages/shared`](packages/shared/src). Claude and Codex are adapters, and
[you can add another CLI](docs/SPEC.md#adding-a-cli).

You need [Bun](https://bun.sh) 1.5, git and rsync.

```bash
bun install
VITE_MOCK=1 bun run dev:web   # the web app with made-up peas: http://localhost:7328
bun run check                 # types, lint, format and tests
bash deploy/deploy.sh         # build this clone and run it as the service
bash deploy/package.sh        # make the files of a release in dist/
```

Do not run `bun run dev:server` on a machine where edamame is installed. Both would
manage the same desktop.

Pushing a tag such as `v0.2.0` publishes a release. Keep real names, addresses and
conversations out of changes, screenshots included.

## License

[MIT](LICENSE). Some skills are adapted from other people's work, also under MIT:
see [apps/server/skills/LICENSES.md](apps/server/skills/LICENSES.md). edamame is an
independent project, not made or endorsed by Anthropic, OpenAI or any other
provider.

Created in [T3 Code](https://t3.codes).
