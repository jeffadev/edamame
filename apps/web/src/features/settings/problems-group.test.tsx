import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { setApi } from "@/lib/api/client"
import type { EdamameApi } from "@/lib/api/types"
import { putSettings } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"

import { ProblemsGroup } from "./problems-group"

let api: EdamameApi

function LiveGroup() {
  const settings = useLive((state) => state.settings)
  return settings && <ProblemsGroup settings={settings} />
}

/** In a router, as one of its rows is a link. */
function renderGroup() {
  const router = createRouter({
    routeTree: createRootRoute({ component: LiveGroup }),
    history: createMemoryHistory(),
  })
  render(<RouterProvider router={router} />)
}

describe("ProblemsGroup", () => {
  beforeEach(async () => {
    api = createMockApi()
    setApi(api)
    putSettings(await api.settings())
  })

  it("shares nothing until it is switched on, and stops again", async () => {
    renderGroup()
    const toggle = await screen.findByRole("switch", {
      name: "Share error reports",
    })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await expect.poll(() => toggle.ariaChecked).toBe("true")
    expect((await api.settings()).shareDiagnostics).toBe(true)
    await userEvent.click(toggle)
    await expect.poll(() => toggle.ariaChecked).toBe("false")
    expect((await api.settings()).shareDiagnostics).toBe(false)
  })

  it("has no switch where there is nowhere to send to", async () => {
    putSettings({ ...(await api.settings()), canShareDiagnostics: false })
    renderGroup()
    expect(await screen.findByText("Not available")).toBeInTheDocument()
    expect(screen.queryByRole("switch")).toBeNull()
    expect(
      screen.getByText(/only kept on your own machine/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Recent problems" }),
    ).toHaveAttribute("href", "/settings/problems")
  })
})
