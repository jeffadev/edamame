/** US dollars per million tokens, at API list prices. */
interface Price {
  input: number
  output: number
  cacheRead: number
}

const PRICES = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2 },
} as const satisfies Record<string, Price>

/** Unknown models are priced like the default one. */
const FALLBACK_PRICE: Price = PRICES["claude-opus-5-6"]
const CACHE_WRITE_5M_FACTOR = 1.25
const CACHE_WRITE_1H_FACTOR = 2
const MILLION = 1_000_000

export interface TokenCounts {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWrite5mTokens: number
  cacheWrite1hTokens: number
}

function priceOf(model: string): Price {
  // The API may answer with a dated id such as claude-haiku-5-5-20260901.
  const match = Object.entries(PRICES).find(([id]) => model.startsWith(id))
  return match?.[1] ?? FALLBACK_PRICE
}

/** An estimate: a subscription is not billed per token. */
export function estimateCostUsd(model: string, tokens: TokenCounts) {
  const price = priceOf(model)
  return (
    (tokens.inputTokens * price.input +
      tokens.outputTokens * price.output +
      tokens.cacheReadTokens * price.cacheRead +
      tokens.cacheWrite5mTokens * price.input * CACHE_WRITE_5M_FACTOR +
      tokens.cacheWrite1hTokens * price.input * CACHE_WRITE_1H_FACTOR) /
    MILLION
  )
}
