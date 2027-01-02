import type { Pea } from "@edamame/shared/peas"
import { cn } from "cn"
import { ArrowDown } from "lucide-react"
import { useState } from "react"

import { FLOATING_BUTTON } from "@/components/control-styles"
import { Hint } from "@/components/hint"
import { LoadError } from "@/components/load-error"
import { LoadingPeas } from "@/components/loading-peas"
import { PeaAvatar } from "@/components/pea/pea-avatar"
import { TypingPeas } from "@/components/typing-peas"
import { useHeight } from "@/hooks/use-height"

import { ActivitySheet } from "./activity-sheet"
import type { PressedBubble } from "./bubble-row"
import { Composer } from "./composer"
import { TapbackOverlay } from "./tapback-overlay"
import { ThreadHeader } from "./thread-header"
import { ThreadRow } from "./thread-row"
import type { ThreadRow as ThreadRowData } from "./thread-rows"
import { TypingBubble } from "./typing-bubble"
import { useJumpTo } from "./use-jump-to"
import { usePinnedScroll } from "./use-pinned-scroll"
import { useMarkRead, useThread } from "./use-thread"

const HEADER_HEIGHT = 86
const COMPOSER_HEIGHT = 56
/** Air around a field that scrolls out from under the bars. */
const FIELD_MARGIN = 12

interface ThreadScreenProps {
  pea: Pea
  /** Seq of a message to land on, from search. */
  at: number | undefined
  onOpenCard: () => void
}

/** The peas bounce until words appear, then the words take over. */
function isStreaming(rows: ThreadRowData[]) {
  const last = rows.at(-1)
  return last?.type === "bubble" && last.message.status === "streaming"
}

/** The activity line already says what's going on. */
function isRunningTool(rows: ThreadRowData[]) {
  const last = rows.at(-1)
  return (
    last?.type === "activities" &&
    last.activities.some((item) => item.status === "running")
  )
}

function activitiesIn(rows: ThreadRowData[], key: string) {
  const row = rows.find((other) => other.key === key)
  return row?.type === "activities" ? row.activities : []
}

export function ThreadScreen({ pea, at, onOpenCard }: ThreadScreenProps) {
  const { thread, rows, error, retry, loadMore } = useThread(pea.id)
  useMarkRead(pea.id, pea.unreadCount)
  const [headerRef, headerHeight] = useHeight<HTMLElement>(HEADER_HEIGHT)
  const [composerRef, composerHeight] =
    useHeight<HTMLDivElement>(COMPOSER_HEIGHT)
  const [pressed, setPressed] = useState<PressedBubble | null>(null)
  // By key, not by value, so the sheet keeps up with commands still running.
  const [sheet, setSheet] = useState({ rowKey: "", isOpen: false })
  const isWorking = !isStreaming(rows)
  const { scrollerRef, contentRef, onScroll, scrollToEnd, unpin, isFarUp } =
    usePinnedScroll({
      firstSeq: thread.items[0]?.seq,
      content: rows,
      onNearTop: loadMore,
    })
  const landedOn = useJumpTo({
    peaId: pea.id,
    at,
    isLoaded: thread.loaded,
    scrollerRef,
    unpin,
  })

  return (
    <section
      aria-label={`Chat with ${pea.name}`}
      className="relative h-full pointer-coarse:has-[textarea:focus]:@container-size"
    >
      <ThreadHeader ref={headerRef} pea={pea} onOpenCard={onOpenCard} />
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        style={{
          scrollPaddingTop: headerHeight + FIELD_MARGIN,
          scrollPaddingBottom: composerHeight + FIELD_MARGIN,
        }}
        className="h-full scroll-area overflow-x-hidden [overflow-anchor:none]"
      >
        <div
          ref={contentRef}
          style={{ paddingTop: headerHeight, paddingBottom: composerHeight }}
          className="flex min-h-full flex-col"
        >
          {!thread.loaded && error === null && (
            <div className="flex-1">
              <LoadingPeas label="Loading messages" />
            </div>
          )}
          {error !== null && <LoadError error={error} onRetry={retry} />}
          {thread.loaded && (
            <>
              <ThreadStart pea={pea} hasOlder={thread.nextBefore !== null} />
              <div role="log" aria-label="Messages">
                {rows.map((row) => (
                  <ThreadRow
                    key={row.key}
                    row={row}
                    runningText={pea.statusDetail}
                    highlightedSeq={landedOn}
                    onPress={setPressed}
                    onOpenActivities={() => {
                      setSheet({ rowKey: row.key, isOpen: true })
                    }}
                  />
                ))}
              </div>
              {isWorking && (
                <TypingBubble pea={pea} hasCaption={!isRunningTool(rows)} />
              )}
              <div className="h-2.5 shrink-0" />
            </>
          )}
        </div>
      </div>
      <JumpButton
        isVisible={isFarUp}
        bottom={composerHeight}
        onClick={() => {
          scrollToEnd("smooth")
        }}
      />
      <Composer ref={composerRef} pea={pea} onSent={scrollToEnd} />
      {pressed && (
        <TapbackOverlay
          pressed={pressed}
          onClose={() => {
            setPressed(null)
          }}
        />
      )}
      <ActivitySheet
        activities={activitiesIn(rows, sheet.rowKey)}
        isOpen={sheet.isOpen}
        onClose={() => {
          setSheet((current) => ({ ...current, isOpen: false }))
        }}
      />
    </section>
  )
}

function ThreadStart({ pea, hasOlder }: { pea: Pea; hasOlder: boolean }) {
  if (hasOlder) {
    return (
      <div className="flex h-12 shrink-0 items-center justify-center">
        <TypingPeas />
      </div>
    )
  }
  return (
    <div className="flex flex-col items-center px-10 pt-8 pb-2 text-center">
      <PeaAvatar seed={pea.avatarSeed} hue={pea.hue} className="size-24" />
      <p className="mt-3 text-[17px] font-semibold">{pea.name}</p>
      <p className="text-[13px] text-pretty text-muted-foreground">
        This is where you two begin. It never has to end.
      </p>
    </div>
  )
}

interface JumpButtonProps {
  isVisible: boolean
  bottom: number
  onClick: () => void
}

function JumpButton({ isVisible, bottom, onClick }: JumpButtonProps) {
  return (
    <Hint text="Jump to the latest" side="left">
      <button
        type="button"
        aria-label="Jump to the latest"
        onClick={onClick}
        inert={!isVisible}
        style={{ bottom: bottom + 12 }}
        className={cn(
          FLOATING_BUTTON,
          "right-4 z-10",
          !isVisible && "scale-75 opacity-0",
        )}
      >
        <ArrowDown className="size-5" />
      </button>
    </Hint>
  )
}
