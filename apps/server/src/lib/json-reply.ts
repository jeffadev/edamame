import type { z } from "zod"

/** Reads the JSON object out of a model reply, fenced or chatty or not. */
export function parseJsonReply<Schema extends z.ZodType>(
  reply: string,
  schema: Schema,
): z.infer<Schema> {
  const start = reply.indexOf("{")
  const end = reply.lastIndexOf("}")
  if (start < 0 || end < start) {
    throw new Error("The reply has no JSON object")
  }
  return schema.parse(JSON.parse(reply.slice(start, end + 1)))
}
