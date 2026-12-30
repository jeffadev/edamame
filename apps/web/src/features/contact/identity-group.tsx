import type { Pea } from "@edamame/shared/peas"
import { useState } from "react"

import { FieldRow, RowTextarea } from "@/components/field-rows"
import { Group } from "@/components/grouped-list"

import { savePea } from "./save-pea"

export function IdentityGroup({ pea }: { pea: Pea }) {
  return (
    <Group
      title="Who they are"
      footer="Written to the pea, so “you” is them. Changes take hold from the next message."
    >
      <LongField
        key={`personality-${pea.personality}`}
        label="Personality"
        value={pea.personality}
        placeholder="You are…"
        onSave={(personality) => savePea(pea.id, { personality })}
      />
      <LongField
        key={`purpose-${pea.purpose}`}
        label="Purpose"
        value={pea.purpose}
        placeholder="No job, just good company"
        onSave={(purpose) => savePea(pea.id, { purpose })}
      />
    </Group>
  )
}

interface LongFieldProps {
  label: string
  value: string
  placeholder: string
  onSave: (value: string) => Promise<boolean>
}

function LongField({ label, value, placeholder, onSave }: LongFieldProps) {
  const [text, setText] = useState(value)
  return (
    <FieldRow label={label} isStacked>
      <RowTextarea
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value)
        }}
        onBlur={() => {
          // On failure the text stays put, so nothing typed is lost.
          if (text.trim() !== value) {
            void onSave(text.trim())
          }
        }}
      />
    </FieldRow>
  )
}
