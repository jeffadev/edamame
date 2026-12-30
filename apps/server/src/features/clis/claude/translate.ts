import type {
  SDKAssistantMessage,
  SDKMessage,
  SDKPartialAssistantMessage,
  SDKResultMessage,
  SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk"

import type { CliFacts, TurnEvent } from "../../engine/cli"
import { explainFailure } from "./failure"
import { bareToolName, refuseHostTools } from "./tools"

function toolResultText(content: unknown): string {
  if (typeof content === "string") {
    return content
  }
  if (!Array.isArray(content)) {
    return ""
  }
  return content
    .map((block: unknown) =>
      typeof block === "object" && block !== null && "text" in block
        ? String(block.text)
        : "[image]",
    )
    .join("\n")
}

function toolResults(
  content: SDKUserMessage["message"]["content"],
): TurnEvent[] {
  if (typeof content === "string") {
    return []
  }
  return content.flatMap((block) =>
    block.type === "tool_result"
      ? [
          {
            type: "tool_end" as const,
            id: block.tool_use_id,
            ok: !block.is_error,
            output: toolResultText(block.content),
          },
        ]
      : [],
  )
}

/** The model stopped for one of these although it had more to say. */
const CUT_SHORT_REASONS = [
  "max_tokens",
  "model_context_window_exceeded",
  "refusal",
]
const COMPLETED = "completed"

/** How the CLI says the turn went. Older ones leave some of it out. */
function resultFacts(message: SDKResultMessage): CliFacts {
  const { num_turns, stop_reason, terminal_reason } = message as Partial<
    Pick<SDKResultMessage, "num_turns" | "stop_reason" | "terminal_reason">
  >
  return {
    ...(num_turns === undefined ? {} : { steps: num_turns }),
    ...(stop_reason ? { stopReason: stop_reason } : {}),
    ...(terminal_reason ? { endReason: terminal_reason } : {}),
    wasCutShort:
      (terminal_reason ?? COMPLETED) !== COMPLETED ||
      CUT_SHORT_REASONS.includes(stop_reason ?? ""),
  }
}

/** The best name the CLI has for a turn that ended in an error. */
function resultCode(message: SDKResultMessage) {
  return message.subtype === "success"
    ? message.terminal_reason
    : (message.startup_failure_reason ?? message.subtype)
}

/**
 * Turns the messages of one turn into the engine's events. Throws when the
 * CLI starts with tools that could touch the host.
 */
export function createTranslator(
  onFacts: (facts: CliFacts) => void = () => undefined,
) {
  /** Answers whose text has already come in as a stream. */
  const streamed = new Set<string>()
  let failed = false

  function streamEvent(message: SDKPartialAssistantMessage): TurnEvent[] {
    const { event } = message
    if (message.parent_tool_use_id !== null) {
      return []
    }
    if (event.type === "message_start") {
      streamed.add(event.message.id)
    } else if (
      event.type === "content_block_delta" &&
      event.delta.type === "text_delta"
    ) {
      return [{ type: "text", delta: event.delta.text }]
    } else if (event.type === "content_block_stop") {
      return [{ type: "text_end" }]
    } else if (event.type === "message_stop") {
      return [{ type: "step_end" }]
    }
    return []
  }

  function assistant(message: SDKAssistantMessage): TurnEvent[] {
    const { content, id } = message.message
    if (message.parent_tool_use_id !== null) {
      return []
    }
    if (message.error) {
      failed = true
      const text = content.map((block) =>
        block.type === "text" ? block.text : "",
      )
      const failure = explainFailure(message.error, text.join(" "))
      return [{ type: "failed", failure }]
    }
    return content.flatMap((block): TurnEvent[] => {
      if (block.type === "tool_use") {
        const name = bareToolName(block.name)
        return [{ type: "tool_start", id: block.id, name, input: block.input }]
      }
      if (block.type === "text" && !streamed.has(id)) {
        return [
          { type: "text", delta: block.text },
          { type: "text_end" },
          { type: "step_end" },
        ]
      }
      return []
    })
  }

  function result(message: SDKResultMessage): TurnEvent[] {
    onFacts(resultFacts(message))
    // What the model's own answer said about the failure is more precise.
    if (failed || (message.subtype === "success" && !message.is_error)) {
      return [{ type: "finished" }]
    }
    const detail =
      message.subtype === "success"
        ? message.result
        : message.errors.join("; ") || message.subtype
    const failure = {
      ...explainFailure(undefined, detail),
      code: resultCode(message),
      httpStatus:
        message.subtype === "success"
          ? (message.api_error_status ?? undefined)
          : undefined,
    }
    return [{ type: "failed", failure }]
  }

  return function translate(message: SDKMessage): TurnEvent[] {
    if (message.type === "stream_event") {
      return streamEvent(message)
    }
    if (message.type === "assistant") {
      return assistant(message)
    }
    if (message.type === "user") {
      return toolResults(message.message.content)
    }
    if (message.type === "system" && message.subtype === "init") {
      refuseHostTools(message.tools)
      return [{ type: "session", sessionId: message.session_id }]
    }
    if (message.type === "system" && message.subtype === "api_retry") {
      const { attempt, error, error_status } = message
      onFacts({
        retries: attempt,
        retryCode: error,
        ...(error_status === null ? {} : { httpStatus: error_status }),
      })
    }
    return message.type === "result" ? result(message) : []
  }
}
