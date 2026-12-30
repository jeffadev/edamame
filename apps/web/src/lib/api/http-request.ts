import type { ApiErrorBody } from "@edamame/shared/routes"
import { z } from "zod"

import { ApiError } from "./api-error"

const errorBodySchema: z.ZodType<ApiErrorBody> = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})

export type QueryParams = Record<string, string | number | undefined>

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  query?: QueryParams
}

export function withQuery(path: string, query: QueryParams = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, String(value))
    }
  }
  const text = params.toString()
  return text ? `${path}?${text}` : path
}

async function toApiError(response: Response) {
  const body: unknown = await response.json().catch(() => null)
  const parsed = errorBodySchema.safeParse(body)
  return parsed.success
    ? new ApiError(
        response.status,
        parsed.data.error.code,
        parsed.data.error.message,
      )
    : new ApiError(
        response.status,
        "unknown",
        `Something went wrong (${String(response.status)}). Try again in a moment.`,
      )
}

async function send(path: string, options: RequestOptions) {
  const isForm = options.body instanceof FormData
  const response = await fetch(withQuery(path, options.query), {
    method: options.method ?? "GET",
    credentials: "same-origin",
    headers:
      options.body !== undefined && !isForm
        ? { "Content-Type": "application/json" }
        : undefined,
    body:
      options.body instanceof FormData
        ? options.body
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
  })
  if (!response.ok) {
    throw await toApiError(response)
  }
  return response
}

/** One JSON call, checked against its schema on the way in. */
export async function request<T>(
  schema: z.ZodType<T>,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const response = await send(path, options)
  return schema.parse(await response.json())
}

/** For calls that answer 204. */
export async function requestVoid(path: string, options: RequestOptions) {
  await send(path, options)
}
