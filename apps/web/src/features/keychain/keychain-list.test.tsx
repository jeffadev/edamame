import type { SavedLogin } from "@edamame/shared/logins"
import { QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { setApi } from "@/lib/api/client"
import { createMockApi } from "@/lib/mock/mock-api"
import { queryClient } from "@/lib/query-client"

import { SEARCH_FROM } from "./find-logins"
import { KeychainList } from "./keychain-list"

function renderList() {
  render(
    <QueryClientProvider client={queryClient}>
      <KeychainList />
    </QueryClientProvider>,
  )
}

function savedLogins(count: number): SavedLogin[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `login-${String(index)}`,
    site: `site-${String(index)}.example`,
    fields: [
      { key: "username", label: "Email", kind: "text" },
      { key: "password", label: "Password", kind: "password" },
    ],
    createdAt: 0,
    updatedAt: 0,
    lastUsedAt: index === 0 ? null : Date.now(),
  }))
}

/** A server with this many logins, that really forgets the deleted ones. */
function serve(count: number) {
  let logins = savedLogins(count)
  setApi({
    ...createMockApi(),
    logins: () => Promise.resolve(logins),
    deleteLogin: (id) => {
      logins = logins.filter((login) => login.id !== id)
      return Promise.resolve()
    },
  })
}

function sites() {
  return screen.getAllByText(/\.example$/).map((item) => item.textContent)
}

const DELETE_FILMS = "Delete the login for regalpea.example"

describe("KeychainList", () => {
  beforeEach(() => {
    queryClient.clear()
    setApi(createMockApi())
  })

  it("lists sites, what's kept and when it was used", async () => {
    serve(2)
    renderList()
    expect(await screen.findByText("site-0.example")).toBeInTheDocument()
    expect(screen.getAllByText("Email, Password")).toHaveLength(2)
    expect(screen.getByText("Last used today")).toBeInTheDocument()
    expect(screen.getByText("Not used yet")).toBeInTheDocument()
  })

  it("sorts by site", async () => {
    renderList()
    await screen.findByText("regalpea.example")
    const shown = sites()
    expect(shown[0]).toBe("allotments.example")
    expect(shown).toEqual(shown.toSorted())
  })

  it("deletes one, but only after asking", async () => {
    renderList()
    const trash = await screen.findByRole("button", { name: DELETE_FILMS })
    await userEvent.click(trash)
    await userEvent.click(await screen.findByRole("button", { name: "Keep" }))
    expect(screen.getByText("regalpea.example")).toBeInTheDocument()
    await userEvent.click(trash)
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }))
    await expect.poll(() => screen.queryByText("regalpea.example")).toBeNull()
    expect(screen.getByText("seedswap.example")).toBeInTheDocument()
  })

  it("finds a site by part of its name", async () => {
    renderList()
    await userEvent.type(await screen.findByRole("searchbox"), " SEED")
    expect(sites()).toEqual(["seedswap.example"])
    await userEvent.type(screen.getByRole("searchbox"), "zzz")
    expect(screen.getByText("No login for “SEEDzzz”.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }))
    expect(screen.getByText("regalpea.example")).toBeInTheDocument()
  })

  it("has no search for a short list", async () => {
    serve(SEARCH_FROM - 1)
    renderList()
    await screen.findByText("site-0.example")
    expect(screen.queryByRole("searchbox")).toBeNull()
  })

  it("stops filtering when a delete takes the search away", async () => {
    serve(SEARCH_FROM)
    renderList()
    await userEvent.type(await screen.findByRole("searchbox"), "site-3")
    await userEvent.click(screen.getByRole("button", { name: /^Delete/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }))
    await expect.poll(() => screen.queryByRole("searchbox")).toBeNull()
    expect(sites()).toHaveLength(SEARCH_FROM - 1)
  })

  it("says so when there are none", async () => {
    serve(0)
    renderList()
    expect(await screen.findByText("Nothing saved yet")).toBeInTheDocument()
  })

  it("offers another go when it can't load", async () => {
    setApi({
      ...createMockApi(),
      logins: () => Promise.reject(new Error("no")),
    })
    renderList()
    expect(
      await screen.findByRole(
        "button",
        { name: "Try again" },
        { timeout: 9000 },
      ),
    ).toBeInTheDocument()
  }, 10_000)
})
