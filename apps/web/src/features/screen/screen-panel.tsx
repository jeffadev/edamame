import { closeScreen, handBack } from "@/lib/screen-view"

import { LiveScreen } from "./live-screen"

/** The screen on a big window: pinned beside the conversation. */
export function ScreenPanel() {
  return (
    <aside aria-label="Screen" className="h-full min-w-0 flex-[1.2] border-l">
      <LiveScreen onClose={closeScreen} onHandBack={handBack} />
    </aside>
  )
}
