import type { Find } from "@edamame/shared/thread"
import { cn } from "cn"
import { ArrowUpRight, ChevronLeft, ChevronRight, ImageOff } from "lucide-react"
import { useState } from "react"

import type { Shot } from "./activity-steps"
import { ShotViewer } from "./shot-viewer"
import { useSideScroll } from "./use-side-scroll"

function siteOf(url: string) {
  return URL.parse(url)?.hostname.replace(/^www\./, "") ?? url
}

/** Only web pages: a pea copies these from sites, so they are not ours. */
function safeLink(url: string) {
  return /^https?:\/\//i.test(url) ? url : undefined
}

/** Things to choose from, in one row: swiped, or stepped through with arrows. */
export function FindCards({ finds }: { finds: Find[] }) {
  const [viewed, setViewed] = useState<string | null>(null)
  const { ref, measure, letGo, step, hasPrevious, hasNext } =
    useSideScroll<HTMLOListElement>()
  const shots: Shot[] = finds.flatMap(({ imageUrl, title }, index) =>
    imageUrl === null ? [] : [{ id: String(index), url: imageUrl, title }],
  )
  const viewedFind = viewed === null ? undefined : finds[Number(viewed)]

  return (
    <>
      <div className="relative [--find-width:11rem] wide:[--find-width:13rem]">
        <ol
          ref={ref}
          onScroll={measure}
          onWheel={letGo}
          onPointerDown={letGo}
          aria-label="Things it found"
          className="flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-2.5 overflow-x-auto overscroll-x-contain scroll-smooth px-4"
        >
          {finds.map((find, index) => (
            <li
              key={index}
              className="flex w-(--find-width) shrink-0 snap-start flex-col overflow-hidden rounded-bubble bg-bubble text-bubble-foreground"
            >
              <FindPicture
                find={find}
                number={index + 1}
                onView={() => {
                  setViewed(String(index))
                }}
              />
              <FindText find={find} />
            </li>
          ))}
        </ol>
        <StepButton direction={-1} isVisible={hasPrevious} onStep={step} />
        <StepButton direction={1} isVisible={hasNext} onStep={step} />
      </div>
      {viewed !== null && viewedFind && (
        <ShotViewer
          label="Find"
          shots={shots}
          shotId={viewed}
          onView={setViewed}
          onClose={() => {
            setViewed(null)
          }}
          caption={
            <FindCaption find={viewedFind} number={Number(viewed) + 1} />
          }
        />
      )}
    </>
  )
}

interface StepButtonProps {
  direction: -1 | 1
  isVisible: boolean
  onStep: (direction: -1 | 1) => void
}

/** For a mouse, which cannot swipe. Sits halfway up the 4:5 pictures. */
function StepButton({ direction, isVisible, onStep }: StepButtonProps) {
  const Icon = direction === 1 ? ChevronRight : ChevronLeft
  return (
    <button
      type="button"
      aria-label={direction === 1 ? "Next find" : "Previous find"}
      inert={!isVisible}
      onClick={() => {
        onStep(direction)
      }}
      className={cn(
        "absolute top-[calc(var(--find-width)*0.625)] flex size-11 -translate-y-1/2 items-center justify-center rounded-full border blur-bar shadow-lg transition-[scale,opacity] outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 pointer-coarse:hidden",
        direction === 1 ? "right-2" : "left-2",
        !isVisible && "scale-75 opacity-0",
      )}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  )
}

interface FindPictureProps {
  find: Find
  /** What the user calls it: "I like 2 and 4". */
  number: number
  onView: () => void
}

function FindPicture({ find, number, onView }: FindPictureProps) {
  return (
    <div className="relative aspect-[4/5] shrink-0 bg-terminal">
      {find.imageUrl === null ? (
        <div className="flex size-full flex-col items-center justify-center gap-2 px-3 text-center text-[13px] text-muted-foreground">
          <ImageOff aria-hidden="true" className="size-6" />
          No picture
        </div>
      ) : (
        <button
          type="button"
          aria-label={`View larger: ${find.title}`}
          onClick={onView}
          className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:opacity-80"
        >
          <img
            src={find.imageUrl}
            alt=""
            loading="lazy"
            draggable={false}
            className="size-full object-cover"
          />
        </button>
      )}
      <span className="pointer-events-none absolute top-2 left-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-background/80 px-1.5 text-[13px] font-semibold text-foreground tabular-nums">
        {number}
      </span>
    </div>
  )
}

function FindText({ find: { title, url, price, note } }: { find: Find }) {
  return (
    <a
      href={safeLink(url)}
      target="_blank"
      rel="noopener noreferrer"
      className="flex flex-1 flex-col px-3 pt-2 pb-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:opacity-60"
    >
      <span className="line-clamp-2 text-[15px] leading-5 font-medium">
        {title}
      </span>
      {price !== null && (
        <span className="text-[15px] leading-5 tabular-nums">{price}</span>
      )}
      {note !== null && (
        <span className="mt-1 text-[13px] leading-[17px] text-muted-foreground">
          {note}
        </span>
      )}
      <span className="mt-auto flex items-center gap-0.5 pt-1.5 text-[13px] text-tint">
        <span className="truncate">{siteOf(url)}</span>
        <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
      </span>
    </a>
  )
}

function FindCaption({ find, number }: { find: Find; number: number }) {
  const { title, url, price, note } = find
  return (
    <div className="min-w-0 flex-1 text-center">
      <p className="text-[15px] font-medium wrap-break-word">
        {number}. {title}
        {price !== null && ` · ${price}`}
      </p>
      {note !== null && (
        <p className="text-[13px] text-muted-foreground">{note}</p>
      )}
      <a
        href={safeLink(url)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-11 items-center gap-1 px-3 text-[15px] text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-60"
      >
        Open the page
        <ArrowUpRight aria-hidden="true" className="size-4" />
      </a>
    </div>
  )
}
