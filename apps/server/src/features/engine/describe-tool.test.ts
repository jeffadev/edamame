import { describe, expect, it } from "bun:test"

import { describeTool } from "./describe-tool"

function lines(name: string, input: unknown) {
  const { title, doing } = describeTool(name, input)
  return [title, doing]
}

describe("describeTool", () => {
  it("says what happened, not where", () => {
    expect(lines("computer_exec", { command: "npm test" })).toEqual([
      "ran `npm test`",
      "running npm test",
    ])
    expect(
      lines("screen_open", {
        app: "browser",
        target: "https://www.example.com/",
      }),
    ).toEqual(["opened example.com", "opening example.com"])
    expect(lines("screen_open", { app: "files" })[0]).toBe("opened files")
    expect(lines("screen_click", { x: 1, y: 2 })[0]).toBe("clicked")
    expect(lines("screen_type", { text: "peas\n" })[0]).toBe('typed "peas"')
    expect(lines("screen_look", {})[0]).toBe("took a look at the screen")
    expect(lines("ask_for_help", { reason: "x" })[0]).toBe("asked for a hand")
    expect(lines("login_type", { field: "Password" })[0]).toBe(
      "typed the password",
    )
  })

  it("copes with tools and input it does not know", () => {
    expect(lines("juggle", null)[0]).toBe("used juggle")
    expect(lines("computer_exec", null)[0]).toBe("ran ``")
  })
})
