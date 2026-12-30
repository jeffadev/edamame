import type { Activity } from "@edamame/shared/thread"
import { useState } from "react"

import { Sheet } from "@/components/sheet"
import { plural } from "@/lib/format"

import { ActivityDetail } from "./activity-detail"
import { groupSteps, shotsOf } from "./activity-steps"
import { Filmstrip } from "./filmstrip"
import { ShotViewer } from "./shot-viewer"

interface ActivitySheetProps {
  activities: Activity[]
  isOpen: boolean
  onClose: () => void
}

export function ActivitySheet({
  activities,
  isOpen,
  onClose,
}: ActivitySheetProps) {
  const [viewedId, setViewedId] = useState<string | null>(null)
  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={plural(activities.length, "step")}
    >
      <ol className="space-y-3 pt-1">
        {groupSteps(activities).map((group) => (
          <li key={group[0].id} className="rounded-2xl bg-card p-4">
            {group.length > 1 ? (
              <Filmstrip steps={group} onView={setViewedId} />
            ) : (
              <ActivityDetail activity={group[0]} onView={setViewedId} />
            )}
          </li>
        ))}
      </ol>
      {viewedId !== null && (
        <ShotViewer
          shots={shotsOf(activities)}
          shotId={viewedId}
          onView={setViewedId}
          onClose={() => {
            setViewedId(null)
          }}
        />
      )}
    </Sheet>
  )
}
