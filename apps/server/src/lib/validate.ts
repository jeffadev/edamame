import { zValidator } from "@hono/zod-validator"
import type { ValidationTargets } from "hono"
import { z } from "zod"

import { ValidationError } from "./errors"

// zValidator that throws ValidationError, so bad input gets the standard
// error body with per-field details instead of zod's raw output.
export function validate<
  Target extends keyof ValidationTargets,
  Schema extends z.ZodType,
>(target: Target, schema: Schema) {
  return zValidator(target, schema, (result) => {
    if (!result.success) {
      throw new ValidationError(z.flattenError(result.error))
    }
  })
}
