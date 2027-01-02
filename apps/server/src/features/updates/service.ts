import {
  type Release,
  UPDATE_COMMAND,
  type UpdateState,
  type UpdateStatus,
} from "@edamame/shared/updates"

import { AppError, ConflictError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { errorMessage } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { RunUpdate } from "./installer"
import type { FindLatest } from "./lookup"
import { type Installed, isNewer } from "./version"

/** After the start, once the things people wait for are up. */
const FIRST_LOOK_MS = 30_000
const LOOK_EVERY_MS = 6 * 60 * 60_000

export interface UpdateDeps {
  /** Null: nobody can tell which edamame this is, so nothing is newer. */
  installed: Installed | null
  /** Null: this install does not look. */
  findLatest: FindLatest | null
  /** Null: the user has to run the command. */
  runUpdate: RunUpdate | null
  bus: EventBus
  report: ReportProblem
}

/** Knows whether there is a newer release, and installs it when asked. */
export function createUpdateService(deps: UpdateDeps) {
  const { installed, findLatest, bus, report } = deps
  // Only a release is replaced by the next one. A clone is pulled and built.
  const runUpdate = installed?.isRelease ? deps.runUpdate : null
  let latest: Release | null = null
  let state: UpdateState = "idle"
  let timers: Timer[] = []

  function status(): UpdateStatus {
    return {
      current: installed?.version ?? null,
      latest,
      canInstall: runUpdate !== null,
      state,
    }
  }

  function announce() {
    bus.publish({ type: "update.status", update: status() })
  }

  async function compare(find: FindLatest, { version }: Installed) {
    const found = await find()
    const newer = found && isNewer(found.version, version) ? found : null
    if (newer?.version !== latest?.version) {
      latest = newer
      announce()
    }
  }

  function warn(error: unknown) {
    console.warn("Could not look for a newer edamame:", errorMessage(error))
  }

  /** Never throws: being offline is no problem, the next look finds it. */
  async function look() {
    if (!findLatest || !installed) {
      return
    }
    try {
      await compare(findLatest, installed)
    } catch (error) {
      warn(error)
    }
  }

  async function install(run: RunUpdate) {
    const where = "updates.install"
    try {
      const exitCode = await run()
      // Still here, so no release went in: that would have restarted us.
      if (exitCode === 0) {
        state = "idle"
        await look()
      } else {
        state = "failed"
        const ownMessage = "The update did not go in"
        const context = { exitCode }
        report({ kind: "internal_error", where, ownMessage, context })
      }
    } catch (error) {
      state = "failed"
      report({ kind: "internal_error", where, error })
    }
    announce()
  }

  return {
    status,
    look,

    /** Looks now because somebody asked, so it says when it cannot. */
    async check(): Promise<UpdateStatus> {
      if (!findLatest) {
        throw new ConflictError("Looking for updates is turned off here")
      }
      if (!installed) {
        throw new ConflictError("This edamame does not know its own version")
      }
      try {
        await compare(findLatest, installed)
      } catch (error) {
        warn(error)
        throw new AppError(
          502,
          "BAD_GATEWAY",
          "GitHub did not say whether there is an update. Try again later.",
        )
      }
      return status()
    },

    start() {
      if (!findLatest || !installed || timers.length > 0) {
        return
      }
      const first = setTimeout(() => void look(), FIRST_LOOK_MS)
      const later = setInterval(() => void look(), LOOK_EVERY_MS)
      timers = [first, later]
      for (const timer of timers) {
        timer.unref()
      }
    },

    stop() {
      for (const timer of timers) {
        clearTimeout(timer)
      }
      timers = []
    },

    /** Starts it and returns at once. Asked twice, it is still one update. */
    install(): UpdateStatus {
      if (!runUpdate) {
        throw new ConflictError(
          `This edamame cannot update itself. Run "${UPDATE_COMMAND}" on its computer.`,
        )
      }
      if (!latest) {
        throw new ConflictError("This is the latest edamame already")
      }
      if (state !== "installing") {
        state = "installing"
        announce()
        void install(runUpdate)
      }
      return status()
    },
  }
}

export type UpdateService = ReturnType<typeof createUpdateService>
