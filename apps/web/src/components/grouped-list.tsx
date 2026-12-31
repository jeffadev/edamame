import { Link, type LinkProps } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronRight } from "lucide-react"
import type { ReactNode } from "react"

import { ROW_PRESS } from "./control-styles"

interface GroupProps {
  title?: string
  footer?: ReactNode
  /** Sits at the right of the title, such as an add button. */
  action?: ReactNode
  children: ReactNode
}

/** iOS Settings-style inset group: rounded card, hairlines between rows. */
export function Group({ title, footer, action, children }: GroupProps) {
  return (
    <section className="mt-6 first:mt-2">
      {title !== undefined && (
        <div className="flex min-h-8 items-end justify-between px-4 pb-1.5">
          <h2 className="text-[13px] text-muted-foreground">{title}</h2>
          {action}
        </div>
      )}
      <div className="overflow-hidden rounded-2xl bg-card *:relative [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-0 [&>*+*]:before:left-4 [&>*+*]:before:h-px [&>*+*]:before:bg-border">
        {children}
      </div>
      {footer !== undefined && (
        <div className="px-4 pt-2 text-[13px] text-pretty text-muted-foreground">
          {footer}
        </div>
      )}
    </section>
  )
}

interface RowProps {
  icon?: ReactNode
  title: ReactNode
  detail?: ReactNode
  /** Right side of the row. */
  value?: ReactNode
  onClick?: () => void
  /** The screen it opens. Makes the row a link. */
  to?: LinkProps["to"]
  tone?: "default" | "tint" | "destructive"
  hasChevron?: boolean
  disabled?: boolean
}

const TONES = {
  default: "",
  tint: "text-tint",
  destructive: "text-destructive",
}

const ROW_CLASS =
  "flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-[17px]"

export function Row({
  icon,
  title,
  detail,
  value,
  onClick,
  to,
  tone = "default",
  hasChevron = false,
  disabled = false,
}: RowProps) {
  const content = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className={cn("block wrap-break-word", TONES[tone])}>
          {title}
        </span>
        {detail !== undefined && (
          <span className="mt-0.5 block text-[13px] wrap-break-word text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
      {value !== undefined && (
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {value}
        </span>
      )}
      {hasChevron && (
        <ChevronRight
          aria-hidden="true"
          className="-mr-1 size-5 shrink-0 text-muted-foreground/60"
        />
      )}
    </>
  )
  if (to !== undefined) {
    return (
      <Link to={to} className={cn(ROW_CLASS, ROW_PRESS)}>
        {content}
      </Link>
    )
  }
  if (!onClick) {
    return <div className={ROW_CLASS}>{content}</div>
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        ROW_CLASS,
        ROW_PRESS,
        "disabled:pointer-events-none disabled:opacity-50",
      )}
    >
      {content}
    </button>
  )
}
