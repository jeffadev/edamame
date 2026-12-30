import "./index.css"

import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { App } from "@/app"
import { ErrorBoundary } from "@/components/error-boundary"
import { loadApi, setApi } from "@/lib/api/client"
import { watchForUpdates } from "@/lib/app-update"
import { start } from "@/lib/live/sync"
import { watchForProblems } from "@/lib/report-problem"
import { trackKeyboard } from "@/lib/viewport"

const root = document.getElementById("root")
if (!root) {
  throw new Error("Missing #root element")
}

trackKeyboard()
setApi(await loadApi())
watchForProblems()
void start()
void watchForUpdates()

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
