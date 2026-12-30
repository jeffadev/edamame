import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { createMockApi } from "@/lib/mock/mock-api"

import { ErrorBoundary } from "./error-boundary"

function Broken(): never {
  throw new TypeError("pea is undefined")
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("ErrorBoundary", () => {
  it("offers to reload when a part of the app breaks, and reports it", () => {
    vi.spyOn(console, "error").mockReturnValue(undefined)
    const reportProblem = vi.fn(() => Promise.resolve())
    setApi({ ...createMockApi(), reportProblem })
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    expect(screen.getByRole("alert")).toHaveTextContent("Something broke")
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
    expect(reportProblem).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        where: "web.screen",
        name: "TypeError",
        message: "pea is undefined",
      }),
    )
  })

  it("stays out of the way when nothing breaks", () => {
    render(<ErrorBoundary>all good</ErrorBoundary>)
    expect(screen.getByText("all good")).toBeInTheDocument()
  })
})
