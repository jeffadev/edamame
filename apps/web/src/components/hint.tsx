import { type ReactElement, useContext } from "react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { HintContainer } from "./hint-container"

interface HintProps {
  text: string
  side?: "top" | "bottom" | "left" | "right"
  /** The control. Needs its own aria-label: a hint is only for the eyes. */
  children: ReactElement
}

/** Says what a wordless control does while a mouse rests on it. */
export function Hint({ text, side = "bottom", children }: HintProps) {
  const container = useContext(HintContainer)
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} container={container ?? undefined}>
        {text}
      </TooltipContent>
    </Tooltip>
  )
}
