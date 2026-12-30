import type { Approval, Purchase } from "@edamame/shared/approvals"
import type { Message } from "@edamame/shared/thread"
import { ShoppingBag } from "lucide-react"

import { ApprovalButtons } from "./approval-buttons"
import { AskCard, AskDone } from "./ask-card"
import { PurchaseForm } from "./purchase-form"
import { useApproval } from "./use-approval"
import { useJustDone } from "./use-just-done"

interface ApprovalCardProps {
  message: Message
  approval: Approval
  /** The user has written since, so this no longer needs to stand out. */
  isAnswered: boolean
}

function allowedDetail(approval: Approval) {
  if (approval.kind === "action" || approval.card === null) {
    return undefined
  }
  const always = approval.always ? ", and always here" : ""
  return `With ${approval.card}${always}`
}

/** A pea that wants a yes: to pay, or to do what can't be taken back. */
export function ApprovalCard({
  message,
  approval,
  isAnswered,
}: ApprovalCardProps) {
  const answer = useApproval(message)
  const isNew = useJustDone(approval.status === "allowed")
  const isPurchase = approval.kind === "purchase"
  return (
    <AskCard message={message} className={isPurchase ? "w-88" : "w-fit"}>
      {isPurchase && <Total purchase={approval} />}
      {approval.status === "waiting" &&
        (isPurchase ? (
          <PurchaseForm
            purchase={approval}
            answer={answer}
            isAnswered={isAnswered}
          />
        ) : (
          <ApprovalButtons
            answer={answer}
            isAnswered={isAnswered}
            onAllow={() => {
              answer.send({ allow: true })
            }}
          />
        ))}
      {approval.status === "allowed" && (
        <AskDone
          title="Allowed"
          detail={allowedDetail(approval)}
          isNew={isNew}
        />
      )}
      {approval.status === "denied" && (
        <p className="px-2 pb-1.5 text-[15px] text-muted-foreground">Denied</p>
      )}
    </AskCard>
  )
}

function Total({ purchase }: { purchase: Purchase }) {
  return (
    <div className="flex items-start gap-1.5 px-2 pb-2.5 text-[15px] font-medium">
      <ShoppingBag
        aria-hidden="true"
        className="mt-[3px] size-4 shrink-0 text-tint"
        strokeWidth={2.4}
      />
      {/* Wraps, never cut short: the end of a host is what identifies it. */}
      <span className="min-w-0 flex-1 wrap-anywhere select-text">
        {purchase.site}
      </span>
      <span className="shrink-0 tabular-nums select-text">
        {purchase.amount}
      </span>
    </div>
  )
}
