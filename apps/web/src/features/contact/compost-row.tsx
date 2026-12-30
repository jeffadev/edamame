import type { Pea } from "@edamame/shared/peas"
import { useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api/client"
import { dropPea } from "@/lib/live/actions"
import { runAction } from "@/lib/run-action"

interface CompostRowProps {
  pea: Pea
  onComposted: () => void
}

export function CompostRow({ pea, onComposted }: CompostRowProps) {
  const [isAsking, setIsAsking] = useState(false)
  const [isWorking, setIsWorking] = useState(false)

  async function compost() {
    setIsWorking(true)
    const worked = await runAction(() => api().deletePea(pea.id))
    setIsWorking(false)
    if (worked) {
      setIsAsking(false)
      onComposted()
      dropPea(pea.id)
    }
  }

  return (
    <>
      <Group>
        <Row
          title={`Compost ${pea.name}`}
          tone="destructive"
          onClick={() => {
            setIsAsking(true)
          }}
        />
      </Group>
      <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <PeaAvatar
              seed={pea.avatarSeed}
              hue={pea.hue}
              className="mb-2 size-16"
            />
            <AlertDialogTitle className="font-semibold">
              Compost {pea.name}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px]">
              Their thread, memories and routines go for good. There’s no
              digging them back up.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 text-[16px]">
              Keep
            </AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={isWorking}
              onClick={() => void compost()}
              className="h-11 text-[16px]"
            >
              Compost
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
