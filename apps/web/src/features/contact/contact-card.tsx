import type { Pea } from "@edamame/shared/peas"
import { Pin, PinOff } from "lucide-react"

import { Group, Row } from "@/components/grouped-list"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { Sheet } from "@/components/sheet"
import { useBrains } from "@/hooks/use-brains"
import { api } from "@/lib/api/client"
import { putPea } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"
import { fullDate } from "@/lib/time"

import { CompostRow } from "./compost-row"
import { FamilyGroup } from "./family-group"
import { IdentityGroup } from "./identity-group"
import { InlineEdit } from "./inline-edit"
import { MemoryGroups } from "./memory-groups"
import { ModelGroup } from "./model-group"
import { RoutinesGroup } from "./routines-group"
import { savePea } from "./save-pea"
import { UsageGroup } from "./usage-group"

interface ContactCardProps {
  pea: Pea
  isOpen: boolean
  onClose: () => void
  onOpenPea: (peaId: string) => void
  onComposted: () => void
}

export function ContactCard({
  pea,
  isOpen,
  onClose,
  onOpenPea,
  onComposted,
}: ContactCardProps) {
  const brains = useBrains(pea.model)
  return (
    <Sheet open={isOpen} onClose={onClose} title="Contact card">
      <div className="flex flex-col items-center pt-3 pb-1 text-center">
        <PeaAvatar
          seed={pea.avatarSeed}
          hue={pea.hue}
          className="size-30 animate-bubble-in"
        />
        <InlineEdit
          key={pea.name}
          label="Name"
          value={pea.name}
          isRequired
          onSave={(name) => savePea(pea.id, { name })}
          className="mt-3 h-11 text-[28px] font-bold tracking-tight"
        />
        <InlineEdit
          key={`tagline-${pea.tagline}`}
          label="Tagline"
          value={pea.tagline}
          placeholder="Add a tagline"
          onSave={(tagline) => savePea(pea.id, { tagline })}
          className="h-9 text-[15px] text-muted-foreground"
        />
      </div>
      <Group>
        <Row
          icon={
            pea.pinned ? (
              <PinOff className="size-5 text-tint" />
            ) : (
              <Pin className="size-5 text-tint" />
            )
          }
          title={pea.pinned ? "Unpin from the top" : "Pin to the top"}
          tone="tint"
          onClick={() =>
            void runAction(async () => {
              putPea(await api().updatePea(pea.id, { pinned: !pea.pinned }))
            })
          }
        />
      </Group>
      <IdentityGroup pea={pea} />
      <ModelGroup
        brains={brains}
        value={pea.model}
        onChange={(model) => void savePea(pea.id, { model })}
      />
      <UsageGroup peaId={pea.id} />
      <RoutinesGroup pea={pea} />
      <MemoryGroups pea={pea} />
      <FamilyGroup pea={pea} onOpenPea={onOpenPea} />
      <CompostRow pea={pea} onComposted={onComposted} />
      <p className="pt-5 text-center text-[13px] text-muted-foreground">
        Sprouted {fullDate(pea.createdAt)}
      </p>
    </Sheet>
  )
}
