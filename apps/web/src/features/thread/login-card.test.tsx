import type { LoginRequest } from "@edamame/shared/logins"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api/api-error"
import { setApi } from "@/lib/api/client"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"
import { queryClient } from "@/lib/query-client"
import { QUERY_KEYS } from "@/lib/query-keys"
import { message, NOON, PEA_ID } from "@/test/fixtures"

import { LoginCard } from "./login-card"

const WAITING: LoginRequest = {
  site: "library.example",
  fields: [
    { key: "username", label: "Email", kind: "text" },
    { key: "password", label: "Password", kind: "password" },
  ],
  status: "waiting",
  saved: false,
  answeredAt: null,
}
const EMAIL = "typed-into-email"
const SECRET = "typed-into-password"

function itemWith(login: LoginRequest) {
  return message(1, { role: "system", noteKind: "needs_login", login })
}

const FILLED = itemWith({
  ...WAITING,
  status: "filled",
  saved: true,
  answeredAt: NOON,
})
const fillLogin = vi.fn()
const declineLogin = vi.fn()

function renderCard(login = WAITING) {
  const { message: note } = itemWith(login)
  return render(<LoginCard message={note} login={login} isAnswered={false} />)
}

function email() {
  return screen.getByLabelText("Email")
}

function password() {
  return screen.getByLabelText("Password")
}

function send() {
  return screen.getByRole("button", { name: "Send" })
}

describe("LoginCard", () => {
  beforeEach(() => {
    fillLogin.mockReset().mockResolvedValue(FILLED)
    declineLogin.mockReset().mockResolvedValue(FILLED)
    setApi({ ...createMockApi(), fillLogin, declineLogin })
    useLive.setState({ threads: {}, drafts: {} })
    queryClient.clear()
  })

  it("says where it goes, and waits for every field", async () => {
    renderCard()
    expect(screen.getByText("library.example")).toBeInTheDocument()
    expect(send()).toBeDisabled()
    await userEvent.type(email(), EMAIL)
    expect(send()).toBeDisabled()
    await userEvent.type(password(), SECRET)
    expect(send()).toBeEnabled()
    await userEvent.clear(email())
    expect(send()).toBeDisabled()
  })

  it("masks a password until asked", async () => {
    renderCard()
    expect(password()).toHaveAttribute("type", "password")
    await userEvent.click(screen.getByRole("button", { name: "Show Password" }))
    expect(password()).toHaveAttribute("type", "text")
    expect(password()).toHaveAttribute("autocomplete", "off")
    expect(password()).not.toHaveAttribute("name")
  })

  it("sends on return in the last field, then forgets what was typed", async () => {
    queryClient.setQueryData(QUERY_KEYS.logins, [])
    renderCard()
    await userEvent.type(email(), `${EMAIL}{Enter}`)
    expect(password()).toHaveFocus()
    expect(fillLogin).not.toHaveBeenCalled()
    await userEvent.type(password(), `${SECRET}{Enter}`)
    expect(fillLogin).toHaveBeenCalledExactlyOnceWith("m1", {
      values: { username: EMAIL, password: SECRET },
      save: true,
    })
    await vi.waitFor(() => {
      expect(email()).toHaveValue("")
    })
    expect(password()).toHaveValue("")
    expect(queryClient.getQueryState(QUERY_KEYS.logins)?.isInvalidated).toBe(
      true,
    )
    expect(useLive.getState().threads[PEA_ID]?.items).toEqual([FILLED])
    const kept = JSON.stringify([
      useLive.getState(),
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.state),
      queryClient
        .getMutationCache()
        .getAll()
        .map((entry) => entry.state),
      Object.entries(localStorage),
      Object.entries(sessionStorage),
      window.location.href,
    ])
    expect(kept).not.toContain(SECRET)
    expect(kept).not.toContain(EMAIL)
  })

  it("doesn't save when unticked", async () => {
    renderCard()
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Save for next time" }),
    )
    await userEvent.type(email(), EMAIL)
    await userEvent.type(password(), SECRET)
    await userEvent.click(send())
    expect(fillLogin).toHaveBeenCalledWith(
      "m1",
      expect.objectContaining({ save: false }),
    )
  })

  it("keeps what was typed when sending fails", async () => {
    fillLogin.mockRejectedValueOnce(new ApiError(500, "oops", "Try again."))
    renderCard()
    await userEvent.type(email(), EMAIL)
    await userEvent.type(password(), SECRET)
    await userEvent.click(send())
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again.")
    expect(password()).toHaveValue(SECRET)
    expect(send()).toBeEnabled()
  })

  it("can be turned down without filling anything in", async () => {
    renderCard()
    await userEvent.click(screen.getByRole("button", { name: "Not now" }))
    expect(declineLogin).toHaveBeenCalledExactlyOnceWith("m1")
    expect(fillLogin).not.toHaveBeenCalled()
  })

  it.each([
    [{ status: "filled", saved: true }, ["Filled in", "Saved for next time"]],
    [{ status: "filled", saved: false }, ["Filled in", "Not saved"]],
    [{ status: "declined", saved: false }, ["Skipped"]],
  ] as const)("shows only what happened: %o", (answer, texts) => {
    const { container } = renderCard({ ...WAITING, ...answer })
    for (const text of texts) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    expect(container.querySelector("input, button")).toBeNull()
  })
})
