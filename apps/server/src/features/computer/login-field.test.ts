import { describe, expect, it } from "bun:test"
import { z } from "zod"

import { readLoginFieldAnswer } from "./login-field"

const schema = z.object({ ok: z.literal(true) })

function read(stdout: string, ok = true) {
  return readLoginFieldAnswer({ ok, stdout: Buffer.from(stdout) }, schema)
}

describe("readLoginFieldAnswer", () => {
  it("passes on what the script says", () => {
    expect(read('{"ok": true}')).toEqual({ ok: true })
    expect(() => read('{"ok": false, "reason": "Click first"}')).toThrow(
      "Click first",
    )
  })

  it("drops anything else, which could quote the value", () => {
    for (const run of [
      () => read("Traceback: hunter2"),
      () => read('{"text": "hunter2"}'),
      () => read('{"ok": true}', false),
    ]) {
      expect(run).toThrow(/^That did not work/)
    }
  })
})
