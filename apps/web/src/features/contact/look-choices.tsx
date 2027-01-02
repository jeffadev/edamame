import { type LookInput, PEA_HUES } from "@edamame/shared/avatar-look"
import {
  type AvatarTraits,
  CHEEKS,
  EXTRAS,
  EYES,
  MAX_EYE_GAP,
  MAX_EYE_Y,
  MAX_TILT,
  MIN_EYE_GAP,
  MIN_EYE_Y,
  MOUTHS,
  TOPPERS,
} from "@edamame/shared/avatar-traits"
import { cn } from "cn"
import { type ReactNode, useId } from "react"

import { Group } from "@/components/grouped-list"
import { FaceSample } from "@/components/pea/pea-face"
import { peaPalette } from "@/components/pea/pea-palette"
import { PeaTopper } from "@/components/pea/pea-topper"

const COLOURS: Record<(typeof PEA_HUES)[number], string> = {
  0: "Red",
  25: "Orange",
  48: "Yellow",
  78: "Lime",
  120: "Green",
  160: "Teal",
  187: "Cyan",
  215: "Blue",
  245: "Indigo",
  275: "Purple",
  302: "Magenta",
  332: "Pink",
}

const HUE_SCALE = [0, 60, 120, 180, 240, 300, 359]
  .map((hue) => peaPalette(hue).body)
  .join(", ")

const PARTS = {
  topper: { title: "On top", options: TOPPERS },
  eyes: { title: "Eyes", options: EYES },
  mouth: { title: "Mouth", options: MOUTHS },
  cheeks: { title: "Cheeks", options: CHEEKS },
  extra: { title: "Accessories", options: EXTRAS },
}

type Part = keyof typeof PARTS

const DETAILS = [
  { key: "tilt", title: "Head tilt", min: -MAX_TILT, max: MAX_TILT },
  { key: "eyeGap", title: "Eye spacing", min: MIN_EYE_GAP, max: MAX_EYE_GAP },
  { key: "eyeY", title: "Eye height", min: MIN_EYE_Y, max: MAX_EYE_Y },
] as const

