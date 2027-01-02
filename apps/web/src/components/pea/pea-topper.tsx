import type { AvatarTraits } from "@edamame/shared/avatar-traits"

import type { PeaPalette } from "./pea-palette"

interface PeaTopperProps {
  kind: AvatarTraits["topper"]
  palette: PeaPalette
}

const PETAL_ANGLES = [0, 72, 144, 216, 288]

function Stem({ color }: { color: string }) {
  return (
    <path
      d="M50 20q-1 -6 1 -11"
      fill="none"
      stroke={color}
      strokeWidth="3.4"
      strokeLinecap="round"
    />
  )
}

/** The bit on top of a pea's head. The head's top edge is at y = 16. */
export function PeaTopper({ kind, palette }: PeaTopperProps) {
  const { leaf, leafDark, accent, shade, ink } = palette
  switch (kind) {
    case "leaf":
      return (
        <>
          <Stem color={leafDark} />
          <path d="M51 11c3 -10 14 -12 23 -8c-3 9 -13 14 -23 8z" fill={leaf} />
          <path
            d="M53 10.5q8 -1 14 -4.5"
            stroke={leafDark}
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )
    case "sprout":
      return (
        <>
          <Stem color={leafDark} />
          <path d="M51 10c2 -8 11 -10 19 -7c-2 8 -11 11 -19 7z" fill={leaf} />
          <path d="M51 10c-3 -8 -12 -9 -19 -5c3 8 12 10 19 5z" fill={leaf} />
          <path
            d="M51 10c-3 -8 -12 -9 -19 -5q10 1 19 5z"
            fill={leafDark}
            opacity="0.5"
          />
        </>
      )
    case "tendril":
      return (
        <path
          d="M50 20c-3 -9 2 -16 9 -15c7 1 7 10 1 10c-4 0 -4 -5 0 -5"
          fill="none"
          stroke={leaf}
          strokeWidth="3.6"
          strokeLinecap="round"
        />
      )
    case "flower":
      return (
        <g transform="translate(68 21)">
          {PETAL_ANGLES.map((angle) => (
            <ellipse
              key={angle}
              cy="-6.2"
              rx="4.6"
              ry="5.6"
              fill="#fff"
              transform={`rotate(${String(angle)})`}
            />
          ))}
          <circle r="4.2" fill="hsl(44 92% 62%)" />
        </g>
      )
    case "bow":
      return (
        <g transform="translate(50 15) rotate(-4)">
          <path d="M0 0c-6 -10 -17 -9 -17 0c0 9 11 10 17 0z" fill={accent} />
          <path d="M0 0c6 -10 17 -9 17 0c0 9 -11 10 -17 0z" fill={accent} />
          <circle r="4.4" fill={ink} opacity="0.55" />
        </g>
      )
    case "beanie":
      return (
        <>
          <circle cx="50" cy="7" r="5.5" fill="#fff" />
          <path d="M20 33c1 -30 59 -30 60 0z" fill={accent} />
          <rect x="16" y="28" width="68" height="10" rx="5" fill="#fff" />
        </>
      )
    case "hood":
      return (
        <>
          <path
            d="M12 34c10 -26 54 -35 74 -13c-8 -1 -10 2 -13 6c-20 -8 -42 -6 -61 7z"
            fill={leaf}
          />
          <path
            d="M12 34c14 -18 40 -24 61 -7c-20 -6 -42 -6 -61 7z"
            fill={leafDark}
          />
          <path
            d="M86 21q4 1 6 -3"
            stroke={shade === leaf ? ink : leafDark}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )
  }
}
