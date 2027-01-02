import { useState } from "react"

import { Group, Row } from "@/components/grouped-list"
import { api } from "@/lib/api/client"
import { putUpdate } from "@/lib/live/actions"
import { useLive } from "@/lib/live/store"
import { runAction } from "@/lib/run-action"

import { UpdateSheet } from "./update-sheet"
import { isUpdateShown } from "./update-text"

/** For settings: looks for an update now, and opens the sheet if there is one. */
export function UpdateRow() {
  const update = useLive((state) => state.update)
  const [isChecking, setIsChecking] = useState(false)
  const [hasChecked, setHasChecked] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  // A server that doesn't know its own version can't tell what is newer.
  if (!update || update.current === null) {
    return null
  }

  async function check() {
    if (isChecking) {
      return
    }
    setIsChecking(true)
    setHasChecked(false)
    await runAction(async () => {
      const found = await api().checkForUpdate()
      putUpdate(found)
      setHasChecked(true)
      setIsOpen(isUpdateShown(found))
    })
    setIsChecking(false)
  }

  const { latest, state } = update
  const isUpToDate = hasChecked && !isUpdateShown(update)
  return (
    <Group>
      {isUpdateShown(update) ? (
        <Row
          title={
            state === "installing"
              ? "Updating edamame"
              : `Update to ${latest?.version ?? "the latest edamame"}`
          }
          tone="tint"
          hasChevron
          onClick={() => {
            setIsOpen(true)
          }}
        />
      ) : (
        <Row
          title="Check for updates"
          tone="tint"
          value={
            <span role="status" className="text-[15px]">
              {isChecking ? "Checking…" : isUpToDate ? "Up to date" : null}
            </span>
          }
          onClick={() => void check()}
        />
      )}
      <UpdateSheet
        update={update}
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false)
        }}
      />
    </Group>
  )
}
