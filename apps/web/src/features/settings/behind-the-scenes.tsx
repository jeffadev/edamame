import type { ComputerStatus } from "@edamame/shared/computer"
import { cn } from "cn"
import { useEffect, useState } from "react"

import { Group, Row } from "@/components/grouped-list"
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
import { putComputer } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { runAction } from "@/lib/run-action"
import { watchScreen } from "@/lib/screen-view"

const STATES: Record<ComputerStatus["state"], { text: string; dot: string }> = {
  running: { text: "Running", dot: "bg-tint" },
  starting: { text: "Starting…", dot: "animate-pulse bg-warning" },
  building: { text: "Setting up…", dot: "animate-pulse bg-warning" },
  missing: { text: "Not set up yet", dot: "bg-muted-foreground" },
  stopped: { text: "Stopped", dot: "bg-muted-foreground" },
  error: { text: "Has a problem", dot: "bg-destructive" },
}

/** The bootstrap copy may be old by now. If this fails, that copy stands. */
async function refresh() {
  try {
    putComputer(await api().computer())
  } catch (error) {
    console.warn("Couldn’t refresh the computer’s status", error)
  }
}

/** The one place the peas' computer is mentioned. Quiet on purpose. */
export function BehindTheScenes() {
  const computer = useLive((state) => state.computer)
  const [isAsking, setIsAsking] = useState(false)
  useEffect(() => {
    void refresh()
  }, [])
  if (!computer) {
    return null
  }
  const { text, dot } = STATES[computer.state]
  const isComingUp =
    computer.state === "starting" || computer.state === "building"
  return (
    <>
      <Group
        title="Behind the scenes"
        footer="Your peas share a small computer to get things done. You never need to look, but you can."
      >
        <Row
          icon={<span className={cn("size-2.5 shrink-0 rounded-full", dot)} />}
          title="Computer"
          detail={computer.detail ?? undefined}
          value={text}
        />
        <Row
          title="See the screen"
          tone="tint"
          onClick={() => {
            watchScreen()
          }}
        />
        <Row
          title="Restart"
          tone="tint"
          disabled={isComingUp}
          onClick={() => {
            setIsAsking(true)
          }}
        />
      </Group>
      <RestartDialog isOpen={isAsking} onOpenChange={setIsAsking} />
    </>
  )
}

interface RestartDialogProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

function RestartDialog({ isOpen, onOpenChange }: RestartDialogProps) {
  const [isWorking, setIsWorking] = useState(false)

  async function restart() {
    setIsWorking(true)
    const worked = await runAction(async () => {
      putComputer(await api().restartComputer())
    })
    setIsWorking(false)
    if (worked) {
      onOpenChange(false)
    }
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-semibold">
            Restart the computer?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[15px]">
            Anything a pea is running on it right now will stop. Files stay put.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 text-[17px]">
            Not now
          </AlertDialogCancel>
          <Button
            disabled={isWorking}
            onClick={() => void restart()}
            className="h-11 text-[17px]"
          >
            Restart
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
