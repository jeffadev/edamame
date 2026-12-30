import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"

import { useLive } from "@/lib/live/store"
import { pea, peaTalk } from "@/test/fixtures"

import { ActivityDetail } from "./activity-detail"

function show(...args: Parameters<typeof peaTalk>) {
  const { activity } = peaTalk(...args)
  const { container } = render(
    <ActivityDetail activity={activity} onView={() => undefined} />,
  )
  return container.textContent
}

describe("what two peas said", () => {
  beforeEach(() => {
    useLive.setState({ peas: { "pea-1": pea() } })
  })

  it("reads as a conversation in the thread that asked", () => {
    const text = show(1, "Senna")
    expect(text).toMatch(/MabelWhen is it\?SennaTuesday$/)
    expect(text).not.toContain("message:")
  })

  it("reads the same way round in the other thread", () => {
    expect(show(1, "Senna", { isAsker: false })).toMatch(
      /SennaWhen is it\?MabelTuesday$/,
    )
  })

  it("does not put an error in the other pea's mouth", () => {
    show(1, "Senna", { status: "error", outputPreview: "Senna is busy." })
    expect(
      screen.getByText("No answer from Senna. Senna is busy."),
    ).toBeInTheDocument()
  })

  it("says when it is still waiting", () => {
    show(1, "Senna", { status: "running", outputPreview: null, endedAt: null })
    expect(screen.getByText("Waiting for Senna…")).toBeInTheDocument()
  })
})
