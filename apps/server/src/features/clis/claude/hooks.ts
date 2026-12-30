import type {
  HookInput,
  HookJSONOutput,
  Options,
} from "@anthropic-ai/claude-agent-sdk"

import { isPublicUrl } from "../../../lib/public-url"
import { errorMessage } from "../../../lib/text"
import type { ConverseRequest } from "../../engine/cli"

async function guardWebFetch(input: HookInput): Promise<HookJSONOutput> {
  const toolInput =
    input.hook_event_name === "PreToolUse" ? input.tool_input : null
  const url =
    typeof toolInput === "object" && toolInput !== null && "url" in toolInput
      ? String(toolInput.url)
      : ""
  if (await isPublicUrl(url)) {
    return {}
  }
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        "Only public web addresses can be fetched, not this machine or the home network.",
    },
  }
}

/** Puts what the user sent meanwhile next to the result of a tool. */
async function handOver(
  incoming: ConverseRequest["incoming"],
  hookEventName: "PostToolUse" | "PostToolUseFailure",
): Promise<HookJSONOutput> {
  try {
    const text = await incoming()
    return text === null
      ? {}
      : { hookSpecificOutput: { hookEventName, additionalContext: text } }
  } catch (error) {
    console.error("Could not hand over new texts:", errorMessage(error))
    return {}
  }
}

export function turnHooks(
  incoming: ConverseRequest["incoming"],
): NonNullable<Options["hooks"]> {
  return {
    PreToolUse: [{ matcher: "WebFetch", hooks: [guardWebFetch] }],
    // No matcher: after every tool. A tool that fails reports to the second
    // one only, and a pea in trouble needs to hear from the user all the more.
    PostToolUse: [{ hooks: [() => handOver(incoming, "PostToolUse")] }],
    PostToolUseFailure: [
      { hooks: [() => handOver(incoming, "PostToolUseFailure")] },
    ],
  }
}
