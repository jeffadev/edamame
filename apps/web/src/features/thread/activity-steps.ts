import { type Activity, PEA_MESSAGE_TOOL } from "@edamame/shared/thread"

/** Looking at, clicking and typing on the screen, whatever its kind says. */
export function isScreenStep({ tool }: Pick<Activity, "tool">) {
  return tool.startsWith("screen_")
}

/** Two peas talking, seen from either thread. */
export function isPeaTalk({ tool }: Pick<Activity, "tool">) {
  return tool === PEA_MESSAGE_TOOL
}

/** Screen steps in a row belong together. Everything else stands alone. */
export function groupSteps(activities: Activity[]) {
  const groups: [Activity, ...Activity[]][] = []
  for (const activity of activities) {
    const group = groups.at(-1)
    if (group && isScreenStep(activity) && isScreenStep(group[0])) {
      group.push(activity)
    } else {
      groups.push([activity])
    }
  }
  return groups
}

export interface Shot {
  id: string
  url: string
  title: string
}

/** Every screenshot in a run of steps, in order. */
export function shotsOf(activities: Activity[]): Shot[] {
  return activities.flatMap(({ id, imageUrl, title }) =>
    imageUrl === null ? [] : [{ id, url: imageUrl, title }],
  )
}
