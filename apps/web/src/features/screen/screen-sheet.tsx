import { TopDialog } from "@/components/top-dialog"
import { closeScreen, handBack, useScreenView } from "@/lib/screen-view"

import { LiveScreen } from "./live-screen"

/** If a pea was waiting for this, go back to the conversation too. */
function giveBack() {
  const wasHelping = useScreenView.getState().onHandBack !== null
  handBack()
  if (wasHelping) {
    closeScreen()
  }
}

/** The screen on a phone: a sheet over everything. */
export function ScreenSheet() {
  const isControlling = useScreenView((view) => view.isControlling)
  return (
    <TopDialog
      label="Screen"
      closesOnEscape={!isControlling}
      onClose={closeScreen}
      className="animate-in duration-300 ease-out slide-in-from-bottom-full"
    >
      <LiveScreen onClose={closeScreen} onHandBack={giveBack} />
    </TopDialog>
  )
}
