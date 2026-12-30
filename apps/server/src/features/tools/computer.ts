import { posix } from "node:path"

import { z } from "zod"

import { AppError } from "../../lib/errors"
import { trimMiddle } from "../../lib/text"
import { MAX_FILE_BYTES } from "../attachments/service"
import { computerHome } from "../computer/service"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"

const OUTPUT_CHARS = 20_000
const DEFAULT_TIMEOUT_SECONDS = 60
const MAX_TIMEOUT_SECONDS = 600
const FILE_TIMEOUT_SECONDS = 20
const DEFAULT_LINES = 400
const MAX_LINES = 2000

/** Quotes one argument for bash. */
export function shellQuote(text: string) {
  return `'${text.replaceAll("'", `'\\''`)}'`
}

export function createComputerTools(ctx: ToolContext, deps: ToolDeps) {
  const { pea, signal, turnId } = ctx
  const { computer, thread, attachments } = deps
  const home = computerHome(pea)

  return [
    defineTool(
      "computer_exec",
      `Run a bash command on the computer, as you, starting in ${home}. Returns the exit code and combined output.`,
      {
        command: z.string().min(1).max(50_000),
        timeout_seconds: z
          .number()
          .int()
          .min(1)
          .max(MAX_TIMEOUT_SECONDS)
          .optional()
          .describe("Default 60. Everything it started is killed after this."),
        cwd: z.string().optional().describe(`Default ${home}`),
      },
      async ({ command, timeout_seconds, cwd }) => {
        const timeoutSeconds = timeout_seconds ?? DEFAULT_TIMEOUT_SECONDS
        const result = await computer.exec(pea, command, {
          timeoutSeconds,
          signal,
          ...(cwd === undefined ? {} : { cwd }),
        })
        const status = result.timedOut
          ? `killed after ${String(timeoutSeconds)}s`
          : `exit code ${String(result.exitCode)}`
        const output = trimMiddle(result.output, OUTPUT_CHARS)
        return `${status}\n${output || "(no output)"}`
      },
    ),
    defineTool(
      "computer_write_file",
      `Write a text file on the computer, replacing what was there. Relative paths start in ${home}. Folders are created.`,
      { path: z.string().min(1), content: z.string() },
      async ({ path, content }) => {
        const target = computer.resolvePath(pea, path)
        const data = new TextEncoder().encode(content)
        await computer.writeFile(target, data)
        return `Wrote ${String(data.byteLength)} bytes to ${target}`
      },
    ),
    defineTool(
      "computer_read_file",
      "Read a text file from the computer, with line numbers.",
      {
        path: z.string().min(1),
        offset: z.number().int().min(1).optional().describe("First line"),
        limit: z.number().int().min(1).max(MAX_LINES).optional(),
      },
      async ({ path, offset = 1, limit = DEFAULT_LINES }) => {
        const target = shellQuote(computer.resolvePath(pea, path))
        const range = `NR>=${String(offset)} && NR<${String(offset + limit)}`
        const result = await computer.exec(
          pea,
          `awk '${range} {printf "%6d  %s\\n", NR, $0} END {if (NR>=${String(offset + limit)}) print "(" NR " lines in all)"}' ${target}`,
          { timeoutSeconds: FILE_TIMEOUT_SECONDS, signal },
        )
        if (result.exitCode !== 0) {
          throw new AppError(
            422,
            "COMPUTER_FILE",
            result.output.trim() || "Could not read that file",
          )
        }
        return trimMiddle(result.output, OUTPUT_CHARS) || "(empty)"
      },
    ),
    defineTool(
      "send_file",
      "Send a file from the computer to the user in this thread. Pictures show up as pictures.",
      {
        path: z.string().min(1),
        caption: z.string().max(500).optional(),
      },
      async ({ path, caption }) => {
        const target = computer.resolvePath(pea, path)
        const data = await computer.readFile(target, MAX_FILE_BYTES)
        const name = posix.basename(target)
        const mime = Bun.file(name).type
        const file = await attachments.save(data, name, mime)
        await thread.addPeaMessage(pea.id, turnId, caption ?? "", [file])
        return `Sent ${name}`
      },
    ),
  ]
}
