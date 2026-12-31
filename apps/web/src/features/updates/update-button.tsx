import { ArrowDownToLine } from "lucide-react"

import { Hint } from "@/components/hint"
import { TypingPeas } from "@/components/typing-peas"

interface UpdateButtonProps {
  isInstalling: boolean
  onClick: () => void
}

/** For the corner of the pea list, and only while there is an update. */
export function UpdateButton({ isInstalling, onClick }: UpdateButtonProps) {
  return (
    <Hint
      text={isInstalling ? "Updating edamame" : "Update edamame"}
      side="top"
    >
      <button
        type="button"
        aria-label={isInstalling ? "Updating edamame" : "Update edamame"}
        onClick={onClick}
        className="flex size-11 animate-in items-center justify-center rounded-full bg-secondary text-tint shadow-lg transition-colors outline-none fade-in hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
      >
        {isInstalling ? (
          <TypingPeas className="scale-75" />
        ) : (
          <ArrowDownToLine aria-hidden="true" className="size-6" />
        )}
      </button>
    </Hint>
  )
}
