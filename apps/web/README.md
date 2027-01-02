# @edamame/web

The web app for edamame: Vite, React, TypeScript, Tailwind and shadcn/ui.

Run these from `apps/web`, after `bun install` at the repo root.

## Try it without a server

```sh
bun run dev:mock
```

Opens on <http://localhost:7328> with in-memory demo peas. Nothing is
saved: a reload starts over. The passcode, if you sign out, is `edamame`. Say
"rename my scans", "get us two seats", "what's the weather" or "ask Otis about
the camera" to see a pea at work. Add `?welcome` to the address to see the first visit, or open
`/settings/keychain?no-logins` to see an empty keychain. `?update` puts a newer
release in the corner of the pea list, where Update takes a few seconds.
`?update=manual` is a release the server can't install itself, `?update=failed`
one that did not go in.

## Run it against the server

Start `apps/server` on port 7327, then:

```sh
bun run dev
```

Vite serves port 7328 and passes `/api` through, the event stream included.
`EDAMAME_SERVER_URL` points it at a server somewhere else.

## Build

```sh
bun run build
```

Writes `dist/`, which the server serves at `/`. All URLs are relative to the
origin. Screens have real addresses (`/p/<peaId>`, `/usage`,
`/settings`, `/settings/keychain`, `/settings/problems`), so the server must answer unknown non-`/api` paths with
`index.html`.

## Check

```sh
bun run check                  # types, lint, format, tests
bun scripts/check-keyboard.ts  # needs dev:mock running; checks phone chat layout
bun scripts/screenshots.ts     # needs dev:mock running; writes screenshots/
bun scripts/screenshots.ts --settings   # only settings, keychain, sign-in
bun scripts/screenshots.ts --update     # only the update button and its sheets
bun scripts/make-icons.ts      # after editing public/icon.svg
```

The scripts use the Playwright Chromium already on the machine
(`CHROMIUM_PATH` overrides it). Screenshots stand in Inter and Noto Color Emoji
for the system fonts; the app itself ships no fonts.

## How it fits together

- `src/lib/api/`: one interface, `EdamameApi`, with the real client in
  `http-api.ts`. `src/lib/mock/` is the pretend one.
- `src/lib/live/`: everything the server pushes. `apply-event.ts` is the pure
  reducer, `sync.ts` connects, reconnects and refetches.
- `src/features/`: one folder per screen. `app-shell.tsx` and `pea-page.tsx`
  join features together.
- `src/features/screen/`: the live screen, a panel from 1100px and a sheet
  below that. `src/lib/api/novnc-screen.ts` is the real connection (noVNC) and
  `src/lib/mock/mock-screen.ts` a drawn one. In the demo, Inês is stuck on a
  sign-in, Kofi needs a login, and "get us two seats" makes Mabel use the
  screen.
- `src/features/keychain/`: the logins every pea can sign in with, at
  `/settings/keychain`. Sorted by site, with a search from 8 logins up.
  Settings shows one row with the count, from the same query
  (`src/lib/saved-logins-query.ts`).
- `src/lib/group-brains.ts`: models by the CLI that runs them. Every model
  picker uses it, and only names the CLIs once there are two. Settings has a
  health row for each CLI in the bootstrap's `clis`.
- `src/features/updates/`: the button in the corner of the pea list while the
  bootstrap's `update` has a newer release, and its sheet: Update where the
  server can install it, the command to type where it can't.
- `src/components/pea/`: the avatars, drawn from a seed and a hue.
- `service-worker/`: `worker.ts` keeps a build on the device and `plugin.ts`
  writes it to `dist/sw.js` with that build's file list. `src/lib/app-update.tsx`
  registers it, finds new versions and shows "Update ready"; nothing switches
  version until the user taps Refresh or opens the app again. The one
  exception is an update of edamame started from this tab: when the server is
  back, its web app is taken without asking. Only builds register it, never
  the dev server.
