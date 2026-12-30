import type { Context } from "hono"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown }
}

// Services throw these; handleError turns them into { error: { code, message } }.
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = new.target.name
  }
}

export class ValidationError extends AppError {
  constructor(details: unknown) {
    super(400, "VALIDATION_FAILED", "Request validation failed", details)
  }
}

/** A request that is well-formed but cannot work; the message says why. */
export class BadRequestError extends AppError {
  constructor(message: string) {
    super(400, "BAD_REQUEST", message)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHORIZED", message)
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Not allowed") {
    super(403, "FORBIDDEN", message)
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(404, "NOT_FOUND", `${resource} not found`)
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, "CONFLICT", message)
  }
}

const httpCodes: Partial<Record<number, string>> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: "TOO_MANY_REQUESTS",
}

function body(code: string, message: string, details?: unknown): ErrorBody {
  return {
    error:
      details === undefined ? { code, message } : { code, message, details },
  }
}

export function createErrorHandler(
  /** Told of errors nobody planned for. */
  onUnexpected: (error: Error, c: Context) => void,
) {
  return (err: Error, c: Context) => {
    const response = expectedError(err, c)
    if (response) {
      return response
    }
    console.error(err)
    onUnexpected(err, c)
    return c.json(body("INTERNAL", "Internal server error"), 500)
  }
}

function expectedError(err: Error, c: Context) {
  if (err instanceof AppError) {
    return c.json(body(err.code, err.message, err.details), err.status)
  }
  // Thrown by Hono itself (malformed JSON, body limit) or by middleware.
  if (err instanceof HTTPException) {
    return c.json(
      body(httpCodes[err.status] ?? `HTTP_${String(err.status)}`, err.message),
      err.status,
    )
  }
  return null
}

export function handleNotFound(c: Context) {
  return c.json(
    body("NOT_FOUND", `No route for ${c.req.method} ${c.req.path}`),
    404,
  )
}
