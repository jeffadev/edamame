import type { ConverseRequest } from "../features/engine/cli"
import { CALL_ID, sessionStart, success, useTool } from "./fake-cli"

/** A picture of one pixel. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
)

/** A turn that calls one tool and reports it, as a CLI does. */
export async function* callTool(
  request: ConverseRequest,
  name: string,
  input: Record<string, unknown>,
  times = 1,
) {
  const tool = request.tools.find((candidate) => candidate.name === name)
  if (!tool) {
    throw new Error(`No tool ${name}`)
  }
  yield sessionStart("s")
  const before = [...useTool(name, input, "")]
  yield* before.slice(0, -1)
  let output = ""
  for (let call = 0; call < times; call++) {
    const { content } = await tool.run(input, CALL_ID)
    output = content
      .map((block) => (block.type === "text" ? block.text : "[image]"))
      .join("\n")
  }
  yield* [...useTool(name, input, output)].slice(-1)
  yield success()
}
