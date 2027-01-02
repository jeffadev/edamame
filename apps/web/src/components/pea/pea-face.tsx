import type { AvatarTraits } from "@edamame/shared/avatar-traits"

import type { PeaPalette } from "./pea-palette"

interface FaceProps {
  traits: AvatarTraits
  palette: PeaPalette
}

const CENTER = 50

interface EyeProps {
  x: number
  y: number
  kind: AvatarTraits["eyes"]
  isRight: boolean
  ink: string
}

function Eye({ x, y, kind, isRight, ink }: EyeProps) {
  const closed = `M${String(x - 5)} ${String(y + 2)}q5 -7 10 0`
  if (kind === "happy" || (kind === "wink" && isRight)) {
    return (
      <path
        d={closed}
        fill="none"
        stroke={ink}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    )
  }
  if (kind === "sleepy") {
    return (
      <>
        <path
          d={`M${String(x - 5.5)} ${String(y)}h11a5.5 5.5 0 0 1 -11 0z`}
          fill={ink}
        />
        <path
          d={`M${String(x - 6.5)} ${String(y)}h13`}
          stroke={ink}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </>
    )
  }
  const isWide = kind === "wide"
  const rx = kind === "tall" ? 3.9 : 4.6
  const ry = kind === "tall" ? 6.4 : 4.9
  return (
    <>
      {isWide && <circle cx={x} cy={y} r="7.6" fill="#fff" />}
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={ink} />
      <circle cx={x + 1.5} cy={y - 1.9} r="1.6" fill="#fff" />
    </>
  )
}

function Mouth({ y, traits, palette }: FaceProps & { y: number }) {
  const line = {
    fill: "none",
    stroke: palette.ink,
    strokeWidth: 3,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const
  switch (traits.mouth) {
    case "smile":
      return <path d={`M43 ${String(y)}q7 7 14 0`} {...line} />
    case "smirk":
      return <path d={`M44 ${String(y + 2)}q8 3 12 -4`} {...line} />
    case "cat":
      return <path d={`M42 ${String(y)}q4 6 8 0q4 6 8 0`} {...line} />
    case "oh":
      return (
        <ellipse
          cx={CENTER}
          cy={y + 2.5}
          rx="3.6"
          ry="4.4"
          fill={palette.ink}
        />
      )
    case "grin":
      return (
        <>
          <path
            d={`M41 ${String(y - 1)}h18a9 9.5 0 0 1 -18 0z`}
            fill={palette.ink}
          />
          <ellipse
            cx={CENTER}
            cy={y + 5.4}
            rx="4.6"
            ry="2.4"
            fill={palette.blush}
          />
        </>
      )
    case "tongue":
      return (
        <>
          <path
            d={`M48 ${String(y + 2.5)}h8v3a4 4 0 0 1 -8 0z`}
            fill={palette.blush}
          />
          <path d={`M42 ${String(y)}q8 6 16 0`} {...line} />
        </>
      )
  }
}

function Cheeks({ traits, palette }: FaceProps) {
  const y = traits.eyeY + 10
  const offset = traits.eyeGap + 9
  return [CENTER - offset, CENTER + offset].map((x) => (
    <g key={x} fill={palette.blush}>
      {traits.cheeks === "freckles" ? (
        <g fill={palette.ink} opacity="0.45">
          <circle cx={x - 3} cy={y - 1} r="1.3" />
          <circle cx={x + 3} cy={y - 1} r="1.3" />
          <circle cx={x} cy={y + 2.6} r="1.3" />
        </g>
      ) : (
        <ellipse
          cx={x}
          cy={y}
          rx={traits.cheeks === "round" ? 5 : 6.4}
          ry={traits.cheeks === "round" ? 5 : 3.8}
          opacity="0.6"
        />
      )}
    </g>
  ))
}

function Extra({ traits, palette }: FaceProps) {
  const left = CENTER - traits.eyeGap
  const right = CENTER + traits.eyeGap
  const y = traits.eyeY
  if (traits.extra === "glasses") {
    return (
      <g fill="none" stroke={palette.ink} strokeWidth="2.6">
        <circle cx={left} cy={y} r="10" fill="#fff" fillOpacity="0.22" />
        <circle cx={right} cy={y} r="10" fill="#fff" fillOpacity="0.22" />
        <path
          d={`M${String(left + 10)} ${String(y - 1)}q${String(traits.eyeGap - 10)} -4 ${String(2 * traits.eyeGap - 20)} 0`}
        />
      </g>
    )
  }
  if (traits.extra === "brows") {
    return (
      <g
        fill="none"
        stroke={palette.ink}
        strokeWidth="2.6"
        strokeLinecap="round"
      >
        <path d={`M${String(left - 5)} ${String(y - 11)}q4 -4 9 -2`} />
        <path d={`M${String(right + 5)} ${String(y - 11)}q-4 -4 -9 -2`} />
      </g>
    )
  }
  return null
}

function Eyes({ traits, palette }: FaceProps) {
  const { eyeGap, eyeY, eyes } = traits
  return (
    <>
      <Eye
        x={CENTER - eyeGap}
        y={eyeY}
        kind={eyes}
        isRight={false}
        ink={palette.ink}
      />
      <Eye x={CENTER + eyeGap} y={eyeY} kind={eyes} isRight ink={palette.ink} />
    </>
  )
}

/** Close-ups in the picker use the same strokes as the finished pea. */
export function FaceSample({
  part,
  traits,
  palette,
}: FaceProps & { part: "eyes" | "mouth" | "cheeks" | "extra" }) {
  const props = { palette, traits: { ...traits, eyeY: 50, eyeGap: 14 } }
  switch (part) {
    case "eyes":
      return <Eyes {...props} />
    case "mouth":
      return <Mouth {...props} y={47} />
    case "cheeks":
      return (
        <>
          <Cheeks {...props} />
          <Eyes {...props} />
          <Mouth {...props} y={61} />
        </>
      )
    case "extra":
      return (
        <>
          <Eyes {...props} />
          <Extra {...props} />
        </>
      )
  }
}

export function PeaFace({ traits, palette }: FaceProps) {
  return (
    <>
      <Cheeks traits={traits} palette={palette} />
      <Eyes traits={traits} palette={palette} />
      <Extra traits={traits} palette={palette} />
      <Mouth y={traits.eyeY + 11} traits={traits} palette={palette} />
    </>
  )
}
