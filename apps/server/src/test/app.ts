import type { ServerEvent } from "@edamame/shared/events"
import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import type { ThreadItem, ThreadPage } from "@edamame/shared/thread"

import { createApp } from "../app"
import { createDb } from "../db/client"
import { runMigrations } from "../db/migrate"
import { loadConfig } from "../env"
import { createServices } from "../services"
import { createFakeCli } from "./fake-cli"

export const TEST_PASSCODE = "open-sesame"
const WAIT_MS = 3000

// A fresh in-memory database with all migrations applied, per test, and a
// scripted model. Nothing here starts the computer or a real CLI.
export async function createTestApp(env: Record<string, string> = {}) {
  const db = createDb(":memory:")
  await runMigrations(db)
  const config = loadConfig({
    EDAMAME_AUTH: "off",
    EDAMAME_DATA_DIR: "/tmp/edamame-test-no-such-dir",
    ...env,
  })
  const { fake, cli } = createFakeCli()
  const passcode = TEST_PASSCODE
  const services = createServices({
    db,
    config,
    passcode,
    clis: { claude: cli },
  })
  const app = createApp(services)
  const events: ServerEvent[] = []
  services.bus.subscribe((event) => events.push(event))

  async function call(method: string, path: string, body?: unknown) {
    return await app.request(path, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    })
  }

  async function read<T>(path: string) {
    return (await (await call("GET", path)).json()) as T
  }

  async function idle(peaId: string) {
    const deadline = Date.now() + WAIT_MS
    while (Date.now() < deadline) {
      await Bun.sleep(5)
      const pea = await read<Pea>(API.pea(peaId))
      if (pea.status === "idle") {
        return pea
      }
    }
    throw new Error("The pea never went idle")
  }

  return {
    app,
    db,
    services,
    fake,
    events,
    call,
    read,
    idle,

    /** A pea that has said its hello. */
    async sprout(input: Record<string, unknown> = {}) {
      const response = await call("POST", API.peas, input)
      const pea = (await response.json()) as Pea
      await idle(pea.id)
      return pea
    },

    send: (peaId: string, text: string) =>
      call("POST", API.messages(peaId), { text }),

    async items(peaId: string): Promise<ThreadItem[]> {
      return (await read<ThreadPage>(API.thread(peaId))).items
    },
  }
}

/** Compact view of a thread: "user: hi", "pea: hello", "(note)". */
export function outline(items: ThreadItem[]) {
  return items.map((item) => {
    if (item.type === "activity") {
      return `[${item.activity.title}: ${item.activity.status}]`
    }
    const { role, text, status } = item.message
    if (role === "system") {
      return `(${text})`
    }
    return `${role}: ${text}${status === "stopped" ? " <stopped>" : ""}`
  })
}
