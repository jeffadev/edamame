import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { FindCards } from "./find-cards"

const FINDS = [
  {
    title: "Joggers",
    url: "https://www.shop.example/joggers",
    price: "£20",
    note: "only M left",
    imageUrl: "/api/attachments/1",
  },
  {
    title: "Cords",
    url: "https://shop.example/cords",
    price: null,
    note: null,
    imageUrl: null,
  },
  {
    title: "Slacks",
    url: "https://shop.example/slacks",
    price: "£30",
    note: null,
    imageUrl: "/api/attachments/3",
  },
]

describe("FindCards", () => {
  beforeAll(() => {
    // jsdom has no layout and no dialogs.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn()
        disconnect = vi.fn()
      },
    )
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true
      },
      close: () => undefined,
    })
  })

  it("links each card to its own page", () => {
    render(<FindCards finds={FINDS} />)
    const links = screen.getAllByRole("link")
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      FINDS.map(({ url }) => url),
    )
    expect(links[0]).toHaveTextContent("Joggers£20only M leftshop.example")
  })

  it("keeps the numbers when the large view skips one without a picture", async () => {
    const user = userEvent.setup()
    render(<FindCards finds={FINDS} />)
    await user.click(screen.getByRole("button", { name: /Joggers/ }))
    expect(screen.getByText("1. Joggers · £20")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByText("3. Slacks · £30")).toBeInTheDocument()
  })
})
