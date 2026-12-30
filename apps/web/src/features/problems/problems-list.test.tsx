import { QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { setApi } from "@/lib/api/client"
import { createMockApi } from "@/lib/mock/mock-api"
import { queryClient } from "@/lib/query-client"

import { ProblemsList } from "./problems-list"

function renderList() {
  render(
    <QueryClientProvider client={queryClient}>
      <ProblemsList />
    </QueryClientProvider>,
  )
}

describe("ProblemsList", () => {
  beforeEach(() => {
    queryClient.clear()
    setApi(createMockApi())
  })

  it("lists what went wrong and how often, newest first", async () => {
    renderList()
    await screen.findByText("A pea was cut off halfway")
    const rows = screen.getAllByRole("button").map((row) => row.textContent)
    expect(rows[0]).toContain("A pea was cut off halfway3 times")
    expect(rows[1]).toContain("Something a pea tried brokeOnce")
    expect(rows[2]).toContain("A restart cut a pea off")
  })

  it("shows what is kept, and exactly what would be shared", async () => {
    const api = createMockApi()
    const [, problem] = await api.problems()
    setApi(api)
    renderList()
    await userEvent.click(
      await screen.findByText("Something a pea tried broke"),
    )
    const sheet = within(await screen.findByRole("dialog"))
    expect(sheet.getByText(problem?.message ?? "?")).toBeInTheDocument()
    expect(sheet.getByText("browser_read")).toBeInTheDocument()
    const shared = sheet.getByLabelText("What would be shared").textContent
    expect(JSON.parse(shared)).toEqual(problem?.report)
    expect(sheet.getByText(/This has not been shared/)).toBeInTheDocument()
  })

  it("copes with a kind it has never heard of", async () => {
    const [problem] = await createMockApi().problems()
    if (!problem) {
      throw new Error("The demo has no problems")
    }
    const newer = { ...problem, kind: "sun_burnt_out" }
    setApi({ ...createMockApi(), problems: () => Promise.resolve([newer]) })
    renderList()
    expect(await screen.findByText("Something went wrong")).toBeInTheDocument()
  })

  it("clears the list, but only after asking", async () => {
    renderList()
    await userEvent.click(await screen.findByText("Clear the list"))
    await userEvent.click(await screen.findByRole("button", { name: "Keep" }))
    expect(screen.getByText("A pea was cut off halfway")).toBeInTheDocument()
    await userEvent.click(screen.getByText("Clear the list"))
    await userEvent.click(await screen.findByRole("button", { name: "Clear" }))
    expect(await screen.findByText("Nothing broke lately")).toBeInTheDocument()
  })
})
