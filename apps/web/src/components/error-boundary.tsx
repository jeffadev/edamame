import { Component, type ReactNode } from "react"

import { reportProblem } from "@/lib/report-problem"

import { BrokenScreen } from "./broken-screen"

interface ErrorBoundaryProps {
  children: ReactNode
}

/** Around the whole app: without it, one broken part leaves a blank page. */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  { isBroken: boolean }
> {
  override state = { isBroken: false }

  static getDerivedStateFromError() {
    return { isBroken: true }
  }

  override componentDidCatch(error: unknown) {
    reportProblem("web.screen", error)
  }

  override render() {
    return this.state.isBroken ? (
      <div className="fixed inset-0">
        <BrokenScreen />
      </div>
    ) : (
      this.props.children
    )
  }
}
