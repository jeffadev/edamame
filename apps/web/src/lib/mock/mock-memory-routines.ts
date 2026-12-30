import type { Memory } from "@edamame/shared/memories"
import type { Routine } from "@edamame/shared/routines"

import type { EdamameApi } from "@/lib/api/types"

import { mockNextRun, mockScheduleText } from "./mock-schedule"
import { ROUTINE_STEPS } from "./scripts"
import { MABEL_DIGEST, seedSummaries } from "./seed-extras"
import { messageItem, nextId } from "./thread-builder"
import type { MockTurns } from "./turns"
import { type MockWorld, notFound } from "./world"

const ROTATE_AT_TOKENS = 100_000

type Handlers = Pick<
  EdamameApi,
  | "memory"
  | "createMemory"
  | "updateMemory"
  | "deleteMemory"
  | "routines"
  | "createRoutine"
  | "updateRoutine"
  | "deleteRoutine"
  | "runRoutine"
>

function find<T extends { id: string }>(list: T[], id: string, what: string) {
  const found = list.find((item) => item.id === id)
  if (!found) {
    throw notFound(what)
  }
  return found
}

export function memoryAndRoutineHandlers(
  world: MockWorld,
  turns: MockTurns,
  respond: <T>(work: () => T) => Promise<T>,
): Handlers {
  function saveMemory(memory: Memory) {
    world.memories = [
      memory,
      ...world.memories.filter((other) => other.id !== memory.id),
    ]
    world.emit({ type: "memory.changed", peaId: memory.peaId })
    return memory
  }

  function saveRoutine(routine: Routine) {
    const index = world.routines.findIndex((item) => item.id === routine.id)
    world.routines =
      index === -1
        ? [...world.routines, routine]
        : world.routines.with(index, routine)
    world.emit({ type: "routine.updated", routine })
    return routine
  }

  return {
    memory: (peaId) =>
      respond(() => {
        const messages = (world.threads.get(peaId) ?? []).filter(
          (item) => item.type === "message",
        )
        const isMabel = peaId === "pea-mabel"
        return {
          digest: isMabel ? MABEL_DIGEST : "",
          recentSummaries: isMabel ? seedSummaries(Date.now()) : [],
          memories: world.memories.filter((item) => item.peaId === peaId),
          stats: {
            messageCount: messages.length,
            firstMessageAt: messages[0]?.message.createdAt ?? null,
            segmentCount: isMabel ? 3 : 0,
            contextTokens: isMabel ? 41_800 : 6200 + messages.length * 900,
            rotateAtTokens: ROTATE_AT_TOKENS,
          },
        }
      }),
    createMemory: (peaId, input) =>
      respond(() =>
        saveMemory({
          id: nextId("memory"),
          peaId,
          text: input.text,
          kind: input.kind ?? "note",
          pinned: input.pinned ?? false,
          source: "user",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }),
      ),
    updateMemory: (memoryId, input) =>
      respond(() =>
        saveMemory({
          ...find(world.memories, memoryId, "memory"),
          ...input,
          updatedAt: Date.now(),
        }),
      ),
    deleteMemory: (memoryId) =>
      respond(() => {
        const { peaId } = find(world.memories, memoryId, "memory")
        world.memories = world.memories.filter((item) => item.id !== memoryId)
        world.emit({ type: "memory.changed", peaId })
      }),

    routines: (peaId) =>
      respond(() =>
        world.routines.filter(
          (item) => peaId === undefined || item.peaId === peaId,
        ),
      ),
    createRoutine: (input) =>
      respond(() =>
        saveRoutine({
          ...input,
          id: nextId("routine"),
          enabled: input.enabled ?? true,
          scheduleText: mockScheduleText(input.schedule),
          createdBy: "user",
          lastRunAt: null,
          lastStatus: null,
          nextRunAt: mockNextRun(input.schedule),
          runCount: 0,
          createdAt: Date.now(),
        }),
      ),
    updateRoutine: (routineId, input) =>
      respond(() => {
        const next = {
          ...find(world.routines, routineId, "routine"),
          ...input,
        }
        return saveRoutine({
          ...next,
          scheduleText: input.schedule
            ? mockScheduleText(input.schedule)
            : next.scheduleText,
          nextRunAt: next.enabled ? mockNextRun(next.schedule) : null,
        })
      }),
    deleteRoutine: (routineId) =>
      respond(() => {
        const { peaId } = find(world.routines, routineId, "routine")
        world.routines = world.routines.filter((item) => item.id !== routineId)
        world.emit({ type: "routine.deleted", routineId, peaId })
      }),
    runRoutine: (routineId) =>
      respond(() => {
        const routine = find(world.routines, routineId, "routine")
        world.putItem(
          routine.peaId,
          messageItem(routine.peaId, {
            role: "system",
            text: `Routine · ${routine.title}`,
            noteKind: "routine_fired",
          }),
        )
        turns.play(routine.peaId, ROUTINE_STEPS)
        return saveRoutine({
          ...routine,
          lastRunAt: Date.now(),
          lastStatus: "ok",
          runCount: routine.runCount + 1,
        })
      }),
  }
}
