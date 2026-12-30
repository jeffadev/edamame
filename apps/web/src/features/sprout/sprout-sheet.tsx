import type { CreatePeaInput, Pea } from "@edamame/shared/peas"
import { useState } from "react"

import { Sheet, SheetButton } from "@/components/sheet"
import { Button } from "@/components/ui/button"
import { useBrains } from "@/hooks/use-brains"
import { errorText } from "@/lib/api/api-error"
import { api } from "@/lib/api/client"
import { putPea } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"

import { SproutForm } from "./sprout-form"
import { SproutShell, type SproutStage } from "./sprout-shell"

interface SproutSheetProps {
  isOpen: boolean
  onClose: () => void
  onMeet: (peaId: string) => void
}

export function SproutSheet({ isOpen, onClose, onMeet }: SproutSheetProps) {
  const settings = useLive((state) => state.settings)
  const brains = useBrains(settings?.defaultModel)
  const peaCount = useLive((state) => Object.keys(state.peas).length)
  const [stage, setStage] = useState<SproutStage>("closed")
  const [pea, setPea] = useState<Pea | null>(null)
  const [error, setError] = useState<string | null>(null)
  const maxPeas = settings?.maxPeas ?? Infinity
  const isFull = peaCount >= maxPeas && pea === null

  async function sprout(input: CreatePeaInput) {
    setError(null)
    setStage("wiggling")
    try {
      const created = await api().createPea(input)
      putPea(created)
      setPea(created)
      setStage("open")
    } catch (caught) {
      setError(errorText(caught))
      setStage("closed")
    }
  }

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title="New pea"
      leading={
        stage === "open" ? null : (
          <SheetButton onClick={onClose}>Cancel</SheetButton>
        )
      }
      trailing={
        stage === "open" ? (
          <SheetButton onClick={onClose}>Done</SheetButton>
        ) : (
          <span />
        )
      }
    >
      <SproutShell stage={stage} pea={pea} />
      {pea ? (
        <div className="flex animate-in flex-col items-center text-center delay-300 duration-500 fill-mode-both fade-in">
          <h2 className="text-[28px] font-bold tracking-tight">
            Meet {pea.name}
          </h2>
          <p className="mt-1 max-w-72 text-[17px] text-pretty text-muted-foreground">
            {pea.tagline}
          </p>
          <Button
            className="mt-7 h-12 px-8 text-[17px]"
            onClick={() => {
              onMeet(pea.id)
            }}
          >
            Say hello
          </Button>
        </div>
      ) : (
        <SproutForm
          brains={brains}
          defaultModel={settings?.defaultModel}
          isSprouting={stage === "wiggling"}
          fullMessage={
            isFull
              ? `${String(maxPeas)} peas is the most you can have. Compost one to make room.`
              : null
          }
          error={error}
          onSprout={(input) => void sprout(input)}
        />
      )}
    </Sheet>
  )
}
