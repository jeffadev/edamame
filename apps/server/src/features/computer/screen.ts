import { z } from "zod"

import { AppError } from "../../lib/errors"
import { COMPUTER_CONTAINER } from "./container"
import { ComputerUnavailableError } from "./lifecycle"
import { runRuntime, type RuntimeName, spawnRuntime } from "./runtime"

const ACTION_TIMEOUT_MS = 90_000
const LOOK_TIMEOUT_MS = 15_000

export const SCREEN_BUTTONS = ["left", "right", "middle"] as const
export const SCROLL_DIRECTIONS = ["up", "down", "left", "right"] as const

/**
 * Where a pea works: in its own window of the browser, which many can do at
 * once, or on the desktop with the one mouse and keyboard there is.
 */
export type ScreenPlace = "browser" | "desktop"

export type ScreenAction =
  | { do: "look" }
  | {
      do: "open"
      app: string
      target?: string | undefined
      new_tab?: boolean | undefined
      cwd: string
    }
  | {
      do: "click"
      x: number
      y: number
      button?: (typeof SCREEN_BUTTONS)[number] | undefined
      double?: boolean | undefined
    }
  | { do: "type"; text: string }
  | { do: "key"; keys: string }
  | {
      do: "scroll"
      x: number
      y: number
      direction: (typeof SCROLL_DIRECTIONS)[number]
      amount: number
    }
  | {
      do: "drag"
      from_x: number
      from_y: number
      to_x: number
      to_y: number
    }

export interface PeaOnScreen {
  id: string
  place: ScreenPlace
  /** Peas at work in the browser, whose windows must stay open. */
  active: string[]
}

export interface ScreenResult {
  /** A PNG. Null while a page waits for an answer to a dialog. */
  picture: Uint8Array | null
  /** What the picture does not show, for the pea. Can be empty. */
  note: string
}

const resultSchema = z.object({
  picture: z.string().nullable(),
  note: z.string(),
})

/** Texts that must not be readable in a picture, by the site they are on. */
export type HiddenTexts = Record<string, string[]>

function runScreen(runtime: RuntimeName, request: object, timeoutMs: number) {
  return runRuntime(
    runtime,
    ["exec", "-i", "--user", "pea", COMPUTER_CONTAINER, "screen"],
    { stdin: JSON.stringify(request), timeoutMs },
  )
}

/** Without a pea it is about the desktop as a whole. */
function whoseScreen(pea: PeaOnScreen | null) {
  return pea
    ? { pea: pea.id, on: pea.place, active: pea.active }
    : { on: "desktop" }
}

/**
 * Does one thing and returns what it looks like after. With `hide`, even an
 * empty one, the picture is fit for a model: login boxes show dots and those
 * texts are covered, or there is no picture. Without, it is for the user.
 */
export async function runScreenAction(
  runtime: RuntimeName,
  pea: PeaOnScreen | null,
  action: ScreenAction,
  hide?: HiddenTexts,
): Promise<ScreenResult> {
  const result = await runScreen(
    runtime,
    { ...action, ...whoseScreen(pea), hide },
    action.do === "look" ? LOOK_TIMEOUT_MS : ACTION_TIMEOUT_MS,
  )
  if (!result.ok || result.stdout.byteLength === 0) {
    const reason = result.stderr.split("\n").at(-1)
    throw action.do === "look" && !pea
      ? new ComputerUnavailableError(reason ?? "The screen is not up")
      : new AppError(422, "SCREEN_ACTION", reason ?? "That did not work")
  }
  const { picture, note } = resultSchema.parse(
    JSON.parse(new TextDecoder().decode(result.stdout)),
  )
  return {
    picture: picture === null ? null : Uint8Array.fromBase64(picture),
    note,
  }
}

/** Puts a pea's window in front for the user, and keeps it there. Null: nobody's. */
export async function showOnScreen(
  runtime: RuntimeName,
  pea: Pick<PeaOnScreen, "id" | "place"> | null,
) {
  const inBrowser = pea?.place === "browser" ? pea.id : null
  await runScreen(
    runtime,
    { do: "show", on: "browser", pea: inBrowser },
    LOOK_TIMEOUT_MS,
  )
  if (pea?.place === "desktop") {
    const request = { do: "show", on: "desktop", pea: pea.id }
    await runScreen(runtime, request, LOOK_TIMEOUT_MS)
  }
}

/** Closes the browser window of a pea that is gone. */
export async function closeWindowOf(runtime: RuntimeName, peaId: string) {
  const request = { do: "close", on: "browser", pea: peaId }
  await runScreen(runtime, request, LOOK_TIMEOUT_MS)
}

/** What the live view is connected to: one VNC client inside the container. */
export function openScreenStream(
  runtime: RuntimeName,
  onData: (chunk: Uint8Array) => Promise<void>,
  onEnd: () => void,
) {
  const child = spawnRuntime(runtime, [
    ...["exec", "-i", "--user", "pea"],
    ...[COMPUTER_CONTAINER, "screen-stream"],
  ])
  async function pump() {
    try {
      for await (const chunk of child.stdout) {
        // Not reading on is what slows the display down for a slow viewer.
        await onData(chunk)
      }
    } finally {
      onEnd()
    }
  }
  pump().catch(() => undefined)
  // Drained so that a chatty error cannot fill the pipe.
  new Response(child.stderr).text().catch(() => undefined)
  return {
    write(data: Uint8Array) {
      void child.stdin.write(data)
      void child.stdin.flush()
    },
    close() {
      // Ends socat inside the container; the kill is for a stuck client.
      void child.stdin.end()
      setTimeout(() => {
        child.kill("SIGKILL")
      }, 2000)
    },
  }
}

export type ScreenStream = ReturnType<typeof openScreenStream>
