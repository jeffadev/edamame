import { DEFAULT_USER_NAME } from "@edamame/shared/settings"
import { QueryClientProvider } from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { useEffect } from "react"

import { BrokenScreen } from "@/components/broken-screen"
import { ConnectionPill } from "@/components/connection-pill"
import { EmptyState } from "@/components/empty-state"
import { LoadingPeas } from "@/components/loading-peas"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { LoginScreen } from "@/features/auth/login-screen"
import { WelcomeScreen } from "@/features/welcome/welcome-screen"
import { useLive } from "@/lib/live/store"
import { start } from "@/lib/live/sync"
import { queryClient } from "@/lib/query-client"
import { reportProblem } from "@/lib/report-problem"
import { routeTree } from "@/routeTree.gen"

const RETRY_EVERY_MS = 4000
/** Long enough that crossing the screen does not set hints off. */
const HINT_DELAY_MS = 400

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  // The router catches what breaks in a route, before the app's own boundary.
  defaultErrorComponent: BrokenScreen,
  defaultOnCatch: (error) => {
    reportProblem("web.screen", error)
  },
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

/** The server is away, often only while it restarts: keep knocking. */
function Unreachable() {
  useEffect(() => {
    const timer = setInterval(() => {
      void start({ quietly: true })
    }, RETRY_EVERY_MS)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return (
    <div className="fixed inset-0">
      <EmptyState
        title="Can’t find your peas"
        seed="lost-pea-2"
        action={
          <Button className="mt-2 h-11 px-6" onClick={() => void start()}>
            Try again
          </Button>
        }
      >
        The server isn’t answering. Check that it’s running and that you’re on
        the right network.
      </EmptyState>
    </div>
  )
}

function Gate() {
  const phase = useLive((state) => state.phase)
  const isNameless = useLive(
    (state) => state.settings?.userName === DEFAULT_USER_NAME,
  )
  switch (phase) {
    case "loading":
      return (
        <div className="fixed inset-0">
          <LoadingPeas label="Getting your peas" />
        </div>
      )
    case "login":
      return <LoginScreen />
    case "unreachable":
      return <Unreachable />
    case "ready":
      return isNameless ? <WelcomeScreen /> : <RouterProvider router={router} />
  }
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delay={HINT_DELAY_MS}>
        <Gate />
        <ConnectionPill />
        <Toaster theme="dark" position="top-center" />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
