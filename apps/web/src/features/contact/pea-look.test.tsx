import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { pea } from "@/test/fixtures"

import { PeaLook } from "./pea-look"

it("gives the pea the look the server picked, one press at a time", async () => {
  const before = pea()
  const after = pea({ avatarSeed: "other", hue: 245 })
  // Answers when told to, so the second press is sure to come before it.
  const waiting: (() => void)[] = []
  const refreshLook = vi.fn(async () => {
    await new Promise<void>((resolve) => {
      waiting.push(resolve)
    })
    return after
  })
  setApi({ ...createMockApi(), refreshLook })
  render(<PeaLook pea={before} />)
  const button = screen.getByRole("button", { name: "Give Mabel a new look" })
  await userEvent.click(button)
  await userEvent.click(button)
  expect(refreshLook).toHaveBeenCalledExactlyOnceWith(before.id)
  waiting.shift()?.()
  await vi.waitFor(() => {
    expect(useLive.getState().peas[before.id]).toEqual(after)
  })
  await userEvent.click(button)
  expect(refreshLook).toHaveBeenCalledTimes(2)
})
