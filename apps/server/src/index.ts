import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import { createApp } from "./app"
import { configureDb, createDb } from "./db/client"
import { runMigrations } from "./db/migrate"
import { loadConfig } from "./env"
import { loadPasscode } from "./features/auth/service"
import { createComputerCommandsRepository } from "./features/computer/repository"
import { createScreenSocket } from "./features/computer/screen-socket"
import { watchForCrashes } from "./features/diagnostics/crashes"
import type { Place } from "./features/diagnostics/problem"
import { createProblemsRepository } from "./features/diagnostics/repository"
import { PROMPT_VERSION } from "./features/engine/system-prompt"
import { createThreadRepository } from "./features/thread/repository"
import { errorMessage } from "./lib/text"
import { createServices } from "./services"

/** What stopping waits for problems to be written down. */
const LAST_PROBLEMS_MS = 1000

const config = loadConfig(Bun.env)
// Everything below holds private conversations.
process.umask(0o077)
await mkdir(config.dataDir, { recursive: true })

const db = createDb(`file:${join(config.dataDir, "edamame.db")}`)
await configureDb(db)
await runMigrations(db)
await createThreadRepository(db).closeLeftovers()
await createComputerCommandsRepository(db).tidy()
await createProblemsRepository(db).tidy(Date.now())

const passcode = config.authEnabled ? await loadPasscode(config) : ""
const services = createServices({ db, config, passcode })
watchForCrashes(services.diagnostics)
const app = createApp(services)
const server = Bun.serve({
  hostname: config.host,
  port: config.port,
  fetch: app.fetch,
  websocket: createScreenSocket(services.computer),
})
console.warn(`edamame is listening on ${server.url.href}`)
if (!config.authEnabled) {
  console.warn("Auth is off: anyone who can reach this address is let in")
}

function logFailure(what: string, where: Place) {
  return (error: unknown) => {
    console.error(`${what}:`, errorMessage(error))
    services.diagnostics.report({ kind: "internal_error", where, error })
  }
}

services.computer.warmUp()
services.clis.health().catch(logFailure("CLI check", "startup.clis"))
services.settings
  .adoptPromptVersion(PROMPT_VERSION)
  .catch(logFailure("Prompt rules", "startup.prompts"))
  .then(() => services.engine.resume())
  .catch(logFailure("Resuming turns", "startup.resume"))
services.peas
  .ensureFirstPea()
  .catch(logFailure("First pea", "startup.first_pea"))
services.routines.start()
services.updates.start()

let stopping = false
async function shutDown() {
  if (stopping) {
    return
  }
  stopping = true
  services.routines.stop()
  services.updates.stop()
  // Open bubbles are saved as stopped before the process goes away.
  await services.engine.shutDown()
  await server.stop(true)
  await Promise.race([
    services.diagnostics.flush(),
    Bun.sleep(LAST_PROBLEMS_MS),
  ])
  process.exit(0)
}
process.on("SIGTERM", () => void shutDown())
process.on("SIGINT", () => void shutDown())
