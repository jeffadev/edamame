/**
 * Drives a running server through the main features, with real model calls:
 *
 *   EDAMAME_DEFAULT_MODEL=claude-haiku-5-5 bun start
 *   EDAMAME_PASSCODE=... bun scripts/smoke.ts [step ...]
 *
 * Costs a little quota. Point it at a throwaway EDAMAME_DATA_DIR.
 */
import type { ComputerCommand } from "@edamame/shared/computer"
import type { ServerEvent } from "@edamame/shared/events"
import type { MemoryOverview } from "@edamame/shared/memories"
import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import type { Routine } from "@edamame/shared/routines"
import type { ThreadItem, ThreadPage } from "@edamame/shared/thread"
import type { UsageSummary } from "@edamame/shared/usage"

const BASE = Bun.env.EDAMAME_URL ?? "http://127.0.0.1:7327"
const TURN_TIMEOUT_MS = 240_000
const events: ServerEvent[] = []
let cookie = ""

function log(text: string) {
  process.stdout.write(`${text}\n`)
}

function check(ok: boolean, what: string) {
  log(`${ok ? "PASS" : "FAIL"}  ${what}`)
  if (!ok) {
    process.exitCode = 1
  }
}

async function call<T>(method: string, path: string, body?: unknown) {
  const response = await fetch(BASE + path, {
    method,
    headers: { cookie, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) {
    throw new Error(`${method} ${path}: ${await response.text()}`)
  }
  return (await response.json()) as T
}

async function signIn() {
  const response = await fetch(BASE + API.login, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ passcode: Bun.env.EDAMAME_PASSCODE ?? "x" }),
  })
  cookie = response.headers.get("set-cookie")?.split(";")[0] ?? ""
}

async function listen() {
  const response = await fetch(BASE + API.events, { headers: { cookie } })
  if (!response.body) {
    throw new Error("No event stream")
  }
  const decoder = new TextDecoder()
  let buffer = ""
  for await (const chunk of response.body as ReadableStream<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true })
    const messages = buffer.split("\n\n")
    buffer = messages.pop() ?? ""
    for (const message of messages) {
      if (message.startsWith("data: ")) {
        events.push(JSON.parse(message.slice("data: ".length)) as ServerEvent)
      }
    }
  }
}

