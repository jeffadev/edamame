# edamame: spec

A self-hosted home for persistent AI companions called **peas**. Each pea is one
never-ending text thread, iMessage style. Peas run on a CLI already signed in on
this machine (the Claude CLI or the Codex CLI), share one small Linux desktop (**the computer**), keep
long-term memory, run **routines** on a schedule, can see their own usage, and
can **sprout** other peas.

The contract between server and web app is code: `packages/shared/src/*.ts`
(zod schemas, types, route table, event union). Read it before anything else.
If the contract needs to change, change it there first.

## Vocabulary

| Word         | Meaning                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| pea          | One bot. Has a name, persona, model, avatar, one eternal thread.                                                                          |
| the computer | The one small Linux desktop the peas share to get work done. A tool, never a place: peas live on the host, the computer sits beside them. |
| sprout       | Create a pea. A pea sprouted by another pea has a `parentId`.                                                                             |
| routine      | A scheduled prompt for one pea.                                                                                                           |
| segment      | One CLI session. A pea's thread spans many segments.                                                                                      |
| turn         | One run of the agent loop: starts from user message(s), a routine or a message from another pea.                                          |

## Layout

```
package.json            Bun workspace root (apps/*, packages/*)
packages/shared/        the contract. Import as "@edamame/shared/<module>"
apps/server/            Bun + Hono + Drizzle (SQLite via libSQL), port 7327
apps/web/               Vite + React + TS + shadcn/ui, dev port 7328
computer/               Containerfile and helper scripts for the computer image
data/                   runtime state, gitignored (db, uploads, pea dirs)
```

In production the server also serves `apps/web/dist`, so the whole app is one
process on one port. In development Vite proxies `/api` to the server.

## How a pea talks (the engine)

The engine (`features/engine`) knows a CLI only as a `Cli` (`cli.ts`): it starts
a turn with `converse()` and reads neutral `TurnEvent`s. A pea runs on the CLI
its model belongs to (`cliOfModel` in `packages/shared/src/models.ts`, looked up
through `clis.ts`). A session id belongs to one CLI, so moving a pea to a model
of another one always starts a fresh segment. The adapters are described first,
then the rules that hold for all.

### The Claude adapter

`features/clis/claude/`.

Verified with Claude CLI 2.1.358 and Bun 1.5:

- `@anthropic-ai/claude-agent-sdk` `query()` works under Bun with
  `pathToClaudeCodeExecutable: "<path to claude>"` and uses the
  CLI's existing login. edamame never sees or stores a key.
- Passing `env: { HOME, PATH, ANTHROPIC_BASE_URL: "http://127.0.0.1:<port>/<prefix>" }`
  routes every model call through our proxy. A path prefix on the base URL is
  preserved: the CLI calls `<prefix>/v1/messages?beta=true` with an
  `Authorization: Bearer` header, and `HEAD <prefix>/api/hello`.
- In-process tools via `createSdkMcpServer` + `tool()` work, as does
  `resume: <sessionId>` for continuing a session.

Per turn the Claude adapter calls `query()` with:

- `model`: the pea's model.
- `systemPrompt`: our own string (persona + memory, see below). Not the Claude
  Code preset.
- `tools`: only `WebSearch` and `WebFetch` from the built-ins. **No built-in
  Bash/Read/Write/Edit**: those would act on the host. Check the `system:init`
  message's tool list to confirm: the adapter refuses to run with any other.
- `mcpServers`: one in-process server, `pea`, with the tools listed below.
- `settingSources: []` and `strictMcpConfig: true` so the host user's own
  CLAUDE.md, skills, hooks, plugins and MCP servers never leak into a pea.
