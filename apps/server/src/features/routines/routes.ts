import { API } from "@edamame/shared/routes"
import {
  createRoutineInputSchema,
  updateRoutineInputSchema,
} from "@edamame/shared/routines"
import { Hono } from "hono"
import { z } from "zod"

import type { AppDeps } from "../../deps"
import { routineParams } from "../../lib/params"
import { validate } from "../../lib/validate"

const listQuery = z.object({ peaId: z.string().optional() })
const ROUTINE = API.routine(":routineId")

export function createRoutinesRoutes({ routines }: AppDeps) {
  return new Hono()
    .get(API.routines, validate("query", listQuery), async (c) =>
      c.json(await routines.list(c.req.valid("query").peaId)),
    )
    .post(API.routines, validate("json", createRoutineInputSchema), async (c) =>
      c.json(await routines.create(c.req.valid("json"), "user"), 201),
    )
    .patch(
      ROUTINE,
      validate("param", routineParams),
      validate("json", updateRoutineInputSchema),
      async (c) => {
        const { routineId } = c.req.valid("param")
        return c.json(await routines.update(routineId, c.req.valid("json")))
      },
    )
    .delete(ROUTINE, validate("param", routineParams), async (c) => {
      await routines.remove(c.req.valid("param").routineId)
      return c.body(null, 204)
    })
    .post(
      API.routineRun(":routineId"),
      validate("param", routineParams),
      async (c) =>
        c.json(await routines.runNow(c.req.valid("param").routineId)),
    )
}
