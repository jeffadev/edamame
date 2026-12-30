import { QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { createMockApi } from "@/lib/mock/mock-api"
import { queryClient } from "@/lib/query-client"

import { CardsGroup } from "./cards-group"

function renderGroup() {
  render(
    <QueryClientProvider client={queryClient}>
      <CardsGroup />
    </QueryClientProvider>,
  )
}

describe("CardsGroup", () => {
  beforeEach(() => {
    queryClient.clear()
    setApi(createMockApi())
  })

  it("adds a card, and only once it can be right", async () => {
    const api = createMockApi()
    const addCard = vi.fn(api.addCard)
    setApi({ ...api, addCard })
    renderGroup()
    await screen.findByText("Everyday")
    await userEvent.click(screen.getByRole("button", { name: "Add a card" }))
    const number = await screen.findByLabelText("Number")
    await userEvent.type(number, "4242424242424241")
    expect(screen.getByRole("alert")).toHaveTextContent("typo")
    await userEvent.type(number, "{Backspace}2")
    await userEvent.type(screen.getByLabelText("Expires"), "0439")
    await userEvent.type(screen.getByLabelText("Security code"), "737")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await userEvent.type(screen.getByLabelText("Name on card"), "Sam Green")
    await userEvent.type(screen.getByLabelText("Call it"), "Garden")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Garden")).toBeInTheDocument()
    expect(addCard).toHaveBeenCalledWith(
      expect.objectContaining({ expMonth: 4, expYear: 2039, code: "737" }),
    )
    // As a value of its own: a time may well have 737 in it.
    expect(JSON.stringify(queryClient.getQueryCache().getAll())).not.toMatch(
      /4242 4242|"737\\?"/,
    )
  })

  it("takes a site back, and deletes a card after a second tap", async () => {
    renderGroup()
    await userEvent.click(await screen.findByText("Everyday"))
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Ask again on seedswap.example",
      }),
    )
    await expect.poll(() => screen.queryByText("seedswap.example")).toBeNull()
    expect(screen.getByText("greengrocer.example")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Delete card" }))
    await userEvent.click(
      screen.getByRole("button", { name: "Tap again to delete" }),
    )
    await expect
      .poll(() => screen.queryByRole("button", { name: /^Everyday/ }))
      .toBeNull()
  })
})
