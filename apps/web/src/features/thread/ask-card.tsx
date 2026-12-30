import type { Message } from "@edamame/shared/thread"
import { cn } from "cn"
import { Check } from "lucide-react"
import type { ReactNode } from "react"

interface AskCardProps {
  message: Message
  className?: string
  children: ReactNode
}

/** A pea's bubble with something for the user to do in it. */
export function AskCard({ message, className, children }: AskCardProps) {
  return (
    <div className="px-4 pt-2.5">
      <div
        className={cn(
          "max-w-[78%] min-w-60 rounded-[1.25rem] bg-bubble p-1.5 text-bubble-foreground",
          className,
        )}
      >
        <p className="px-2 pt-1.5 pb-2.5 text-[17px] leading-[1.3] wrap-break-word whitespace-pre-wrap select-text">
          {message.text}
        </p>
        {children}
      </div>
    </div>
  )
}

interface AskDoneProps {
  title: string
  detail?: string
  /** The check pops in when it happens, not each time the thread opens. */
  isNew: boolean
}

/** What's left of a card once the user has done their part. */
export function AskDone({ title, detail, isNew }: AskDoneProps) {
  return (
    <div className="flex items-center gap-2 px-2 pb-1.5">
      <span
        className={cn(
          "flex size-5.5 shrink-0 items-center justify-center rounded-full bg-tint/20 text-tint",
          isNew && "animate-in duration-500 zoom-in-0 spin-in-[-45deg]",
        )}
      >
        <Check aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
      </span>
      <p className={cn("text-[15px]", isNew && "animate-in fade-in")}>
        <span className="font-medium">{title}</span>
        {detail !== undefined && (
          <span className="block text-[13px] text-muted-foreground">
            {detail}
          </span>
        )}
      </p>
    </div>
  )
}
