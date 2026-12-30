import type { ModelInfo, PeaModel } from "@edamame/shared/models"
import { type CreatePeaInput, PEA_NAME_MAX } from "@edamame/shared/peas"
import { type SubmitEvent, useState } from "react"

import { BrainSelect } from "@/components/brain-select"
import { FieldRow, RowInput, RowTextarea } from "@/components/field-rows"
import { Group } from "@/components/grouped-list"
import { Button } from "@/components/ui/button"
import type { BrainGroup } from "@/lib/group-brains"

interface SproutFormProps {
  brains: BrainGroup<ModelInfo>[]
  defaultModel: PeaModel | undefined
  isSprouting: boolean
  fullMessage: string | null
  error: string | null
  onSprout: (input: CreatePeaInput) => void
}

/** Every field is optional. Left empty, the pea works itself out. */
export function SproutForm({
  brains,
  defaultModel,
  isSprouting,
  fullMessage,
  error,
  onSprout,
}: SproutFormProps) {
  const [name, setName] = useState("")
  const [personality, setPersonality] = useState("")
  const [purpose, setPurpose] = useState("")
  const [model, setModel] = useState(defaultModel)
  const isBlank = [name, personality, purpose].every(
    (text) => text.trim() === "",
  )

  function onSubmit(event: SubmitEvent) {
    event.preventDefault()
    onSprout({
      name: name.trim() || undefined,
      personality: personality.trim() || undefined,
      purpose: purpose.trim() || undefined,
      model,
    })
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="mx-auto max-w-80 text-center text-[15px] text-pretty text-muted-foreground">
        {isSprouting
          ? "Something’s moving in there…"
          : "Fill in what you like, or nothing at all and see who turns up."}
      </p>
      <fieldset disabled={isSprouting} className="disabled:opacity-50">
        <Group>
          <FieldRow label="Name">
            <RowInput
              value={name}
              maxLength={PEA_NAME_MAX}
              placeholder="They’ll pick one"
              autoComplete="off"
              onChange={(event) => {
                setName(event.target.value)
              }}
            />
          </FieldRow>
          <FieldRow label="Personality" isStacked>
            <RowTextarea
              rows={2}
              value={personality}
              placeholder="Dry, kind, obsessed with trains"
              onChange={(event) => {
                setPersonality(event.target.value)
              }}
            />
          </FieldRow>
          <FieldRow label="Purpose" isStacked>
            <RowTextarea
              rows={2}
              value={purpose}
              placeholder="A job, if they have one"
              onChange={(event) => {
                setPurpose(event.target.value)
              }}
            />
          </FieldRow>
          <FieldRow label="Brain">
            <BrainSelect brains={brains} value={model} onChange={setModel} />
          </FieldRow>
        </Group>
      </fieldset>
      <p
        role="alert"
        className="min-h-6 px-4 pt-3 text-center text-[15px] text-warning"
      >
        {error ?? fullMessage}
      </p>
      <Button
        type="submit"
        disabled={isSprouting || fullMessage !== null}
        className="mt-1 h-12 w-full text-[17px]"
      >
        {isSprouting
          ? "Sprouting…"
          : isBlank
            ? "Surprise me"
            : "Sprout this pea"}
      </Button>
    </form>
  )
}
