import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { groupBrains } from "@/lib/group-brains"

import { BrainSelect } from "./brain-select"

const CLIS = [
  { id: "claude", label: "Claude" },
  { id: "pretend", label: "Pretend" },
]
const CLAUDE_ONLY = [
  { id: "opus", cli: "claude", label: "Opus" },
  { id: "haiku", cli: "claude", label: "Haiku" },
]
const BOTH = [...CLAUDE_ONLY, { id: "make", cli: "pretend", label: "Make" }]

describe("BrainSelect", () => {
  it("is a plain list while every model runs on one CLI", () => {
    render(
      <BrainSelect
        brains={groupBrains(CLAUDE_ONLY, CLIS)}
        value="opus"
        onChange={vi.fn()}
      />,
    )
    expect(screen.queryByRole("group")).toBeNull()
    expect(screen.getAllByRole("option")).toHaveLength(2)
  })

  it("groups by CLI once there are two, and picks across them", async () => {
    const onChange = vi.fn()
    render(
      <BrainSelect
        brains={groupBrains(BOTH, CLIS)}
        value="opus"
        onChange={onChange}
      />,
    )
    const claude = screen.getByRole("group", { name: "Claude" })
    expect(within(claude).getAllByRole("option")).toHaveLength(2)
    const pretend = screen.getByRole("group", { name: "Pretend" })
    expect(within(pretend).getByRole("option")).toHaveTextContent("Make")
    await userEvent.selectOptions(screen.getByRole("combobox"), "make")
    expect(onChange).toHaveBeenCalledWith("make")
  })
})

describe("groupBrains", () => {
  it("falls back to the id for a CLI without a health entry", () => {
    const labels = groupBrains(BOTH, []).map((group) => group.label)
    expect(labels).toEqual(["claude", "pretend"])
  })
})
