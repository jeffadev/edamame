import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk"
import { z } from "zod"

import type { CliTool } from "../../engine/cli"

const TOOL_SERVER = "pea"
export const PEA_TOOL_PREFIX = `mcp__${TOOL_SERVER}__`
/** The only built-in tools: anything else would act on the host. */
export const BUILTIN_TOOLS = ["WebSearch", "WebFetch"]

/**
 * Longer than any turn, so the CLI never gives up on a tool before we do. It
 * drops calls that stay quiet for long, such as waiting for another pea.
 */
const TOOL_TIMEOUT_MS = 60 * 60_000

const extraSchema = z.object({
  _meta: z.object({ "claudecode/toolUseId": z.string() }),
})

/** Which tool call this is, as the CLI tells its MCP servers. */
function toolUseIdOf(extra: unknown) {
  const parsed = extraSchema.safeParse(extra)
  return parsed.success ? parsed.data._meta["claudecode/toolUseId"] : undefined
}

function toSdkTool({ name, description, shape, run }: CliTool) {
  return tool(name, description, shape, async (args, extra) => {
    const { content, isError } = await run(args, toolUseIdOf(extra))
    return isError ? { content, isError } : { content }
  })
}

/** The options that give a pea its own tools and next to nothing else. */
export function toolOptions(tools: CliTool[]) {
  return {
    tools: BUILTIN_TOOLS,
    mcpServers: {
      [TOOL_SERVER]: createSdkMcpServer({
        name: TOOL_SERVER,
        tools: tools.map(toSdkTool),
        alwaysLoad: true,
        timeout: TOOL_TIMEOUT_MS,
      }),
    },
    allowedTools: [
      ...BUILTIN_TOOLS,
      ...tools.map(({ name }) => PEA_TOOL_PREFIX + name),
    ],
  }
}

export function bareToolName(name: string) {
  return name.startsWith(PEA_TOOL_PREFIX)
    ? name.slice(PEA_TOOL_PREFIX.length)
    : name
}

/** Host access through a built-in tool must never go unnoticed. */
export function refuseHostTools(offered: string[]) {
  const extra = offered.filter(
    (name) =>
      !BUILTIN_TOOLS.includes(name) && !name.startsWith(PEA_TOOL_PREFIX),
  )
  if (extra.length > 0) {
    throw new Error(`Refusing to run with tools ${extra.join(", ")}`)
  }
}