- `permissionMode: "dontAsk"` with `allowedTools` naming exactly our tools.
- `cwd`: `data/peas/<peaId>/` (keeps each pea's session files apart).
- `includePartialMessages: true` for streaming text.
- `resume`: the pea's current segment session id, if it has one.
- `hooks`: `PreToolUse` keeps WebFetch to public addresses, `PostToolUse` and
  `PostToolUseFailure` hand over texts sent meanwhile (see below).
- A clean `env` (not `process.env`): `HOME`, `PATH`, `ANTHROPIC_BASE_URL`.
  It also puts off the CLI's reminder to give progress updates, which made peas
  narrate long jobs whatever their prompt said (`lib/claude-env.ts`).

### The Codex adapter

`features/clis/codex/`. Verified with Codex CLI 0.180.0 on a ChatGPT login.

A turn is one `codex app-server` child: JSON messages, one a line, over its
standard input and output. The adapter starts or resumes a _thread_ (Codex's
word for a session), starts a turn on it, translates what Codex reports, and
stops the child at the end.

- **The pea's tools** go in as `dynamicTools` with `thread/start`. Codex then
  asks us to run one (`item/tool/call`), and the answer goes back the same way,
  pictures included. There is no MCP server, so nothing to guard. The call's id
  is the id of its step.
- **A session keeps the tools it began with.** Its folder has a note with a
  fingerprint of them; when an update of edamame changed the tools, resuming
  fails in a way that starts a fresh segment.
- **Its home is ours.** `HOME` and `CODEX_HOME` are `data/codex/<peaId>/`
  (`scratch` for one-off questions), so the user's own settings, `AGENTS.md`,
  skills, plugins, MCP servers and memories are never read. The environment is
  clean. Settings, model list and sessions are in that folder; composting a pea
  deletes it.
- **The login is a link**, `auth.json` to `~/.codex/auth.json`, never a copy.
  Codex supports that: it renews the login through the link and locks the real
  file meanwhile, so there is one login and no second one to go stale. A login
  kept in the system's keyring is not found. One with an API key counts as not
  signed in.
- **No tools of its own**, in four layers:
  - `config.toml` turns off the features (`config.ts`): shell, image viewer,
    sub-agents, plugins, hooks, memories, and so on.
  - The config cannot turn off everything: which tools a model gets also comes
    from Codex's model list. The adapter takes that list from the CLI
    (`codex debug models --bundled`) every turn and hands it back without the
    shell, the patch tool, the JavaScript host, and Codex's own instructions.
  - There is no _environment_ to act in: `CODEX_EXEC_SERVER_URL=none` and
    `environments: []`. The sandbox is read-only besides.
  - **The gateway checks** (below), and a turn in which Codex reports any other
    kind of step, or asks for any approval, is stopped.
- **Web search** is OpenAI's hosted tool. It searches and opens pages from their
  servers, so it cannot reach this machine or the home network. Steps are
  reported as `WebSearch` and `WebFetch`, once done: only then does Codex say
  what it looked for.
- **Texts sent meanwhile** are added to the result of a tool, which the model
  reads with its next step. After a web search nothing asks for them.
- `baseInstructions` is our system prompt, instead of Codex's.

**The gateway** (`gateway.ts`, mounted at `/codex/*`) is where Codex's model
calls go, as the address of its model provider. It reads which tools each
request offers. With anything besides the pea's own and web search, or when it
cannot tell, the request is not sent and the turn fails. Else it goes to
`https://chatgpt.com/backend-api/codex` untouched. Like the usage proxy it
passes on the caller's credential, so it has the same guard: a loopback source
address, no forwarding headers, and a secret. The secret is a random key per
turn, in a header, given to the child in its environment; it stops working when
the turn ends. Only `POST /responses` and `/responses/compact` exist. Codex also
calls `chatgpt.com` directly, to look up the account.

### Rules for every turn

- **One turn at a time per pea.** Texts sent while a turn runs reach that turn
  (see below); what it can no longer take is delivered together as the next.
- **Global cap** on concurrent turns (`EDAMAME_MAX_CONCURRENT_TURNS`, default
  2: enough for a Raspberry Pi with 8 GB). Waiting peas show status `queued`. A pea
  waiting for another one's answer does not count.
- **Stop** aborts the running turn; partial bubbles are kept with status
  `stopped`.
- A turn that fails posts a system note (`noteKind: "error"`) in the thread
  with a plain-language reason. Never leave a pea stuck in a non-idle status:
  on server start, reset every pea to `idle` and mark leftover `streaming`
  messages `stopped`.

### Texts sent while a pea works

A new text steers a running turn; it never aborts or restarts it.

- After every tool step the adapter asks the engine for what the user
  sent since (`incoming` on the request, `engine/hand-over.ts`). The pea gets
  the texts in `<message>` tags with a `<note>`: keep going, take it into
  account, answer it in the reply. In a routine turn the note adds that
  `[[silent]]` is not allowed this time.
- From then on a text counts as delivered. The turn that was queued for it
  disappears, unless something else is left for it to do.
- **Pictures wait.** Only text can be handed over. A message with a picture, and
  everything sent after it, goes to the next turn, so the order is kept.
- **After the last step** nothing asks any more: the text gets its own turn
  right after, like one sent to an idle pea.
- **No text is lost.** If the pea says nothing after a hand-over and the turn is
  stopped, times out, fails or ends with `[[silent]]`, the texts are undelivered
  again and the next turn answers them. When the server shuts down, that is the
  first turn after the restart.

With Claude this is a `PostToolUse` hook that returns the texts as
`additionalContext`, and the same on `PostToolUseFailure`: a tool that fails
reports only there. With Codex they are part of the result of the pea's own
tools. If handing over fails, it is logged and the turn goes on.

### Bubbles

One paragraph is one bubble, the way people text: a blank line in what a pea
writes ends the message and starts the next. Only a fenced code block and a list
with blank lines between its items stay whole. Peas are told to say it in one
paragraph, so most replies are one bubble.

Only what a pea writes after its last tool call is its reply. What it writes
before or between tool calls is thinking aloud ("ok, got the file"), and nobody
is sent that. The server cannot tell the two apart until the turn is over, so it
holds the text and posts the reply whole when the turn finishes: the pea shows
as `typing` meanwhile, and no text streams into the thread (`message.delta` is
not sent any more). A pea that answers and then calls one last tool, say to
remember something, has nothing to add after it; then what it wrote with that
call is the reply. A turn that is stopped or fails sends no text. To say
something while it works (a heads-up before a long job, a quick answer to a
text that came in meanwhile) a pea calls `text_user`, at most three times a
turn. Empty text makes no bubble.

Each tool call is an `Activity` in the thread (`running`, then `ok`/`error`),
with a human `title` ("ran `ls -la`", "searched the web for …", "remembered
that …"). Built-in WebSearch/WebFetch calls are activities too.

Status while a turn runs: `thinking` before any output, `typing` while the pea
writes, `using_computer` / `browsing` / `remembering` / `sprouting` during the
matching tool, back to `idle` at the end.

### What the pea is told

System prompt (frozen for the life of a segment, which keeps the prompt cache
warm), roughly in this order:

1. Who it is: name, persona, purpose. It is one of `<userName>`'s peas. It
   texts casually: one short message per reply (a second only for a clearly
   separate thought), little markdown, no headings. It says what it runs on if
   asked; it never pretends to be human.
2. What it can do: its computer (shared with the other peas, its home is
   `/peas/<slug>`, `/shared` is common ground), the web, memory, routines,
   sprouting peas, checking usage.
3. How it works: the principles, and the list of skills it can open (see
   Skills below).
4. How memory works: the thread is endless; older parts are summarised below;
   `recall` searches everything ever said; `remember` saves durable facts.
5. Pinned and recent memories.
6. The digest and recent segment summaries.
7. The other peas (names and one-liners).

Each turn's user message is a small envelope, so the pea always knows the time
and who is speaking:

```
<now>Wed 30 Dec 2026, 4:12 PM EST</now>
<gap>3 days since the last message</gap>          (only when notable)
<message from="Sam">hey, how did that scrape go?</message>
<reaction from="Sam" on="…first words of the message…">❤️</reaction>
```

Routines arrive as `<routine title="Morning briefing">…prompt…</routine>` with
a line saying it may answer `[[silent]]` when there is nothing worth sending.
Questions from other peas arrive as `<pea_message from="Mabel">…</pea_message>`
(see Peas talking to each other).

### Adding a CLI

An adapter is one folder, `apps/server/src/features/clis/<id>/`, that makes a
`Cli` (`features/engine/cli.ts`), plus its entries in the contract. It provides:

- **No access to the host.** The rule that matters most. The CLI's own shell and
  file tools are off, it does not read the host user's configuration, and it
  gets a clean environment. The adapter checks what the CLI really offers and
  refuses to run if there is more than web search and fetch, which may only
  reach public addresses.
- **`converse()`**: one turn, translated into `TurnEvent`s, with bare tool
  names (`computer_exec`, `WebSearch`, `WebFetch`: `describe-tool.ts` and the
  system prompt know them by these). It resumes a session, takes pictures, and
  stops when the request's `abort` fires. Known errors become a `failed` event
  with a `Failure` in plain words, such as how to sign in again.
- **The pea's tools.** A `CliTool` is a name, a description, a zod shape and
  `run(args, callId)`; offering them is up to the adapter. Claude takes them in
  process, Codex over the pipe to its child. `callId` must be the `id` in the `tool_start` event, or
  screenshots do not show up with their step.
- **`incoming`**: a way to put texts in front of the model mid-turn. Call it
  only when what it returns is sure to be seen, and let the turn go on if it
  rejects. A CLI that cannot do this never calls it; texts then wait for the
  next turn.
- **Its own usage reading and prices**: usage events recorded through
  `features/usage/service.ts`, prices in `pricing.ts`, and the context size
  after each request through `onContextTokens`, which is what triggers a
  rollover. The usage proxy reads Anthropic's responses, so it belongs to the
  Claude adapter; Codex reports its own counts after each request.
- **`onFacts`** (optional): what it knows about how the turn went, for the
  [problems](#problems): exit code, end of the error output, stop reason, retries.
  Never any content. A `Failure` can have the CLI's own `code` for the same use.
- **`ask()`**: a one-off question without tools or history, for naming and
  rollovers, and a cheap `smallModel` for the former.
- **`health()`**: installed, signed in, and a hint when not. Asked on every page
  load, so cached.
- **`forget()`**: deletes its session files of a pea.
- **`label` and `runsOn`**: its name, and what a pea says it runs on.

In `packages/shared/src/models.ts` it needs an id and label in `CLIS` and
`CLI_IDS`, and its models with their `cli`, the one for everyday use first.
`services.ts` lists the adapters by
id, so the type checker asks for the new one.

Those ids are closed lists that the web app checks. A page left open from
before the new CLI was added refuses a bootstrap that names it, until it is
refreshed. Ship the web build that knows the new ids one deploy ahead of the
server that sends them.

## Infinite memory

The user sees one thread that never ends and never resets. Underneath:

1. **Transcript.** Every message and activity is kept in SQLite forever, with
   an FTS5 index over message text. This is the source of truth.
2. **Segments.** The live context is a CLI session, resumed each turn.
   The proxy reports the real context size after every request
   (`input + cache_read + cache_creation` tokens of the latest request).
3. **Rollover.** When a turn ends with the context above
   `EDAMAME_ROTATE_AT_TOKENS` (default 100000), the server, in the background
   (status `tidying`, which never blocks sending):
   - asks the model to summarise the segment's transcript into a **segment
     summary** (what happened, decisions, open threads, tone) and to extract
     durable **memories** (deduplicated against existing ones);
   - stores both, and when there are more than 5 segment summaries, folds the
     oldest into the **digest** (one evolving document, about 1500 words max);
   - clears the pea's session id.
4. **Next turn** starts a fresh segment: new system prompt (updated memories,
   digest, summaries) and the last ~40 thread messages replayed verbatim inside
   `<recent_conversation>` ahead of the new message. From the pea's side the
   conversation simply continues.
5. **Recovery.** If resuming a session fails for any reason (missing file, CLI
   error), fall back to step 4 immediately. The transcript makes this lossless.
6. **Persona edits** (name, personality, purpose, model) also start a fresh
   segment, since the system prompt is frozen per segment.

Memory tools let the pea help itself: `remember`, `recall`, `forget`.
The user can read, edit, pin, add and delete memories in the UI.

## Tools a pea has (MCP server `pea`)

| Tool                                                                    | Does                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `computer_exec`                                                         | Run a bash command on the computer. `command`, optional `timeout_seconds` (default 60, max 600), optional `cwd`. Returns exit code and combined output, trimmed head+tail to ~20k chars.                                                                                                                                              |
| `computer_write_file`                                                   | Write a text file on the computer (saves quoting gymnastics).                                                                                                                                                                                                                                                                         |
| `computer_read_file`                                                    | Read a text file (with offset/limit) from the computer.                                                                                                                                                                                                                                                                               |
| `browser_read`                                                          | Fast path for reading: render a URL and return its readable text, title and links, without touching the screen. For pages WebFetch cannot read.                                                                                                                                                                                       |
| `screen_*`                                                              | Use the browser and the desktop like a person: `screen_look` (screenshot), `screen_open` (launch the browser at a URL, or another app), `screen_click`, `screen_type`, `screen_key`, `screen_scroll`, `screen_drag`. Every action returns a fresh screenshot. Each pea has its own browser window; the rest of the desktop is shared. |
| `send_file`                                                             | Post a file from the computer into the thread (image preview or file chip). `screen_look` with `send: true` posts the screenshot the same way.                                                                                                                                                                                        |
| `show_finds`                                                            | Show up to 12 things to choose from as cards: `title`, `url`, optional `price`, `note`, `picture`. See Finds.                                                                                                                                                                                                                         |
| `use_skill`                                                             | Open one of its skills by name and get the how-to.                                                                                                                                                                                                                                                                                    |
| `remember`                                                              | Save a durable memory: `text`, optional `kind`, `pinned`.                                                                                                                                                                                                                                                                             |
| `recall`                                                                | Full-text search over this pea's whole transcript and memories. Returns dated snippets.                                                                                                                                                                                                                                               |
| `memory_list`                                                           | Everything it remembers right now, with ids and dates. For tidying up: the list in the prompt is as old as the segment.                                                                                                                                                                                                               |
| `forget`                                                                | Delete a memory by id.                                                                                                                                                                                                                                                                                                                |
| `routine_create` / `routine_list` / `routine_update` / `routine_delete` | Manage this pea's own routines.                                                                                                                                                                                                                                                                                                       |
| `pea_create`                                                            | Sprout a new pea: optional `name`, `purpose`, `personality`, `intro` (what the new pea should say first). Enforces `maxPeas`.                                                                                                                                                                                                         |
| `pea_update`                                                            | Change a pea, itself included: `pea` (its name now), and any of `name`, `tagline`, `personality`, `purpose`, `new_look`. The same change as on the contact card: a new name posts a note in that pea's thread, and a new name, personality or purpose starts a fresh segment. Refuses a name another pea has. Not the model, and not composting.  |
| `pea_list`                                                              | The other peas.                                                                                                                                                                                                                                                                                                                       |
| `pea_message`                                                           | Ask another pea by name and get its answer (see below).                                                                                                                                                                                                                                                                               |
| `text_user`                                                             | Text the user in the middle of work: a heads-up before a long job, or a quick answer to a text that came in. Also the way to text them while answering another pea, when that was asked for.                                                                                                                                          |
| `usage_report`                                                          | Token and estimated cost usage, for itself or all peas, for a period.                                                                                                                                                                                                                                                                 |
| `react`                                                                 | Put a tapback on the user's latest message.                                                                                                                                                                                                                                                                                           |
| `ask_for_help`                                                          | Hand the screen to the user for a step only a person can do. `reason` is one short sentence. Posts a `needs_help` note.                                                                                                                                                                                                               |
| `ask_for_login`                                                         | Ask the user for a sign-in, on the form that is on screen. `reason`, `fields` (label, kind), `replace` when the kept one did not work. Posts a `needs_login` note, or says the login is already there.                                                                                                                                |
| `login_type`                                                            | Type one field of the login for the site on screen into the box that has the keyboard. Answers with a screenshot, never the value.                                                                                                                                                                                                    |
| `login_list`                                                            | Which sites there are kept logins for, and their fields.                                                                                                                                                                                                                                                                              |
| `ask_to_pay`                                                            | Pay at the checkout on screen. `what`, `amount` exactly as the page writes it. Posts a purchase card, or says to go ahead where the user always allows it (see Payment cards).                                                                                                                                                        |
| `card_type`                                                             | Enter one `part` of the allowed card (number, expiry, code, ...) into the box that has the keyboard. Answers with a screenshot, never the value.                                                                                                                                                                                      |
| `details_list`                                                          | What the user calls their saved details, with city, region and country.                                                                                                                                                                                                                                                               |
| `fill_details`                                                          | Fill the form on screen with the user's saved name, email, phone and address (see Your details). Answers with what went in, what is still needed, and a screenshot.                                                                                                                                                                   |
| `details_type`                                                          | The same for one `part`, into the box that has the keyboard.                                                                                                                                                                                                                                                                          |
| `ask_first`                                                             | Ask for a yes before something that cannot be taken back. `what` is one or two short sentences. Posts an action card with Allow and Deny.                                                                                                                                                                                             |

## Finds

Things to choose from are looked at, not read. `show_finds` posts one message with
`finds`: a row of numbered cards, each with a picture, title, price, note and a
link to its own page. The row never wraps: it is swiped, or stepped through with
arrows where there is a mouse. A tap shows the picture large. The numbers are there so that
"2 and 4" is an answer; the transcript keeps them for the pea.

- `computer/bin/page-pictures` gets the pictures. It loads each page in a hidden
  tab of the browser that is on the screen, since many shops turn away a headless
  one, and takes the picture the page gives for sharing, else the largest on it.
  When the page draws the same picture in the colour its address asks for, that.
  Nothing on the screen changes. If the browser is closed, a headless one does it.
- The app never loads a picture from a shop: that would tell the shop who looks.
  They are saved as attachments. They are not sent to the model.
- The same picture on several pages is a logo and is dropped. A card without a
  picture is still shown.
- The pictures are also in the message's `attachments`, so they go when the pea is
  composted, and an older web build shows them as photos.

## Peas talking to each other

A pea asks another one by name with `pea_message`, and the answer is the
tool's result. Ask and reply, no group chat and no inbox.

**What the user sees.** One quiet activity line in both threads:
"Communicated with Senna" where it was asked, "Communicated with Mabel" where
it was answered. Tapping it shows who said what. The line always names the
peas, also in a run of other steps. That is the whole disclosure: neither pea
repeats the exchange, unless the user or the message asks for that. Both
activities have the tool name `pea_message`; `peaExchange()` in the contract
reads them.

**The turn of the pea that is asked.**

- It runs on its own live session, so it has its memory, tools and personality
  and remembers the exchange. After a rollover the transcript tells it, words
  included.
- The message arrives as `<pea_message from="Mabel">…</pea_message>` with a note
  that says who gets the answer. Another pea can ask and inform, but never give
  permission on the user's behalf.
- What it writes goes to the asker. It makes no bubble, no unread count and no
  `lastMessage`. Its tool calls show in its thread as always.
- `text_user` is the way to text the user from such a turn, for when the message
  asks for that. It is offered in every turn, and refused in others, because
  a changing list of tools would drop the prompt cache.
- `ask_for_help`, `ask_for_login`, `ask_first` and a purchase that needs a yes are
  refused there: nobody is waiting in that thread. The pea says in its answer what is missing.
- What the user texts meanwhile is not handed over, but gets the next turn.
- Its tokens count as its own, as chatting.

**Order and limits** (`engine/exchanges.ts`).

- One turn per pea still holds: a question waits behind what the other pea is
  doing.
- A pea that waits is not busy, so the turn it waits for runs in its place. It
  can start even with a cap of 1, and nobody else gets that place meanwhile.
- A pea cannot ask one that is waiting for it, directly or through others.
- A question can be passed on once: a pea that was asked may ask a third, which
  has to answer alone. All turns that come from one turn share 12 messages.
- The wait ends after `EDAMAME_PEA_ANSWER_SECONDS` (default 600), queueing
  included. The question is then taken back.
- When the asker is stopped or composted, or its turn ends, the turn it asked for
  is cancelled. When the other pea is stopped, fails or is composted, the asker
  gets a tool error that says so.
- Nothing is retried after a restart: it is not a message from the user.

## Skills

A skill is `apps/server/skills/<name>/SKILL.md`: a `name`, a `description` and
the text. They are read when the server starts, and there are two sorts.

- **Principles** (`always: true`) are in every system prompt, because they are
  about moments a pea would not think to look something up: do not ask when
  the step can be undone, check before saying done, question the assumption
  after two failures, lead with the answer, learn a correction once.
- **The rest** are listed by name and description, and opened with `use_skill`
  when one fits. The user can also ask for one by starting a text with its
  name, such as `/ketchup`.

| Skill               | For                                                                |
| ------------------- | ------------------------------------------------------------------ |
| `ketchup`           | catching the user up, and what waits on them                       |
| `bro`               | saying the last text again in plain words                          |
| `grill-me`          | getting a fuzzy plan clear in few texts                            |
| `pick-one`          | one recommendation instead of a survey                             |
| `unslop`            | drafts that sound like the user                                    |
| `teach`             | explaining something so it sticks                                  |
| `show-me-your-work` | long jobs the user can trust without watching                      |
| `good-routine`      | routines that only text when it is worth it                        |
| `handoff`           | giving a job to another pea without explaining it twice            |
| `sign-in`           | getting into a site, or back in, with the kept logins (see Logins) |
| `go-shopping`       | looking around shops quietly, and showing the result as cards      |
| `buy-something`     | buying online with a saved card (see Payment cards)                |
| `use-the-screen`    | getting a job done on a website by looking and clicking            |
| `ask-another-pea`   | when to ask another pea, and how to write the message              |
| `sprout-a-pea`      | whether to make a new pea, and briefing it well                    |
| `tidy-memory`       | merging, correcting and dropping memories                          |
| `check-yourself`    | "why didn't you text me", "why so much usage"                      |

The CLI's own skills stay off (`skills: []`), so none of the host user's reach
a pea. Sources and licences are in `apps/server/skills/LICENSES.md`.

## The computer

One small Linux **desktop**, shared by all peas, kept running beside them on
the host. It is how peas get work done: a real browser, a terminal, a file
manager, and whatever they install. It is not headless.

**It is a tool, not a topic.** A person does not announce that they are
opening their laptop. Peas never bring the computer up, never narrate using
it, and never call it by a special name: they do the work and talk about the
result. If the user asks how something was done, the pea answers plainly. The
app follows the same rule: no screen of its own, no place-name, no "living in"
anything. Peas live on the host (in the app, in the conversation).

- **Runtime:** rootless Podman. Docker is a fallback nobody has tested. Allow `EDAMAME_CONTAINER_RUNTIME` to
  override.
- **Image:** built from `computer/Containerfile` on first use, Debian slim.
  A lightweight desktop (XFCE: panel, window manager, file manager, terminal,
  text editor) on a virtual display served by TigerVNC's `Xvnc` (one process
  that is both the X server and the VNC server), Chromium as the browser, and
  the input and capture tools (`xdotool`, a screenshot tool). Plus the usual
  shell kit: bash, coreutils, curl, wget, git, jq, ripgrep, less, nano,
  procps, unzip, zip, python3 + pip + venv, nodejs + npm, sqlite3,
  ca-certificates, sudo. Keep it as small as that allows.
- **Screen:** 1280x800, 24-bit. Screenshots go to the model at native size so
  pixel coordinates map one to one. The desktop session starts with the
  container and is restarted if it dies.
- **Container:** name `edamame-computer`, hostname `computer`, user `pea` with
  passwordless sudo (root in a rootless container is still an unprivileged
  host user), memory limit 2 GB, pids limit, 2 CPUs. Named volumes for `/peas`
  (each pea's home is `/peas/<slug>`) and `/shared`, so it keeps its state
  across restarts. The browser profile lives on a volume too, so sign-ins
  survive.
- **Outlives the server:** under systemd the container is started in its own
  scope (`systemd-run --user --scope`), so restarting the service does not kill
  its network helper. At start the server checks that a running container
  still has a network interface besides loopback and restarts it if not. On a
  Mac the container and its helpers are in Podman's VM, out of reach of
  restarts.
- **No host access:** no host mounts beyond the volumes, no host network
  mode, no published ports, no secrets in its environment. A firewall loaded
  from outside keeps it from the host, the home network and the tailnet. It
  must not be able to reach the server's port or the usage proxy. If the
  firewall cannot be loaded, the computer is stopped. IPv6 is off altogether:
  devices at home often have public IPv6 addresses, which look like any other.
- **On a Mac** the container runs in the _Podman machine_, a Linux VM, and every
  `podman` command goes there over SSH. The same firewall holds, one step further
  in. What the VM can reach of the Mac and beyond goes through `gvproxy`, a
  process on the Mac, and its special addresses are private ones, which the
  firewall rejects: `192.168.127.254` (`host.containers.internal`) leads to the
  Mac's own loopback, and `192.168.127.1:80` lets a caller publish ports on the
  Mac. A VM that runs containers as root is no use: `pasta` refuses that. The
  machine that installing edamame makes shares no folders of the Mac; one that is already
  there usually shares `/Users`, which the container does not see.
- **Shell:** `podman exec` with a timeout that really kills the process tree.
  Every command is recorded (`ComputerCommand`) and pushed as a
  `computer.command` event at start and end.
- **Screen tools** work in one of two places, whichever the pea last opened
  something in with `screen_open`. Each action waits for the picture to settle,
  then returns it.
  - _The browser_ is one Chromium for all, so a sign-in counts for every pea,
    with a window for each pea, so any number can work at the same time. (One
    profile cannot be open in two browsers, and copying sign-ins between
    browsers signs people out.) `computer/bin/browser-hands` keeps running and
    does it all over the DevTools port, on the page itself: it does not use the
    mouse or keyboard of the desktop, and the window can be behind others. It
    keeps hold of each page, because a page that loses the keyboard between two
    actions closes its menus. What opens in a pea's window, or from one of its
    pages, is that pea's too. While the user watches
    another pea, small windows open as tabs.
  - _What the user types stays where they type it._ A click by a pea makes its
    window ask for the desktop's keyboard. So only the windows of the pea the
    user is watching are on the workspace that is shown; all others are on a
    second one, where the window manager ignores such requests
    (`computer/lib/windows.py`, `desktop/xfconf/xfwm4.xml`).
  - The picture is of the page alone. Its title, address and the pea's other
    tabs stand under it in words, without what logins put there. So do the things
    the desktop draws: a dialog (Enter or Escape), a file the page asks for
    (`screen_type` takes its path) and an open list (the keyboard picks). Keys for
    tabs, back and reload are done by `browser-hands`.
  - At most four peas have a window open, for the memory. The next one gets the
    place of the one idle longest; when all are at work it is told to wait.
  - _The desktop_ (terminal, files, editor) has one mouse and keyboard
    (`xdotool`). Peas take turns there, action by action, each getting its own
    window back first. They stay off it while another pea waits for the user's
    help there, and for a minute after the user last used the mouse or keyboard.
  - `ComputerStatus.screenUserPeaIds` says who is using the screen.
- **Seeing the screen**, modelled on how xAI's Grok Bot does it (their design
  post: the more prominent the computer was, the more people felt they had to
  supervise it, so they cut it down to a status icon, a side panel, and a
  full-screen takeover, and removed every other control):
  - _Signal._ While a pea is using the screen, a small screen icon appears in
    that thread's header, in the accent green. It is not there otherwise.
  - _Watch._ Tapping it opens the live screen: a pinned panel beside the
    conversation on wide layouts, a full-screen sheet on a phone. View-only.
    Closing it changes nothing: the pea keeps working.
  - _Take over, hand back._ One button gives the user the mouse and keyboard;
    the same button hands it back. On a phone a keyboard button brings up the
    device keyboard.
  - _Paste from device._ During takeover the user selects a box on the computer,
    pastes into a masked field on their device and confirms. The live connection
    types the text as keys, leaving the computer's shared clipboard alone. The
    user checks the site and the box themselves. The checks for saved logins do
    not apply here. A pending paste is discarded when the user gives up control,
    switches to another pea's screen or loses the connection. Each paste takes
    up to 4,096 printable ASCII characters. Tab and Return could change fields
    or submit a form, and the desktop can silently drop characters outside its
    keyboard layout.
  - _Asking for help._ When a pea hits a step only a person can do (sign-in,
    captcha, a code), it calls `ask_for_help` with a short reason. That posts a
    `needs_help` note in the thread, shown as a card with an "Open the screen"
    button. The user does only the blocked step and hands back
    (`API.helpDone`). That marks the card as done, with a check mark where the
    button was, and starts a turn for the pea with a note to look at the screen
    and carry on: the user does not have to text it. Peas never ask for
    passwords or codes in chat.
  - _Plumbing._ `API.computerScreen` bridges the VNC stream to a
    cookie-authenticated WebSocket by piping through `podman exec` (no
    published port); several viewers may connect at once.
    `API.computerScreenshot` returns one PNG.
  - _Whose window._ A thread shows the icon while its own pea uses the screen,
    and opens that pea's window (`?pea=` on `API.computerScreen`). It stays in
    front while it is watched, whatever the others open.
- **Lifecycle:** the server ensures image and container exist and are running
  lazily (first tool use) and at start in the background, reporting progress
  through `computer.status`. A stopped computer is restarted on demand.
  Building the image is slow on a Pi: it must never block chatting.

## Logins

When a site wants a sign-in, the user should not have to touch the browser.
The pea asks, the user types into a private form in the thread, and the server
enters it on the screen. The contract is `packages/shared/src/logins.ts`.

**The rule:** what the user types is kept from the peas, and so from the
company that runs the model. Not in a tool result, a prompt, a thread item, an
activity, an event, a log line, the command history, an error message, or a
picture of the screen. A pea only ever learns that a field was typed. What this
does not cover is under "Limits".

- **Asking.** With the screen on the sign-in form, the pea calls
  `ask_for_login` with a short reason and the boxes it sees (label and kind,
  `text`, `password` or `code` for a PIN, one-time code or token; the server
  corrects the kind when the label says otherwise). The server, not the pea, reads which site the browser
  is on. If a login for that site is already there, the tool says so and the
  pea goes straight to typing. Otherwise it posts a `needs_login` message
  (`text` is the reason, `login` the request), keeps the screen for the pea as
  `ask_for_help` does, and the pea ends its turn.
- **The form.** The card shows the site, one input per field (all but
  `text` masked), a "Save for next time" checkbox (ticked by default) and Send / Not
  now. `API.loginFill` stores the values, marks the request `filled` and starts
  a turn for the pea with a note; `API.loginDecline` marks it `declined` and
  tells the pea so. After either, the card shows only what happened, never a
  value.
- **Typing.** The pea clicks into a box and calls `login_type` with the field.
  The server runs `login-field` on the computer, which asks the pea's page
  which box has the keyboard and types the value only if the page is https,
  its host is exactly the login's site, and the box fits: a password box for a
  `password`, one line for a `code`. Before the first key it makes the box show
  dots, whatever kind of box it is, and types nothing if that does not take. So
  nothing of a login is on the screen in the clear, and a login is never typed
  into another site. On refusal the pea gets the reason
  and can click again or fall back to `ask_for_help`.
- **Pictures.** Every picture a pea gets is cleaned first, on the page itself
  (`computer/lib/pages.py`). Password, code, username and card number boxes
  show dots, also when the user filled them in during a takeover. The names and
  addresses entered with `login_type` (`text` fields of three characters or
  more) are covered wherever that same site shows them, such as "Signing in as
  ...", in its title and in its address. On a picture of the desktop a bar over the
  top of the window covers the address. This lasts as long as the login is kept. The page is checked again
  after the picture is taken; if it cannot be checked, the pea gets no picture
  but the reason. The user's own live view and screenshot are not cleaned.
- **Keeping.** Saved logins live in the `logins` table, one per site, shared by
  all peas (they share the browser too), with the values sealed with
  AES-256-GCM under a key in the data directory (`vault.key`, mode 0600, made
  on first use). A login that is not saved is held in memory only and dropped
  after 30 minutes or a restart. Settings has a "Saved logins" list (site and
  field labels, last used) where each can be deleted (`API.logins`,
  `API.savedLogin`); there is no way to read a value back out.
- **Limits, stated plainly.** A pea has the run of the computer the browser is
  on, so one that set out to dig a password or a session out of the browser
  could. This keeps logins out of the model's sight in normal use and out of
  the chat history; it is not a wall against a pea that has been talked into
  attacking its own browser. Everything else on a page a pea looks at does go
  to the model: a signed-in inbox is as readable to it as to the user. A name
  shown by another site, inside another site's frame or in an image is not
  covered. The browser's own password manager and form filling are off.

## Payment cards

Peas can buy things with cards the user saved, and like logins they never see
them. The contract is `packages/shared/src/cards.ts` and `approvals.ts`.

- **Saving.** Settings, Keychain has the cards, and a purchase card in the chat
  offers to add one when there is none. Number, holder, security code and
  postcode are sealed with the same key as logins. Brand, last four digits and
  expiry are kept readable for the user's own list. A pea learns only the name
  the user gave the card.
- **Asking.** At the checkout the pea calls `ask_to_pay` with what it buys and
  the total. The server reads the site from the browser and refuses a total the
  page does not say. The user gets a `needs_approval` message with the site, the
  amount, a choice of card and Allow or Deny. "Always allow on this site" skips
  the question there from then on, for every pea; the thread then gets a small
  grey line instead. It is not offered on payment pages many shops share, such
  as Stripe's own. Per card the user can turn asking off altogether.
- **The lock.** A yes is a permit for one pea, one site and one card, for 30
  minutes, held in memory. `card_type` types nothing without one, so a pea that
  was talked into something cannot enter the card on a site the user did not
  allow. Deleting a card, taking a site back or turning asking on again ends the
  permits for that card.
- **Typing.** `login-field` finds the box that has the keyboard in any frame of
  that page, because shops leave the card to a payment company's frame. It
  covers the box before the first key, writes the date the way the box wants
  it, and sets month and year lists.
- **Limits, stated plainly.** The permit is for a site, not an amount: the server
  checks what the page says, but the shop charges what it charges, and could be
  paid twice within the 30 minutes. A shop where the user's card is already on
  file needs no card from here, so there only the pea's instructions hold. What
  a pea could dig out of its own browser goes for a card typed there too (see
  Logins).

**Asking first.** `ask_first` posts the same kind of card for things that cannot
be taken back: posting as the user, deleting what is theirs, changing an
account. That is an instruction to the pea and not a lock, and no second model
looks over its shoulder. Peas are meant to be free to get on with things.

## Your details

Shops and bookings ask for the same name, address, email and phone every time.
The user saves them once, and the server fills them in. The contract is
`packages/shared/src/details.ts`.

- **Saving.** Settings, Keychain, Your details. More than one set is possible,
  such as Home and Work; the first is the usual one. They are sealed with the
  same key as logins. Unlike those they do come back to the user's own app, so
  that a new address is a small change.
- **What a pea learns.** The label, city, region and country, which it needs to
  tell whether a shop delivers there. Never the name, street, postcode, email or
  phone. The boxes for those show dots, and pictures of a site where they were
  filled in cover them wherever the page writes them back.
- **Filling.** `fill_details` fills the whole form in front in one step
  (`FILL` in `computer/lib/pages.py`). It goes by what the page tells browsers
  its boxes are for (`autocomplete`), else by their names. The country goes in
  first, because forms change with it. Hidden boxes, card boxes, sign-ins and
  newsletter boxes are left alone.
- **No question each time.** That is the point of it. The thread gets one small
  grey line per site and turn: "Filling in your Home details on shop.example".
- **Limits, stated plainly.** There is no lock per site as for cards: a pea can
  fill them in on any https page, so one that was talked into it could hand them
  to the wrong site. An address the page writes differently, suggests in a popup
  or shows on another site is not covered. What a pea was told in chat or
  remembers from before is not taken back.

## Usage proxy

This is part of the Claude adapter: only that opens a line through it. Every
model call to Claude from every pea goes through the server's own proxy:

- Mounted at `/proxy/:secret/:peaId/:turnId/*`, forwards to
  `https://api.anthropic.com` untouched (streaming preserved, no buffering of
  the response to the client).
- **Only our own CLI children may use it.** It forwards whatever credential the
  caller sends, so it must never be reachable from the network or the computer.
  Behind `tailscale serve` every request looks like loopback, so the guard is
  three checks: a random per-process secret in the path, a loopback source
  address, and no forwarding headers (`X-Forwarded-For`, `Tailscale-User-Login`).
- For `POST …/v1/messages`: parse the response (SSE `message_start` +
  `message_delta` usage, or the JSON body when not streaming) and record a
  usage event: pea, turn, kind (`chat`/`routine`/`memory`/`naming`), model,
  input/output/cache-read/cache-write tokens, estimated cost, duration, status.
- Also update the pea's live `contextTokens` from the latest request.
- Estimated cost uses list prices per million tokens (input / output / cache
  read): Opus 5.6 $4 / $20 / $0.20, Sonnet 5.6 $2 / $10 / $0.10, Haiku 5.5
  $0.10 / $0.50 / $0.01, Fable 5.2 $8 / $40 / $0.20; cache writes at 1.25x
  input (5 minute) and 2x input (1 hour). Keep the table in one module. It is
  labelled an estimate everywhere: a subscription is not billed per token.
- With Codex there is no proxy: it reports the tokens of each request
  (`thread/tokenUsage/updated`), recorded the same way. OpenAI's list prices up to
  272,000 input tokens: Sol 6.2 $2 / $10 / $0.10, Astra 6.3 $8 / $40 / $0.40,
  Terra 6.1 $1 / $5 / $0.05, Luna 6 $0.10 / $0.50 / $0.01, cache writes at
  1.25x input.
- Utility calls (naming a pea, compaction) go through the same proxy with the
  right kind, attributed to the pea they are for.

`GET /api/usage` aggregates by pea, model, kind and day. Peas get the same
numbers through `usage_report`.

## Problems

What goes wrong is written down, so that "it just stopped" can be looked into.
The code is `features/diagnostics`, the contract `packages/shared/src/problems.ts`.

- **Always kept, on this machine only.** One row per problem in the `problems`
  table, 500 at most, for 30 days. The same problem again within 24 hours raises
  the count of its row. "The same" goes by kind, place, error, the top of the
  stack, CLI, code and tool. The lines on the console stay.
- **What is caught.** Turns that end early, fail, start over, run into the time
  limit or are cut off by a restart; tools still running when a turn ends; bugs in
  tools (an `AppError` or a `ZodError` is an answer, not a bug); failures of the
  server's own work, such as a rollover; requests that end in a 500; crashes of
  the process, which still ends as before; and errors in the web app, which it
  posts to the server, 20 a minute at most. A turn the user stopped is no
  problem.
- **Silence is noted, not ended.** A turn with no tool running and nothing from the
  CLI for 5 minutes, or a tool that runs for 15, is recorded once per turn.
  `pea_message` may take its time.
- **Facts, never content.** Not even locally: no tool inputs or outputs, no
  prompts, no texts. The message of an error is kept, except where it could quote
  something private: errors of parsers, the values of a database query, and
  everything from tools and routes that handle logins, cards and details.
- **Recording never gets in the way.** It returns at once, never throws, and a
  failure of its own only goes to the console.

### Sharing them

Off by default. **Settings → Share error reports** turns it on. That makes a random
id for the install; turning it off deletes the id, and the next time makes a new
one. Only what breaks after that moment is sent, to PostHog, as an `$exception`
event over plain HTTPS: an SDK would add facts of its own. The web app never talks
to PostHog. There is no usage tracking.

- **One try each**, 5 seconds, no queue. A repeat within 24 hours is not sent again,
  so the count in a report is 1. At most 30 reports leave in any hour. A report that
  does not get out is not a problem of its own.
- **One way out.** `toSharedReport` builds a report from a list of what is allowed,
  and nothing reaches the sink except through it. The app shows its result under
  each problem, so anybody can see what would be shared.

All that is in a report:

| Field                                                             |                                                                                                |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `kind`, `where`, `source`, `level`, `count`                       | fixed words of our own, and a number                                                           |
| `errorName`                                                       | the class of the error, such as `TypeError`                                                    |
| `message`                                                         | only when it is a fixed sentence of our own, scrubbed all the same; otherwise empty            |
| `frames`                                                          | function, file and line, for files of edamame, its packages and Bun; other frames are left out |
| `edamame`, `bun`, `platform`, `arch`                              | versions, operating system, processor                                                          |
| `context`: `cli`, `cliVersion`, `model`, `turnKind`               | which CLI and model, and chat, routine or pea                                                  |
| `context`: `tool`, `runningTools`                                 | our own tools, `WebSearch` and `WebFetch`; anything else is `other`                            |
| `context`: `code`, `endReason`, `stopReason`, `retryCode`         | the CLI's one-word codes; anything longer is `other`                                           |
| `context`: `lastEvent`                                            | the type of the last event, such as `tool_start`                                               |
| `context`: `httpStatus`, `exitCode`, `retries`, `events`, `steps` | numbers                                                                                        |
| `context`: `durationMs`, `quietMs`, `toolMs`                      | how long                                                                                       |
| `context`: `live`, `hadOutput`, `retryWorked`                     | yes or no                                                                                      |

PostHog also gets the random id, and the name, message and frames once more in the
shape it groups errors by.

Never in a report: texts, prompts, tool inputs or outputs, names or ids of peas,
ids of turns, the user's name or timezone, web addresses, host names, IP addresses,
full paths, settings from the environment, the passcode, anything from logins, cards
or details, what the CLI wrote to its error output, messages of errors that are not
our own words, or the browser's user agent. When it is not clear that a field is
safe, it stays local.

`EDAMAME_TELEMETRY_KEY` names the PostHog project, `EDAMAME_TELEMETRY_HOST` where
it is, and `EDAMAME_TELEMETRY=off` rules sharing out. The key of the releases is
`RELEASE_TELEMETRY_KEY` in `src/env.ts`, empty for now. Without a key the app says
that sharing is not available. A project key can only add events, so it may be
public.

**For whoever runs that project.** Any request shows the sender's IP address to
the server it reaches. The events ask for no profile and no location, but that the
address is not kept is a setting of the project: in PostHog, under **Settings →
Project → General**, set the **IP data capture configuration** to discard client IP
data, and turn off the GeoIP transformation, which runs before the address is
dropped. Do this before a release has a key.

## Sprouting and names

- First run: the server creates one pea automatically.
- A pea created without a name gets one from the model: a realistic human
  first name (varied origins, not already taken), plus a tagline and a
  two-sentence personality. One small JSON-only call. If it fails,
  fall back to a built-in list so sprouting never fails.
- The server picks the look, not the model, which has favourite colours.
  There are twelve colours (`packages/shared/src/avatar-look.ts`), and a new pea
  gets one no other pea has. With none free it gets the middle of the widest gap
  between the others. Its face is the one least like theirs out of 40.
- `POST /api/peas/:id/look` gives a pea another face and colour by the same
  rules. Older peas keep their looks until someone changes them.
- `PUT /api/peas/:id/look` saves a face and hue chosen by hand. Two peas
  can match if you like. Changing just the colour keeps the original seed.
  For a chosen face, `avatarSeed` holds `custom-v1:` followed by the validated
  traits as JSON. The random picker takes both kinds of seed into account.
- The user can rename a pea to anything, any time.
- A freshly sprouted pea sends the first message itself (a short hello in
  character). When a pea sprouts another, both threads get a system note
  ("Mabel sprouted Otis").
- Deleting a pea ("compost") removes its thread, memories and routines; its
  usage history stays.

## Routines

- Stored per pea: cron (with timezone), fixed interval (5 minutes minimum), or
  one-off.
- A scheduler in the server fires due routines; missed runs while the server
  was down fire once on start, not once per missed slot.
- Firing = a system note in the thread ("Routine · Morning briefing") and a
  turn of kind `routine`. If the pea answers `[[silent]]`, no bubble is posted
  and the run is recorded as `silent`.
- Pea replies from a routine raise the unread count like any other message.
- Created by the user in the UI or by the pea with `routine_create`.

## Auth

Single user. A passcode gates everything under `/api` (cookie session,
HttpOnly). `EDAMAME_PASSCODE` sets it; if unset, one is generated on first run,
stored in `data/`, and printed to the console. `EDAMAME_AUTH=off` disables auth
when something else already guards the app. A loopback source address is never
a reason to skip auth: behind `tailscale serve` everything arrives from
loopback. The cookie is `Secure` only when the request came over HTTPS. The
proxy route is exempt from the cookie and guarded as described above.

## Hosting

Made for a small always-on machine at home, with Linux or macOS; it is developed
on a Raspberry Pi with 8 GB, and the macOS side was written without a Mac.
Installing it sets up a service of the user that runs one Bun process bound
to `127.0.0.1`: a systemd user unit (`deploy/edamame.service`) or a LaunchAgent
(`deploy/launchd/edamame.plist`). From there it is
published over HTTPS to a tailnet by `tailscale serve`, put behind another
HTTPS proxy, or, with `deploy.sh --lan`, bound to the local network over plain
HTTP. Releases live in `~/.local/share/edamame/releases`, state in
`~/.local/share/edamame/data`, settings in `~/.local/share/edamame/edamame.env`.

- **Two ways to install.** `deploy/install.sh` gets a release from GitHub, for
  people who only want to use edamame. `deploy/deploy.sh` builds a clone. Both
  make a folder in `releases/` and leave the rest to `deploy/activate.sh`, which
  switches to it, starts the service and publishes it to the tailnet.
- **A release** (`deploy/package.sh`, run by `.github/workflows/release.yml` for a
  tag such as `v0.2.0`) is one archive for every platform, with the web app
  built. `install.sh` adds the Bun it was built with and the server's
  dependencies, both from npm and checked against hashes in the archive. They are
  not in the archive because the Claude Agent SDK may not be passed on.
- **The passcode** is not printed by the scripts, except by `edamame passcode`:
  many people let an AI agent install edamame, and it reads what they print.
- **The scripts** in `deploy/` run on the bash 3.2 and BSD tools of macOS and on
  Linux. Installing checks first and changes nothing when something it cannot do
  without is missing. A missing CLI or Podman is only a warning.
- **`edamame`**, linked into `~/.local/bin`, looks after the installation:
  status, logs, doctor, update, backup, uninstall. `doctor` runs the same checks
  (`deploy/lib/checks.sh`) and those that need a running server.
- **Newer releases** are found by the server (`features/updates`): half a
  minute after it starts and every six hours it asks GitHub for the latest
  release of `EDAMAME_REPO`, a request that says nothing about this install.
  `POST /api/update/check` asks right away, and unlike the others it answers with
  an error when GitHub cannot be asked. `EDAMAME_UPDATE_CHECK=off` stops both.
  What runs is known from the `VERSION` file of a release, or from
  `.deployed-version`, which `deploy.sh` writes with `git describe`; a clone that
  was never deployed is no version at all and is offered nothing. `Bootstrap.update` and the `update.status` event carry the
  `UpdateStatus`: `current`, `latest` (only when newer), `canInstall`, `state`.
- **Updating from the app.** `POST /api/update/install` runs `edamame update`,
  the same command as by hand, and answers at once with `installing`. The
  update restarts the service, and systemd and launchd stop whatever the
  service started, so it runs as a job of its own, with its output in
  `data/update.log`. On Linux that is a transient unit (`systemd-run --user`,
  `edamame-update-<time>`). On a Mac it is a one-shot LaunchAgent,
  `edamame.update`, loaded from a plist in the data folder (in
  `~/Library/LaunchAgents` it would run again at each login). Its
  `run-update.sh` leaves the exit code in `data/update.exit-code`, deletes the
  plist and unloads the job. An update that is still going is waited for, not
  started twice, and one that takes over half an hour is given up. When it goes
  in, the server is restarted on the new release and the page reconnects; when
  it ends and the server is still there, the state is `failed` (or `idle`, when
  there was nothing newer after all) and nothing was changed. Only a release
  that runs as a service can do this (`canInstall`): a clone is pulled and
  built, so there the app shows the command instead. Only our own page may ask
  (`isOwnPage`).
- **A release that does not come up** is taken back: `activate.sh` points
  `current` at the one before, starts that and deletes the new folder. The
  database is not taken back, so a migration has to leave it usable for the
  release before. The server that asked was restarted by then, so the app does
  not say `failed`: it offers the same release again.
- **A LaunchAgent, not a LaunchDaemon.** The Claude CLI keeps its login in the
  Keychain, and Podman's machine belongs to the user: both need the user's
  session. The price is that somebody has to be logged in on the Mac.
- **launchd is not systemd.** It has no environment file and no journal, so
  `deploy/launchd/start-edamame.sh` reads `edamame.env` and writes to
  `~/.local/share/edamame/logs`, starting a new log at 5 MB.
- **The Podman machine** has an agent of its own (`edamame.podman-machine`), which
  starts it at login. launchd kills what a job leaves behind; this one is told
  not to, so the VM outlives it, and restarting edamame never touches the VM. The
  server waits up to three minutes for the VM before it gives up.

## Web app

Dark mode only. It should feel like Messages on an iPhone that happens to be
full of peas: cute, a little playful, never corporate.

- **Phone first**, installable (manifest, icons, `viewport-fit=cover`, safe
  areas, `100dvh`, keyboard-aware composer). From 900px wide, two panes like
  Messages on a Mac: list on the left, thread on the right.
  Wordless buttons keep their accessible names on every device. Their hints
  only appear when the primary pointer can hover.
- **Peas list**: big title, search, a row per pea (avatar, name, last message
  preview, time, unread dot, live "typing…" preview), pinned peas on top,
  compose button sprouts a new pea.
- **Thread**: back chevron, centred avatar and name (tap for the contact
  card), bubbles with tails and grouping, date separators, "Delivered" under
  the last user message, typing bubble with three bouncing peas, composer with
  attach, text field, round send button; stop button while a turn runs.
  User bubbles are edamame green; pea bubbles are dark grey. Light markdown
  in bubbles (bold, italics, links, inline code, code blocks, lists).
- **Attachments** open over the thread with a back arrow and a button to
  save the original. Tap a picture to zoom in or fit it to the screen.
  Text, JSON, chess games (PGN) and HTML files up to 2 MiB get a document
  preview. HTML is a static, sanitised copy in a sandbox with no scripts or
  network access. Files without a preview, such as PDFs and archives,
  download in one tap. On an iPhone or iPad launched from the Home Screen,
  saving a file uses the share sheet so the file cannot replace the chat.
  If sharing is unavailable, you can copy the file link to open in Safari.
- **Activities**: consecutive tool calls collapse into one quiet line between
  bubbles ("ran 3 commands ›", "used the computer ›"); tapping opens a sheet
  with each step, its output and its screenshot. No mention of where it ran.
- **Tapbacks**: long-press or double-tap a bubble. With a mouse, a small button
  comes up beside the bubble under it.
- **Contact card** (sheet): tap the big avatar to edit its look, or use the
  button beside it for a new look at random. The card also has an
  editable name, tagline, personality, purpose, model picker, usage (today /
  7 days / all time), routines (add, edit, toggle, run now), memory (digest, memories with add/edit/pin/delete,
  context meter), family (sprouted by / sprouts), compost.
- **Usage** screen: totals, per-pea bars, daily chart, by model and kind.
- **Settings**: your name, timezone, default model, the health of each CLI, and a
  quiet "Behind the scenes" group: the computer's state, "See the screen",
  and restart. "When something breaks" has the recent problems and the switch
  to share them ([Problems](#problems)).
- **When a screen breaks**, a plain "Something broke" with a reload button takes
  its place, and the server is told.
- **Avatars**: a deterministic, drawn-in-SVG pea character per `avatarSeed` +
  `hue`. Choose a colour, what sits on top, eyes, mouth, cheeks and accessories.
  Fine-tune the tilt and the spacing and height of the eyes. Shuffle tries
  another look. Reset goes back to the saved one. Only Save applies the preview.
- Empty, loading and error states all get the same care and the same voice.
- **Never interrupted, updated when asked.** A service worker
  (`apps/web/service-worker/`, written to `/sw.js` by the build) keeps the
  whole build on the device: the app opens at once, and a page that is open
  keeps every screen it has not loaded yet while the server is replaced under
  it. It never answers for `/api`, `/proxy` or `/health`. A new version
  downloads in the background and waits; the app then shows a small "Update
  ready · Refresh" pill and switches only when that is tapped, or at the next
  launch. Nothing reloads on its own under the user. It looks for a new
  version when the event stream reconnects, when the app comes back to the
  front, and every half hour. The build id is a hash of the build's files, so
  a deploy that does not change the web app prompts nobody. Composer drafts
  are kept in the tab's session storage, so a refresh loses nothing typed.
  While the server is away the event stream retries and, on a cold start, so
  does the first load.
- **Check for updates** in Settings asks at once instead of waiting for the next
  look. It says when there is nothing newer, and opens the same sheet when there is.
- **A newer release** shows as a round button in the bottom right corner of the
  list of peas (`features/updates`), and only then. It opens a sheet with the
  new version, the one that runs, a link to what is new, and **Update**; where
  the server cannot install it (`canInstall`), the command to run instead. A
  pea that is busy is named first, because updating stops it. After an update
  started from this tab, the web app that came with it is taken as soon as the
  server is back, without "Update ready".

## Environment variables (server)

| Var                            | Default                    |                                  |
| ------------------------------ | -------------------------- | -------------------------------- |
| `PORT`                         | 7327                       |                                  |
| `HOST`                         | `127.0.0.1`                | `0.0.0.0` to listen on the LAN   |
| `EDAMAME_DATA_DIR`             | `./data`                   | db, uploads, pea dirs            |
| `EDAMAME_PASSCODE`             | generated                  |                                  |
| `EDAMAME_AUTH`                 | `on`                       | `off` to disable                 |
| `EDAMAME_CLAUDE_BIN`           | `claude` on PATH           |                                  |
| `EDAMAME_CODEX_BIN`            | `codex` on PATH            |                                  |
| `EDAMAME_DEFAULT_MODEL`        | see below                  |                                  |
| `EDAMAME_MAX_PEAS`             | 12                         |                                  |
| `EDAMAME_MAX_CONCURRENT_TURNS` | 2                          |                                  |
| `EDAMAME_ROTATE_AT_TOKENS`     | 100000                     |                                  |
| `EDAMAME_CONTAINER_RUNTIME`    | auto (podman first)        |                                  |
| `EDAMAME_COMPUTER_MEMORY`      | `2g`                       |                                  |
| `EDAMAME_TELEMETRY`            | `on`                       | `off` rules out sharing          |
| `EDAMAME_TELEMETRY_KEY`        | the release's, now empty   | see [Problems](#problems)        |
| `EDAMAME_TELEMETRY_HOST`       | `https://us.i.posthog.com` |                                  |
| `EDAMAME_UPDATE_CHECK`         | `on`                       | `off`: never looks for a release |
| `EDAMAME_REPO`                 | `jeffadev/edamame`         | whose releases count             |

New peas run on the model chosen in Settings, else `EDAMAME_DEFAULT_MODEL`, else
`claude-opus-5-6`. Only when Claude is not signed in and Codex is, that last one
is `gpt-6.2-sol`.
