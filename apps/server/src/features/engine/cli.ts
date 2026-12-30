import type { CliId, PeaModel } from "@edamame/shared/models"
import type { CliHealth } from "@edamame/shared/settings"
import type { z } from "zod"

import type { PeaRow } from "../peas/table"
import type { UsageSource } from "../usage/service"
import type { Failure } from "./failure"

export interface PromptImage {
  mime: "image/png" | "image/jpeg" | "image/gif" | "image/webp"
  base64: string
}

export type ToolContent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string }

export interface ToolResult {
  content: ToolContent[]
  isError: boolean
}

/** One of the pea's tools. How it is offered to the model is up to the CLI. */
export interface CliTool {
  name: string
  description: string
  shape: z.ZodRawShape
  /** Checks the input itself, and never rejects: a failure is a result. */
  run: (args: unknown, callId: string | undefined) => Promise<ToolResult>
}

/** What happens during a turn, in the order it happens. */
export type TurnEvent =
  /** The conversation has an id now, to resume it with. */
  | { type: "session"; sessionId: string }
  | { type: "text"; delta: string }
  | { type: "text_end" }
  /** The model finished one answer; tools it asked for may still be running. */
  | { type: "step_end" }
  /** `name` is the bare tool name, without any prefix of the CLI. */
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; ok: boolean; output: string }
  | { type: "finished" }
  | { type: "failed"; failure: Failure }

export interface ConverseRequest {
  pea: PeaRow
  turnId: string
  kind: UsageSource["kind"]
  systemPrompt: string
  prompt: string
  images: PromptImage[]
  /** The session to carry on, always one of this same CLI. */
  resume: string | null
  tools: CliTool[]
  abort: AbortController
  /** The size of the live context, after each request to the model. */
  onContextTokens: (tokens: number) => void
  /**
   * What the user sent since this turn last looked, written for the pea, or
   * null. Call it after each tool step, and only when the answer is certain
   * to be put in front of the model: the texts count as delivered from then
   * on. It may reject; the turn carries on without.
   */
  incoming: () => Promise<string | null>
}

export interface AskRequest {
  pea: Pick<PeaRow, "id" | "name" | "hue">
  kind: UsageSource["kind"]
  model: PeaModel
  systemPrompt: string
  prompt: string
}

/**
 * A command-line tool that runs peas. Its adapter must keep the model away
 * from the host: no shell or file tools of the CLI's own, ever.
 */
export interface Cli {
  id: CliId
  label: string
  /** What a pea says it runs on: "You run on …". */
  runsOn: string
  /** Quick and cheap, for one-off jobs such as naming a pea. */
  smallModel: PeaModel
  /** Asked on every page load, so it should answer from a cache. */
  health: () => Promise<CliHealth>
  /** One turn of a pea's conversation. */
  converse: (request: ConverseRequest) => AsyncGenerator<TurnEvent>
  /** A one-off question with no tools and no history. Returns the text. */
  ask: (request: AskRequest) => Promise<string>
  /** Deletes the CLI's own record of a pea's conversation. */
  forget: (peaId: string) => Promise<void>
}
