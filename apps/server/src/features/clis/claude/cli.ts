import { mkdir, rm } from "node:fs/promises"
import { join } from "node:path"

import {
  deleteSession,
  listSessions,
  type Options,
  query,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk"

import type { Config } from "../../../env"
import { claudeEnv } from "../../../lib/claude-env"
import { newId } from "../../../lib/ids"
import { errorMessage } from "../../../lib/text"
import type { AskRequest, Cli, PromptImage } from "../../engine/cli"
import type { UsageProxy } from "../../usage/proxy"
import { readExitCode } from "./exit-code"
import { createClaudeHealth } from "./health"
import { turnHooks } from "./hooks"
import { CLAUDE_LABEL } from "./label"
import { PEA_TOOL_PREFIX, toolOptions } from "./tools"
import { createTranslator } from "./translate"

const SESSION_TITLE = "edamame"
const MAX_STEPS = 100
const ASK_TIMEOUT_MS = 180_000
const STDERR_CHARS = 2000

async function* withImages(
  prompt: string,
  images: PromptImage[],
): AsyncGenerator<SDKUserMessage> {
  await Promise.resolve()
  yield {
    type: "user",
    parent_tool_use_id: null,
    message: {
      role: "user",
      content: [
        ...images.map(({ mime, base64 }) => ({
          type: "image" as const,
          source: { type: "base64" as const, media_type: mime, data: base64 },
        })),
        { type: "text", text: prompt },
      ],
    },
  }
}

/**
 * The signed-in Claude CLI, through the Agent SDK and behind our usage proxy.
 * Tests bring their own `runQuery`.
 */
export function createClaudeCli(
  config: Pick<Config, "claudeBin" | "dataDir">,
  proxy: Pick<UsageProxy, "open">,
  runQuery: typeof query = query,
): Cli {
  async function workDir(...path: string[]) {
    const dir = join(config.dataDir, ...path)
    await mkdir(dir, { recursive: true })
    return dir
  }

  function isolated(baseUrl: string): Options {
    return {
      pathToClaudeCodeExecutable: config.claudeBin,
      env: claudeEnv(baseUrl),
      // Nothing of the host user's own Claude setup reaches a pea.
      settingSources: [],
      strictMcpConfig: true,
      skills: [],
      permissionMode: "dontAsk",
      // Without this the CLI expands "@/some/path" in a message or routine
      // into the contents of that file on the host.
      verbatimPrompts: true,
      title: SESSION_TITLE,
    }
  }

  return {
    id: "claude",
    label: CLAUDE_LABEL,
    runsOn: "Claude, made by Anthropic",
    smallModel: "claude-haiku-5-5",
    health: createClaudeHealth(config.claudeBin),

    async forget(peaId) {
      const dir = join(config.dataDir, "peas", peaId)
      for (const session of await listSessions({
        dir,
        includeWorktrees: false,
      })) {
        await deleteSession(session.sessionId, { dir })
      }
      await rm(dir, { recursive: true, force: true })
    },

    async *converse(request) {
      const { pea, turnId, kind, images } = request
      const line = proxy.open({
        peaId: pea.id,
        peaName: pea.name,
        hue: pea.hue,
        turnId,
        kind,
        signal: request.abort.signal,
        mainToolPrefix: PEA_TOOL_PREFIX,
        onContextTokens: request.onContextTokens,
      })
      let stderr = ""
      try {
        const translate = createTranslator(request.onFacts)
        for await (const message of runQuery({
          prompt: images.length
            ? withImages(request.prompt, images)
            : request.prompt,
          options: {
            ...isolated(line.baseUrl),
            ...toolOptions(request.tools),
            model: pea.model,
            systemPrompt: request.systemPrompt,
            hooks: turnHooks(request.incoming),
            includePartialMessages: true,
            maxTurns: MAX_STEPS,
            cwd: await workDir("peas", pea.id),
            abortController: request.abort,
            stderr: (text) => {
              stderr = (stderr + text).slice(-STDERR_CHARS)
              request.onFacts?.({ stderr })
            },
            ...(request.resume === null ? {} : { resume: request.resume }),
          },
        })) {
          yield* translate(message)
        }
      } catch (error) {
        const exitCode = readExitCode(errorMessage(error))
        if (exitCode !== null) {
          request.onFacts?.({ exitCode })
        }
        throw error
      } finally {
        line.close()
      }
    },

    async ask({ pea, kind, model, systemPrompt, prompt }: AskRequest) {
      const line = proxy.open({
        peaId: pea.id,
        peaName: pea.name,
        hue: pea.hue,
        turnId: newId(),
        kind,
      })
      const abort = new AbortController()
      const timer = setTimeout(() => {
        abort.abort()
      }, ASK_TIMEOUT_MS)
      try {
        for await (const message of runQuery({
          prompt,
          options: {
            ...isolated(line.baseUrl),
            model,
            systemPrompt,
            tools: [],
            maxTurns: 1,
            persistSession: false,
            cwd: await workDir("scratch"),
            abortController: abort,
          },
        })) {
          if (message.type === "result") {
            if (message.subtype !== "success" || message.is_error) {
              throw new Error(
                message.subtype === "success"
                  ? message.result
                  : message.errors.join("; "),
              )
            }
            return message.result
          }
        }
        throw new Error("Claude ended without an answer")
      } finally {
        clearTimeout(timer)
        line.close()
      }
    },
  }
}
