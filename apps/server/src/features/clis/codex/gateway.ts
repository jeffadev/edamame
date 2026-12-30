import { randomBytes } from "node:crypto"

import { sha256 } from "../../../lib/secure-compare"
import { errorMessage } from "../../../lib/text"
import {
  DROPPED_REQUEST_HEADERS,
  DROPPED_RESPONSE_HEADERS,
  without,
} from "../../usage/proxy"
import { type AllowedTools, extraTools } from "./offered-tools"

export const GATEWAY_PREFIX = "/codex"
export const KEY_HEADER = "x-edamame-key"
const UPSTREAM = "https://chatgpt.com/backend-api/codex"
/** All a turn needs: asking the model, and Codex shortening a long context. */
const PATHS = new Set(["/responses", "/responses/compact"])
const KEY_BYTES = 32

export interface GatewayTurn extends AllowedTools {
  /** Once aborted, the CLI gets no further answer from the model. */
  signal: AbortSignal
  /** Codex offered the model something else. Nothing was sent. */
  onRefused: (error: Error) => void
}

/**
 * Stands between Codex and the model, to see what Codex really offers it. A
 * request with any tool that is not the pea's own never leaves this machine.
 * Every turn has a key of its own, which works only while it runs.
 */
export function createCodexGateway() {
  // By hash, so that looking one up takes no telling amount of time.
  const turns = new Map<string, GatewayTurn>()

  function refusal(turn: GatewayTurn, body: string) {
    try {
      const extra = extraTools(body, turn)
      return extra.length > 0
        ? `Refusing to run with tools ${extra.join(", ")}`
        : null
    } catch (error) {
      return `Refusing to run: cannot tell which tools Codex offers (${errorMessage(error)})`
    }
  }

  return {
    open(turn: GatewayTurn) {
      const key = randomBytes(KEY_BYTES).toString("hex")
      const id = sha256(key)
      turns.set(id, turn)
      return {
        key,
        close: () => {
          turns.delete(id)
        },
      }
    },

    find(key: string) {
      const turn = turns.get(sha256(key))
      return turn && !turn.signal.aborted ? turn : undefined
    },

    serves: (method: string, path: string) =>
      method === "POST" && PATHS.has(path),

    async forward(turn: GatewayTurn, request: Request, path: string) {
      const body = await request.text()
      const refused = refusal(turn, body)
      if (refused !== null) {
        turn.onRefused(new Error(refused))
        return new Response(null, { status: 403 })
      }
      const upstream = await fetch(UPSTREAM + path, {
        method: request.method,
        headers: without(request.headers, [
          ...DROPPED_REQUEST_HEADERS,
          "content-length",
          KEY_HEADER,
        ]),
        redirect: "manual",
        signal: AbortSignal.any([request.signal, turn.signal]),
        body,
      })
      return new Response(upstream.body, {
        status: upstream.status,
        headers: without(upstream.headers, DROPPED_RESPONSE_HEADERS),
      })
    },
  }
}

export type CodexGateway = ReturnType<typeof createCodexGateway>
