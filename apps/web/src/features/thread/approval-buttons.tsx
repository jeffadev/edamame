import { Button } from "@/components/ui/button"

import type { ApprovalAnswer } from "./use-approval"

interface ApprovalButtonsProps {
  answer: ApprovalAnswer
  isAnswered: boolean
  canAllow?: boolean
  onAllow: () => void
}

export function ApprovalButtons({
  answer,
  isAnswered,
  canAllow = true,
  onAllow,
}: ApprovalButtonsProps) {
  return (
    <>
      {answer.error !== null && (
        <p
          role="alert"
          className="px-2 pb-2.5 text-[15px] text-pretty text-destructive"
        >
          {answer.error}
        </p>
      )}
      <div className="flex gap-1.5">
        <Button
          variant="ghost"
          disabled={answer.isBusy}
          onClick={() => {
            answer.send({ allow: false })
          }}
          className="h-11 flex-1 text-[17px] text-muted-foreground"
        >
          Deny
        </Button>
        <Button
          variant={isAnswered ? "secondary" : "default"}
          disabled={answer.isBusy || !canAllow}
          onClick={onAllow}
          className="h-11 flex-1 text-[17px]"
        >
          Allow
        </Button>
      </div>
    </>
  )
}
