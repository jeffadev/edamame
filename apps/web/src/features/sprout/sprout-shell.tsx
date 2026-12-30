import type { Pea } from "@edamame/shared/peas"
import { cn } from "cn"

import { PeaAvatar } from "@/components/pea/pea-avatar"

export type SproutStage = "closed" | "wiggling" | "open"

interface SproutShellProps {
  stage: SproutStage
  pea: Pea | null
}

const SEAM = "M28 74C70 90 170 90 212 74"

/** The shell a new pea pops out of: closed, wiggling, then open. */
export function SproutShell({ stage, pea }: SproutShellProps) {
  const isOpen = stage === "open"
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative mx-auto flex w-60 items-end justify-center transition-[height] duration-500",
        isOpen ? "h-52" : "h-36",
      )}
    >
      {isOpen && pea && (
        <PeaAvatar
          seed={pea.avatarSeed}
          hue={pea.hue}
          className="absolute bottom-15 z-10 size-30 animate-pop-out"
        />
      )}
      <svg
        viewBox="0 0 240 130"
        className={cn(
          "relative w-full",
          stage === "wiggling" && "animate-shell-wiggle",
        )}
      >
        {/* The inside, seen once it opens. */}
        {isOpen && (
          <path
            d="M20 70C60 30 180 30 220 70C180 100 60 100 20 70Z"
            className="fill-leaf-deep"
          />
        )}
        {!isOpen && (
          <>
            <path
              d="M14 66C44 14 196 14 226 66C196 122 44 122 14 66Z"
              className="fill-leaf"
            />
            {[72, 120, 168].map((x) => (
              <circle key={x} cx={x} cy={64} r={25} className="fill-white/12" />
            ))}
            <path
              d={SEAM}
              fill="none"
              strokeWidth="4"
              strokeLinecap="round"
              className="stroke-leaf-deep"
            />
          </>
        )}
        <path
          d="M226 66C234 62 236 54 233 46"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-leaf-deep"
        />
      </svg>
      {isOpen && (
        <svg viewBox="0 0 240 130" className="absolute bottom-0 z-20 w-full">
          <path
            d="M14 66C60 92 180 92 226 66C200 124 40 124 14 66Z"
            className="fill-leaf"
          />
          <path
            d="M14 66C60 92 180 92 226 66"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            className="stroke-white/25"
          />
        </svg>
      )}
    </div>
  )
}
