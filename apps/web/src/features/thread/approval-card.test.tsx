import type { Approval, Purchase } from "@edamame/shared/approvals"
import { QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { queryClient } from "@/lib/query-client"
import { message, NOON } from "@/test/fixtures"

import { ApprovalCard } from "./approval-card"

const PURCHASE: Purchase = {
  kind: "purchase",
  status: "waiting",
  answeredAt: null,
  site: "shop.example",
  amount: "€23.90",
  card: null,
  always: false,
}
const answerApproval = vi.fn()

function renderCard(approval: Approval) {
  const item = message(1, {
    role: "system",
    noteKind: "needs_approval",
    approval,
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ApprovalCard
        message={item.message}
        approval={approval}
        isAnswered={false}
      />
    </QueryClientProvider>,
  )
}

function button(name: string) {
  return screen.getByRole("button", { name })
}

describe("ApprovalCard", () => {
  beforeEach(() => {
    answerApproval.mockReset().mockResolvedValue(message(1))
    setApi({ ...createMockApi(), answerApproval })
    useLive.setState({ threads: {}, drafts: {} })
    queryClient.clear()
  })

  it("says where and how much, and pays with the picked card", async () => {
    renderCard(PURCHASE)
    expect(screen.getByText("shop.example")).toBeInTheDocument()
    expect(screen.getByText("€23.90")).toBeInTheDocument()
    await userEvent.selectOptions(
      await screen.findByLabelText("Pay with"),
      "Treats (5100)",
    )
    await userEvent.click(button("Allow"))
    expect(answerApproval).toHaveBeenCalledWith("m1", {
      ...{ allow: true, cardId: "card-treats", always: false },
    })
  })

  it("can allow a site for good, but not a shared payment page", async () => {
    const { unmount } = renderCard(PURCHASE)
    await screen.findByLabelText("Pay with")
    await userEvent.click(screen.getByRole("checkbox"))
    await userEvent.click(button("Allow"))
    expect(answerApproval).toHaveBeenCalledWith(
      "m1",
      expect.objectContaining({ always: true }),
    )
    unmount()
    renderCard({ ...PURCHASE, site: "checkout.stripe.com" })
    expect(screen.queryByRole("checkbox")).toBeNull()
  })

  it("offers to add a card when there is none", async () => {
    setApi({
      ...createMockApi(),
      answerApproval,
      cards: () => Promise.resolve([]),
    })
    renderCard(PURCHASE)
    expect(
      await screen.findByRole("button", { name: "Add a card" }),
    ).toBeInTheDocument()
    expect(button("Allow")).toBeDisabled()
    expect(button("Deny")).toBeEnabled()
  })

  it("answers a plain question", async () => {
    renderCard({ kind: "action", status: "waiting", answeredAt: null })
    await userEvent.click(button("Deny"))
    expect(answerApproval).toHaveBeenCalledWith("m1", { allow: false })
  })

  it("shows only what was decided afterwards", () => {
    renderCard({
      ...PURCHASE,
      ...{ status: "allowed", answeredAt: NOON, card: "Treats", always: true },
    })
    expect(screen.getByText("Allowed")).toBeInTheDocument()
    expect(screen.getByText("With Treats, and always here")).toBeInTheDocument()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
