import { z } from "zod"

import { sha256 } from "../../../lib/secure-compare"
import type { CliTool, ToolResult } from "../../engine/cli"

/** The pea's tools the way Codex takes them from the program that runs it. */
export function toDynamicTools(tools: CliTool[]) {
  return tools.map(({ name, description, shape }) => ({
    type: "function",
    name,
    description,
    inputSchema: z.toJSONSchema(z.object(shape), { io: "input" }),
  }))
}

/** A session keeps the tools it began with; this tells whether they changed. */
export function fingerprint(tools: ReturnType<typeof toDynamicTools>) {
  return sha256(JSON.stringify(tools))
}

/** What a tool answered, as text to show with its step. */
export function outputText({ content }: ToolResult) {
  return content
    .map((part) => (part.type === "text" ? part.text : "[image]"))
    .join("\n")
}

export function toToolResponse(
  { content, isError }: ToolResult,
  handedOver: string | null,
) {
  const items = content.map((part) =>
    part.type === "text"
      ? { type: "inputText", text: part.text }
      : {
          type: "inputImage",
          imageUrl: `data:${part.mimeType};base64,${part.data}`,
        },
  )
  const texts =
    handedOver === null ? [] : [{ type: "inputText", text: handedOver }]
  return { contentItems: [...items, ...texts], success: !isError }
}
