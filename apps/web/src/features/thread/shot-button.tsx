import type { Activity } from "@edamame/shared/thread"
import { cn } from "cn"

import { PICTURE_PRESS } from "@/components/control-styles"

interface ShotButtonProps {
  activity: Activity
  onView: (activityId: string) => void
  className?: string
}

/** A step's screenshot. Tap it to see it larger. */
export function ShotButton({ activity, onView, className }: ShotButtonProps) {
  const { id, imageUrl, title } = activity
  if (imageUrl === null) {
    return null
  }
  return (
    <button
      type="button"
      aria-label={`View larger: ${title.replaceAll("`", "")}`}
      onClick={() => {
        onView(id)
      }}
      className={cn(
        PICTURE_PRESS,
        "block w-full overflow-hidden rounded-sm bg-terminal",
        className,
      )}
    >
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        draggable={false}
        className="aspect-[16/10] w-full object-contain"
      />
    </button>
  )
}
