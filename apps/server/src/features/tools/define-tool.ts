import { z } from "zod"

import { AppError } from "../../lib/errors"
import { errorMessage } from "../../lib/text"
import type { AttachmentsService } from "../attachments/service"
import type { CardsService } from "../cards/service"
import type { ComputerService } from "../computer/service"
import type { DetailsService } from "../details/service"
import type { ReportProblem } from "../diagnostics/problem"
import type { CliTool, ToolContent } from "../engine/cli"
import type { Engine } from "../engine/engine"
import type { LoginsService } from "../logins/service"
import type { MemoryService } from "../memory/service"
import type { Roster } from "../peas/roster"
import type { PeasService } from "../peas/service"
import type { RoutinesService } from "../routines/service"
import type { SettingsService } from "../settings/service"
import type { Skill } from "../skills/catalogue"
import type { ThreadRepository } from "../thread/repository"
import type { ThreadService } from "../thread/service"
import type { UsageService } from "../usage/service"

export interface ToolDeps {
  attachments: AttachmentsService
  cards: CardsService
  details: DetailsService
  logins: LoginsService
  memory: MemoryService
  peas: PeasService
  computer: ComputerService
  engine: Pick<Engine, "askPea">
  roster: Roster
  routines: RoutinesService
  settings: SettingsService
  skills: Skill[]
  thread: ThreadService
  threadRepo: ThreadRepository
  usage: UsageService
  report: ReportProblem
}

/** A tool whose failures reach the pea as readable text. */
export function defineTool<Shape extends z.ZodRawShape>(
  name: string,
  description: string,
  shape: Shape,
  run: (
    args: z.infer<z.ZodObject<Shape>>,
    callId: string | undefined,
  ) => Promise<string | ToolContent[]>,
): CliTool {
  const input = z.object(shape)
  return {
    name,
    description,
    shape,
    async run(args, callId) {
      try {
        const result = await run(input.parse(args), callId)
        const content =
          typeof result === "string"
            ? [{ type: "text" as const, text: result }]
            : result
        return { content, isError: false }
      } catch (error) {
        const text = errorMessage(error)
        const failed = {
          content: [{ type: "text" as const, text }],
          isError: true,
        }
        // Those two are answers. Anything else is a bug worth knowing about.
        return error instanceof AppError || error instanceof z.ZodError
          ? failed
          : { ...failed, crash: error }
      }
    },
  }
}
