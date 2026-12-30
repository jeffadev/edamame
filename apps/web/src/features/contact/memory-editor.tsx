import {
  type Memory,
  MEMORY_KINDS,
  MEMORY_TEXT_MAX,
} from "@edamame/shared/memories"
import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { FieldRow, RowTextarea } from "@/components/field-rows"
import { Group, Row } from "@/components/grouped-list"
import { SegmentedControl } from "@/components/segmented-control"
import { Sheet, SheetButton } from "@/components/sheet"
import { Switch } from "@/components/ui/switch"
import { api } from "@/lib/api/client"
import { QUERY_KEYS } from "@/lib/query-keys"
import { runAction } from "@/lib/run-action"

const KIND_OPTIONS = MEMORY_KINDS.map((value) => ({
  value,
  label: {
    fact: "Fact",
    preference: "Likes",
    person: "Person",
    project: "Project",
    note: "Note",
  }[value],
}))

interface MemoryEditorProps {
  peaId: string
  /** Null adds a new one. */
  memory: Memory | null
  isOpen: boolean
  onClose: () => void
}

export function MemoryEditor({
  peaId,
  memory,
  isOpen,
  onClose,
}: MemoryEditorProps) {
  const queryClient = useQueryClient()
  const [text, setText] = useState(memory?.text ?? "")
  const [kind, setKind] = useState(memory?.kind ?? "note")
  const [pinned, setPinned] = useState(memory?.pinned ?? false)
  const [isSaving, setIsSaving] = useState(false)

  async function run(work: () => Promise<unknown>) {
    setIsSaving(true)
    const worked = await runAction(work)
    setIsSaving(false)
    if (worked) {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.memory(peaId) })
      onClose()
    }
  }

  function save() {
    const input = { text: text.trim(), kind, pinned }
    return run(() =>
      memory
        ? api().updateMemory(memory.id, input)
        : api().createMemory(peaId, input),
    )
  }

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={memory ? "Edit memory" : "New memory"}
      leading={<SheetButton onClick={onClose}>Cancel</SheetButton>}
      trailing={
        <SheetButton
          isStrong
          disabled={text.trim() === "" || isSaving}
          onClick={() => void save()}
        >
          Save
        </SheetButton>
      }
    >
      <Group>
        <FieldRow label="Remember that…" isStacked>
          <RowTextarea
            value={text}
            maxLength={MEMORY_TEXT_MAX}
            onChange={(event) => {
              setText(event.target.value)
            }}
          />
        </FieldRow>
      </Group>
      <div className="mt-6">
        <SegmentedControl
          label="Kind"
          options={KIND_OPTIONS}
          value={kind}
          onChange={setKind}
        />
      </div>
      <Group footer="Pinned memories are always on the pea’s mind.">
        <FieldRow label="Pinned">
          <span className="flex-1" />
          <Switch
            checked={pinned}
            onCheckedChange={setPinned}
            className="h-7.75! w-12.75! [&>span]:size-6.75! [&>span]:bg-white! [&>span[data-checked]]:translate-x-5.25!"
          />
        </FieldRow>
      </Group>
      {memory && (
        <Group>
          <Row
            title="Forget this"
            tone="destructive"
            onClick={() => void run(() => api().deleteMemory(memory.id))}
          />
        </Group>
      )}
    </Sheet>
  )
}
