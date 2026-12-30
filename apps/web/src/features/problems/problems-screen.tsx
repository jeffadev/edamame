import { Screen } from "@/components/screen"

import { ProblemsList } from "./problems-list"

export function ProblemsScreen() {
  return (
    <Screen
      title="Recent problems"
      back={{ to: "/settings", label: "Back to Settings" }}
    >
      <ProblemsList />
    </Screen>
  )
}
