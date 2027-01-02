import { cn } from "cn"
import { useState } from "react"

interface ZoomableImageProps {
  src: string
  alt: string
  onError?: () => void
}

/** Fits the screen at first. A tap shows it at its real size, to pan around. */
export function ZoomableImage({ src, alt, onError }: ZoomableImageProps) {
  const [isZoomed, setIsZoomed] = useState(false)
  return (
    <div className="flex min-h-0 flex-1 overflow-auto overscroll-contain">
      <button
        type="button"
        aria-label={isZoomed ? "Fit to screen" : "Zoom in"}
        onClick={() => {
          setIsZoomed(!isZoomed)
        }}
        className={cn(
          "m-auto shrink-0 outline-none",
          isZoomed ? "cursor-zoom-out" : "size-full cursor-zoom-in",
        )}
      >
        <img
          src={src}
          alt={alt}
          onError={onError}
          draggable={false}
          className={isZoomed ? "max-w-none" : "size-full object-contain"}
        />
      </button>
    </div>
  )
}
