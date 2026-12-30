import type { CliHealth } from "@edamame/shared/settings"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { CliHealthGroup } from "./cli-health-group"

const READY: CliHealth = {
  id: "claude",
  label: "Claude",
  installed: true,
  version: "2.1.358",
  loggedIn: true,
  hint: null,
}

describe("CliHealthGroup", () => {
  it.each([
    [READY, "Claude CLI is ready"],
    [{ ...READY, loggedIn: false }, "Claude CLI is signed out"],
    [{ ...READY, installed: false }, "Claude CLI isn’t installed"],
  ])("words each state from the label", (cli, title) => {
    render(<CliHealthGroup clis={[cli]} />)
    expect(screen.getByText(title)).toBeInTheDocument()
  })

  it("shows the server’s hint over its own words", () => {
    const hint = "Run claude and type /login."
    render(<CliHealthGroup clis={[{ ...READY, loggedIn: false, hint }]} />)
    expect(screen.getByText(hint)).toBeInTheDocument()
  })
})
