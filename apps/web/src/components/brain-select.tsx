import type { BrainGroup } from "@/lib/group-brains"

import { RowSelect } from "./field-rows"

interface Brain {
  id: string
  label: string
}

interface BrainSelectProps<Model extends Brain> {
  brains: BrainGroup<Model>[]
  value: Model["id"] | undefined
  onChange: (id: Model["id"]) => void
}

/** Picks a model. Goes in a FieldRow. */
export function BrainSelect<Model extends Brain>({
  brains,
  value,
  onChange,
}: BrainSelectProps<Model>) {
  return (
    <RowSelect
      value={value}
      onChange={(event) => {
        const picked = brains
          .flatMap((group) => group.models)
          .find((model) => model.id === event.target.value)
        if (picked) {
          onChange(picked.id)
        }
      }}
    >
      {brains.map(({ cli, label, models }) => {
        const options = models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.label}
          </option>
        ))
        return label === null ? (
          options
        ) : (
          <optgroup key={cli} label={label}>
            {options}
          </optgroup>
        )
      })}
    </RowSelect>
  )
}
