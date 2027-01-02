# Project notes

Bun + Hono API with Drizzle ORM (SQLite). The contract with the web app is `packages/shared`; paths come from its `routes.ts`, never retyped. The spec is `docs/SPEC.md`.

- Each feature lives in `src/features/<feature>/`. `src/services.ts` builds every service once (they hold live state) and `src/app.ts` mounts one router per feature.
- Routes validate input with `validate()` and call a service. Services throw `AppError`s from `src/lib/errors.ts`. Repositories hold the Drizzle queries.
- `features/engine`: `engine.ts` decides which turn runs when, `turn.ts` runs one, `turn-stream.ts` turns a CLI's events into thread items, `hand-over.ts` gives a running turn the texts sent meanwhile, `exchanges.ts` keeps track of peas waiting for each other's answers (`pea_message`), `rollover.ts` retires a full context. It knows CLIs only through `cli.ts` (what one must do) and `clis.ts` (which one runs a model).
- `features/clis/<id>/`: one adapter per CLI. `claude/` is the only place that imports the Agent SDK. See "Adding a CLI" in the spec.
- Only `features/thread/service.ts` writes to threads, so every change is announced over SSE.
- Peas must never touch the host: no built-in tools beyond WebSearch and WebFetch, clean env for the CLI (`lib/claude-env.ts`), `verbatimPrompts` on, no host mounts on the computer.
- `features/computer`: `lifecycle.ts` gets the container running, `exec.ts` runs commands, `screen.ts` acts for a pea in the browser or on the desktop, `screen-users.ts` keeps who is on it (many in the browser, one action at a time on the desktop), `screen-socket.ts` is the live view.
- `features/logins`: `vault.ts` seals what the user kept, `requests.ts` takes their answer, `computer/login-field.ts` enters it. A value the user typed never reaches a pea and is never recorded: not in a prompt, tool result, thread item, event, command history, log line or error message.
- `features/cards` keeps payment cards the same way and hands out permits to pay: only `entryFor` gives a value out, and only to the screen. `features/approvals` takes the user's Allow or Deny.
- `features/diagnostics` keeps what goes wrong: call `report()` with facts, never content. Hard rule: nothing reaches the sink (PostHog) except through `toSharedReport`, which allows by list. Mark a message as `ownMessage` only when it is a fixed sentence of ours.
- `features/updates` looks for a newer release (`lookup.ts`) and runs `edamame update` where a restart cannot reach it (`installer.ts`: a unit of its own under systemd, a one-shot agent under launchd). Nothing about the install goes into the request to GitHub, and the address the web app opens is made here, not taken from the answer.
- A pea's text is held until the turn shows what it was (`turn-stream.ts`): only what comes after the last tool call is sent, one bubble per paragraph (`bubble-splitter.ts`). `text_user` is how a pea texts mid-work.
- To peas and users the computer is a tool, not a topic: no names for it, no "lives in", in prompts, tool descriptions or activity titles.
- `skills/<name>/SKILL.md` are the peas' skills, read once at start. `always: true` puts the text in every prompt, so keep those few and short; the rest are opened with `use_skill`. Raise `PROMPT_VERSION` after changing a principle, a name or a description. Note adapted ones in `skills/LICENSES.md`.
- The web app stays open across deploys. Never remove or rename something the previous web build reads from the API: add alongside, and drop the old one later.
- Config comes from `src/env.ts`, never from `process.env` directly.
- Schema change: edit `table.ts`, run `bun run db:generate`, review the SQL. The server migrates on start. Never edit an applied migration.
- Avoid `db.transaction`: libSQL's local client swaps connections, which loses in-memory databases.
- Before finishing: `bun run lint:fix && bun run format`, then `bun run check`.
