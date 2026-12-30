import { describe, expect, it } from "bun:test"

import { readExitCode } from "./exit-code"

describe("how the Claude CLI ended", () => {
  it("is read from what the SDK says", () => {
    expect(readExitCode("Claude Code process exited with code 3")).toBe(3)
    expect(
      readExitCode("Claude Code process terminated by signal SIGKILL"),
    ).toBe(137)
    expect(readExitCode("Something else")).toBeNull()
  })
})
