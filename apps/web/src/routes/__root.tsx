import { createRootRoute } from "@tanstack/react-router"

import { AppShell } from "@/app-shell"
import { BackToList } from "@/components/back-to-list"

export const Route = createRootRoute({
  component: AppShell,
  notFoundComponent: BackToList,
})
