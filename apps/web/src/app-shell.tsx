import {
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "@tanstack/react-router"
import { useState } from "react"

import { SplitView } from "@/components/split-view"
import { PeaList } from "@/features/peas/pea-list"
import { ScreenPanel } from "@/features/screen/screen-panel"
import { ScreenSheet } from "@/features/screen/screen-sheet"
import { SproutSheet } from "@/features/sprout/sprout-sheet"
import { UpdateNotice } from "@/features/updates/update-notice"
import { ROOMY_QUERY, useMediaQuery } from "@/hooks/use-media-query"
import { useScreenView } from "@/lib/screen-view"

/** The list beside (or under) whatever's open. Lives above the features. */
export function AppShell() {
  const { peaId } = useParams({ strict: false })
  const isDetailOpen = useLocation({
    select: (location) => location.pathname !== "/",
  })
  const navigate = useNavigate()
  const isScreenOpen = useScreenView((view) => view.isOpen)
  const isRoomy = useMediaQuery(ROOMY_QUERY)
  // Counting opens gives every new pea a fresh, closed shell.
  const [sprout, setSprout] = useState({ isOpen: false, count: 0 })

  function closeSprout() {
    setSprout((current) => ({ ...current, isOpen: false }))
  }

  return (
    <>
      <SplitView
        isDetailOpen={isDetailOpen}
        list={
          <PeaList
            selectedId={peaId}
            corner={<UpdateNotice />}
            onSprout={() => {
              setSprout(({ count }) => ({ isOpen: true, count: count + 1 }))
            }}
          />
        }
        detail={<Outlet />}
        aside={isScreenOpen && isRoomy && <ScreenPanel />}
      />
      {isScreenOpen && !isRoomy && <ScreenSheet />}
      <SproutSheet
        key={sprout.count}
        isOpen={sprout.isOpen}
        onClose={closeSprout}
        onMeet={(newPeaId) => {
          closeSprout()
          void navigate({ to: "/p/$peaId", params: { peaId: newPeaId } })
        }}
      />
    </>
  )
}
