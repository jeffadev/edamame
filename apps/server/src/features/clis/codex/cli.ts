import { newId } from "../../../lib/ids"
import type { Cli } from "../../engine/cli"
import type { UsageService } from "../../usage/service"
import type { CodexGateway } from "./gateway"
import { createCodexHealth } from "./health"
import { type CodexConfig, createHomes } from "./home"
import { CODEX_LABEL } from "./label"
import { runCodexTurn } from "./turn"

const ASK_TIMEOUT_MS = 180_000
/** Shared by one-off questions, which leave no session behind. */
const SCRATCH = "scratch"

/** The prompt names web tools of which Codex has one that does both. */
const WEB_NOTE =
  "Your web search tool is what is called WebSearch and WebFetch here: it searches, and it opens the address of a page."

/**
 * The signed-in Codex CLI, through its app server: one process per turn,
 * which asks us to run the pea's tools and reaches the model by our gateway.
 */
export function createCodexCli(
  config: CodexConfig,
  gateway: Pick<CodexGateway, "open">,
  usage: Pick<UsageService, "record">,
): Cli {
  const homes = createHomes(config)
  const deps = { bin: config.codexBin, homes, gateway, usage }

  return {
    id: "codex",
    label: CODEX_LABEL,
    runsOn: "Codex, made by OpenAI",
    smallModel: "gpt-6-luna",
    health: createCodexHealth(config.codexBin, homes),
    forget: (peaId) => homes.remove(peaId),

    converse(request) {
      const { pea, turnId, kind } = request
      return runCodexTurn(deps, {
        homeName: pea.id,
        source: {
          peaId: pea.id,
          peaName: pea.name,
          hue: pea.hue,
          turnId,
          kind,
        },
        model: pea.model,
        systemPrompt: `${request.systemPrompt}\n\n${WEB_NOTE}`,
        prompt: request.prompt,
        images: request.images,
        tools: request.tools,
        webSearch: true,
        session: { resume: request.resume },
        signal: request.abort.signal,
        onContextTokens: request.onContextTokens,
        incoming: request.incoming,
        onFacts: request.onFacts,
      })
    },

    async ask({ pea, kind, model, systemPrompt, prompt }) {
      let answer = ""
      let finished = false
      const signal = AbortSignal.timeout(ASK_TIMEOUT_MS)
      for await (const event of runCodexTurn(deps, {
        homeName: SCRATCH,
        source: {
          peaId: pea.id,
          peaName: pea.name,
          hue: pea.hue,
          turnId: newId(),
          kind,
        },
        model,
        systemPrompt,
        prompt,
        images: [],
        tools: [],
        webSearch: false,
        session: null,
        signal,
        onContextTokens: () => undefined,
        incoming: () => Promise.resolve(null),
      })) {
        if (event.type === "text") {
          answer += event.delta
        } else if (event.type === "failed") {
          throw new Error(event.failure.reason)
        } else if (event.type === "finished") {
          finished = true
        }
      }
      if (!finished || !answer) {
        throw new Error("Codex ended without an answer")
      }
      return answer
    },
  }
}
