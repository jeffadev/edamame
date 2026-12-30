const PEAS = 7

interface PeaMeterProps {
  label: string
  /** 0 to 1. */
  value: number
  /** What the number means, e.g. "312 MB of 1 GB". */
  text: string
}

/** A meter made of peas that fill up from the left. */
export function PeaMeter({ label, value, text }: PeaMeterProps) {
  const filled = Math.min(1, Math.max(0, value)) * PEAS
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round((filled / PEAS) * 100)}
      aria-valuetext={text}
    >
      <div className="mb-2 flex items-baseline justify-between gap-3 text-[15px]">
        <span>{label}</span>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {text}
        </span>
      </div>
      <div className="flex justify-evenly rounded-[50%_50%_50%_50%/60%_60%_40%_40%] bg-leaf-deep/45 px-3 py-1.5">
        {Array.from({ length: PEAS }, (_, index) => (
          <Pea key={index} fill={Math.min(1, Math.max(0, filled - index))} />
        ))}
      </div>
    </div>
  )
}

function Pea({ fill }: { fill: number }) {
  return (
    <span className="relative size-3.5 shrink-0 overflow-hidden rounded-full bg-black/35">
      <svg viewBox="0 0 16 16" className="absolute inset-0">
        <rect
          width="16"
          height="16"
          style={{ transform: `scaleX(${String(fill)})` }}
          className="origin-left fill-leaf transition-transform duration-500"
        />
        {fill > 0.4 && (
          <circle cx="5.5" cy="5" r="1.8" className="fill-white/45" />
        )}
      </svg>
    </span>
  )
}
