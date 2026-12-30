import type { Pea } from "@edamame/shared/peas"
import type { Routine } from "@edamame/shared/routines"
import { Plus } from "lucide-react"
import { useEffect, useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { Switch } from "@/components/ui/switch"
import { api } from "@/lib/api/client"
import { loadRoutines, putRoutineItem } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { runAction } from "@/lib/run-action"
import { momentText } from "@/lib/time"

import { AddButton } from "./add-button"
import { RoutineEditor } from "./routine-editor"

export function RoutinesGroup({ pea }: { pea: Pea }) {
  const routines = useLive((state) => state.routines[pea.id])
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState<{
    routine: Routine | null
    isOpen: boolean
    /** Fresh form each time the editor opens. */
    count: number
  }>({ routine: null, isOpen: false, count: 0 })

  useEffect(() => {
    loadRoutines(pea.id).catch(setError)
  }, [pea.id])

  function edit(routine: Routine | null) {
    setEditing(({ count }) => ({ routine, isOpen: true, count: count + 1 }))
  }

  return (
    <>
      <Group
        title="Routines"
        action={
          <AddButton
            label="Add a routine"
            onClick={() => {
              edit(null)
            }}
          />
        }
      >
        {routines === undefined && error === null && (
          <LoadingPeas label="Loading routines" />
        )}
        {routines === undefined && error !== null && (
          <LoadError
            error={error}
            onRetry={() => {
              setError(null)
              loadRoutines(pea.id).catch(setError)
            }}
          />
        )}
        {routines?.map((routine) => (
          <RoutineRow
            key={routine.id}
            routine={routine}
            onEdit={() => {
              edit(routine)
            }}
          />
        ))}
        {routines?.length === 0 && (
          <Row
            icon={<Plus className="size-5 text-tint" />}
            title="Add a routine"
            detail={`Something ${pea.name} does on its own: a morning hello, a weekly check.`}
            onClick={() => {
              edit(null)
            }}
          />
        )}
      </Group>
      <RoutineEditor
        key={editing.count}
        pea={pea}
        routine={editing.routine}
        isOpen={editing.isOpen}
        onClose={() => {
          setEditing((current) => ({ ...current, isOpen: false }))
        }}
      />
    </>
  )
}

function runText(routine: Routine) {
  if (!routine.enabled) {
    return "Off"
  }
  return routine.nextRunAt === null
    ? "Nothing planned"
    : `Next: ${momentText(routine.nextRunAt)}`
}

function RoutineRow({
  routine,
  onEdit,
}: {
  routine: Routine
  onEdit: () => void
}) {
  return (
    <div className="flex items-center pr-4">
      <div className="min-w-0 flex-1">
        <Row
          title={routine.title}
          detail={
            <>
              {routine.scheduleText}
              <br />
              {runText(routine)}
              {routine.lastStatus === "error" && (
                <span className="text-warning"> · last run had trouble</span>
              )}
            </>
          }
          onClick={onEdit}
        />
      </div>
      <Switch
        aria-label={`${routine.title} on`}
        checked={routine.enabled}
        onCheckedChange={(enabled) =>
          void runAction(async () => {
            putRoutineItem(await api().updateRoutine(routine.id, { enabled }))
          })
        }
        className="h-7.75! w-12.75! [&>span]:size-6.75! [&>span]:bg-white! [&>span[data-checked]]:translate-x-5.25!"
      />
    </div>
  )
}
