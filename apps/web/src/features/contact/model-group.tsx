import { Check } from "lucide-react"

import { Group, Row } from "@/components/grouped-list"
import type { BrainGroup } from "@/lib/group-brains"

interface Brain {
  id: string
  label: string
  blurb: string
}

interface ModelGroupProps<Model extends Brain> {
  brains: BrainGroup<Model>[]
  value: Model["id"]
  onChange: (model: Model["id"]) => void
}

/** One card of models, or one per CLI when there are several. */
export function ModelGroup<Model extends Brain>({
  brains,
  value,
  onChange,
}: ModelGroupProps<Model>) {
  return brains.map(({ cli, label, models }) => (
    <Group key={cli} title={label === null ? "Brain" : `${label} brains`}>
      {models.map((model) => (
        <Row
          key={model.id}
          title={
            <>
              {model.label}
              {model.id === value && (
                <span className="sr-only">, selected</span>
              )}
            </>
          }
          detail={model.blurb}
          value={
            model.id === value ? (
              <Check aria-hidden="true" className="size-5 text-tint" />
            ) : undefined
          }
          onClick={() => {
            if (model.id !== value) {
              onChange(model.id)
            }
          }}
        />
      ))}
    </Group>
  ))
}
