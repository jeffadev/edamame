import { UPDATE_COMMAND, type UpdateStatus } from "@edamame/shared/updates"
import { cn } from "cn"
import { useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { Sheet } from "@/components/sheet"
import { Button } from "@/components/ui/button"
import { errorText } from "@/lib/api/api-error"
import { useLive } from "@/lib/live/store"

import { CommandRow } from "./command-row"
import { installUpdate } from "./update-actions"
import { busyWarning } from "./update-text"

const WHERE = "the computer edamame is installed on"
const NOTE_CLASS = "px-4 text-center text-[15px] text-pretty"

interface UpdateSheetProps {
  update: UpdateStatus
  isOpen: boolean
  onClose: () => void
}

/** What is new, and the way to get it: a button, or a command to run. */
export function UpdateSheet({ update, isOpen, onClose }: UpdateSheetProps) {
  const { current, latest, canInstall, state } = update
  const warning = useLive((live) => busyWarning(Object.values(live.peas)))
  const [isAsking, setIsAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isInstalling = isAsking || state === "installing"
  const hasFailed = state === "failed" && !isInstalling
  const problem =
    error ?? (hasFailed ? "That didn’t go through. Nothing was changed." : null)
  const note = isInstalling ? "edamame restarts in a moment." : warning
  const hasButton = canInstall && latest !== null

  async function install() {
    setError(null)
    setIsAsking(true)
    try {
      await installUpdate()
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setIsAsking(false)
    }
  }

  return (
    <Sheet open={isOpen} onClose={onClose} title="Update" size="fit">
      <Group>
        {latest ? (
          <Row
            title={`edamame ${latest.version}`}
            detail={current === null ? undefined : `You have ${current}`}
            value={<WhatsNew url={latest.url} />}
          />
        ) : (
          <Row
            title={current === null ? "edamame" : `edamame ${current}`}
            detail={state === "idle" ? "You’re up to date." : undefined}
          />
        )}
      </Group>
      {(problem !== null || hasButton) && (
        <div className="mt-5 flex flex-col gap-3">
          {problem !== null && (
            <p role="alert" className={cn(NOTE_CLASS, "text-destructive")}>
              {problem}
            </p>
          )}
          {hasButton && note !== null && (
            <p
              className={cn(
                NOTE_CLASS,
                isInstalling ? "text-muted-foreground" : "text-warning",
              )}
            >
              {note}
            </p>
          )}
          {hasButton && (
            <Button
              disabled={isInstalling}
              onClick={() => void install()}
              className="h-12 w-full text-[17px]"
            >
              {isInstalling ? "Updating…" : hasFailed ? "Try again" : "Update"}
            </Button>
          )}
        </div>
      )}
      {latest !== null && (!canInstall || hasFailed) && (
        <Group
          footer={
            canInstall
              ? `If it keeps failing, run this on ${WHERE}.`
              : `Run this on ${WHERE}.`
          }
        >
          <CommandRow command={UPDATE_COMMAND} />
        </Group>
      )}
    </Sheet>
  )
}

function WhatsNew({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="-mr-2 flex h-11 items-center rounded-full px-2 text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
    >
      What’s new
    </a>
  )
}
