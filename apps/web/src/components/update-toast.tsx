import { cn } from "cn"

import { PRIMARY_PRESS } from "./control-styles"

interface UpdateToastProps {
  onRefresh: () => void
}

/** A newer version is waiting. Small, so it never hides what's being read. */
export function UpdateToast({ onRefresh }: UpdateToastProps) {
  return (
    <div className="flex w-full justify-center">
      <div className="flex items-center gap-3 rounded-full bg-secondary py-1.5 pr-1.5 pl-4 text-[15px] shadow-lg">
        <span>Update ready</span>
        <button
          type="button"
          onClick={onRefresh}
          className={cn(
            PRIMARY_PRESS,
            "rounded-full px-3.5 py-1.5 font-medium",
          )}
        >
          Refresh
        </button>
      </div>
    </div>
  )
}
