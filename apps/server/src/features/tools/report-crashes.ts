import { cliOfModel } from "@edamame/shared/models"

import type { ReportProblem } from "../diagnostics/problem"
import type { CliTool } from "../engine/cli"
import type { ToolContext } from "../engine/turn"

/** These handle what the user keeps from peas, which an error could quote. */
const PRIVATE_TOOLS = new Set([
  "login_type",
  "card_type",
  "details_type",
  "fill_details",
])

/** Reports the bugs in a pea's tools. The pea still reads them as failures. */
export function reportCrashes(
  tools: CliTool[],
  { pea, turnId, signal }: ToolContext,
  report: ReportProblem,
): CliTool[] {
  return tools.map((tool) => ({
    ...tool,
    async run(args, callId) {
      const { crash, ...result } = await tool.run(args, callId)
      // Whatever a stopped turn leaves behind is no bug.
      if (crash !== undefined && !signal.aborted) {
        report({
          kind: "tool_crashed",
          where: "tools.run",
          error: crash,
          hidesMessage: PRIVATE_TOOLS.has(tool.name),
          context: {
            tool: tool.name,
            cli: cliOfModel(pea.model),
            model: pea.model,
          },
          peaId: pea.id,
          turnId,
        })
      }
      return result
    },
  }))
}
