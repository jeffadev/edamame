import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { OutboxEntry } from "@/lib/live/outbox"
import { message } from "@/test/fixtures"

import { BubbleRow } from "./bubble-row"

const { message: said } = message(1)

function show(outbox: OutboxEntry | null = null) {
  const onPress = vi.fn()
  render(
    <BubbleRow
      message={said}
      seq={1}
      outbox={outbox}
      isFirst
      isLast
      isDelivered={false}
      isHighlighted={false}
      onPress={onPress}
    />,
  )
  return onPress
}

describe("BubbleRow", () => {
  it("opens the tapbacks from its button, a double-click or Enter", async () => {
    const user = userEvent.setup()
    const onPress = show()
    await user.click(screen.getByRole("button", { name: "React or copy" }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onPress).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: said }),
    )
    await user.dblClick(screen.getByText(said.text))
    expect(onPress).toHaveBeenCalledTimes(2)
    screen.getByRole("group").focus()
    await user.keyboard("{Enter}")
    expect(onPress).toHaveBeenCalledTimes(3)
  })

  it("has nothing to react to until the message is sent", () => {
    show({
      localId: 1,
      afterSeq: 0,
      text: said.text,
      attachments: [],
      createdAt: said.createdAt,
      status: "sending",
    })
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
