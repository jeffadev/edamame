import type {
  CreateRoutineInput,
  Routine,
  RoutineSchedule,
  UpdateRoutineInput,
} from "@edamame/shared/routines"

import { BadRequestError, NotFoundError } from "../../lib/errors"
import type { EventBus } from "../../lib/event-bus"
import { newId } from "../../lib/ids"
import { errorMessage } from "../../lib/text"
import type { ReportProblem } from "../diagnostics/problem"
import type { Engine } from "../engine/engine"
import type { Roster } from "../peas/roster"
import type { SettingsService } from "../settings/service"
import type { ThreadService } from "../thread/service"
import type { RoutinesRepository } from "./repository"
import { describeSchedule, nextRun, scheduleProblem } from "./schedule"
import type { RoutineRow } from "./table"

const TICK_MS = 5000

export interface RoutinesDeps {
  repo: RoutinesRepository
  roster: Roster
  thread: ThreadService
  engine: Engine
  settings: SettingsService
  bus: EventBus
  report: ReportProblem
}

function assertSchedule(schedule: RoutineSchedule) {
  const problem = scheduleProblem(schedule, Date.now())
  if (problem) {
    throw new BadRequestError(problem)
  }
}

export function createRoutinesService(deps: RoutinesDeps) {
  const { repo, roster, thread, engine, settings, bus, report } = deps
  /** Routines whose turn is waiting or running: they do not pile up. */
  const inFlight = new Set<string>()
  let timer: ReturnType<typeof setInterval> | undefined

  async function view(row: RoutineRow): Promise<Routine> {
    const { timezone } = await settings.get()
    return { ...row, scheduleText: describeSchedule(row.schedule, timezone) }
  }

  async function announce(row: RoutineRow) {
    const routine = await view(row)
    bus.publish({ type: "routine.updated", routine })
    return routine
  }

  /** With `peaId`, only that pea's own routines are found. */
  async function find(id: string, peaId?: string) {
    const row = await repo.find(id)
    if (!row || (peaId !== undefined && row.peaId !== peaId)) {
      throw new NotFoundError("Routine")
    }
    return row
  }

  async function save(id: string, values: Partial<RoutineRow>) {
    const row = await repo.update(id, values)
    return row && (await announce(row))
  }

  async function fire(row: RoutineRow, scheduled: boolean) {
    const now = Date.now()
    // Counting from now is what makes missed runs fire once, not once each.
    const nextRunAt = scheduled ? nextRun(row.schedule, now) : row.nextRunAt
    const enabled =
      scheduled && row.schedule.kind === "once" ? false : row.enabled
    if (inFlight.has(row.id)) {
      await save(row.id, { nextRunAt, enabled })
      return
    }
    inFlight.add(row.id)
    try {
      await save(row.id, {
        nextRunAt,
        enabled,
        lastRunAt: now,
        runCount: row.runCount + 1,
      })
      const turnId = newId()
      const note = `Routine · ${row.title}`
      await thread.addNote(row.peaId, "routine_fired", note, turnId)
      engine.enqueueRoutine(row.peaId, turnId, row, async (status) => {
        inFlight.delete(row.id)
        const lastStatus = status === "stopped" ? "error" : status
        await save(row.id, { lastStatus })
      })
    } catch (error) {
      inFlight.delete(row.id)
      throw error
    }
  }

  async function tick() {
    for (const row of await repo.due(Date.now())) {
      await fire(row, true)
    }
  }

  return {
    async list(peaId?: string): Promise<Routine[]> {
      return Promise.all((await repo.list(peaId)).map(view))
    },

    async create(
      input: CreateRoutineInput,
      createdBy: Routine["createdBy"],
    ): Promise<Routine> {
      await roster.require(input.peaId)
      assertSchedule(input.schedule)
      const now = Date.now()
      const enabled = input.enabled ?? true
      const row: RoutineRow = {
        ...input,
        id: newId(),
        enabled,
        createdBy,
        lastRunAt: null,
        lastStatus: null,
        nextRunAt: enabled ? nextRun(input.schedule, now) : null,
        runCount: 0,
        createdAt: now,
      }
      await repo.insert(row)
      return await announce(row)
    },

    async update(
      id: string,
      input: UpdateRoutineInput,
      peaId?: string,
    ): Promise<Routine> {
      const row = await find(id, peaId)
      const schedule = input.schedule ?? row.schedule
      const enabled = input.enabled ?? row.enabled
      const reschedule = input.schedule !== undefined || enabled !== row.enabled
      if (reschedule && enabled) {
        assertSchedule(schedule)
      }
      const nextRunAt = enabled ? nextRun(schedule, Date.now()) : null
      const saved = await save(id, {
        ...input,
        ...(reschedule ? { nextRunAt } : {}),
      })
      if (!saved) {
        throw new NotFoundError("Routine")
      }
      return saved
    },

    async remove(id: string, peaId?: string): Promise<Routine> {
      const row = await find(id, peaId)
      await repo.remove(id)
      bus.publish({
        type: "routine.deleted",
        routineId: id,
        peaId: row.peaId,
      })
      return await view(row)
    },

    /** Fires now, without touching the schedule. */
    async runNow(id: string): Promise<Routine> {
      await fire(await find(id), false)
      return await view(await find(id))
    },

    start() {
      let ticking = false
      const run = () => {
        if (ticking) {
          return
        }
        ticking = true
        tick()
          .catch((error: unknown) => {
            console.error("Scheduler:", errorMessage(error))
            const where = "routines.scheduler"
            report({ kind: "internal_error", where, error })
          })
          .finally(() => {
            ticking = false
          })
      }
      run()
      timer = setInterval(run, TICK_MS)
    },

    stop() {
      clearInterval(timer)
    },
  }
}

export type RoutinesService = ReturnType<typeof createRoutinesService>
