export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.code = code
  }
}

const UNAUTHORIZED = 401

export function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === UNAUTHORIZED
}

/** Something a person can read, whatever was thrown. */
export function errorText(error: unknown) {
  if (error instanceof ApiError) {
    return error.message
  }
  return "Couldn’t reach your peas. Check your connection and try again."
}
