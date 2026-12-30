import { join } from "node:path"

import type { PeaModel } from "@edamame/shared/models"
import { z } from "zod"

import { errorMessage } from "../../../lib/text"
import type {
  CliTool,
  ConverseRequest,
  PromptImage,
  TurnEvent,
} from "../../engine/cli"
import type { Failure } from "../../engine/failure"
import type { UsageService, UsageSource } from "../../usage/service"
import {
  type AppServer,
  type CodexNotification,
  startAppServer,
} from "./app-server"
import { createEventQueue } from "./event-queue"
import type { CodexGateway } from "./gateway"
import type { Homes } from "./home"
import { hasSameTools, saveSessionNote } from "./session-note"
import {
  fingerprint,
  outputText,
  toDynamicTools,
  toToolResponse,
} from "./tools"
import { createTranslator, readRetry, readUsage } from "./translate"

const OK_STATUS = 200
/** How long Codex gets to write down that a turn was stopped. */
const INTERRUPT_MS = 1500

const threadSchema = z.object({ thread: z.object({ id: z.string() }) })
const turnSchema = z.object({ turn: z.object({ id: z.string() }) })
const toolCallSchema = z.object({
  callId: z.string(),
  tool: z.string(),
  arguments: z.unknown().optional(),
})

export interface CodexTurnDeps {
  bin: string
  homes: Homes
  gateway: Pick<CodexGateway, "open">
  usage: Pick<UsageService, "record">
}

export interface CodexTurn {
  /** The folder with its sessions. Those of a pea are in one of its own. */
  homeName: string
  source: UsageSource
  model: PeaModel
  systemPrompt: string
  prompt: string
  images: PromptImage[]
  tools: CliTool[]
  webSearch: boolean
  /** Null for a question that leaves nothing behind. */
  session: { resume: string | null } | null
  signal: AbortSignal
  onContextTokens: (tokens: number) => void
  incoming: () => Promise<string | null>
  onFacts?: ConverseRequest["onFacts"]
}

function failed(failure: Failure): TurnEvent {
  return { type: "failed", failure }
}

/** One turn, on a Codex process that lives as long as it does. */
export async function* runCodexTurn(
  { bin, homes, gateway, usage }: CodexTurnDeps,
  turn: CodexTurn,
): AsyncGenerator<TurnEvent> {
  const { model, source, signal, session, tools } = turn
  const home = await homes.open(turn.homeName)
  const { models } = await homes.configure(home)
  if (!models.includes(model)) {
    yield failed({
      reason:
        "The Codex CLI on this machine does not know that model yet. Update it, or pick another model.",
      worthRetrying: false,
      code: "model_unknown_to_cli",
    })
    return
  }
  const dynamicTools = toDynamicTools(tools)
  const toolsNow = fingerprint(dynamicTools)
  const resume = session?.resume ?? null
  if (
    resume !== null &&
    !(await hasSameTools(home, { sessionId: resume, tools: toolsNow }))
  ) {
    yield failed({
      reason: "The tools have changed since this session began.",
      worthRetrying: true,
      code: "tools_changed",
      isExpected: true,
    })
    return
  }

  const queue = createEventQueue<TurnEvent>()
  const outputs = new Map<string, string>()
  const translate = createTranslator(outputs)
  let requestStartedAt = Date.now()
  let turnId: string | null = null
  let retries = 0

  function meter(notification: CodexNotification) {
    const used = readUsage(notification)
    // A resumed session first repeats the numbers of its last turn.
    if (!used || turnId === null || used.turnId !== turnId) {
      return
    }
    turn.onContextTokens(used.contextTokens)
    const timing = { startedAt: requestStartedAt, status: OK_STATUS }
    requestStartedAt = Date.now()
    usage
      .record(source, model, { model, tokens: used.tokens }, timing)
      .catch((error: unknown) => {
        console.error("Could not record usage:", errorMessage(error))
      })
  }

  function onNotification(notification: CodexNotification) {
    meter(notification)
    const retry = readRetry(notification)
    if (retry) {
      retries += 1
      const { code, httpStatus } = retry
      turn.onFacts?.({
        retries,
        ...(code === undefined ? {} : { retryCode: code }),
        ...(httpStatus === undefined ? {} : { httpStatus }),
      })
    }
    const events = translate(notification)
    queue.push(events)
    if (notification.method === "turn/completed") {
      queue.end()
    }
  }

  async function handOver() {
    try {
      return await turn.incoming()
    } catch (error) {
      console.error("Could not hand over new texts:", errorMessage(error))
      return null
    }
  }

  async function onRequest({ method, params }: CodexNotification) {
    if (method !== "item/tool/call") {
      const error = new Error(`Refusing to run: Codex asked for ${method}`)
      queue.end(error)
      throw error
    }
    const call = toolCallSchema.parse(params)
    const tool = tools.find(({ name }) => name === call.tool)
    if (!tool) {
      throw new Error(`There is no tool ${call.tool}`)
    }
    const result = await tool.run(call.arguments, call.callId)
    signal.throwIfAborted()
    outputs.set(call.callId, outputText(result))
    // Part of the result, so the model reads it with its next step.
    const response = toToolResponse(result, await handOver())
    requestStartedAt = Date.now()
    return response
  }

  async function interrupt(server: AppServer, threadId: string) {
    if (turnId !== null) {
      await Promise.race([
        server.request("turn/interrupt", { threadId, turnId }),
        Bun.sleep(INTERRUPT_MS),
      ]).catch(() => undefined)
    }
  }

  const line = gateway.open({
    names: tools.map(({ name }) => name),
    webSearch: turn.webSearch,
    signal,
    onRefused: (error) => {
      queue.end(error)
    },
  })
  const onAbort = () => {
    queue.end()
  }
  signal.addEventListener("abort", onAbort)
  let server: AppServer | null = null
  let threadId: string | null = null
  try {
    const cwd = join(home, "work")
    server = await startAppServer({
      bin,
      home,
      cwd,
      key: line.key,
      onNotification,
      onRequest,
      onExit: (error, facts) => {
        turn.onFacts?.(facts)
        queue.end(error)
      },
    })
    const thread = {
      model,
      cwd,
      baseInstructions: turn.systemPrompt,
      approvalPolicy: "never",
      sandbox: "read-only",
      config: { web_search: turn.webSearch ? "live" : "disabled" },
    }
    const opened = await (resume === null
      ? server.request("thread/start", {
          ...thread,
          environments: [],
          dynamicTools,
          ephemeral: session === null,
        })
      : server.request("thread/resume", {
          ...thread,
          threadId: resume,
          excludeTurns: true,
        }))
    threadId = threadSchema.parse(opened).thread.id
    if (session !== null) {
      await saveSessionNote(home, { sessionId: threadId, tools: toolsNow })
      yield { type: "session", sessionId: threadId }
    }
    requestStartedAt = Date.now()
    const begun = await server.request("turn/start", {
      threadId,
      environments: [],
      input: [
        ...turn.images.map(({ mime, base64 }) => ({
          type: "image",
          url: `data:${mime};base64,${base64}`,
        })),
        { type: "text", text: turn.prompt, text_elements: [] },
      ],
    })
    turnId = turnSchema.parse(begun).turn.id
    if (!signal.aborted) {
      yield* queue.read()
    }
  } finally {
    signal.removeEventListener("abort", onAbort)
    if (server) {
      if (signal.aborted && threadId !== null) {
        await interrupt(server, threadId)
      }
      await server.stop()
    }
    line.close()
  }
}
