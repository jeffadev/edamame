import type { Message } from "@edamame/shared/thread"

import { Button } from "@/components/ui/button"
import { finishHelp } from "@/lib/live/ask-actions"
import { runAction } from "@/lib/run-action"
import { helpOnScreen } from "@/lib/screen-view"

import { AskCard, AskDone } from "./ask-card"
import { useJustDone } from "./use-just-done"

interface HelpCardProps {
  message: Message
  /** The user has written since, so this no longer needs to stand out. */
  isAnswered: boolean
}

/** A pea stuck on something only a person can do, such as a captcha. */
export function HelpCard({ message, isAnswered }: HelpCardProps) {
  const isDone = message.helpDoneAt !== null
  const isNew = useJustDone(isDone)

  function openScreen() {
    helpOnScreen(message.peaId, () => {
      void runAction(() => finishHelp(message.peaId, message.id))
    })
  }

  return (
    <AskCard message={message} className="w-fit">
      {isDone ? (
        <AskDone title="Done" isNew={isNew} />
      ) : (
        <Button
          variant={isAnswered ? "secondary" : "default"}
          onClick={openScreen}
          className="h-11 w-full text-[17px]"
        >
          Open the screen
        </Button>
      )}
    </AskCard>
  )
}
