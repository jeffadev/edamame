import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { createMockApi } from "@/lib/mock/mock-api"
import { message, pea } from "@/test/fixtures"

import { Composer } from "./composer"

const sendMessage = vi.fn(() =>
  Promise.resolve({ item: message(1, { role: "user" }), turnId: "t1" }),
)

describe("Composer while a pea is busy", () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false })
    setApi({ ...createMockApi(), sendMessage })
  })

  it("sends at any time, with stop beside it", async () => {
    render(
      <Composer
        pea={pea({ status: "browsing" })}
        onSent={vi.fn()}
        ref={null}
      />,
    )
    const stop = screen.getByRole("button", { name: "Stop Mabel" })
    await userEvent.type(screen.getByRole("textbox"), "also this")
    expect(stop).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Send" }))
    expect(sendMessage).toHaveBeenCalledWith(
      "pea-1",
      expect.objectContaining({ text: "also this" }),
    )
    expect(screen.getByRole("textbox")).toHaveValue("")
    expect(stop).toBeInTheDocument()
    // Send stays where it was, so a second tap cannot land on Stop.
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled()
  })
})
