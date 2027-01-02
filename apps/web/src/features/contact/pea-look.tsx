import type { Pea } from "@edamame/shared/peas"
import { RefreshCw } from "lucide-react"
import { useRef } from "react"

import { IconButton } from "@/components/icon-button"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { api } from "@/lib/api/client"
import { putPea } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

/** The big avatar, and a button for another one. Press until you like it. */
export function PeaLook({ pea }: { pea: Pea }) {
  // Not `disabled`: that would drop the keyboard's focus after every press.
  const isBusy = useRef(false)

  async function refresh() {
    if (isBusy.current) {
      return
    }
    isBusy.current = true
    await runAction(async () => {
      putPea(await api().refreshLook(pea.id))
    })
    isBusy.current = false
  }

  return (
    <div className="relative">
      <PeaAvatar
        key={pea.avatarSeed}
        seed={pea.avatarSeed}
        hue={pea.hue}
        className="size-30 animate-bubble-in"
      />
      <IconButton
        label={`Give ${pea.name} a new look`}
        hint="New look"
        onClick={() => void refresh()}
        className="absolute -right-11 bottom-0 text-muted-foreground"
      >
        <RefreshCw className="size-5" />
      </IconButton>
    </div>
  )
}
