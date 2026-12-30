import type { EdamameApi } from "./types"

let current: EdamameApi | null = null

/** Pick the server once, before the first render. */
export function setApi(api: EdamameApi) {
  current = api
}

export function api(): EdamameApi {
  if (!current) {
    throw new Error("setApi() must run before api()")
  }
  return current
}

/** The mock is its own chunk and drops out of builds without VITE_MOCK=1. */
export async function loadApi(): Promise<EdamameApi> {
  if (import.meta.env.VITE_MOCK === "1") {
    const { createMockApi } = await import("@/lib/mock/mock-api")
    return createMockApi()
  }
  const { httpApi } = await import("./http-api")
  return httpApi
}
