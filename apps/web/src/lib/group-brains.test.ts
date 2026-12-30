import { describe, expect, it } from "vitest"

import { pickableModels } from "./group-brains"

const MODELS = [
  { id: "opus", cli: "claude" },
  { id: "sol", cli: "codex" },
]

function pick(current: string, ...installed: string[]) {
  const clis = ["claude", "codex"].map((id) => ({
    id,
    installed: installed.includes(id),
  }))
  return pickableModels(MODELS, clis, current).map(({ id }) => id)
}

describe("pickableModels", () => {
  it("leaves out a CLI that is not installed", () => {
    expect(pick("opus", "claude")).toEqual(["opus"])
    expect(pick("sol", "codex")).toEqual(["sol"])
    expect(pick("opus", "claude", "codex")).toEqual(["opus", "sol"])
  })

  it("keeps the one in use, and everything when there is none", () => {
    expect(pick("opus", "codex")).toEqual(["opus", "sol"])
    expect(pick("opus")).toEqual(["opus", "sol"])
  })
})
