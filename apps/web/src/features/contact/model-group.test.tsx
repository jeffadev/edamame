import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { groupBrains } from "@/lib/group-brains"

import { ModelGroup } from "./model-group"

const CLIS = [
  { id: "claude", label: "Claude" },
  { id: "pretend", label: "Pretend" },
]
const OPUS = { id: "opus", cli: "claude", label: "Opus", blurb: "Smart" }
const MAKE = { id: "make", cli: "pretend", label: "Make", blurb: "Made up" }

describe("ModelGroup", () => {
  it("is one card called Brain with one CLI", () => {
    const brains = groupBrains([OPUS], CLIS)
    render(<ModelGroup brains={brains} value="opus" onChange={vi.fn()} />)
    const headings = screen.getAllByRole("heading")
    expect(headings.map((item) => item.textContent)).toEqual(["Brain"])
  })

  it("is a card per CLI with two", async () => {
    const onChange = vi.fn()
    const brains = groupBrains([OPUS, MAKE], CLIS)
    render(<ModelGroup brains={brains} value="opus" onChange={onChange} />)
    const headings = screen.getAllByRole("heading")
    expect(headings.map((item) => item.textContent)).toEqual([
      "Claude brains",
      "Pretend brains",
    ])
    await userEvent.click(screen.getByRole("button", { name: /Make/ }))
    expect(onChange).toHaveBeenCalledWith("make")
  })
})
