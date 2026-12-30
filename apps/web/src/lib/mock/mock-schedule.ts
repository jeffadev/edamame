import type { RoutineSchedule } from "@edamame/shared/routines"

import { momentText } from "@/lib/time"

import { HOUR, MINUTE } from "./seed-peas"

/** Rough stand-ins for what the server works out properly. */
export function mockScheduleText(schedule: RoutineSchedule) {
  switch (schedule.kind) {
    case "cron":
      return `On schedule ${schedule.cron}`
    case "interval":
      return `Every ${String(schedule.everyMinutes)} minutes`
    case "once":
      return `Once, ${momentText(schedule.at)}`
  }
}

export function mockNextRun(schedule: RoutineSchedule) {
  switch (schedule.kind) {
    case "cron":
      return Date.now() + 12 * HOUR
    case "interval":
      return Date.now() + schedule.everyMinutes * MINUTE
    case "once":
      return schedule.at
  }
}
