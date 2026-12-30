import { describe, expect, it } from "bun:test"

import { runtimeEnv } from "./runtime"

describe("runtimeEnv", () => {
  it("points rootless podman at the user's session on Linux", () => {
    const env = runtimeEnv("linux", {})
    expect(env.XDG_RUNTIME_DIR).toStartWith("/run/user/")
    expect(env.PATH).not.toContain("homebrew")
  })

  it("points podman at its machine on a Mac", () => {
    const env = runtimeEnv("darwin", {
      TMPDIR: "/var/folders/ab/T/",
      SECRET: "no",
    })
    expect(env.TMPDIR).toBe("/var/folders/ab/T/")
    expect(env.PATH?.split(":")).toContain("/opt/homebrew/bin")
    expect(env.PATH?.split(":")).toContain("/opt/podman/bin")
    expect(env).not.toHaveProperty("XDG_RUNTIME_DIR")
    expect(env).not.toHaveProperty("SECRET")
  })
})
