import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
} from "react"

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useMediaQuery } from "@/hooks/use-media-query"

import { HintContainer } from "./hint-container"

/** Long enough that crossing the screen does not set hints off. */
const HINT_DELAY_MS = 400
const CanHover = createContext(true)

/** A dialog focuses its first button. On a phone its hint would stay up. */
export function HintProvider({ children }: { children: ReactNode }) {
  const canHover = useMediaQuery("(hover: hover)")
  return (
    <CanHover value={canHover}>
      <TooltipProvider delay={HINT_DELAY_MS}>{children}</TooltipProvider>
    </CanHover>
  )
}

interface HintProps {
  text: string
  side?: "top" | "bottom" | "left" | "right"
  /** The control. Needs its own aria-label: a hint is only for the eyes. */
  children: ReactElement
}

/** Says what a wordless control does while a mouse rests on it. */
export function Hint({ text, side = "bottom", children }: HintProps) {
  const container = useContext(HintContainer)
  const canHover = useContext(CanHover)
  return (
    <Tooltip disabled={!canHover}>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} container={container ?? undefined}>
        {text}
      </TooltipContent>
    </Tooltip>
  )
}
