import type { Message } from "@edamame/shared/thread"
import { cn } from "cn"

import { clockTime, dayLabel } from "@/lib/time"

import { ActivityLine } from "./activity-line"
import { ApprovalCard } from "./approval-card"
import { BubbleRow, type PressedBubble } from "./bubble-row"
import { HelpCard } from "./help-card"
import { LoginCard } from "./login-card"
import type { NoteRow, ThreadRow as ThreadRowData } from "./thread-rows"

interface ThreadRowProps {
  row: ThreadRowData
  runningText: string | null
  highlightedSeq: number | null
  onPress: (pressed: PressedBubble) => void
  onOpenActivities: () => void
}

export function ThreadRow({
  row,
  runningText,
  highlightedSeq,
  onPress,
  onOpenActivities,
}: ThreadRowProps) {
  switch (row.type) {
    case "time":
      return (
        <p className="px-4 pt-5 pb-1 text-center text-[11px] text-muted-foreground">
          <span className="font-semibold">{dayLabel(row.at)}</span>{" "}
          {clockTime(row.at)}
        </p>
      )
    case "note":
      return <Note row={row} />
    case "activities":
      return (
        <ActivityLine
          activities={row.activities}
          runningText={runningText}
          onOpen={onOpenActivities}
        />
      )
    case "bubble":
      return (
        <BubbleRow
          message={row.message}
          seq={row.seq}
          outbox={row.outbox}
          isFirst={row.isFirst}
          isLast={row.isLast}
          isDelivered={row.isDelivered}
          isHighlighted={row.seq !== null && row.seq === highlightedSeq}
          onPress={onPress}
        />
      )
  }
}

function Note({ row: { message, isAnswered } }: { row: NoteRow }) {
  if (message.noteKind === "needs_help") {
    return <HelpCard message={message} isAnswered={isAnswered} />
  }
  if (message.noteKind === "needs_login" && message.login) {
    return (
      <LoginCard
        message={message}
        login={message.login}
        isAnswered={isAnswered}
      />
    )
  }
  if (message.noteKind === "needs_approval" && message.approval) {
    return (
      <ApprovalCard
        message={message}
        approval={message.approval}
        isAnswered={isAnswered}
      />
    )
  }
  return <NoteLine message={message} />
}

function NoteLine({ message }: { message: Message }) {
  return (
    <p
      className={cn(
        "mx-auto max-w-[80%] px-4 pt-3 pb-1 text-center text-[12px] text-pretty text-muted-foreground",
        message.noteKind === "error" && "text-warning",
      )}
    >
      {message.text}
    </p>
  )
}
