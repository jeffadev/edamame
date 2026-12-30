import { QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { createMockApi } from "@/lib/mock/mock-api"
import { queryClient } from "@/lib/query-client"

import { DetailsGroup } from "./details-group"

function renderGroup() {
  render(
    <QueryClientProvider client={queryClient}>
      <DetailsGroup />
    </QueryClientProvider>,
  )
}

describe("DetailsGroup", () => {
  beforeEach(() => {
    queryClient.clear()
    setApi(createMockApi())
  })

  it("adds an address, and only once name and email can be right", async () => {
    const api = createMockApi()
    const addDetails = vi.fn(api.addDetails)
    setApi({ ...api, addDetails })
    renderGroup()
    await userEvent.click(await screen.findByText("Add another address"))
    await userEvent.type(await screen.findByLabelText("First name"), "Sam")
    await userEvent.type(screen.getByLabelText("Email"), "sam@")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await userEvent.type(screen.getByLabelText("Email"), "example.com")
    await userEvent.type(screen.getByLabelText("City"), "York")
    await userEvent.selectOptions(screen.getByLabelText("Country"), "GB")
    await userEvent.type(screen.getByLabelText("Call it"), "Work")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("York, United Kingdom")).toBeInTheDocument()
    expect(addDetails).toHaveBeenCalledWith(
      expect.objectContaining({ label: "Work", city: "York", country: "GB" }),
    )
  })

  it("changes an address, and deletes it after a second tap", async () => {
    renderGroup()
    await userEvent.click(await screen.findByText("Home"))
    const street = await screen.findByLabelText("Street and number")
    expect(street).toHaveValue("12 Mill Lane")
    await userEvent.clear(street)
    await userEvent.type(street, "3 New Road")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    const changed = await screen.findByText("3 New Road, Leeds, United Kingdom")
    await userEvent.click(changed)
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete details" }),
    )
    await userEvent.click(
      screen.getByRole("button", { name: "Tap again to delete" }),
    )
    expect(await screen.findByText("Add your details")).toBeInTheDocument()
  })
})
