import type { Activity, PeaExchange } from "@edamame/shared/thread"

import { useLive } from "@/lib/live/store"

import { BubbleShape } from "./bubble"
import { BubbleMarkdown } from "./bubble-markdown"

interface PeaTalkProps {
  activity: Activity
  exchange: PeaExchange
}

/** What two peas said to each other, as the texts they are. */
export function PeaTalk({ activity, exchange }: PeaTalkProps) {
  const own = useLive((state) => state.peas[activity.peaId]?.name ?? "This pea")
  const [asker, other] = exchange.isAsker
    ? [own, exchange.with]
    : [exchange.with, own]
  const { status, outputPreview } = activity
  return (
    <div className="mt-3 space-y-3 select-text">
      <Said by={asker} text={exchange.message} />
      {status === "ok" && outputPreview !== null ? (
        <Said by={other} text={outputPreview} />
      ) : (
        <p className="px-3.5 text-[13px] text-muted-foreground">
          {status === "running"
            ? `Waiting for ${other}…`
            : `No answer from ${other}. ${outputPreview ?? ""}`}
        </p>
      )}
    </div>
  )
}

function Said({ by, text }: { by: string; text: string }) {
  return (
    <div>
      <p className="mb-1 px-3.5 text-[12px] text-muted-foreground">{by}</p>
      <BubbleShape isUser={false} hasTail={false} className="w-fit max-w-full">
        <BubbleMarkdown text={text} isUser={false} />
      </BubbleShape>
    </div>
  )
}
