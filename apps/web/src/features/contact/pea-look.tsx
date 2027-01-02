import type { Pea } from "@edamame/shared/peas"
import { Pencil, RefreshCw } from "lucide-react"
import { useState } from "react"

import { IconButton } from "@/components/icon-button"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { api } from "@/lib/api/client"
import { putPea } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

import { LookEditor } from "./look-editor"

/** Tap the pea to edit it, or keep rolling for a new look. */
export function PeaLook({ pea }: { pea: Pea }) {
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [editor, setEditor] = useState({ isOpen: false, count: 0 })

  async function refresh() {
    if (isRefreshing) {
      return
    }
    setIsRefreshing(true)
    await runAction(async () => {
      putPea(await api().refreshLook(pea.id))
    })
    setIsRefreshing(false)
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Edit ${pea.name}’s look`}
        disabled={isRefreshing}
        onClick={() => {
          setEditor(({ count }) => ({ isOpen: true, count: count + 1 }))
        }}
        className="group relative block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-60"
      >
        <PeaAvatar
          key={pea.avatarSeed}
          seed={pea.avatarSeed}
          hue={pea.hue}
          className="size-30 animate-bubble-in"
        />
        <span className="absolute right-0 bottom-0 flex size-9 items-center justify-center rounded-full bg-secondary ring-3 ring-popover transition-colors group-hover:bg-secondary-hover">
          <Pencil className="size-4.5" />
        </span>
      </button>
      <IconButton
        label={`Give ${pea.name} a new look`}
        hint="New look"
        aria-busy={isRefreshing}
        onClick={() => void refresh()}
        className="absolute bottom-0 -left-11 text-muted-foreground"
      >
        <RefreshCw className="size-5" />
      </IconButton>
      <LookEditor
        key={editor.count}
        pea={pea}
        isOpen={editor.isOpen}
        onClose={() => {
          setEditor((current) => ({ ...current, isOpen: false }))
        }}
      />
    </div>
  )
}
