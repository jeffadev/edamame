import { createFileRoute } from "@tanstack/react-router"

import { ProblemsScreen } from "@/features/problems/problems-screen"
import { problemsQuery } from "@/lib/problems-query"
import { queryClient } from "@/lib/query-client"

export const Route = createFileRoute("/settings/problems")({
  loader: () => {
    // Not awaited: the list has its own loading and error states.
    queryClient.query(problemsQuery()).catch(() => undefined)
  },
  component: ProblemsScreen,
})
