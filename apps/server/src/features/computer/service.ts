import { posix } from "node:path"

import type { ComputerCommand, ComputerStatus } from "@edamame/shared/computer"

import type { Config } from "../../env"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import { errorMessage, trimMiddle } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { PeaRow } from "../peas/table"
import { createContainer } from "./container"
import { execInComputer, type ExecResult, statusOf } from "./exec"
import { createComputerFiles } from "./files"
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
import { findRuntime, type RuntimeName } from "./runtime"
import {
  closeWindowOf,
  type HiddenTexts,
  runScreenAction,
  type ScreenAction,
  type ScreenPlace,
  type ScreenResult,
} from "./screen"
import { createScreenUsers } from "./screen-users"
import { createScreenViews } from "./screen-views"

const PREVIEW_CHARS = 4000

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
  const users = createScreenUsers((peaIds) => {
    lifecycle.setScreenUsers(peaIds)
  })
  /** Where each pea worked last. The browser when it is not in here. */
  const places = new Map<string, ScreenPlace>()
  const views = createScreenViews({
    runtime: () => (lifecycle.current().screen ? runtime : null),
    users,
    placeOf,
  })
  let takingScreenshot: Promise<Uint8Array> | null = null
  const files = createComputerFiles(runtime)

  /** For people looking on: never starts the computer. */
  function runtimeWithScreen() {
    if (!runtime || !lifecycle.current().screen) {
      throw new ComputerUnavailableError("The screen is not up")
    }
    return runtime
  }

  async function ready() {
    await lifecycle.ready()
    await files.sendWaiting()
  }

  function placeOf(peaId: string) {
    return places.get(peaId) ?? "browser"
  }

  /** Runs something on the screen as a pea, in its turn where there is one. */
  async function onScreen<Result>(
    pea: ComputerUser,
    turnId: string,
    place: ScreenPlace,
    run: (runtime: RuntimeName) => Promise<Result>,
  ) {
    await ready()
    if (!runtime) {
      throw new ComputerUnavailableError("There is no container runtime")
    }
    const user = { peaId: pea.id, name: pea.name, turnId }
    return await users.use(user, place, () => run(runtime))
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
      files.queue(computerPath, hostPath)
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
     * Does one thing on the screen as a pea. What it returns is for the model:
     * without what logins put on the screen.
     */
    async screenAction(
      pea: ComputerUser,
      turnId: string,
      action: ScreenAction,
      hide: HiddenTexts,
    ): Promise<ScreenResult> {
      const before = placeOf(pea.id)
      let place = before
      if (action.do === "open") {
        place = action.app === "browser" ? "browser" : "desktop"
      }
      const result = await onScreen(pea, turnId, place, (available) =>
        runScreenAction(
          available,
          { id: pea.id, place, active: users.current() },
          action,
          hide,
        ),
      )
      places.set(pea.id, place)
      if (place !== before) {
        views.moved(pea.id)
      }
      return result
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
      return await onScreen(pea, turnId, "browser", (available) =>
        readFocusedPage(available, pea.id),
      )
    },

    /** Types part of a login. Deliberately leaves no record of any kind. */
    async typeLogin(
      pea: ComputerUser,
      turnId: string,
      entry: LoginEntry,
    ): Promise<void> {
      await onScreen(pea, turnId, "browser", (available) =>
        typeLoginField(available, pea.id, entry),
      )
    },

    /** Types part of a card. Deliberately leaves no record of any kind. */
    async typeCard(
      pea: ComputerUser,
      turnId: string,
      entry: CardEntry,
    ): Promise<void> {
      await onScreen(pea, turnId, "browser", (available) =>
        typeCardField(available, pea.id, entry),
      )
    },

    /** Fills in a form. Deliberately leaves no record of any kind. */
    async fillDetails(pea: ComputerUser, turnId: string, entry: DetailsEntry) {
      return await onScreen(pea, turnId, "browser", (available) =>
        fillDetailsForm(available, pea.id, entry),
      )
    },

    async pageSays(
      pea: ComputerUser,
      turnId: string,
      site: string,
      text: string,
    ): Promise<boolean> {
      return await onScreen(pea, turnId, "browser", (available) =>
        readPageSays(available, pea.id, site, text),
      )
    },

    /** The pea asked the user for a step on the screen: it stays as it is. */
    keepScreenForHelp(pea: ComputerUser, turnId: string) {
      const user = { peaId: pea.id, name: pea.name, turnId }
      users.keepForHelp(user, placeOf(pea.id))
    },

    /** Call when a pea is composted, even one waiting for help. */
    forgetPea(peaId: string) {
      users.drop(peaId)
      places.delete(peaId)
      if (runtime && lifecycle.current().screen) {
        closeWindowOf(runtime, peaId).catch((error: unknown) => {
          console.error("Could not close a window:", errorMessage(error))
        })
      }
    },

    /** Call when a turn ends. */
    releaseScreen(peaId: string, turnId: string) {
      users.release({ peaId, turnId })
    },

    /** The desktop as it is now, for the user only. Everyone asking at once gets the same one. */
    async screenshot(): Promise<Uint8Array> {
      const available = runtimeWithScreen()
      takingScreenshot ??= runScreenAction(available, null, { do: "look" })
        .then(({ picture }) => {
          if (!picture) {
            throw new ComputerUnavailableError("The screen is not up")
          }
          return picture
        })
        .finally(() => {
          takingScreenshot = null
        })
      return await takingScreenshot
    },

    /** Throws when there is nothing to look at. */
    requireScreen() {
      runtimeWithScreen()
    },

    /**
     * The live view: a VNC byte stream, for as long as it is kept open. With a
     * pea, that one's window comes to the front and stays there.
     */
    openScreen(
      peaId: string | null,
      onData: (chunk: Uint8Array) => Promise<void>,
      onEnd: () => void,
    ) {
      return views.open(runtimeWithScreen(), peaId, onData, onEnd)
    },

    async writeFile(path: string, data: Uint8Array) {
      await ready()
      await files.write(path, data)
    },

    async readFile(path: string, maxBytes: number) {
      await ready()
      return await files.read(path, maxBytes)
    },
  }
}

export type ComputerService = ReturnType<typeof createComputerService>