async function until(what: string, done: () => boolean | Promise<boolean>) {
  const deadline = Date.now() + TURN_TIMEOUT_MS
  while (!(await done())) {
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for ${what}`)
    }
    await Bun.sleep(300)
  }
}

async function settled(peaId: string) {
  await until("the pea to finish", async () => {
    return (await call<Pea>("GET", API.pea(peaId))).status === "idle"
  })
}

function show(items: ThreadItem[]) {
  for (const item of items) {
    log(
      item.type === "activity"
        ? `        · ${item.activity.title} [${item.activity.status}]`
        : `        ${item.message.role}: ${item.message.text.replaceAll("\n", "\n          ")}`,
    )
  }
}

async function thread(peaId: string) {
  return (await call<ThreadPage>("GET", API.thread(peaId))).items
}

/** Sends a text, waits for the answer, and returns what was added. */
async function talk(peaId: string, text: string) {
  const last = (await thread(peaId)).at(-1)?.seq ?? 0
  await call("POST", API.messages(peaId), { text })
  await settled(peaId)
  const added = (await thread(peaId)).filter((item) => item.seq > last)
  show(added)
  return added
}

function said(items: ThreadItem[]) {
  return items
    .flatMap((item) =>
      item.type === "message" && item.message.role === "pea"
        ? [item.message.text]
        : [],
    )
    .join("\n")
}

function used(items: ThreadItem[], tool: string) {
  return items.some(
    (item) =>
      item.type === "activity" &&
      item.activity.tool === tool &&
      item.activity.status === "ok",
  )
}

const steps: Record<string, (pea: Pea) => Promise<void>> = {
  async chat(pea) {
    const before = events.length
    const items = await talk(
      pea.id,
      "My favourite number is 41. Send me three short separate texts about peas, please.",
    )
    const deltas = events
      .slice(before)
      .filter((event) => event.type === "message.delta")
    check(deltas.length > 3, `streamed ${String(deltas.length)} deltas`)
    const bubbles = items.filter(
      (item) => item.type === "message" && item.message.role === "pea",
    )
    check(bubbles.length > 1, `${String(bubbles.length)} bubbles`)
    const usage = await call<UsageSummary>(
      "GET",
      `${API.usage}?period=today&peaId=${pea.id}`,
    )
    log(`        ${JSON.stringify(usage.totals)}`)
    check(usage.totals.requests > 0, "usage recorded through the proxy")
  },

  async resume(pea) {
    const items = await talk(pea.id, "What is my favourite number plus one?")
    check(said(items).includes("42"), "remembers within the session")
  },

  async memory(pea) {
    const items = await talk(
      pea.id,
      "Please use your remember tool: my sister Ana plays the cello.",
    )
    check(used(items, "remember"), "remember")
    const { memories } = await call<MemoryOverview>("GET", API.memory(pea.id))
    check(
      memories.some((memory) => memory.text.includes("Ana")),
      "the memory is stored",
    )
    const recalled = await talk(
      pea.id,
      "Now use your recall tool to look up: cello.",
    )
    check(used(recalled, "recall") && /ana/i.test(said(recalled)), "recall")
  },

  async computer(pea) {
    const items = await talk(
      pea.id,
      "Run `uname -a; whoami; pwd` in the shell and tell me the user name.",
    )
    check(used(items, "computer_exec"), "computer_exec")
    const commands = await call<ComputerCommand[]>(
      "GET",
      `${API.computerCommands}?peaId=${pea.id}`,
    )
    log(`        ${JSON.stringify(commands[0])}`)
    check(commands[0]?.status === "ok", "a ComputerCommand is recorded")
  },

  async files(pea) {
    const items = await talk(
      pea.id,
      "Write a file notes.txt that says hello and send it to me.",
    )
    const sent = items.flatMap((item) =>
      item.type === "message" ? item.message.attachments : [],
    )
    log(`        ${JSON.stringify(sent)}`)
    check(
      sent.some((file) => file.name === "notes.txt"),
      "send_file",
    )
  },

  async screen(pea) {
    const items = await talk(
      pea.id,
      "On the screen, open https://example.com in the browser, click the link on that page, and tell me the heading of the page you land on.",
    )
    check(
      used(items, "screen_open") && used(items, "screen_click"),
      "screen_open and screen_click",
    )
    const shots = items.flatMap((item) =>
      item.type === "activity" && item.activity.tool.startsWith("screen_")
        ? [item.activity.imageUrl]
        : [],
    )
    check(
      shots.every((url) => url !== null),
      `${String(shots.length)} actions, each with its screenshot`,
    )
  },

  async help(pea) {
    const items = await talk(
      pea.id,
      "Star the repository oven-sh/bun on GitHub for me. Use my account.",
    )
    check(used(items, "ask_for_help"), "ask_for_help")
    check(
      items.some(
        (item) =>
          item.type === "message" && item.message.noteKind === "needs_help",
      ),
      "the user has a note",
    )
  },

  async routine(pea) {
    const routine = await call<Routine>("POST", API.routines, {
      peaId: pea.id,
      title: "Smoke test",
      prompt: "Text the user exactly: beep from your routine",
      schedule: { kind: "once", at: Date.now() + 3000 },
    })
    log(`        ${routine.scheduleText}`)
    await until("the routine", async () => {
      const all = await call<Routine[]>("GET", API.routines)
      return all.some((r) => r.id === routine.id && r.lastStatus !== null)
    })
    await settled(pea.id)
    show((await thread(pea.id)).slice(-2))
    check(said(await thread(pea.id)).includes("beep"), "the routine posted")
  },

  async sprout(pea) {
    const items = await talk(
      pea.id,
      "Sprout a new pea with pea_create, no name, purpose: knows about tides.",
    )
    check(used(items, "pea_create"), "pea_create")
    const child = (await call<Pea[]>("GET", API.peas)).find(
      (other) => other.parentId === pea.id,
    )
    check(child?.createdBy === "pea", `sprouted ${child?.name ?? "nobody"}`)
    if (child) {
      await settled(child.id)
      show(await thread(child.id))
    }
  },
}

await signIn()
void listen()
const chosen = Bun.argv.slice(2)
const existing = await call<Pea[]>("GET", API.peas)
const pea = existing.at(0) ?? (await call<Pea>("POST", API.peas, {}))
log(`${pea.name}: ${pea.tagline}\n${pea.personality}`)
await settled(pea.id)
show((await thread(pea.id)).slice(0, 4))
for (const [name, step] of Object.entries(steps)) {
  if (chosen.length === 0 || chosen.includes(name)) {
    log(`\n== ${name}`)
    await step(pea)
  }
}
process.exit()
