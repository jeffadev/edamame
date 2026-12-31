import type { ComputerStatus } from "@edamame/shared/computer"

import { AppError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { clip, errorMessage } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { Container } from "./container"
import { COMPUTER_IMAGE } from "./container"
import { RUNTIME_IN_VM, type RuntimeName } from "./runtime"
import { SCREEN } from "./screen-size"

const STATS_FRESH_MS = 10_000
/** How long a tool call waits before telling the pea to come back later. */
const READY_WAIT_MS = 45_000
const DETAIL_LENGTH = 160
/** After a login on a Mac, Podman's VM needs a while to boot. */
const VM_TRIES = 60
const VM_RETRY_MS = 3000

export class ComputerUnavailableError extends AppError {
  constructor(message: string) {
    super(503, "COMPUTER_UNAVAILABLE", message)
  }
}

function initialStatus(runtime: RuntimeName | null): ComputerStatus {
  return {
    state: runtime ? "missing" : "error",
    detail: runtime ? null : "Install podman to give the peas a computer.",
    runtime,
    image: runtime ? COMPUTER_IMAGE : null,
    startedAt: null,
    memoryBytes: null,
    memoryLimitBytes: null,
    cpuPercent: null,
    screen: null,
    screenUserPeaId: null,
    screenUserPeaIds: [],
  }
}

/** Gets the shared container running, on demand, one attempt at a time. */
export function createComputerLifecycle(
  runtime: RuntimeName | null,
  container: Container | null,
  bus: EventBus,
  report: ReportProblem,
) {
  let status = initialStatus(runtime)
  let bringingUp: Promise<void> | null = null
  let measuring: Promise<void> | null = null
  let measuredAt = 0
  let watchingScreen = false
  /** Start time of the container run whose firewall we have loaded. */
  let securedRun: number | null = null

  function set(change: Partial<ComputerStatus>) {
    const next = { ...status, ...change }
    if (JSON.stringify(next) !== JSON.stringify(status)) {
      status = next
      bus.publish({ type: "computer.status", computer: status })
    }
  }

  /** The shell works without the desktop, so nothing waits for this. */
  function watchScreen(box: Container) {
    if (status.screen || watchingScreen) {
      return
    }
    watchingScreen = true
    const run = securedRun
    box
      .waitForScreen()
      .then((up) => {
        if (up && run === securedRun && status.state === "running") {
          set({ screen: SCREEN })
        }
      })
      .catch(() => undefined)
      .finally(() => {
        watchingScreen = false
      })
  }

  /** Without this, a VM that is off looks like a container that is missing. */
  async function waitForVm(box: Container) {
    for (let tries = 0; tries < VM_TRIES; tries += 1) {
      if (await box.isReachable()) {
        return
      }
      set({
        state: "starting",
        detail: "Waiting for the Podman machine",
        screen: null,
      })
      await Bun.sleep(VM_RETRY_MS)
    }
    throw new Error(
      "The Podman machine is not running. On the Mac, run `podman machine start`.",
    )
  }

  async function bringUp(box: Container) {
    let found = await box.inspect()
    if (found?.running && found.startedAt === securedRun) {
      set({ state: "running", detail: null, startedAt: found.startedAt })
      watchScreen(box)
      return
    }
    if (RUNTIME_IN_VM && !found) {
      await waitForVm(box)
      found = await box.inspect()
    }
    if (!(await box.hasCurrentImage())) {
      set({ state: "building", detail: "Getting ready to build", screen: null })
      await box.build((step) => {
        set({ detail: clip(step, DETAIL_LENGTH) })
      })
      if (found) {
        await box.remove()
        found = null
      }
    }
    if (found?.running && !(await box.hasNetwork())) {
      // Left over from before we restarted, with its network helper gone.
      set({ state: "starting", detail: "Getting back online", screen: null })
      await box.stop()
      found = { ...found, running: false }
    }
    if (!found) {
      set({ state: "starting", detail: "Creating the box" })
      await box.create()
    }
    if (!found?.running) {
      set({ state: "starting", detail: null, screen: null })
      await box.start()
    }
    try {
      await box.applyFirewall()
    } catch (error) {
      // Better no computer than one that can reach the host.
      await box.stop()
      throw error
    }
    found = await box.inspect()
    securedRun = found?.startedAt ?? null
    set({ state: "running", detail: null, startedAt: securedRun })
    watchScreen(box)
  }

  function ensure(): Promise<void> {
    if (!container) {
      return Promise.reject(
        new ComputerUnavailableError(
          "There is no container runtime on this machine",
        ),
      )
    }
    bringingUp ??= bringUp(container)
      .catch((error: unknown) => {
        const detail = clip(errorMessage(error), DETAIL_LENGTH)
        set({ state: "error", detail, screen: null })
        throw new ComputerUnavailableError(detail)
      })
      .finally(() => {
        bringingUp = null
      })
    return bringingUp
  }

  async function measure(box: Container) {
    if (bringingUp) {
      return
    }
    const found = await box.inspect()
    // A restart may have begun while we were looking: leave its state alone.
    if (bringingUp as Promise<void> | null) {
      return
    }
    if (!found?.running) {
      const state = found ? "stopped" : "missing"
      if (status.state !== "error") {
        set({
          state,
          startedAt: null,
          cpuPercent: null,
          memoryBytes: null,
          screen: null,
        })
      }
      return
    }
    set({ ...(await box.stats()), startedAt: found.startedAt })
    if (status.state === "running") {
      watchScreen(box)
    }
  }

  return {
    ensure,

    setScreenUsers(screenUserPeaIds: string[]) {
      set({
        screenUserPeaIds,
        screenUserPeaId: screenUserPeaIds.at(-1) ?? null,
      })
    },

    /** Like `ensure`, but gives up waiting (not trying) after a while. */
    async ready() {
      let timer: ReturnType<typeof setTimeout> | undefined
      const tooSlow = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new ComputerUnavailableError(
              `The computer is not ready yet (${status.state}${status.detail ? `: ${status.detail}` : ""}). Try again in a few minutes.`,
            ),
          )
        }, READY_WAIT_MS)
      })
      try {
        await Promise.race([ensure(), tooSlow])
      } finally {
        clearTimeout(timer)
      }
    },

    /** Answers at once; fresher numbers follow as a `computer.status` event. */
    current(): ComputerStatus {
      if (container && !measuring && Date.now() - measuredAt > STATS_FRESH_MS) {
        measuring = measure(container)
          .catch((error: unknown) => {
            console.error(
              "Could not measure the computer:",
              errorMessage(error),
            )
            const where = "computer.measure"
            report({ kind: "internal_error", where, error })
          })
          .finally(() => {
            measuredAt = Date.now()
            measuring = null
          })
      }
      return status
    },

    async restart() {
      await bringingUp?.catch(() => undefined)
      set({ state: "starting", detail: "Restarting", screen: null })
      await container?.stop()
      securedRun = null
      await ensure()
    },
  }
}

export type ComputerLifecycle = ReturnType<typeof createComputerLifecycle>