function labelOf(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

interface ChoiceProps {
  name: string
  label: string
  checked: boolean
  onChoose: () => void
  children: ReactNode
}

function Choice({ name, label, checked, onChoose, children }: ChoiceProps) {
  return (
    <label
      title={label}
      className="relative flex min-h-12 items-center justify-center"
    >
      <input
        type="radio"
        name={name}
        aria-label={label}
        checked={checked}
        onChange={onChoose}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0"
      />
      <span className="pointer-events-none flex size-9 items-center justify-center rounded-full ring-offset-2 ring-offset-card transition-[box-shadow,scale] peer-checked:ring-2 peer-checked:ring-tint peer-hover:scale-105 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-5 peer-focus-visible:outline-foreground peer-active:scale-95">
        {children}
      </span>
    </label>
  )
}

const TOP_VIEWS: Record<AvatarTraits["topper"], string> = {
  leaf: "43 -6 34 34",
  sprout: "27 -12 46 46",
  tendril: "43 1 26 26",
  flower: "53 6 30 30",
  bow: "29 -6 42 42",
  beanie: "9 -20 82 82",
  hood: "5 -25 90 90",
}
const FACE_VIEWS = {
  eyes: "22 22 56 56",
  mouth: "33 33 34 34",
  cheeks: "14 19 72 72",
  extra: "17 16 66 66",
}

function Sample({ part, traits, hue }: LookInput & { part: Part }) {
  const palette = peaPalette(hue)
  if (part === "topper") {
    return (
      <svg
        aria-hidden="true"
        viewBox={TOP_VIEWS[traits.topper]}
        className="size-full"
      >
        <PeaTopper kind={traits.topper} palette={palette} />
      </svg>
    )
  }
  return (
    <svg
      aria-hidden="true"
      viewBox={FACE_VIEWS[part]}
      className="size-full rounded-full"
      style={{ backgroundColor: palette.body }}
    >
      <FaceSample part={part} traits={traits} palette={palette} />
    </svg>
  )
}

interface LookChoicesProps {
  value: LookInput
  onChange: (value: LookInput) => void
}

export function LookChoices({ value, onChange }: LookChoicesProps) {
  const { hue, traits } = value
  const id = useId()
  const preset = PEA_HUES.find((colour) => colour === hue)

  function partChoices(key: Part) {
    const { title, options } = PARTS[key]
    const compact = key === "cheeks" || key === "extra"
    return (
      <div
        role="radiogroup"
        aria-label={title}
        className={cn("pt-3 pb-2", !compact && "px-3")}
      >
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-medium">{title}</h2>
          <span
            className={cn(
              "text-[13px] text-muted-foreground",
              compact && "hidden min-[380px]:inline",
            )}
          >
            {labelOf(traits[key])}
          </span>
        </div>
        <div
          className={cn(
            "mt-1 grid grid-cols-6",
            key === "topper" && "grid-cols-4 min-[370px]:grid-cols-7",
            compact && "grid-cols-3",
          )}
        >
          {options.map((option) => {
            const next = { ...traits, [key]: option }
            return (
              <Choice
                key={option}
                name={`${id}-${key}`}
                label={labelOf(option)}
                checked={option === traits[key]}
                onChoose={() => {
                  onChange({ hue, traits: next })
                }}
              >
                <Sample part={key} traits={next} hue={hue} />
              </Choice>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="[&_input]:scroll-mt-48">
      <Group>
        <div className="px-3 pt-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[15px] font-medium">Colour</h2>
            <span className="text-[13px] text-muted-foreground">
              {preset === undefined ? `${String(hue)}°` : COLOURS[preset]}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-label="Colour"
            className="mt-1 grid grid-cols-6"
          >
            {PEA_HUES.map((colour) => (
              <Choice
                key={colour}
                name={`${id}-colour`}
                label={COLOURS[colour]}
                checked={colour === hue}
                onChoose={() => {
                  onChange({ traits, hue: colour })
                }}
              >
                <span
                  className="size-full rounded-full"
                  style={{ backgroundColor: peaPalette(colour).body }}
                />
              </Choice>
            ))}
          </div>
          <div className="relative flex items-center">
            <span
              className="absolute h-2 w-full rounded-full"
              style={{
                backgroundImage: `linear-gradient(to right, ${HUE_SCALE})`,
              }}
            />
            <input
              data-base-ui-swipe-ignore=""
              type="range"
              aria-label="Hue"
              min={0}
              max={359}
              value={hue}
              onChange={(event) => {
                onChange({ traits, hue: event.currentTarget.valueAsNumber })
              }}
              className="look-hue relative h-11 w-full cursor-pointer appearance-none bg-transparent"
            />
          </div>
        </div>
      </Group>
      <Group>
        {partChoices("topper")}
        {partChoices("eyes")}
        {partChoices("mouth")}
        <div className="grid grid-cols-2 px-3 min-[360px]:gap-6">
          {partChoices("cheeks")}
          {partChoices("extra")}
        </div>
      </Group>
      <Group title="Fine tuning">
        {DETAILS.map(({ key, title, min, max }) => (
          <label
            key={key}
            className="flex items-center gap-3 px-4 py-1 text-[15px]"
          >
            <span className="w-22 shrink-0">{title}</span>
            <input
              data-base-ui-swipe-ignore=""
              type="range"
              min={min}
              max={max}
              value={traits[key]}
              className="h-11 min-w-0 flex-1 cursor-pointer accent-tint"
              onChange={(event) => {
                onChange({
                  hue,
                  traits: {
                    ...traits,
                    [key]: event.currentTarget.valueAsNumber,
                  },
                })
              }}
            />
          </label>
        ))}
      </Group>
    </div>
  )
}
