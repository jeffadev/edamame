import { avatarTraits } from "@edamame/shared/avatar-traits"
import { cn } from "cn"
import { memo } from "react"

import { PeaFace } from "./pea-face"
import { peaPalette } from "./pea-palette"
import { PeaTopper } from "./pea-topper"

interface PeaAvatarProps {
  seed: string
  hue: number
  /** Set the size here, e.g. "size-12". */
  className?: string
}

/**
 * A pea, drawn from its seed and hue alone. Decorative: the name is always
 * written next to it.
 */
export const PeaAvatar = memo(function PeaAvatar({
  seed,
  hue,
  className,
}: PeaAvatarProps) {
  const traits = avatarTraits(seed)
  const palette = peaPalette(hue)
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn("shrink-0 overflow-visible", className)}
    >
      <g transform={`rotate(${String(traits.tilt)} 50 58)`}>
        <circle cx="50" cy="57" r="41" fill={palette.shade} />
        <ellipse cx="48.5" cy="54.5" rx="38.5" ry="37.5" fill={palette.body} />
        <ellipse
          cx="31"
          cy="34"
          rx="8.5"
          ry="5"
          fill={palette.shine}
          transform="rotate(-38 31 34)"
        />
        <PeaTopper kind={traits.topper} palette={palette} />
        <PeaFace traits={traits} palette={palette} />
      </g>
    </svg>
  )
})
