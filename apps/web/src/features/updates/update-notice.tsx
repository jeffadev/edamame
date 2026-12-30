import { useState } from "react"

import { useLive } from "@/lib/live/store"

import { refreshUpdate } from "./update-actions"
import { UpdateButton } from "./update-button"
import { UpdateSheet } from "./update-sheet"
import { isUpdateShown } from "./update-text"

/**
 * The corner button and the sheet it opens. The sheet outlives the button, so
 * one that is open when the update lands can say so.
 */
export function UpdateNotice() {
  const update = useLive((state) => state.update)
  const [isOpen, setIsOpen] = useState(false)
  if (!update) {
    return null
  }
  return (
    <>
      {isUpdateShown(update) && (
        <UpdateButton
          isInstalling={update.state === "installing"}
          onClick={() => {
            setIsOpen(true)
            void refreshUpdate()
          }}
        />
      )}
      <UpdateSheet
        update={update}
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false)
        }}
      />
    </>
  )
}
