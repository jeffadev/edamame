import type { Pea } from "@edamame/shared/peas"
import {
  type Routine,
  ROUTINE_PROMPT_MAX,
  ROUTINE_TITLE_MAX,
} from "@edamame/shared/routines"
import { useState } from "react"

import { FieldRow, RowInput, RowTextarea } from "@/components/field-rows"
import { Group, Row } from "@/components/grouped-list"
import { Sheet, SheetButton } from "@/components/sheet"
import { api } from "@/lib/api/client"
import { dropRoutine, putRoutineItem } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { runAction } from "@/lib/run-action"
import { momentText } from "@/lib/time"

import { ScheduleFields } from "./schedule-fields"
import {
  defaultScheduleForm,
  toSchedule,
  toScheduleForm,
} from "./schedule-form"

interface RoutineEditorProps {
  pea: Pea
  /** Null adds a new one. */
  routine: Routine | null
  isOpen: boolean
  onClose: () => void
}

const RUN_TEXT = {
  ok: "went fine",
  silent: "nothing worth saying",
  error: "had trouble",
}

export function RoutineEditor({
  pea,
  routine,
  isOpen,
  onClose,
}: RoutineEditorProps) {
  const homeTimezone = useLive((state) => state.settings?.timezone ?? "UTC")
  const [title, setTitle] = useState(routine?.title ?? "")
  const [prompt, setPrompt] = useState(routine?.prompt ?? "")
  const [schedule, setSchedule] = useState(() =>
    routine
      ? toScheduleForm(routine.schedule, Date.now())
      : defaultScheduleForm(Date.now()),
  )
  const [isSaving, setIsSaving] = useState(false)
  const timezone =
    routine?.schedule.kind === "cron" ? routine.schedule.timezone : homeTimezone
  const nextSchedule = toSchedule(schedule, timezone)
  const canSave =
    title.trim() !== "" && prompt.trim() !== "" && nextSchedule !== null

  async function save() {
    if (!nextSchedule) {
      return
    }
    setIsSaving(true)
    const input = {
      title: title.trim(),
      prompt: prompt.trim(),
      schedule: nextSchedule,
    }
    const saved = await runAction(async () => {
      putRoutineItem(
        routine
          ? await api().updateRoutine(routine.id, input)
          : await api().createRoutine({ peaId: pea.id, ...input }),
      )
    })
    setIsSaving(false)
    if (saved) {
      onClose()
    }
  }

  async function closeAfter(work: () => Promise<unknown>) {
    if (await runAction(work)) {
      onClose()
    }
  }

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={routine ? "Edit routine" : "New routine"}
      leading={<SheetButton onClick={onClose}>Cancel</SheetButton>}
      trailing={
        <SheetButton
          isStrong
          disabled={!canSave || isSaving}
          onClick={() => void save()}
        >
          Save
        </SheetButton>
      }
    >
      <Group footer="Peas can stay quiet when there’s nothing worth sending.">
        <FieldRow label="Title">
          <RowInput
            value={title}
            maxLength={ROUTINE_TITLE_MAX}
            placeholder="Morning hello"
            onChange={(event) => {
              setTitle(event.target.value)
            }}
          />
        </FieldRow>
        <FieldRow label={`What should ${pea.name} do?`} isStacked>
          <RowTextarea
            value={prompt}
            maxLength={ROUTINE_PROMPT_MAX}
            placeholder="Check the weather and tell me if I need a coat."
            onChange={(event) => {
              setPrompt(event.target.value)
            }}
          />
        </FieldRow>
      </Group>
      <ScheduleFields
        value={schedule}
        timezone={timezone}
        onChange={setSchedule}
      />
      {routine && (
        <>
          <Group
            footer={
              routine.lastRunAt === null
                ? "Hasn’t run yet."
                : `Last run: ${momentText(routine.lastRunAt)}${routine.lastStatus ? `, ${RUN_TEXT[routine.lastStatus]}` : ""}. Run ${String(routine.runCount)} times.`
            }
          >
            <Row
              title="Run it now"
              tone="tint"
              onClick={() =>
                void closeAfter(async () => {
                  putRoutineItem(await api().runRoutine(routine.id))
                })
              }
            />
          </Group>
          <Group>
            <Row
              title="Delete routine"
              tone="destructive"
              onClick={() =>
                void closeAfter(async () => {
                  await api().deleteRoutine(routine.id)
                  dropRoutine(routine)
                })
              }
            />
          </Group>
        </>
      )}
    </Sheet>
  )
}
