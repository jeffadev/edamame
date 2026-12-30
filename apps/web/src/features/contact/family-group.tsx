import type { Pea } from "@edamame/shared/peas"
import { useMemo } from "react"

import { Group, Row } from "@/components/grouped-list"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { useLive } from "@/lib/live/store"

interface FamilyGroupProps {
  pea: Pea
  onOpenPea: (peaId: string) => void
}

/** Who sprouted this pea, and who it sprouted. */
export function FamilyGroup({ pea, onOpenPea }: FamilyGroupProps) {
  const peas = useLive((state) => state.peas)
  const parent = pea.parentId === null ? undefined : peas[pea.parentId]
  const sprouts = useMemo(
    () => Object.values(peas).filter((other) => other.parentId === pea.id),
    [peas, pea.id],
  )
  if (!parent && sprouts.length === 0) {
    return null
  }
  const relatives = [
    ...(parent ? [{ relative: parent, detail: `Sprouted ${pea.name}` }] : []),
    ...sprouts.map((relative) => ({
      relative,
      detail: `Sprouted by ${pea.name}`,
    })),
  ]
  return (
    <Group title="Family">
      {relatives.map(({ relative, detail }) => (
        <Row
          key={relative.id}
          icon={
            <PeaAvatar
              seed={relative.avatarSeed}
              hue={relative.hue}
              className="size-9"
            />
          }
          title={relative.name}
          detail={detail}
          hasChevron
          onClick={() => {
            onOpenPea(relative.id)
          }}
        />
      ))}
    </Group>
  )
}
