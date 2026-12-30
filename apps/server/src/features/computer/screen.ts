import { AppError } from "../../lib/errors"
import { COMPUTER_CONTAINER } from "./container"
import { ComputerUnavailableError } from "./lifecycle"
import { runRuntime, type RuntimeName, spawnRuntime } from "./runtime"

const ACTION_TIMEOUT_MS = 90_000
const LOOK_TIMEOUT_MS = 15_000

export const SCREEN_BUTTONS = ["left", "right", "middle"] as const
export const SCROLL_DIRECTIONS = ["up", "down", "left", "right"] as const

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

/** Texts that must not be readable in a picture, by the site they are on. */
export type HiddenTexts = Record<string, string[]>

/**
 * Does one thing on the desktop and returns a PNG of the result. With `hide`,
 * even an empty one, the picture is fit for a model: login boxes show dots and
 * those texts are covered, or there is no picture. Without, it is for the user.
 */
export async function runScreenAction(
  runtime: RuntimeName,
  action: ScreenAction,
  hide?: HiddenTexts,
) {
  const result = await runRuntime(
    runtime,
    ["exec", "-i", "--user", "pea", COMPUTER_CONTAINER, "screen"],
    {
      stdin: JSON.stringify({ ...action, hide }),
      timeoutMs: action.do === "look" ? LOOK_TIMEOUT_MS : ACTION_TIMEOUT_MS,
    },
  )
  if (!result.ok || result.stdout.byteLength === 0) {
    const reason = result.stderr.split("\n").at(-1)
    throw action.do === "look"
      ? new ComputerUnavailableError(reason ?? "The screen is not up")
      : new AppError(422, "SCREEN_ACTION", reason ?? "That did not work")
  }
  return result.stdout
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
