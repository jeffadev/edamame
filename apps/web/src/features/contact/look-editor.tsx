import {
  customLook,
  type Look,
  type LookInput,
  pickLook,
} from "@edamame/shared/avatar-look"
import { avatarTraits } from "@edamame/shared/avatar-traits"
import type { Pea } from "@edamame/shared/peas"
import { RotateCcw, Shuffle } from "lucide-react"
import { useState } from "react"

import { PeaAvatar } from "@/components/pea/pea-avatar"
import { Sheet, SheetButton } from "@/components/sheet"
import { api } from "@/lib/api/client"
import { putPea } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { runAction } from "@/lib/run-action"

import { LookChoices } from "./look-choices"

interface LookEditorProps {
  pea: Pea
  isOpen: boolean
  onClose: () => void
}

function choices(look: Look): LookInput {
  return { hue: look.hue, traits: avatarTraits(look.avatarSeed) }
}

const PREVIEW_BUTTON =
  "flex min-h-11 min-w-14 flex-col items-center justify-center gap-1.5 rounded-xl text-[13px] text-tint outline-none hover:bg-tint/10 focus-visible:ring-2 focus-visible:ring-ring active:opacity-60 disabled:text-muted-foreground disabled:opacity-50"

export function LookEditor({ pea, isOpen, onClose }: LookEditorProps) {
  // Follow changes from other devices until there is a draft of our own.
  const [draft, setDraft] = useState<Look | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const preview = draft ?? pea
  const value = choices(preview)

  function isSaved(look: Look) {
    return look.avatarSeed === pea.avatarSeed && look.hue === pea.hue
  }

  function change(input: LookInput) {
    const next = customLook(pea, input)
    setDraft(isSaved(next) ? null : next)
  }

  function shuffle() {
    const others = Object.values(useLive.getState().peas).filter(
      (other) => other.id !== pea.id,
    )
    // Same picker as a new pea, but nothing is published until Save.
    const look = pickLook(others, () => Math.random().toString(36), preview)
    change(choices(look))
  }

  async function save() {
    setIsSaving(true)
    const saved = await runAction(async () => {
      putPea(await api().saveLook(pea.id, value))
    })
    setIsSaving(false)
    if (saved) {
      onClose()
    }
  }

  return (
    <Sheet
      open={isOpen}
      title="Edit look"
      onClose={() => {
        if (!isSaving) {
          onClose()
        }
      }}
      leading={
        <SheetButton onClick={onClose} disabled={isSaving}>
          Cancel
        </SheetButton>
      }
      trailing={
        <SheetButton
          isStrong
          onClick={() => void save()}
          disabled={isSaved(preview) || isSaving}
        >
          Save
        </SheetButton>
      }
    >
      <fieldset disabled={isSaving} className="min-w-0">
        <div className="sticky top-0 z-10 grid grid-cols-[1fr_auto_1fr] items-center justify-items-center bg-popover py-3">
          <button
            type="button"
            className={PREVIEW_BUTTON}
            disabled={isSaved(preview)}
            onClick={() => {
              setDraft(null)
            }}
          >
            <RotateCcw className="size-5" />
            Reset
          </button>
          <PeaAvatar
            seed={preview.avatarSeed}
            hue={preview.hue}
            className="size-[clamp(4rem,17dvh,10rem)]"
          />
          <button type="button" className={PREVIEW_BUTTON} onClick={shuffle}>
            <Shuffle className="size-5" />
            Shuffle
          </button>
        </div>
        <LookChoices value={value} onChange={change} />
      </fieldset>
    </Sheet>
  )
}
