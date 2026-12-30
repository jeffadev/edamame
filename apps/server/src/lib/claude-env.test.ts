import { userInfo } from "node:os"

import { describe, expect, it } from "bun:test"

import { claudeEnv } from "./claude-env"
import { cliPath } from "./cli-path"

describe("claudeEnv", () => {
  it("passes nothing on from our own environment", () => {
    process.env.ANTHROPIC_API_KEY = "sk-test"
    try {
      expect(claudeEnv()).not.toHaveProperty("ANTHROPIC_API_KEY")
    } finally {
      delete process.env.ANTHROPIC_API_KEY
    }
  })

  it("names the user on a Mac only, for the Keychain", () => {
    expect(claudeEnv(undefined, "linux")).not.toHaveProperty("USER")
    expect(claudeEnv(undefined, "darwin").USER).toBe(userInfo().username)
  })
})

describe("cliPath", () => {
  it("finds Homebrew on a Mac", () => {
    expect(cliPath("darwin").split(":")).toContain("/opt/homebrew/bin")
    expect(cliPath("linux").split(":")).not.toContain("/opt/homebrew/bin")
  })
})
