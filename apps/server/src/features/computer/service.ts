import { posix } from "node:path"

import type { ComputerCommand, ComputerStatus } from "@edamame/shared/computer"

import type { Config } from "../../env"
import { AppError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import { errorMessage, trimMiddle } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { PeaRow } from "../peas/table"
import { COMPUTER_CONTAINER, createContainer } from "./container"
import { execInComputer, type ExecResult, statusOf } from "./exec"
import { type DetailsEntry, fillDetailsForm } from "./fill-details"
import { ComputerUnavailableError, createComputerLifecycle } from "./lifecycle"
import {
  type CardEntry,
  type FocusedPage,
  type LoginEntry,
  readFocusedPage,
  readPageSays,
  typeCardField,
  typeLoginField,
} from "./login-field"
import { getPagePictures, type PageWithPicture } from "./page-pictures"
import type { ComputerCommandsRepository } from "./repository"
import { findRuntime, runRuntime, type RuntimeName } from "./runtime"
import {
  type HiddenTexts,
  openScreenStream,
  runScreenAction,
  type ScreenAction,
} from "./screen"
import { createScreenLease } from "./screen-lease"

const PREVIEW_CHARS = 4000
const TRANSFER_TIMEOUT_MS = 120_000
const UPLOADS_DIR = "/shared/uploads"
const UNSAFE_PATH_PATTERN = /[^\p{L}\p{N}._-]+/gu
const WRITE_SCRIPT = 'mkdir -p -- "$(dirname -- "$1")" && cat > "$1"'
const READ_SCRIPT =
  '[ -f "$1" ] || { echo "no such file: $1" >&2; exit 1; }; [ "$(stat -c %s -- "$1")" -le "$2" ] || { echo "that file is too big" >&2; exit 1; }; cat -- "$1"'

export type ComputerUser = Pick<PeaRow, "id" | "name" | "hue" | "slug">

export interface ComputerDeps {
  config: Config
  commands: ComputerCommandsRepository
  bus: EventBus
  report: ReportProblem
}

export function computerHome(pea: Pick<PeaRow, "slug">) {
  return `/peas/${pea.slug}`
}

/** Where an upload shows up on the computer. */
export function computerUploadPath(file: { id: string; name: string }) {
  const name = file.name.replace(UNSAFE_PATH_PATTERN, "_")
  return `${UPLOADS_DIR}/${file.id.slice(-8)}-${name}`
}

export function createComputerService({
  config,
  commands,
  bus,
  report,
}: ComputerDeps) {
  const runtime = findRuntime(config.containerRuntime)
  const container =
    runtime &&
    createContainer(runtime, {
      memory: config.computerMemory,
      serverPort: config.port,
      ownScope: config.isSystemdService,
    })
  const lifecycle = createComputerLifecycle(runtime, container, bus, report)
  const lease = createScreenLease((peaId) => {
    lifecycle.setScreenUser(peaId)
  })
  let takingScreenshot: Promise<Uint8Array> | null = null
  /** Uploads waiting for the computer to be up, by path on the computer. */
  const waitingUploads = new Map<string, string>()

  /** For people looking on: never starts the computer. */
  function runtimeWithScreen() {
    if (!runtime || !lifecycle.current().screen) {
      throw new ComputerUnavailableError("The screen is not up")
    }
    return runtime
  }

  async function transfer(args: string[], script: string, stdin?: Uint8Array) {
    if (!runtime) {
      throw new ComputerUnavailableError("There is no container runtime")
    }
    const result = await runRuntime(
      runtime,
      [
        "exec",
        "-i",
        ...["--user", "pea"],
        ...[COMPUTER_CONTAINER, "sh", "-c", script, "sh"],
        ...args,
      ],
      { timeoutMs: TRANSFER_TIMEOUT_MS, ...(stdin ? { stdin } : {}) },
    )
    if (!result.ok) {
      throw new AppError(
        422,
        "COMPUTER_FILE",
        result.stderr || "Transfer failed",
      )
    }
    return result.stdout
  }

  async function ready() {
    await lifecycle.ready()
    for (const [computerPath, hostPath] of waitingUploads) {
      await transfer(
        [computerPath],
        WRITE_SCRIPT,
        await Bun.file(hostPath).bytes(),
      )
      waitingUploads.delete(computerPath)
    }
  }

  /** Runs something on the screen as the one pea that may use it now. */
  async function onScreen<Result>(
    pea: ComputerUser,
    turnId: string,
    run: (runtime: RuntimeName) => Promise<Result>,
  ) {
    await ready()
    if (!runtime) {
      throw new ComputerUnavailableError("There is no container runtime")
    }
    return await lease.use({ peaId: pea.id, name: pea.name, turnId }, () =>
      run(runtime),
    )
  }

  function resolvePath(pea: ComputerUser, path: string) {
    const home = computerHome(pea)
    return posix.resolve(home, path.replace(/^~(?=\/|$)/, home))
  }

  return {
    ready,
    resolvePath,

    status(): ComputerStatus {
      return lifecycle.current()
    },

    /** Never blocks: progress and trouble show up in the computer's status. */
    warmUp() {
      ready().catch((error: unknown) => {
        console.error("The computer is not available:", errorMessage(error))
        report({ kind: "internal_error", where: "computer.start", error })
      })
    },

    restart(): ComputerStatus {
      lifecycle.restart().catch((error: unknown) => {
        console.error("Could not restart the computer:", errorMessage(error))
        report({ kind: "internal_error", where: "computer.restart", error })
      })
      return { ...lifecycle.current(), state: "starting" }
    },

    queueUpload(computerPath: string, hostPath: string) {
      waitingUploads.set(computerPath, hostPath)
    },

    listCommands(peaId: string | undefined, limit: number) {
      return commands.list(peaId, limit)
    },

    /** Runs a shell command as a pea and records it for the record. */
    async exec(
      pea: ComputerUser,
      command: string,
      options: { cwd?: string; timeoutSeconds: number; signal: AbortSignal },
    ): Promise<ExecResult> {
      await ready()
      if (!runtime) {
        throw new ComputerUnavailableError("There is no container runtime")
      }
      const home = computerHome(pea)
      const cwd = resolvePath(pea, options.cwd ?? home)
      const entry: ComputerCommand = {
        id: newId(),
        peaId: pea.id,
        peaName: pea.name,
        hue: pea.hue,
        command,
        cwd,
        status: "running",
        exitCode: null,
        durationMs: null,
        outputPreview: "",
        startedAt: Date.now(),
      }
      await commands.insert(entry)
      bus.publish({ type: "computer.command", command: entry })

      async function finish(change: Partial<ComputerCommand>) {
        const durationMs = Date.now() - entry.startedAt
        const ended: ComputerCommand = { ...entry, ...change, durationMs }
        await commands.finish(ended)
        bus.publish({ type: "computer.command", command: ended })
      }
      try {
        const result = await execInComputer(runtime, {
          command,
          cwd,
          home,
          timeoutSeconds: options.timeoutSeconds,
          env: { PEA_NAME: pea.name },
          signal: options.signal,
        })
        await finish({
          status: statusOf(result),
          exitCode: result.exitCode,
          outputPreview: trimMiddle(result.output, PREVIEW_CHARS),
        })
        return result
      } catch (error) {
        await finish({ status: "error", outputPreview: errorMessage(error) })
        throw error
      }
    },

    /**
     * Does one thing on the screen as a pea. Returns a PNG of the result, for
     * the model: without what logins put on the screen.
     */
    async screenAction(
      pea: ComputerUser,
      turnId: string,
      action: ScreenAction,
      hide: HiddenTexts,
    ): Promise<Uint8Array> {
      return await onScreen(pea, turnId, (available) =>
        runScreenAction(available, action, hide),
      )
    },

    /**
     * The main picture of each page, or null. Leaves the screen alone, so it
     * needs no turn with it.
     */
    async pagePictures(pages: PageWithPicture[]) {
      await ready()
      if (!runtime) {
        throw new ComputerUnavailableError("There is no container runtime")
      }
      return await getPagePictures(runtime, pages)
    },

    /** Which site is in front, and what kind of box has the keyboard. */
    async focusedPage(pea: ComputerUser, turnId: string): Promise<FocusedPage> {
      return await onScreen(pea, turnId, readFocusedPage)
    },

    /** Types part of a login. Deliberately leaves no record of any kind. */
    async typeLogin(
      pea: ComputerUser,
      turnId: string,
      entry: LoginEntry,
    ): Promise<void> {
      await onScreen(pea, turnId, (available) =>
        typeLoginField(available, entry),
      )
    },

    /** Types part of a card. Deliberately leaves no record of any kind. */
    async typeCard(
      pea: ComputerUser,
      turnId: string,
      entry: CardEntry,
    ): Promise<void> {
      await onScreen(pea, turnId, (available) =>
        typeCardField(available, entry),
      )
    },

    /** Fills in a form. Deliberately leaves no record of any kind. */
    async fillDetails(pea: ComputerUser, turnId: string, entry: DetailsEntry) {
      return await onScreen(pea, turnId, (available) =>
        fillDetailsForm(available, entry),
      )
    },

    async pageSays(
      pea: ComputerUser,
      turnId: string,
      site: string,
      text: string,
    ): Promise<boolean> {
      return await onScreen(pea, turnId, (available) =>
        readPageSays(available, site, text),
      )
    },

    /** The pea asked the user for a step on the screen: it stays theirs. */
    keepScreenForHelp(pea: ComputerUser, turnId: string) {
      lease.keepForHelp({ peaId: pea.id, name: pea.name, turnId })
    },

    /** Call when a pea is composted, even one waiting for help. */
    forgetPea(peaId: string) {
      lease.drop(peaId)
    },

    /** Call when a turn ends: the next pea may have the screen. */
    releaseScreen(peaId: string, turnId: string) {
      lease.release({ peaId, turnId })
    },

    /** The desktop as it is now, for the user only. Everyone asking at once gets the same one. */
    async screenshot(): Promise<Uint8Array> {
      const available = runtimeWithScreen()
      takingScreenshot ??= runScreenAction(available, { do: "look" }).finally(
        () => {
          takingScreenshot = null
        },
      )
      return await takingScreenshot
    },

    /** Throws when there is nothing to look at. */
    requireScreen() {
      runtimeWithScreen()
    },

    /** The live view: a VNC byte stream, for as long as it is kept open. */
    openScreen(
      onData: (chunk: Uint8Array) => Promise<void>,
      onEnd: () => void,
    ) {
      return openScreenStream(runtimeWithScreen(), onData, onEnd)
    },

    async writeFile(path: string, data: Uint8Array) {
      await ready()
      await transfer([path], WRITE_SCRIPT, data)
    },

    async readFile(path: string, maxBytes: number) {
      await ready()
      return await transfer([path, String(maxBytes)], READ_SCRIPT)
    },
  }
}

export type ComputerService = ReturnType<typeof createComputerService>
