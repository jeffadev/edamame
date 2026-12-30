import type { Problem } from "@edamame/shared/problems"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { EmptyState } from "@/components/empty-state"
import { Group, Row } from "@/components/grouped-list"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { useLive } from "@/lib/live/store"
import { problemsQuery } from "@/lib/problems-query"
import { listTime } from "@/lib/time"

import { ClearProblemsDialog } from "./clear-problems-dialog"
import { ProblemSheet } from "./problem-sheet"
import { problemTitle, timesText } from "./problem-text"

export function ProblemsList() {
  const problems = useQuery(problemsQuery())
  const [isClearing, setIsClearing] = useState(false)
  // The problem outlives `isOpen`, so it stays while the sheet slides away.
  const [shown, setShown] = useState<{
    problem: Problem | null
    isOpen: boolean
  }>({ problem: null, isOpen: false })

  if (problems.isPending) {
    return <LoadingPeas label="Loading recent problems" />
  }
  if (!problems.data) {
    return (
      <LoadError
        error={problems.error}
        onRetry={() => void problems.refetch()}
      />
    )
  }
  return (
    <>
      {problems.data.length === 0 ? (
        <EmptyState title="Nothing broke lately" seed="happy-pea">
          When something goes wrong, it’s kept here for a month.
        </EmptyState>
      ) : (
        <>
          <Group footer="Kept on your machine for a month. Tap one to see all of it, and what a shared report would have.">
            {problems.data.map((problem) => (
              <ProblemRow
                key={problem.id}
                problem={problem}
                onOpen={() => {
                  setShown({ problem, isOpen: true })
                }}
              />
            ))}
          </Group>
          <Group>
            <Row
              title="Clear the list"
              tone="destructive"
              onClick={() => {
                setIsClearing(true)
              }}
            />
          </Group>
        </>
      )}
      <ClearProblemsDialog isOpen={isClearing} onOpenChange={setIsClearing} />
      {shown.problem && (
        <ProblemSheet
          problem={shown.problem}
          isOpen={shown.isOpen}
          onClose={() => {
            setShown((current) => ({ ...current, isOpen: false }))
          }}
        />
      )}
    </>
  )
}

interface ProblemRowProps {
  problem: Problem
  onOpen: () => void
}

function ProblemRow({ problem, onOpen }: ProblemRowProps) {
  const pea = useLive((state) => state.peas[problem.peaId ?? ""])
  const often = timesText(problem.count)
  return (
    <Row
      title={problemTitle(problem)}
      detail={pea ? `${pea.name}, ${often.toLowerCase()}` : often}
      value={listTime(problem.lastSeenAt)}
      hasChevron
      onClick={onOpen}
    />
  )
}
