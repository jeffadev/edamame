import type { ComputerCommand } from "@edamame/shared/computer"
import { desc, eq, notInArray } from "drizzle-orm"

import type { Db } from "../../db/client"
import { computerCommands } from "./table"

const KEEP_COMMANDS = 5000

export function createComputerCommandsRepository(db: Db) {
  return {
    /** Newest first. */
    list(peaId: string | undefined, limit: number): Promise<ComputerCommand[]> {
      return db
        .select()
        .from(computerCommands)
        .where(
          peaId === undefined ? undefined : eq(computerCommands.peaId, peaId),
        )
        .orderBy(desc(computerCommands.id))
        .limit(limit)
    },

    async insert(command: ComputerCommand): Promise<void> {
      await db.insert(computerCommands).values(command)
    },

    async finish(command: ComputerCommand): Promise<void> {
      const { status, exitCode, durationMs, outputPreview } = command
      await db
        .update(computerCommands)
        .set({ status, exitCode, durationMs, outputPreview })
        .where(eq(computerCommands.id, command.id))
    },

    /** After a restart nothing is running, and old history can go. */
    async tidy(): Promise<void> {
      await db
        .update(computerCommands)
        .set({ status: "error", outputPreview: "Interrupted by a restart" })
        .where(eq(computerCommands.status, "running"))
      const keep = db
        .select({ id: computerCommands.id })
        .from(computerCommands)
        .orderBy(desc(computerCommands.id))
        .limit(KEEP_COMMANDS)
      await db
        .delete(computerCommands)
        .where(notInArray(computerCommands.id, keep))
    },
  }
}

export type ComputerCommandsRepository = ReturnType<
  typeof createComputerCommandsRepository
>
