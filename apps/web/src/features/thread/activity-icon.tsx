import type { Activity } from "@edamame/shared/thread"
import {
  Bean,
  BookOpen,
  Brain,
  ChartNoAxesColumn,
  Clock,
  Globe,
  type LucideIcon,
  MessagesSquare,
  MousePointer2,
  Search,
  Sparkles,
  SquareTerminal,
} from "lucide-react"

import { isPeaTalk, isScreenStep } from "./activity-steps"

const ICONS: Record<Activity["kind"], LucideIcon> = {
  computer: SquareTerminal,
  browser: Globe,
  web_search: Search,
  web_fetch: BookOpen,
  memory: Brain,
  routine: Clock,
  pea: Bean,
  usage: ChartNoAxesColumn,
  other: Sparkles,
}

interface ActivityIconProps {
  activity: Pick<Activity, "kind" | "tool">
  className?: string
}

export function ActivityIcon({ activity, className }: ActivityIconProps) {
  const Icon = isScreenStep(activity)
    ? MousePointer2
    : isPeaTalk(activity)
      ? MessagesSquare
      : ICONS[activity.kind]
  return <Icon aria-hidden="true" className={className} />
}
