import { z } from "zod"

import { AppError } from "../../lib/errors"
import { trimMiddle } from "../../lib/text"
import type { ToolContext } from "../engine/turn"
import { shellQuote } from "./computer"
import { defineTool, type ToolDeps } from "./define-tool"

const PAGE_CHARS = 20_000
const TIMEOUT_SECONDS = 75
const HTTP_PATTERN = /^https?:\/\//i

export function createBrowserTools(
  { pea, signal }: ToolContext,
  { computer }: ToolDeps,
) {
  return [
    defineTool(
      "browser_read",
      "Load a page in a real browser and get its title, text and links. For pages WebFetch cannot read because they need JavaScript. Quick, and does not touch the screen.",
      {
        url: z
          .string()
          .regex(HTTP_PATTERN, "Must start with http:// or https://"),
      },
      async ({ url }) => {
        const result = await computer.exec(pea, `browse ${shellQuote(url)}`, {
          timeoutSeconds: TIMEOUT_SECONDS,
          signal,
        })
        if (result.exitCode !== 0) {
          const reason = result.output.trim()
          throw new AppError(
            422,
            "BROWSER_READ",
            reason || "The page did not load in time",
          )
        }
        return trimMiddle(result.output, PAGE_CHARS)
      },
    ),
  ]
}
